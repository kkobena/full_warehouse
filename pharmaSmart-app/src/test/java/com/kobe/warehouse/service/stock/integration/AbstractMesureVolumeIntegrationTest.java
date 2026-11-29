package com.kobe.warehouse.service.stock.integration;

import com.kobe.warehouse.domain.Commande;
import com.kobe.warehouse.domain.FournisseurProduit;
import com.kobe.warehouse.domain.OrderLine;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.Rayon;
import com.kobe.warehouse.domain.StockProduit;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.hibernate.Session;

/**
 * Le volume des mesures sur base réaliste, généré dans la transaction du test (annulée à la fin), clés étrangères
 * désactivées : 15 000 produits (2 stocks, 1 rayon, 1,5 fournisseur chacun), 10 000 commandes de 30 lignes sur deux
 * ans, 20 suggestions de 150 lignes, et les ventes de {@code MesureIndexVentesIntegrationTest} (627 000 lignes)
 * reportées sur ces produits.
 */
abstract class AbstractMesureVolumeIntegrationTest extends AbstractStockIntegrationTest {

    protected static final int PRODUITS = 15_000;

    /**
     * Le volume, cloné d'exemplaires créés par les fabriques du test : les colonnes que le SQL ne renseigne pas
     * gardent les valeurs d'une entité valide (des champs nullables en base sont des primitifs côté Java).
     */
    protected void genererLeVolume() {
        Produit modele = produit(unique("MODELE"));
        FournisseurProduit fpModele = fournisseurProduit(modele);
        StockProduit stockModele = stock(modele, rayon, 10);
        Rayon rayonModele = new Rayon();
        rayonModele.setCode("RMODELE");
        rayonModele.setLibelle(unique("RAYON MODELE"));
        rayonModele.setStorage(rayon);
        em.persist(rayonModele);
        Commande commandeModele = commande(fpModele.getFournisseur(), OrderStatut.CLOSED);
        OrderLine ligneModele = ligneDeCommande(commandeModele, fpModele, 5, 5);
        em.flush();

        executer(st -> {
            st.execute("set local session_replication_role = replica");
            st.execute("set local work_mem = '64MB'");
            String produits = "generate_series(0, " + (PRODUITS - 1) + ") n";
            // Libellés : trois lettres puis un numéro ; « AB » retient une vingtaine de produits, « ABC » un ou deux.
            cloner(
                    st,
                    "produit",
                    modele.getId(),
                    Map.of(
                            "id", "1000000 + n",
                            "libelle",
                                    "chr(65 + n % 26) || chr(65 + (n / 26) % 26) || chr(65 + (n / 676) % 26) || ' PRODUIT ' || n",
                            "status", "case when n % 20 = 0 then 'DISABLE' else 'ENABLE' end",
                            "famille_id", "1 + n % 5",
                            "tva_id", "1 + n % 3",
                            "code_ean_labo", "'34009' || lpad(n::text, 8, '0')",
                            "fournisseur_produit_principal_id", "1000000 + n",
                            "type_produit", "'PACKAGE'"),
                    produits,
                    null);
            cloner(
                    st,
                    "stock_produit",
                    stockModele.getId(),
                    Map.of(
                            "id", "1000000 + n * 2 + k",
                            "produit_id", "1000000 + n",
                            "storage_id",
                                    "case when k = 0 then " + rayon.getId() + " else " + reserve.getId() + " end"),
                    produits + ", generate_series(0, 1) k",
                    null);
            cloner(
                    st,
                    "rayon",
                    rayonModele.getId(),
                    Map.of("id", "1000000 + n", "code", "'R' || n", "libelle", "'RAYON ' || n"),
                    "generate_series(0, 299) n",
                    null);
            st.execute("insert into rayon_produit (id, produit_id, rayon_id)"
                    + " select 1000000 + n, 1000000 + n, 1000000 + n % 300 from " + produits);
            cloner(
                    st,
                    "fournisseur",
                    fpModele.getFournisseur().getId(),
                    Map.of("id", "1000000 + n", "code", "'F' || n", "libelle", "'FOURNISSEUR ' || n"),
                    "generate_series(0, 19) n",
                    null);
            // Un fournisseur par produit, un second pour un produit sur deux : identifiants contigus de 0 à 22 499.
            cloner(
                    st,
                    "fournisseur_produit",
                    fpModele.getId(),
                    Map.of(
                            "id", "1000000 + case when k = 0 then n else " + PRODUITS + " + n / 2 end",
                            "code_cip", "(1000000 + n * 2 + k)::text",
                            "code_ean", "'3400900' || lpad((n * 2 + k)::text, 6, '0')",
                            "fournisseur_id", "1000000 + (n + k) % 20",
                            "produit_id", "1000000 + n"),
                    produits + ", generate_series(0, 1) k",
                    "k = 0 or n % 2 = 0");
            // 10 000 commandes sur deux ans, 30 lignes chacune ; les 200 dernières encore attendues ou reçues.
            cloner(
                    st,
                    "commande",
                    commandeModele.getId().getId(),
                    Map.of(
                            "id", "1000000 + g.n",
                            "order_date", "g.d",
                            "order_status",
                                    "case when g.n >= 9900 then 'REQUESTED' when g.n >= 9800 then 'RECEIVED' else 'CLOSED' end",
                            "order_reference", "'CMD' || g.n",
                            "receipt_reference", "'BL' || g.n",
                            // reçu de zéro à six jours après la commande ; un bon encore attendu n'a pas de réception
                            "receipt_date", "case when g.n >= 9900 then null else g.d + (g.n % 7) end",
                            "fournisseur_id", "1000000 + g.n % 20"),
                    "(select n, current_date - ((9999 - n) * 600 / 10000) as d from generate_series(0, 9999) n) g",
                    null);
            cloner(
                    st,
                    "order_line",
                    ligneModele.getId().getId(),
                    Map.of(
                            "id", "1000000 + (c.id - 1000000) * 30 + k",
                            "order_date", "c.order_date",
                            "commande_id", "c.id",
                            "commande_order_date", "c.order_date",
                            "fournisseur_produit_id", "1000000 + ((c.id::bigint * 30 + k) * 7919) % 22500"),
                    "commande c, generate_series(0, 29) k",
                    "c.id >= 1000000");
            st.execute(
                    "insert into suggestion (id, created_at, updated_at, fournisseur_id, magasin_id, statut, type_suggession)"
                            + " select 1000000 + n, now(), now(), 1000000 + n, 1, 'OPEN', 'AUTO' from generate_series(0, 19) n");
            st.execute("insert into suggestion_line (id, created_at, updated_at, fournisseur_produit_id, suggestion_id)"
                    + " select 1000000 + s * 150 + k, now(), now(), 1000000 + ((s * 150 + k) * 104729) % 22500, 1000000 + s"
                    + " from generate_series(0, 19) s, generate_series(0, 149) k");
            for (String t : new String[] {
                "produit",
                "stock_produit",
                "rayon",
                "rayon_produit",
                "fournisseur",
                "fournisseur_produit",
                "commande",
                "order_line",
                "suggestion",
                "suggestion_line"
            }) {
                st.execute("analyze " + t);
            }
            // Deux ans de ventes du module de ventes (209 000 ventes, 627 000 lignes), reportées sur les produits du
            // catalogue : c'est ce volume que la couverture de stock agrège.
            com.kobe.warehouse.repository.partition.MesureIndexVentesIntegrationTest.generer(st);
            st.execute("update sales_line set produit_id = 1000000 + (produit_id * 3) % " + PRODUITS
                    + " where sales_id >= 10000000");
            st.execute("analyze sales");
            st.execute("analyze sales_line");
            st.execute("set local session_replication_role = origin");
        });
    }

    /** Insère dans {@code table} une copie de la ligne {@code id} par ligne de {@code source}, colonnes surchargées. */
    private static void cloner(
            Statement st, String table, Integer id, Map<String, String> surcharges, String source, String filtre)
            throws Exception {
        List<String> colonnes = new ArrayList<>();
        try (var rs = st.executeQuery("select column_name from information_schema.columns where table_schema ="
                + " current_schema() and table_name = '" + table + "' and is_generated = 'NEVER'"
                + " order by ordinal_position")) {
            while (rs.next()) {
                colonnes.add(rs.getString(1));
            }
        }
        String valeurs = colonnes.stream()
                .map(c -> surcharges.getOrDefault(c, "modele." + c))
                .collect(java.util.stream.Collectors.joining(", "));
        st.execute("insert into " + table + " (" + String.join(", ", colonnes) + ") select " + valeurs + " from "
                + table + " modele, " + source + " where modele.id = " + id
                + (filtre == null ? "" : " and (" + filtre + ")"));
    }

    @FunctionalInterface
    interface Appel {
        void run() throws Exception;
    }

    @FunctionalInterface
    interface Travail {
        void sur(Statement st) throws Exception;
    }

    static void executer(Travail travail) {
        em.unwrap(Session.class).doWork(connexion -> {
            try (Statement st = connexion.createStatement()) {
                travail.sur(st);
            } catch (java.sql.SQLException e) {
                throw e;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
    }
}
