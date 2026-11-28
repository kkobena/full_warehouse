package com.kobe.warehouse.service.financiel_transaction.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.CashSale;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SalesLine;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Le coût d'achat des UG vendues (V2.1.70, docs/PLAN-COUT-ACHAT-UG.md) : chaque état, lu sur
 * PostgreSQL, ne compte plus que les unités payées. Une vente de 10 unités dont 3 UG, au prix
 * d'achat de 600, coûte 4 200 — et non 6 000, ce que comptaient tous les états.
 *
 * <p>Les états agrègent une journée entière : chaque essai vend sur un jour qui lui est propre.
 * L'assertion porte sur les valeurs de coût rendues par l'état : 4 200 y figure, 6 000 n'y figure
 * pas.
 */
@DisplayName("Coût d'achat des UG vendues — les états, lus sur PostgreSQL")
class CoutAchatUgIntegrationTest extends AbstractFinancialTransactionIntegrationTest {

    private static final AtomicInteger JOURS = new AtomicInteger();
    private static final String PERIMETRE = "cast(:jour as date), cast(:jour as date), array['CLOSED'], array['CA']";

    private LocalDate jour;
    private Produit produit;

    @BeforeEach
    void vendreDixUnitesDontTroisUg() {
        // Dans l'année écoulée (la marge par produit ne lit qu'elle), sur un jour propre à l'essai.
        jour = LocalDate.now().minusMonths(10).withDayOfMonth(1).plusDays(JOURS.incrementAndGet());
        // Prix de vente 1 000, coût 600 (60 % du prix, cf. produit()).
        produit = produit(unique("UG COUT"), 1_000, 18);
        CashSale vente = venteFermee(jour, 10_000, 0);
        SalesLine ligne = ligneDeVente(vente, produit, 10, 0);
        ligne.setQuantityUg(3);
        em.flush();
    }

    /** Les valeurs de la clé `cle`, où qu'elles soient dans le JSON rendu par `appel`. */
    @SuppressWarnings("unchecked")
    private List<BigDecimal> lireCouts(String appel, String cle) {
        List<Object> valeurs = em.createNativeQuery("select (v #>> '{}')::numeric from jsonb_path_query((" + appel
                        + ")::jsonb, 'strict $.**." + cle + "') v")
                .setParameter("jour", jour)
                .getResultList();
        return valeurs.stream().map(v -> new BigDecimal(v.toString())).toList();
    }

    private void verifierLeCout(String appel, String cle) {
        List<BigDecimal> couts = lireCouts(appel, cle);
        assertThat(couts).as(appel).isNotEmpty();
        assertThat(couts).as(appel).anySatisfy(c -> assertThat(c).isEqualByComparingTo("4200"));
        assertThat(couts).as(appel).noneSatisfy(c -> assertThat(c).isEqualByComparingTo("6000"));
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(
            strings = {
                "sales_tva_report",
                "sales_tva_report_journalier",
                "sales_balance",
                "tableau_pharmacien_report",
                "tableau_pharmacien_month_report",
            })
    @DisplayName("les états de comptabilité donnent un montant d'achat sans les UG")
    void etatsDeComptabilite(String fonction) {
        verifierLeCout(fonction + "(" + PERIMETRE + ")", "montantAchat");
    }

    @Test
    @DisplayName("en mode « déclaré », la pondération porte sur le coût corrigé")
    void modeDeclare() {
        // Sans exclusion, la ligne est entièrement déclarable : le coût pondéré est le coût réel.
        verifierLeCout("sales_tva_report(" + PERIMETRE + ", false, 'DECLARE')", "montantAchat");
    }

    @Test
    @DisplayName("les synthèses de ventes donnent un coût sans les UG")
    void synthesesDeVentes() {
        verifierLeCout("sales_summary_json(" + PERIMETRE + ", false)", "costAmount");
        verifierLeCout("sales_summary_by_type_json(" + PERIMETRE + ")", "costAmount");
    }

    @Test
    @DisplayName("le résumé des ventes d'un produit donne un montant d'achat sans les UG")
    void resumeDuProduit() {
        verifierLeCout("get_product_sales_summary(" + PERIMETRE + ", " + produit.getId() + ")", "montantAchat");
    }

    @Test
    @DisplayName("le rapport d'activité retire les UG du coût, qu'il les retire ou non du chiffre d'affaires")
    void rapportDActivite() {
        verifierLeCout("rapport_activite_vente_report(" + PERIMETRE + ", false, false)", "montantAchat");
        verifierLeCout("rapport_activite_vente_report(" + PERIMETRE + ", true, false)", "montantAchat");
    }

    @Test
    @DisplayName("le pilotage recalculé compte le coût sans les UG")
    void pilotage() {
        em.createNativeQuery("select pilotage_recalculer_ventes(cast(:jour as date), cast(:jour as date))")
                .setParameter("jour", jour)
                .getSingleResult();
        Object cout = em.createNativeQuery(
                        "select sum(cout_ttc) from pilotage_vente_ligne_jour where jour = :jour and produit_id = :produit")
                .setParameter("jour", jour)
                .setParameter("produit", produit.getId())
                .getSingleResult();
        assertThat(new BigDecimal(cout.toString())).isEqualByComparingTo("4200");
    }

    @Test
    @DisplayName("la marge par produit, rafraîchie, compte le coût sans les UG")
    void margeParProduit() {
        em.createNativeQuery("refresh materialized view mv_marge_produit").executeUpdate();
        Object cout = em.createNativeQuery("select cout_achat_total from mv_marge_produit where produit_id = :produit")
                .setParameter("produit", produit.getId())
                .getSingleResult();
        assertThat(new BigDecimal(cout.toString())).isEqualByComparingTo("4200");
    }

    @Test
    @DisplayName("la fonction partagée borne les unités payées et garde le signe d'une contre-passation")
    void fonctionPartagee() {
        Object[] r = (Object[]) em.createNativeQuery(
                        "select cout_achat_ligne(10, 3, 600), cout_achat_ligne(-10, -3, 600), cout_achat_ligne(2, 3, 600),"
                                + " cout_achat_ligne(10, null, 600)")
                .getSingleResult();
        assertThat(List.of(r).stream().map(o -> ((Number) o).longValue())).containsExactly(4_200L, -4_200L, 0L, 6_000L);
    }
}
