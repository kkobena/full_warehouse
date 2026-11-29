package com.kobe.warehouse.repository.partition;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Mesure, sur un volume réaliste, les recherches du module de ventes avant et après la migration
 * {@code V2.1.72__index_module_ventes}.
 *
 * <p>Le volume — deux années de ventes à 300 par jour, leurs lignes, paiements, dossiers tiers payant et
 * règlements de différé — est généré dans une transaction annulée à la fin : les clés étrangères sont
 * désactivées pendant la génération ({@code session_replication_role = replica}), les contraintes de
 * contrôle restent actives. « Avant » rejoue les mêmes requêtes après avoir rétabli les index d'origine, dans
 * un point de sauvegarde annulé ensuite.
 *
 * <p>Lancement : {@code -Dtest=MesureIndexVentesIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-index-ventes.md}.
 */
@Testcontainers(disabledWithoutDocker = true)
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
public class MesureIndexVentesIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int VENTES_PAR_JOUR = 300;
    private static final int REPETITIONS = 7;

    /** Les index de la migration, et ceux qu'elle a supprimés : de quoi rétablir l'état d'avant. */
    public static final String[] INDEX_AJOUTES = {
        "sales_line_vente_idx",
        "payment_transaction_vente_idx",
        "third_party_sale_line_vente_idx",
        "differe_payment_item_vente_idx",
        "vente_prescripteur_sales_idx",
        "retour_depot_vente_idx",
        "sales_vente_annulee_idx",
        "sales_customer_idx",
        "sales_en_cours_idx",
        "sales_differe_client_idx",
        "sales_vente_depot_idx",
        "payment_transaction_caisse_idx",
        "sales_caisse_idx",
        "payment_transaction_commande_idx",
        "payment_transaction_facture_idx",
    };

    public static final String[] INDEX_SUPPRIMES = {
        "create index vente_dtype_index on sales (dtype)",
        "create index vente_statut_index on sales (statut)",
        "create index vente_ca_index on sales (ca)",
        "create index vente_imported_index on sales (imported)",
        "create index vente_to_ignore_index on sales (to_ignore)",
        "create index vente_payment_status_index on sales (payment_status)",
        "create index pt_categorie_ca_id_index on payment_transaction (categorie_ca)",
        "create index pt_type_transaction_index on payment_transaction (type_transaction)",
    };

    record Mesure(double ms, long blocs, TreeSet<String> acces) {}

    @Test
    @Timeout(900)
    void mesurer() throws Exception {
        DataSource ds = IntegrationPostgresDatabase.bean(DataSource.class);
        try (Connection c = ds.getConnection()) {
            c.setAutoCommit(false);
            try (Statement st = c.createStatement()) {
                long t0 = System.nanoTime();
                Map<String, Long> volume = generer(st);
                long secondes = (System.nanoTime() - t0) / 1_000_000_000L;

                long venteDuJour = scalaire(
                        st,
                        "select max(id) from sales where statut = 'CLOSED'"
                                + " and sale_date = current_date and dtype = 'ThirdPartySales'");
                long venteDiffere = scalaire(st, "select max(id) from sales where differe");
                long clientDiffere = scalaire(st, "select customer_id from sales where id = " + venteDiffere);
                long client = scalaire(
                        st,
                        "select customer_id from sales where id = "
                                + scalaire(
                                        st, "select max(id) from sales where customer_id is not null and not differe"));
                long venteEnAttente = scalaire(st, "select max(id) from sales where statut = 'ACTIVE'");
                String reference = texte(st, "select left(number_transaction, 8) from sales where id = " + venteDuJour);

                Map<String, String> cas = casDeLecture(
                        venteDuJour,
                        venteDiffere,
                        client,
                        clientDiffere,
                        venteEnAttente,
                        reference,
                        scalaire(st, "select cash_register_id from sales where id = " + venteDuJour));

                st.execute("savepoint avant");
                for (String index : INDEX_AJOUTES) {
                    st.execute("drop index if exists " + index);
                }
                for (String index : INDEX_SUPPRIMES) {
                    st.execute(index);
                }
                Map<String, Mesure> avant = mesurerTout(st, cas);
                st.execute("rollback to savepoint avant");
                Map<String, Mesure> apres = mesurerTout(st, cas);
                String voir = System.getProperty("mesure.plan");
                if (voir != null) {
                    for (var e : cas.entrySet()) {
                        if (e.getKey().contains(voir) && !e.getValue().startsWith("!")) {
                            StringBuilder plan = new StringBuilder("\n===== PLAN " + e.getKey() + "\n");
                            try (ResultSet rs = st.executeQuery("explain (analyze, buffers) " + e.getValue())) {
                                while (rs.next()) {
                                    plan.append(rs.getString(1)).append('\n');
                                }
                            }
                            System.out.println(plan);
                        }
                    }
                }

                String rapport = rapport(volume, secondes, cas, avant, apres);
                Path fichier = Path.of("target", "mesure-index-ventes.md");
                Files.createDirectories(fichier.getParent());
                Files.writeString(fichier, rapport, StandardCharsets.UTF_8);
                System.out.println("\n===== MESURE\n" + rapport);
            } finally {
                c.rollback();
            }
        }
    }

    public static Map<String, Long> generer(Statement st) throws SQLException {
        st.execute("set local session_replication_role = replica");
        st.execute("set local work_mem = '64MB'");
        String debut = "make_date(extract(year from current_date)::int - 1, 1, 1)";
        // Ventes : 40 % assurance, 1 % dépôt, 3 % différé, 0,2 % annulées ; 60 % rattachées à un client
        // (5 000 clients). Les identifiants commencent loin de ceux que la base de test a pu créer.
        st.execute("""
                insert into sales (dtype, id, sale_date, amount_to_be_paid, amount_to_be_taken_into_account, canceled,
                    ca, copy, created_at, differe, discount_amount, effective_update_date, imported, monnaie,
                    nature_vente, number_transaction, origine_vente, payment_status, payroll_amount, rest_to_pay,
                    sales_amount, statut, to_ignore, type_prescription, updated_at, caissier_id, magasin_id, seller_id,
                    user_id, customer_id, has_price_option, cash_register_id)
                select case when n %% 100 = 0 then 'VenteDepot' when n %% 10 < 4 then 'ThirdPartySales' else 'CashSale' end,
                       10000000 + n, d, 5000, 5000, false,
                       case when n %% 100 = 0 then 'CA_DEPOT' else 'CA' end,
                       false, ts, n %% 33 = 0, 0, ts, false, 0,
                       case when n %% 10 < 4 then 'ASSURANCE' else 'COMPTANT' end,
                       to_char(d, 'YYMMDD') || lpad((n %% %1$d)::text, 6, '0'),
                       'DIRECT', case when n %% 33 = 0 then 'IMPAYE' else 'PAYE' end, 0,
                       case when n %% 33 = 0 then 5000 else 0 end, 5000,
                       case when n %% 500 = 0 then 'CANCELED' else 'CLOSED' end,
                       false, 'PRESCRIPTION', ts, 1, 1, 1, 1,
                       case when n %% 10 < 6 or n %% 33 = 0 then 1 + (n * 7919) %% 5000 end,
                       case when n %% 10 < 4 then false end,
                       1 + (n / %1$d) * 3 + n %% 3
                from (select n, %2$s + (n / %1$d) as d
                      from generate_series(0, (current_date - %2$s + 1) * %1$d - 1) n) g,
                     lateral (select d + time '08:00' + (n %% %1$d) * interval '2 minutes' as ts) t
                """.formatted(VENTES_PAR_JOUR, debut));
        // Ventes en cours du jour, sans ligne : celles qu'on supprime quand on abandonne une vente en attente.
        st.execute("""
                insert into sales (dtype, id, sale_date, amount_to_be_paid, amount_to_be_taken_into_account, canceled,
                    ca, copy, created_at, differe, discount_amount, effective_update_date, imported, monnaie,
                    nature_vente, number_transaction, origine_vente, payment_status, payroll_amount, rest_to_pay,
                    sales_amount, statut, to_ignore, type_prescription, updated_at, caissier_id, magasin_id, seller_id,
                    user_id)
                select 'CashSale', 20000000 + n, current_date, 0, 0, false, 'CA', false, now(), false, 0, now(), false, 0,
                       'COMPTANT', 'EC' || n, 'DIRECT', 'IMPAYE', 0, 0, 0, 'ACTIVE', false, 'PRESCRIPTION', now(), 1, 1, 1, 1
                from generate_series(1, 40) n
                """);
        // Trois lignes par vente, produits distincts parmi 4 000.
        st.execute("""
                insert into sales_line (id, sale_date, amount_to_be_taken_into_account, created_at, effective_update_date,
                    quantity_requested, quantity_sold, to_ignore, updated_at, produit_id, sales_id, sales_sale_date,
                    regular_unit_price, sales_amount)
                select s.id * 3 + k, s.sale_date, 1000, s.created_at, s.created_at, 1, 1, false, s.created_at,
                       1 + ((s.id * 3 + k) * 104729) %% 4000, s.id, s.sale_date, 1000, 1000
                from sales s, generate_series(0, 2) k
                where s.id >= 10000000 and s.id < 20000000
                """.replace("%%", "%"));
        // Un paiement par vente, deux pour une sur cinq.
        st.execute("""
                insert into payment_transaction (dtype, id, transaction_date, categorie_ca, created_at, credit,
                    expected_amount, montant_verse, paid_amount, reel_amount, type_transaction, cash_register_id,
                    payment_mode_code, sale_id, sale_date)
                select 'SalePayment', s.id * 2 + k, s.sale_date, case when s.ca = 'CA_DEPOT' then 'CA_DEPOT' else 'CA' end,
                       s.created_at, false, 5000, 5000, 5000, 5000,
                       case when s.dtype = 'ThirdPartySales' then 'CREDIT_SALE' else 'CASH_SALE' end, s.cash_register_id,
                       case when k = 1 then 'OM' else 'CASH' end, s.id, s.sale_date
                from sales s, generate_series(0, 1) k
                where s.id >= 10000000 and s.id < 20000000 and (k = 0 or s.id %% 5 = 0)
                """.replace("%%", "%"));
        // Règlements fournisseurs : un par commande, 5 000 commandes réparties sur la période.
        st.execute("""
                insert into payment_transaction (dtype, id, transaction_date, categorie_ca, created_at, credit,
                    expected_amount, montant_verse, paid_amount, reel_amount, type_transaction, cash_register_id,
                    payment_mode_code, commande_id, commande_order_date)
                select 'PaymentFournisseur', 90000000 + n, d, 'CA', d, false, 100000, 100000, 100000, 100000,
                       'REGLMENT_FOURNISSEUR', 1 + n, 'CASH', n, d
                from (select n, current_date - (n %% 600) as d from generate_series(1, 5000) n) g
                """.replace("%%", "%"));
        // Règlements de factures tiers payant : deux par facture, 10 000 factures.
        st.execute("""
                insert into payment_transaction (dtype, id, transaction_date, categorie_ca, created_at, credit,
                    expected_amount, montant_verse, paid_amount, reel_amount, type_transaction, cash_register_id,
                    payment_mode_code, facture_tierspayant_id, facture_tierspayant_invoice_date, grouped)
                select 'InvoicePayment', 95000000 + n, d, 'CA', d, false, 100000, 100000, 100000, 100000,
                       'REGLEMENT_TIERS_PAYANT', 1 + n %% 2000, 'CASH', n %% 10000, d, false
                from (select n, current_date - (n %% 10000) %% 600 as d from generate_series(1, 20000) n) g
                """.replace("%%", "%"));
        // Dossiers tiers payant : un par vente assurance, deux pour une sur trois (3 000 comptes).
        st.execute("""
                insert into third_party_sale_line (id, sale_date, created_at, effective_update_date, montant, statut,
                    taux, updated_at, client_tiers_payant_id, sale_id, sale_sale_date, num_bon)
                select s.id * 2 + k, s.sale_date, s.created_at, s.created_at, 3000, 'ACTIF', 70, s.created_at,
                       1 + ((s.id * 2 + k) * 7919) %% 3000, s.id, s.sale_date, 'B' || s.id || k
                from sales s, generate_series(0, 1) k
                where s.dtype = 'ThirdPartySales' and s.id >= 10000000 and (k = 0 or s.id %% 3 = 0)
                """.replace("%%", "%"));
        // Un règlement partiel par vente différée.
        st.execute("""
                insert into differe_payment_item (id, expected_amount, paid_amount, differe_payment_id,
                    differe_payment_transaction_date, sale_id, sale_sale_date)
                select 10000000 + row_number() over (order by s.id), 5000, 1000, s.id, s.sale_date, s.id, s.sale_date
                from sales s where s.differe and s.id >= 10000000
                """);
        for (String t : new String[] {
            "sales", "sales_line", "payment_transaction", "third_party_sale_line", "differe_payment_item"
        }) {
            st.execute("analyze " + t);
        }
        Map<String, Long> volume = new LinkedHashMap<>();
        for (String t : new String[] {
            "sales", "sales_line", "payment_transaction", "third_party_sale_line", "differe_payment_item"
        }) {
            volume.put(t, scalaire(st, "select count(*) from " + t));
        }
        return volume;
    }

    private static Map<String, String> casDeLecture(
            long vente,
            long venteDiffere,
            long client,
            long clientDiffere,
            long enAttente,
            String reference,
            long caisse) {
        Map<String, String> cas = new LinkedHashMap<>();
        cas.put(
                "Lignes d'une vente (ticket, clôture, reprise)",
                "select * from sales_line where sales_id = %d and sales_sale_date = current_date".formatted(vente));
        cas.put(
                "Paiements d'une vente",
                "select * from payment_transaction where sale_id = %d and sale_date = current_date".formatted(vente));
        cas.put(
                "Dossiers tiers payant d'une vente",
                "select * from third_party_sale_line where sale_id = %d and sale_sale_date = current_date"
                        .formatted(vente));
        cas.put(
                "Règlements d'une vente différée",
                "select * from differe_payment_item where sale_id = %d and sale_sale_date = (select sale_date from sales where id = %d)"
                        .formatted(venteDiffere, venteDiffere));
        cas.put("Ventes terminées du jour, 1re page, avec nombre de lignes", """
                select s.id, s.number_transaction, (select count(*) from sales_line sl
                    where sl.sales_id = s.id and sl.sales_sale_date = s.sale_date)
                from sales s where s.sale_date between current_date and current_date
                  and s.statut in ('CLOSED', 'CANCELED') and s.ca in ('CA', 'CALLEBASE', 'TO_IGNORE')
                order by s.updated_at desc limit 20""");
        cas.put("Ventes terminées du mois, 1re page, avec nombre de lignes", """
                select s.id, s.number_transaction, (select count(*) from sales_line sl
                    where sl.sales_id = s.id and sl.sales_sale_date = s.sale_date)
                from sales s where s.sale_date between date_trunc('month', current_date)::date and current_date
                  and s.statut in ('CLOSED', 'CANCELED') and s.ca in ('CA', 'CALLEBASE', 'TO_IGNORE')
                order by s.updated_at desc limit 20""");
        cas.put(
                "Recherche par référence sur le mois (LIKE préfixe)",
                "select id from sales where sale_date between date_trunc('month', current_date)::date and current_date"
                        + " and number_transaction like '%s%%'".formatted(reference));
        cas.put(
                "Achats d'un client, 1re page",
                "select * from sales where customer_id = %d and statut = 'CLOSED' order by updated_at desc limit 20"
                        .formatted(client));
        cas.put(
                "Achats d'un client, total",
                "select count(*) from sales where customer_id = %d and statut = 'CLOSED'".formatted(client));
        cas.put(
                "Solde différé d'un client",
                "select sum(rest_to_pay) from sales where differe and statut = 'CLOSED' and not canceled"
                        + " and customer_id = %d".formatted(clientDiffere));
        cas.put(
                "Clients ayant des différés",
                "select customer_id from sales where differe and statut = 'CLOSED' and not canceled"
                        + " group by customer_id");
        cas.put(
                "Ventes en attente du jour (comptoir)",
                "select count(*) from sales where statut = 'ACTIVE' and sale_date = current_date"
                        + " and dtype <> 'VenteDepot'");
        cas.put(
                "Préventes des 30 derniers jours",
                "select * from sales where statut in ('ACTIVE', 'PENDING')"
                        + " and sale_date between current_date - 30 and current_date");
        cas.put(
                "Ventes dépôt du mois",
                "select * from sales where ca = 'CA_DEPOT' and statut in ('CLOSED', 'CANCELED')"
                        + " and sale_date between date_trunc('month', current_date)::date and current_date");
        cas.put(
                "Ventes dépôt, sans période",
                "select * from sales where ca = 'CA_DEPOT' and statut in ('CLOSED', 'CANCELED')"
                        + " order by updated_at desc limit 20");
        cas.put(
                "Abandon d'une vente en attente (DELETE + contrôles de clés étrangères)",
                "!delete from sales where id = %d and sale_date = current_date".formatted(enAttente));
        cas.put("Écriture : 1 000 ventes avec 3 lignes (insertion)", """
                !with v as (
                  insert into sales (dtype, id, sale_date, amount_to_be_paid, amount_to_be_taken_into_account, canceled,
                    ca, copy, created_at, differe, discount_amount, effective_update_date, imported, monnaie,
                    nature_vente, number_transaction, origine_vente, payment_status, payroll_amount, rest_to_pay,
                    sales_amount, statut, to_ignore, type_prescription, updated_at, caissier_id, magasin_id, seller_id,
                    user_id, customer_id)
                  select 'CashSale', 30000000 + n, current_date, 5000, 5000, false, 'CA', false, now(), false, 0, now(),
                    false, 0, 'COMPTANT', 'W' || n, 'DIRECT', 'PAYE', 0, 0, 5000, 'CLOSED', false, 'PRESCRIPTION', now(),
                    1, 1, 1, 1, 1 + n %% 5000
                  from generate_series(1, 1000) n returning id)
                insert into sales_line (id, sale_date, amount_to_be_taken_into_account, created_at, effective_update_date,
                    quantity_requested, quantity_sold, to_ignore, updated_at, produit_id, sales_id, sales_sale_date,
                    regular_unit_price, sales_amount)
                select v.id * 3 + k, current_date, 1000, now(), now(), 1, 1, false, now(), 1 + k, v.id, current_date,
                    1000, 1000
                from v, generate_series(0, 2) k""".replace("%%", "%"));
        cas.put("Clôture de caisse : encaissements espèces", """
                select coalesce(sum(pt.paid_amount), 0) from payment_transaction pt
                join payment_mode pm on pt.payment_mode_code = pm.code
                where pt.cash_register_id = %1$d and pm.payment_group = 'CASH'
                  and pt.type_transaction in ('CASH_SALE', 'CREDIT_SALE', 'REGLEMENT_DIFFERE', 'ENTREE_CAISSE')
                  and pt.dtype not in ('PaymentFournisseur', 'AccountTransaction')""".formatted(caisse));
        cas.put("Clôture de caisse : mouvements par mode", """
                select sum(p.paid_amount), sum(p.reel_amount), p.payment_mode_code, md.libelle, p.type_transaction
                from payment_transaction p join payment_mode md on p.payment_mode_code = md.code
                where p.dtype not in ('SalePayment') and p.cash_register_id = %1$d and p.categorie_ca in ('CA', 'CA_DEPOT')
                group by p.payment_mode_code, md.libelle, p.type_transaction""".formatted(caisse));
        cas.put("Clôture de caisse : ventes par mode (requête d'origine)", """
                select sum(p.paid_amount), sum(p.reel_amount), p.payment_mode_code, md.libelle, p.type_transaction
                from sales s join payment_transaction p on s.id = p.sale_id
                join payment_mode md on p.payment_mode_code = md.code
                where s.ca in ('CA', 'CA_DEPOT') and s.cash_register_id = %1$d and s.statut in ('CLOSED', 'CANCELED')
                group by p.payment_mode_code, md.libelle, p.type_transaction""".formatted(caisse));
        cas.put("Clôture de caisse : ventes par mode (requête réécrite, depuis les paiements)", """
                select sum(p.paid_amount), sum(p.reel_amount), p.payment_mode_code, md.libelle, p.type_transaction
                from payment_transaction p
                join sales s on s.id = p.sale_id and s.sale_date = p.sale_date
                join payment_mode md on p.payment_mode_code = md.code
                where p.cash_register_id = %1$d and p.sale_id is not null
                  and s.ca in ('CA', 'CA_DEPOT') and s.cash_register_id = %1$d and s.statut in ('CLOSED', 'CANCELED')
                group by p.payment_mode_code, md.libelle, p.type_transaction""".formatted(caisse));
        cas.put(
                "Règlements d'une facture tiers payant",
                "select * from payment_transaction where facture_tierspayant_id = 4242"
                        + " and facture_tierspayant_invoice_date = current_date - 42");
        cas.put(
                "Règlements fournisseurs de commandes (BFR)",
                "select sum(pt.paid_amount) from payment_transaction pt where pt.dtype = 'PaymentFournisseur'"
                        + " and pt.commande_id in (select n from generate_series(1, 50) n)");
        cas.put(
                "Écriture : clôture des ventes du jour (UPDATE statut, payment_status)",
                "!update sales set statut = 'CLOSED', payment_status = 'PAYE', rest_to_pay = 0, updated_at = now()"
                        + " where sale_date = current_date");
        return cas;
    }

    private static Map<String, Mesure> mesurerTout(Statement st, Map<String, String> cas) throws Exception {
        Map<String, Mesure> mesures = new LinkedHashMap<>();
        for (var e : cas.entrySet()) {
            boolean ecriture = e.getValue().startsWith("!");
            String sql = ecriture ? e.getValue().substring(1) : e.getValue();
            if (ecriture && sql.startsWith("delete")) {
                // Les contrôles de clés étrangères sont l'objet de la mesure : on les réactive.
                st.execute("set local session_replication_role = origin");
            }
            List<Double> temps = new ArrayList<>();
            long blocs = 0;
            TreeSet<String> acces = new TreeSet<>();
            for (int i = 0; i <= REPETITIONS; i++) {
                st.execute("savepoint mesure");
                JsonNode racine;
                try (ResultSet rs = st.executeQuery("explain (analyze, buffers, timing off, format json) " + sql)) {
                    rs.next();
                    racine = JSON.readTree(rs.getString(1)).get(0);
                }
                st.execute("rollback to savepoint mesure");
                if (i == 0) {
                    continue; // tour de chauffe
                }
                // Execution Time comprend les déclencheurs, donc les contrôles de clés étrangères.
                temps.add(racine.path("Execution Time").asDouble());
                blocs = racine.path("Plan").path("Shared Hit Blocks").asLong()
                        + racine.path("Plan").path("Shared Read Blocks").asLong();
                if (i == 1) {
                    relever(racine.path("Plan"), acces);
                }
            }
            if (ecriture && sql.startsWith("delete")) {
                st.execute("set local session_replication_role = replica");
            }
            double[] tri =
                    temps.stream().mapToDouble(Double::doubleValue).sorted().toArray();
            mesures.put(e.getKey(), new Mesure(tri[tri.length / 2], blocs, acces));
        }
        return mesures;
    }

    /** Mode d'accès de chaque table des ventes, partitions regroupées par table mère. */
    private static void relever(JsonNode noeud, TreeSet<String> acces) {
        String relation = noeud.path("Relation Name").asText("");
        String type = noeud.path("Node Type").asText("");
        if (!relation.isEmpty() && type.contains("Scan")) {
            String table = relation.replaceAll("_\\d{4}$", "");
            String index = noeud.path("Index Name").asText("").replaceAll("^" + relation + "_", table + "_*_");
            acces.add(table + " : " + type.replace("Bitmap Heap Scan", "Bitmap")
                    + (index.isEmpty() ? "" : " (" + index + ")"));
        }
        for (JsonNode enfant : noeud.path("Plans")) {
            relever(enfant, acces);
        }
    }

    private static String rapport(
            Map<String, Long> volume,
            long secondes,
            Map<String, String> cas,
            Map<String, Mesure> avant,
            Map<String, Mesure> apres) {
        StringBuilder sb = new StringBuilder("# Index du module de ventes — mesure sur volume\n\n");
        sb.append("Volume généré en ").append(secondes).append(" s : ");
        volume.forEach((t, n) -> sb.append('`').append(t).append("` ").append(n).append(" · "));
        sb.setLength(sb.length() - 3);
        sb.append("\n\nMédiane de ").append(REPETITIONS).append(" exécutions (EXPLAIN ANALYZE, cache chaud).\n\n");
        sb.append("| Recherche | Avant (ms) | Après (ms) | Blocs avant | Blocs après | Accès avant | Accès après |\n");
        sb.append("|---|---:|---:|---:|---:|---|---|\n");
        for (String nom : cas.keySet()) {
            Mesure a = avant.get(nom);
            Mesure b = apres.get(nom);
            sb.append("| ")
                    .append(nom)
                    .append(" | ")
                    .append("%.2f".formatted(a.ms()))
                    .append(" | ")
                    .append("%.2f".formatted(b.ms()))
                    .append(" | ")
                    .append(a.blocs())
                    .append(" | ")
                    .append(b.blocs())
                    .append(" | ")
                    .append(String.join("<br>", a.acces()))
                    .append(" | ")
                    .append(String.join("<br>", b.acces()))
                    .append(" |\n");
        }
        return sb.toString();
    }

    private static long scalaire(Statement st, String sql) throws SQLException {
        try (ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    private static String texte(Statement st, String sql) throws SQLException {
        try (ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getString(1);
        }
    }
}
