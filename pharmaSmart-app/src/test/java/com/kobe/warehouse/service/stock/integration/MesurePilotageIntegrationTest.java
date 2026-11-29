package com.kobe.warehouse.service.stock.integration;

import com.kobe.warehouse.repository.PilotageAgregatRepository;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Savepoint;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

/**
 * Mesure, sur volume, les tâches de fond du pilotage : l'actualisation que {@code AgregatsPilotageScheduler} lance
 * toutes les 15 minutes (jours modifiés depuis 30 minutes, recalcul de chacun, photographie du stock), le rattrapage
 * de 7 jours au démarrage et le recalcul complet.
 *
 * <p>Le volume commun est complété d'un mouvement de stock par ligne de vente — la photographie du stock reconstitue
 * le stock à partir de ce journal — et d'une photographie du stock du jour, celle du job quotidien. Quelques ventes du
 * jour sont modifiées à l'instant, comme pendant une journée de caisse.
 *
 * <p>Lancement : {@code -Dtest=MesurePilotageIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-pilotage.md}, avec le plan des requêtes de détection et de photographie.
 */
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
class MesurePilotageIntegrationTest extends AbstractMesureVolumeIntegrationTest {

    /** Le texte de {@code PilotageAgregatRepositoryCustomImpl.JOURS_MODIFIES}, pour en lire le plan. */
    private static final String JOURS_MODIFIES = """
        SELECT sale_date AS jour FROM sales WHERE updated_at >= now() - interval '30 minutes'
        UNION
        SELECT receipt_date FROM commande WHERE updated_at >= now() - interval '30 minutes' AND receipt_date IS NOT NULL
        UNION
        SELECT transaction_date FROM payment_transaction WHERE created_at >= now() - interval '30 minutes'
        ORDER BY jour
        """;

    private final StringBuilder plans = new StringBuilder();

    @Test
    @Timeout(3600)
    void mesurer() throws Exception {
        long t0 = System.nanoTime();
        genererLeVolume();
        completerLeVolume();
        em.flush();
        progression("volume généré", t0);
        PilotageAgregatRepository agregats = IntegrationPostgresDatabase.bean(PilotageAgregatRepository.class);
        LocalDate aujourdhui = LocalDate.now();
        LocalDate premierJour = LocalDate.parse(em.createNativeQuery("select min(sale_date)::text from sales")
                .getSingleResult()
                .toString());

        StringBuilder volume = new StringBuilder("## Volume\n\n| Table | Lignes |\n|---|---:|\n");
        for (String table : List.of(
                "sales", "sales_line", "payment_transaction", "commande", "inventory_transaction", "stock_produit")) {
            volume.append("| ")
                    .append(table)
                    .append(" | ")
                    .append(compter("select count(*) from " + table))
                    .append(" |\n");
        }
        volume.append("\nPremier jour de vente : ").append(premierJour).append(".\n");

        Map<String, List<Double>> cas = new LinkedHashMap<>();
        cas.put(
                "Recalcul complet (" + premierJour + " → aujourd'hui)",
                mesurer(1, () -> agregats.recalculer(premierJour, aujourdhui)));
        progression("recalcul complet", t0);
        int[] jours = new int[1];
        cas.put(
                "15 min — jours modifiés depuis 30 min",
                mesurer(
                        3,
                        () -> jours[0] = agregats.listerJoursModifiesDepuis(
                                        LocalDateTime.now().minusMinutes(30))
                                .size()));
        cas.put("15 min — recalcul du jour", mesurer(3, () -> agregats.recalculer(aujourdhui, aujourdhui)));
        cas.put("Photographie horaire du stock", mesurer(3, () -> agregats.photographierStock(aujourdhui)));
        progression("actualisation", t0);
        int[] joursRattrapage = new int[1];
        cas.put("Démarrage — rattrapage de 7 jours", mesurer(1, () -> {
            List<LocalDate> modifies =
                    agregats.listerJoursModifiesDepuis(LocalDateTime.now().minusDays(7));
            joursRattrapage[0] = modifies.size();
            modifies.forEach(j -> agregats.recalculer(j, j));
        }));
        progression("rattrapage", t0);

        plan("Jours modifiés depuis 30 min", "EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) " + JOURS_MODIFIES);

        // Les versions comparées : v0, celle de V2.1.33, et la version en place (V2.1.83).
        creerLesVersionsAnterieures();
        // Le 1er janvier et l'an dernier : la borne de partition de V2.1.83 tombe alors sur une autre année.
        List<String> dates = List.of(
                "now()",
                "now() - interval '6 months'",
                "date_trunc('year', now()) + interval '12 hours'",
                "now() - interval '1 year'");
        StringBuilder equivalence = new StringBuilder(
                "## Équivalence avec la version de V2.1.33\n\n| Date | Fonction | V2.1.33 seule | V2.1.83 seule | Lignes |\n"
                        + "|---|---|---:|---:|---:|\n");
        for (String date : dates) {
            comparer(
                    equivalence,
                    date,
                    "quantités",
                    "v0_fn_stock_quantites_at_time(" + date + ")",
                    "fn_stock_quantites_at_time(" + date + ")");
            comparer(
                    equivalence,
                    date,
                    "valorisation",
                    "v0_fn_stock_valuation_bulk(NULL, NULL, " + date + ")",
                    "fn_stock_valuation_bulk(NULL, NULL, " + date + ")");
        }
        for (String date : List.of("now()", "now() - interval '6 months'")) {
            for (String version : List.of("v0_", "")) {
                String nom = version.isEmpty() ? "V2.1.83" : "V2.1.33";
                cas.put("Valorisation du stock à " + date + " — " + nom, mesurer(3, () -> valoriser(version, date)));
            }
        }
        progression("versions comparées", t0);
        // sum() et non count(*) : avec count(*), PostgreSQL retire du plan la jointure du dernier prix.
        plan(
                "Valorisation du stock à l'instant, avec la photographie du jour",
                "EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) SELECT sum(valeur_achat), sum(valeur_vente)"
                        + " FROM fn_stock_valuation_bulk(NULL, NULL, now())");
        executer(st -> st.execute("delete from stock_produit_snapshot"));
        cas.put(
                "Photographie horaire du stock, sans aucune photographie",
                mesurer(3, () -> agregats.photographierStock(aujourdhui)));
        progression("tous les cas mesurés", t0);

        StringBuilder sb = new StringBuilder("# Pilotage — tâches de fond, mesure sur volume\n\n").append(volume);
        sb.append("\nJours modifiés trouvés : ")
                .append(jours[0])
                .append(" en 30 min, ")
                .append(joursRattrapage[0])
                .append(" en 7 jours.\n\n## Durées\n\n| Cas | Durées (ms) |\n|---|---|\n");
        cas.forEach((nom, temps) -> sb.append("| ")
                .append(nom)
                .append(" | ")
                .append(String.join(
                        ", ",
                        temps.stream()
                                .map(t -> String.format(Locale.ROOT, "%.0f", t))
                                .toList()))
                .append(" |\n"));
        sb.append("\n").append(equivalence).append("\n").append(plans);
        Files.writeString(Path.of("target", "mesure-pilotage.md"), sb.toString(), StandardCharsets.UTF_8);
        System.out.println(sb);
    }

    /**
     * Un mouvement de stock par ligne de vente, daté comme la ligne ; la photographie du stock du jour ; et cinquante
     * ventes du jour modifiées à l'instant.
     */
    private void completerLeVolume() {
        long utilisateurId = utilisateur.getId().longValue();
        long storageId = rayon.getId().longValue();
        executer(st -> {
            // Comme genererLeVolume : le volume référence des lignes absentes, toute écriture vérifierait ces clés.
            st.execute("set local session_replication_role = replica");
            st.execute("""
                insert into inventory_transaction (id, transaction_date, cost_amount, created_at, entity_id,
                    mouvement_type, quantity, quantity_after, quantity_befor, regular_unit_price, magasin_id,
                    produit_id, user_id, storage_id)
                select sl.id, sl.sale_date, 500 + sl.id %% 89,
                       -- horodatages distincts et prix variés : sans eux, l'équivalence du dernier prix ne prouverait rien
                       sl.created_at + (sl.id %% 1000000) * interval '1 microsecond',
                       sl.id, 'SALE', sl.quantity_sold, 10, 10 + sl.quantity_sold,
                       sl.regular_unit_price + sl.id %% 97, %d, sl.produit_id, %d, %d
                from sales_line sl
                where exists (select 1 from stock_produit sp where sp.produit_id = sl.produit_id and sp.storage_id = %d)
                """.formatted(MAGASIN_ID, utilisateurId, storageId, storageId));
            // Les réceptions de commandes : chaque ligne reçue entre au rayon, une sur trois aussi en réserve. Sans
            // elles,
            // la plupart des produits n'auraient aucun mouvement et le dernier prix ne serait jamais cherché.
            st.execute("""
                insert into inventory_transaction (id, transaction_date, cost_amount, created_at, entity_id,
                    mouvement_type, quantity, quantity_after, quantity_befor, regular_unit_price, magasin_id,
                    produit_id, user_id, storage_id)
                select 10000000000 + ol.id * 2 + s.k, c.receipt_date, 400 + ol.id %% 83,
                       c.receipt_date + time '10:00' + (ol.id %% 1000000) * interval '1 microsecond',
                       ol.id, 'COMMANDE', 5, 15, 10, 900 + ol.id %% 71, %d, fp.produit_id, %d,
                       case when s.k = 0 then %d else %d end
                from order_line ol
                       join commande c on c.id = ol.commande_id and c.order_date = ol.commande_order_date
                       join fournisseur_produit fp on fp.id = ol.fournisseur_produit_id,
                     (values (0), (1)) s(k)
                where c.receipt_date is not null and (s.k = 0 or ol.id %% 3 = 0)
                """.formatted(
                    MAGASIN_ID, utilisateurId, storageId, reserve.getId().longValue()));
            st.execute("""
                insert into stock_produit_snapshot (produit_id, storage_id, snapshot_date, qty_stock, qty_ug, source_type)
                select produit_id, storage_id, date_trunc('day', now()), qty_stock, coalesce(qty_ug, 0), 'BATCH_QUOTIDIEN'
                from stock_produit
                """);
            st.execute("""
                update sales set updated_at = now()
                where (id, sale_date) in (select id, sale_date from sales where sale_date = current_date limit 50)
                """);
            st.execute("set local session_replication_role = origin");
            st.execute("analyze inventory_transaction");
            st.execute("analyze stock_produit_snapshot");
            st.execute("analyze sales");
        });
    }

    /**
     * Recrée, sous d'autres noms et dans la transaction du test, les fonctions telles que V2.1.33 les définissait
     * (v0), pour les comparer à celles de V2.1.83.
     */
    private void creerLesVersionsAnterieures() throws Exception {
        String v2133 = lireMigration("V2.1.33__stock_a_date.sql");
        String quantites = extraireFonction(v2133, "fn_stock_quantites_at_time");
        String valorisation = extraireFonction(v2133, "fn_stock_valuation_bulk");
        executer(st -> {
            st.execute(quantites.replace(
                    "FUNCTION fn_stock_quantites_at_time(", "FUNCTION v0_fn_stock_quantites_at_time("));
            st.execute(valorisation
                    .replace("FUNCTION fn_stock_valuation_bulk(", "FUNCTION v0_fn_stock_valuation_bulk(")
                    .replace("FROM fn_stock_quantites_at_time(", "FROM v0_fn_stock_quantites_at_time("));
        });
    }

    private String lireMigration(String fichier) throws Exception {
        try (var in = getClass().getResourceAsStream("/db/migration/" + fichier)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static String extraireFonction(String script, String nom) {
        int debut = script.indexOf("CREATE OR REPLACE FUNCTION " + nom + "(");
        if (debut < 0) {
            throw new IllegalStateException(nom + " absente de la migration");
        }
        return script.substring(debut, script.indexOf("$$;", debut) + 3);
    }

    private void comparer(StringBuilder sb, String date, String fonction, String ancienne, String nouvelle) {
        long manquantes = compter(
                "select count(*) from (select * from " + ancienne + " except all select * from " + nouvelle + ") x");
        long nouvelles = compter(
                "select count(*) from (select * from " + nouvelle + " except all select * from " + ancienne + ") x");
        long lignes = compter("select count(*) from " + nouvelle);
        sb.append("| ")
                .append(date)
                .append(" | ")
                .append(fonction)
                .append(" | ")
                .append(manquantes)
                .append(" | ")
                .append(nouvelles)
                .append(" | ")
                .append(lignes)
                .append(" |\n");
    }

    private void valoriser(String version, String date) {
        executer(st -> st.executeQuery("select sum(valeur_achat), sum(valeur_vente) from " + version
                        + "fn_stock_valuation_bulk(NULL, NULL, " + date + ")")
                .close());
    }

    private List<Double> mesurer(int repetitions, AbstractMesureVolumeIntegrationTest.Appel appel) throws Exception {
        List<Double> temps = new ArrayList<>();
        for (int i = 0; i < repetitions; i++) {
            Savepoint[] sp = new Savepoint[1];
            em.unwrap(Session.class).doWork(c -> sp[0] = c.setSavepoint());
            long t = System.nanoTime();
            appel.run();
            temps.add((System.nanoTime() - t) / 1_000_000.0);
            // Les écritures sont gardées : le recalcul complet remplit les agrégats que lisent les cas suivants.
            em.unwrap(Session.class).doWork(c -> c.releaseSavepoint(sp[0]));
        }
        return temps;
    }

    private void plan(String titre, String explain) {
        plans.append("## Plan — ").append(titre).append("\n\n```\n");
        executer(st -> {
            try (var rs = st.executeQuery(explain)) {
                while (rs.next()) {
                    plans.append(rs.getString(1)).append('\n');
                }
            }
        });
        plans.append("```\n\n");
    }

    private static void progression(String etape, long depuis) {
        System.out.printf(
                Locale.ROOT,
                "%s mesure : %s (%.1f s)%n",
                java.time.LocalTime.now().withNano(0),
                etape,
                (System.nanoTime() - depuis) / 1e9);
    }
}
