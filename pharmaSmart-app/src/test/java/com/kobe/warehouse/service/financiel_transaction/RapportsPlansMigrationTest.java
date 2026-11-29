package com.kobe.warehouse.service.financiel_transaction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Garde-fous des migrations V2.1.80 à V2.1.82, qui ont rendu le tableau pharmacien et les rapports de vente
 * utilisables sur volume, sans changer un seul chiffre.
 *
 * <p>V2.1.80 réécrit {@code ca_pondere_ligne} pour que PostgreSQL l'intègre à la requête appelante : le test vérifie
 * que la nouvelle formule rend exactement l'ancienne, y compris dans la branche du mode DECLARE qui applique un
 * ratio différent de 1, branche qu'aucun autre test n'atteint. V2.1.81 et V2.1.82 posent
 * {@code plan_cache_mode = force_custom_plan} sur onze fonctions : un {@code CREATE OR REPLACE FUNCTION} ultérieur
 * l'effacerait sans bruit, d'où la vérification de sa présence.
 */
@Testcontainers(disabledWithoutDocker = true)
@DisplayName("Fonctions de rapport — formule de ca_pondere_ligne et plans par appel")
class RapportsPlansMigrationTest {

    private static final String SCHEMA = "pharma_smart";

    /** Les fonctions dont le plan doit être recalculé à chaque appel (V2.1.81, V2.1.82). */
    private static final List<String> PLAN_PAR_APPEL = List.of(
            "tableau_pharmacien_report",
            "tableau_pharmacien_month_report",
            "rapport_activite_vente_report",
            "sales_summary_by_type_json",
            "sales_balance",
            "sales_tva_report",
            "sales_tva_report_journalier",
            "fetch_product_quantity_sold_json",
            "get_historique_vente",
            "get_product_sales_summary_monthly",
            "get_product_sales_summary");

    @Container
    @SuppressWarnings("resource")
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:18-alpine").withDatabaseName("pharma_smart_test");

    private static Connection connection;

    @BeforeAll
    static void preparerBase() throws SQLException {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .schemas(SCHEMA)
                .defaultSchema(SCHEMA)
                .table("pharma_smart_history")
                .locations("classpath:db/migration")
                .load()
                .migrate();
        connection = DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        try (Statement st = connection.createStatement()) {
            st.execute("SET search_path TO " + SCHEMA);
        }
    }

    @AfterAll
    static void fermerConnexion() throws SQLException {
        if (connection != null) {
            connection.close();
        }
    }

    @Test
    @DisplayName("ca_pondere_ligne rend exactement l'ancienne formule, nulls et ratio du mode DECLARE compris")
    void memeResultatQueLAncienneFormule() throws SQLException {
        // La formule de V1.9.1, recopiée telle quelle.
        String sql = """
            WITH grille AS (
              SELECT m.v AS montant, q.v AS quantite, pu.v AS prix, d.v AS declarable, md.v AS mode
                FROM (VALUES (NULL::numeric), (0), (4200), (-600), (1234.5)) m(v)
               CROSS JOIN (VALUES (NULL::integer), (0), (1), (3), (-2)) q(v)
               CROSS JOIN (VALUES (NULL::integer), (0), (1000), (333)) pu(v)
               CROSS JOIN (VALUES (NULL::integer), (0), (1500), (2999)) d(v)
               CROSS JOIN (VALUES (NULL::text), ('REEL'), ('DECLARE')) md(v))
            SELECT count(*) AS cas,
                   count(*) FILTER (WHERE mode = 'DECLARE' AND declarable IS NOT NULL
                                     AND declarable <> quantite * prix AND quantite * prix <> 0
                                     AND montant <> 0) AS cas_ratio,
                   count(*) FILTER (WHERE ca_pondere_ligne(montant, quantite, prix, declarable, mode)
                                    IS DISTINCT FROM
                                    CASE
                                      WHEN mode <> 'DECLARE' OR declarable IS NULL THEN montant
                                      ELSE montant * (declarable::numeric / nullif(quantite * prix, 0))
                                    END) AS ecarts
              FROM grille
            """;
        try (Statement st = connection.createStatement();
                ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            assertEquals(5 * 5 * 4 * 4 * 3, rs.getInt("cas"));
            // 400 cas DECLARE × 3/4 déclarables non nuls × 3/5 quantités × 2/4 prix × 3/5 montants non nuls.
            assertEquals(54, rs.getInt("cas_ratio"), "la grille doit atteindre la branche du ratio");
            assertEquals(0, rs.getInt("ecarts"), "nouvelle et ancienne formule divergent");
        }
    }

    @Test
    @DisplayName("ca_pondere_ligne est intégrée à la requête, même avec cout_achat_ligne en argument")
    void integreeALaRequete() throws SQLException {
        String plan = expliquer("""
            EXPLAIN (VERBOSE, COSTS OFF)
            SELECT ca_pondere_ligne(cout_achat_ligne(q, ug, pa), q, pu, d, 'DECLARE')
              FROM (VALUES (3, 1, 600, 1000, 2500)) v(q, ug, pa, pu, d)
            """);
        // Non intégrée, la fonction apparaît par son nom dans la liste de sortie : c'est elle qui, appelée
        // ligne à ligne, faisait 25 845 instructions pour un mois de tableau pharmacien.
        assertFalse(plan.contains("ca_pondere_ligne"), plan);
    }

    @Test
    @DisplayName("Les onze fonctions de rapport gardent un plan recalculé à chaque appel")
    void planRecalculeAChaqueAppel() throws SQLException {
        String sql = """
            SELECT p.proname
              FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = '%s'
               AND p.proname = ANY (?)
               AND p.proconfig @> ARRAY['plan_cache_mode=force_custom_plan']
            """.formatted(SCHEMA);
        List<String> trouvees = new ArrayList<>();
        try (var ps = connection.prepareStatement(sql)) {
            ps.setArray(1, connection.createArrayOf("text", PLAN_PAR_APPEL.toArray()));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    trouvees.add(rs.getString(1));
                }
            }
        }
        List<String> manquantes = new ArrayList<>(PLAN_PAR_APPEL);
        manquantes.removeAll(trouvees);
        assertTrue(
                manquantes.isEmpty(),
                "réglage perdu (un CREATE OR REPLACE FUNCTION l'efface, il faut le reposer) : " + manquantes);
        assertEquals(PLAN_PAR_APPEL.size(), trouvees.size(), "une surcharge en double : " + trouvees);
    }

    private static String expliquer(String sql) throws SQLException {
        StringBuilder sb = new StringBuilder();
        try (Statement st = connection.createStatement();
                ResultSet rs = st.executeQuery(sql)) {
            while (rs.next()) {
                sb.append(rs.getString(1)).append('\n');
            }
        }
        return sb.toString();
    }
}
