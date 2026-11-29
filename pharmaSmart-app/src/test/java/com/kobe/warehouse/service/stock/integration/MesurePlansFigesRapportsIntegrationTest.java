package com.kobe.warehouse.service.stock.integration;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.time.LocalDate;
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
 * Cherche, parmi les fonctions de rapport, celles dont le plan se fige : depuis PostgreSQL 18, après cinq appels sur
 * une même connexion, le cache de plans peut adopter un plan générique, établi sans connaître les dates. Le tableau
 * pharmacien d'un an passait ainsi de 1 s à 160 s après quelques appels sur un mois (corrigé par V2.1.81).
 *
 * <p>Pour chaque fonction, sur la connexion du test : un appel sur un an (le premier de la fonction, donc planifié
 * avec ses dates : la référence), cinq sur un mois, puis cinq sur un an. Un appel sur un an nettement plus lent que
 * la référence signale un plan figé. Chaque appel a son point de sauvegarde et 30 s au plus.
 *
 * <p>Témoin : {@code tableau_pharmacien_report} est d'abord mesurée sans le réglage de V2.1.81 (retiré dans la
 * transaction du test, donc annulé à la fin), pour s'assurer que la mesure voit bien le basculement.
 *
 * <p>Lancement : {@code -Dtest=MesurePlansFigesRapportsIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-plans-figes-rapports.md}. {@code -Dmesure.filtre=<texte>} ne garde que les fonctions dont le
 * nom le contient.
 */
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
class MesurePlansFigesRapportsIntegrationTest extends AbstractMesureVolumeIntegrationTest {

    private static final LocalDate AUJOURDHUI = LocalDate.now();
    private static final int DELAI_MAX_S = 30;
    private static final int APPELS = 5;
    private static final String STATUTS = "array['CLOSED','CANCELED']";
    private static final String CAS = "array['CA']";
    private static final String TABLEAU_SIGNATURE =
            "tableau_pharmacien_report(date, date, text[], text[], boolean, text)";

    record Resultat(String nom, double reference, List<Double> mois, List<Double> annee) {

        double pireAnnee() {
            // Un appel arrêté par le délai compte pour le délai entier.
            return annee.stream()
                    .mapToDouble(ms -> ms < 0 ? DELAI_MAX_S * 1_000.0 : ms)
                    .max()
                    .orElse(0);
        }

        boolean fige() {
            return pireAnnee() > Math.max(3 * reference, reference + 1_000);
        }
    }

    @Test
    @Timeout(3600)
    void mesurer() throws Exception {
        long t0 = System.nanoTime();
        genererLeVolume();
        em.flush();
        progression("volume généré", t0);
        long produitId = compter(
                "select sl.produit_id from sales_line sl group by sl.produit_id" + " order by count(*) desc limit 1");
        executer(st -> st.execute("set local statement_timeout = '" + DELAI_MAX_S + "s'"));

        Map<String, String> fonctions = new LinkedHashMap<>();
        fonctions.put(
                "tableau_pharmacien_report (témoin, sans V2.1.81)",
                "tableau_pharmacien_report(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put(
                "tableau_pharmacien_report",
                "tableau_pharmacien_report(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put(
                "tableau_pharmacien_month_report",
                "tableau_pharmacien_month_report(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put("tableau_pharmacien_commandes_report", "tableau_pharmacien_commandes_report(?, ?, 'CLOSED')");
        fonctions.put("sales_summary_json", "sales_summary_json(?, ?, " + STATUTS + ", " + CAS + ", false)");
        fonctions.put(
                "rapport_activite_vente_report",
                "rapport_activite_vente_report(?, ?, " + STATUTS + ", " + CAS + ", false, false)");
        fonctions.put(
                "sales_summary_by_type_json", "sales_summary_by_type_json(?, ?, " + STATUTS + ", " + CAS + ", false)");
        fonctions.put("sales_balance", "sales_balance(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put("sales_tva_report", "sales_tva_report(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put(
                "sales_tva_report_journalier",
                "sales_tva_report_journalier(?, ?, " + STATUTS + ", " + CAS + ", false, 'REEL')");
        fonctions.put("fetch_product_quantity_sold_json", "fetch_product_quantity_sold_json(?, ?)");
        fonctions.put(
                "get_historique_vente",
                "get_historique_vente(" + produitId + ", ?, ?, " + STATUTS + ", " + CAS + ", 0, 20)");
        fonctions.put(
                "get_product_sales_summary_monthly",
                "get_product_sales_summary_monthly(?, ?, " + STATUTS + ", " + CAS + ", " + produitId + ")");
        fonctions.put(
                "get_product_sales_summary",
                "get_product_sales_summary(?, ?, " + STATUTS + ", " + CAS + ", " + produitId + ", 0)");
        fonctions.put(
                "get_product_order_summary_monthly",
                "get_product_order_summary_monthly(?, ?, 'CLOSED', " + produitId + ")");

        String filtre = System.getProperty("mesure.filtre", "");
        List<Resultat> resultats = new ArrayList<>();
        for (var e : fonctions.entrySet()) {
            boolean temoin = e.getKey().contains("témoin");
            if (!e.getKey().contains(filtre)) {
                continue;
            }
            long t = System.nanoTime();
            if (temoin) {
                executer(st -> st.execute("alter function " + TABLEAU_SIGNATURE + " reset plan_cache_mode"));
            }
            resultats.add(mesurer(e.getKey(), "select " + e.getValue()));
            if (temoin) {
                executer(st ->
                        st.execute("alter function " + TABLEAU_SIGNATURE + " set plan_cache_mode = force_custom_plan"));
            }
            progression("« " + e.getKey() + " »", t);
        }

        StringBuilder sb = new StringBuilder("# Fonctions de rapport — plans figés\n\n");
        sb.append("Produit des fonctions par produit : ")
                .append(produitId)
                .append(". Délai maximum par appel : ")
                .append(DELAI_MAX_S)
                .append(" s (affiché « > ")
                .append(DELAI_MAX_S)
                .append(" s »).\n\n");
        sb.append("| Fonction | Un an, référence (ms) | Un mois ×")
                .append(APPELS)
                .append(" (ms) | Un an ×")
                .append(APPELS)
                .append(" ensuite (ms) | Plan figé |\n|---|---:|---|---|---|\n");
        for (Resultat r : resultats) {
            sb.append("| ")
                    .append(r.nom())
                    .append(" | ")
                    .append(format(r.reference()))
                    .append(" | ")
                    .append(String.join(
                            ", ",
                            r.mois().stream()
                                    .map(MesurePlansFigesRapportsIntegrationTest::format)
                                    .toList()))
                    .append(" | ")
                    .append(String.join(
                            ", ",
                            r.annee().stream()
                                    .map(MesurePlansFigesRapportsIntegrationTest::format)
                                    .toList()))
                    .append(" | ")
                    .append(r.fige() ? "**oui**" : "non")
                    .append(" |\n");
        }
        Path rapport = Path.of("target", "mesure-plans-figes-rapports.md");
        Files.writeString(rapport, sb.toString(), StandardCharsets.UTF_8);
        System.out.println(sb);
    }

    private Resultat mesurer(String nom, String sql) {
        LocalDate debutAnnee = AUJOURDHUI.minusYears(1);
        LocalDate debutMois = AUJOURDHUI.withDayOfMonth(1);
        double reference = appeler(sql, debutAnnee);
        List<Double> mois = new ArrayList<>();
        List<Double> annee = new ArrayList<>();
        for (int i = 0; i < APPELS; i++) {
            mois.add(appeler(sql, debutMois));
        }
        for (int i = 0; i < APPELS; i++) {
            annee.add(appeler(sql, debutAnnee));
        }
        return new Resultat(nom, reference, mois, annee);
    }

    /** La durée de l'appel en ms ; un dépassement du délai est rendu comme une durée négative. */
    private static double appeler(String sql, LocalDate debut) {
        double[] ms = new double[1];
        em.unwrap(Session.class).doWork(c -> ms[0] = appeler(c, sql, debut));
        return ms[0];
    }

    private static double appeler(Connection c, String sql, LocalDate debut) throws SQLException {
        Savepoint sp = c.setSavepoint();
        long t0 = System.nanoTime();
        try (PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setObject(1, debut);
            ps.setObject(2, AUJOURDHUI);
            ps.executeQuery().close();
            c.releaseSavepoint(sp);
            return (System.nanoTime() - t0) / 1_000_000.0;
        } catch (SQLException e) {
            c.rollback(sp);
            if ("57014".equals(e.getSQLState())) {
                return -1;
            }
            throw e;
        }
    }

    private static String format(double ms) {
        return ms < 0 ? "> " + DELAI_MAX_S + " s" : String.format(Locale.ROOT, "%.0f", ms);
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
