package com.kobe.warehouse.service.financiel_transaction.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.CashSale;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SalesLine;
import com.kobe.warehouse.repository.MobileSalesRepository.DailySalesSummaryProjection;
import com.kobe.warehouse.repository.MobileSalesRepository.SalesSummaryProjection;
import com.kobe.warehouse.repository.MobileSalesRepository.TopProductProjection;
import com.kobe.warehouse.repository.MobileSalesRepository.UserSalesSummaryProjection;
import com.kobe.warehouse.repository.impl.MobileSalesRepositoryImpl;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Les synthèses de l'application mobile, lues sur PostgreSQL.
 *
 * <p>Elles joignaient les lignes à la vente : chaque montant de la vente était compté autant de fois
 * qu'elle avait de lignes, et la marge retirait un coût unitaire au lieu du coût de la ligne. La
 * jointure portait en outre sur la date de la ligne et non sur la clé de la vente, ce qui perdait
 * les lignes d'une pré-vente datées du lendemain.
 *
 * <p>Jeu d'essai, prix de vente 1 000 et coût 600 :
 *
 * <ul>
 *   <li>vente A : 10 unités dont 3 UG (coût 7 × 600 = 4 200), plus 2 unités (coût 1 200) ; 12 000 ;
 *   <li>vente B : 1 unité (coût 600), dont la ligne est datée du lendemain ; 1 000.
 * </ul>
 *
 * Soit 13 000 de CA, 6 000 de coût, 7 000 de marge.
 */
@DisplayName("Synthèses mobiles — montants comptés une fois, marge sur le coût réel")
class MobileSalesRepositoryIntegrationTest extends AbstractFinancialTransactionIntegrationTest {

    private static final AtomicInteger JOURS = new AtomicInteger();

    private MobileSalesRepositoryImpl repository;
    private LocalDate jour;
    private Produit doliprane;
    private Produit creme;

    @BeforeEach
    void vendre() {
        repository = IntegrationPostgresDatabase.context()
                .getAutowireCapableBeanFactory()
                .createBean(MobileSalesRepositoryImpl.class);
        // L'an prochain, sur un jour propre à l'essai : les synthèses agrègent la journée entière.
        jour = LocalDate.of(LocalDate.now().getYear() + 1, 11, 1).plusDays(JOURS.incrementAndGet());
        doliprane = produit(unique("MOB DOLI"), 1_000, 18);
        creme = produit(unique("MOB CREME"), 1_000, 18);

        CashSale a = venteFermee(jour, 12_000, 0);
        SalesLine avecUg = ligneDeVente(a, doliprane, 10, 0);
        avecUg.setQuantityUg(3);
        ligneDeVente(a, creme, 2, 0);

        CashSale b = venteFermee(jour, 1_000, 0);
        SalesLine lendemain = ligneDeVente(b, creme, 1, 0);
        // La date fait partie de l'identifiant de la ligne : Hibernate refuse de la changer.
        em.createNativeQuery("update sales_line set sale_date = :lendemain where id = :id and sale_date = :jour")
                .setParameter("lendemain", jour.plusDays(1))
                .setParameter("id", lendemain.getId().getId())
                .setParameter("jour", jour)
                .executeUpdate();
        em.clear();
    }

    @Test
    @DisplayName("la synthèse du jour compte chaque vente une fois et sa marge sur les unités payées")
    void syntheseDuJour() {
        DailySalesSummaryProjection s = repository.getDailySalesSummary(jour);

        assertThat(s.caTotal()).isEqualTo(13_000);
        assertThat(s.transactionsCount()).isEqualTo(2);
        assertThat(s.averageBasket()).isEqualTo(6_500);
        assertThat(s.amountCollected()).isEqualTo(13_000);
        assertThat(s.marginAmount()).isEqualTo(7_000);
        assertThat(s.marginPercent()).isEqualTo(53.85);
    }

    @Test
    @DisplayName("la synthèse d'une période donne les mêmes montants")
    void syntheseDeLaPeriode() {
        SalesSummaryProjection s = repository.getSalesSummary(jour, jour);

        assertThat(s.caTotal()).isEqualTo(13_000);
        assertThat(s.transactionsCount()).isEqualTo(2);
        assertThat(s.marginAmount()).isEqualTo(7_000);
    }

    @Test
    @DisplayName("la synthèse du vendeur donne les mêmes montants")
    void syntheseDuVendeur() {
        UserSalesSummaryProjection s =
                repository.getUserSalesSummary(utilisateur.getId().intValue(), jour);

        assertThat(s.totalCA()).isEqualTo(13_000);
        assertThat(s.salesCount()).isEqualTo(2);
        assertThat(s.marginAmount()).isEqualTo(7_000);
    }

    @Test
    @DisplayName("le top produits retient la ligne d'une vente datée du lendemain")
    void topProduits() {
        List<TopProductProjection> top = repository.getTopProducts(jour, 10);

        assertThat(top)
                .filteredOn(p -> p.productId() == creme.getId())
                .singleElement()
                .satisfies(p -> assertThat(p.quantitySold()).isEqualTo(3));
        assertThat(top)
                .filteredOn(p -> p.productId() == doliprane.getId())
                .singleElement()
                .satisfies(p -> assertThat(p.quantitySold()).isEqualTo(10));
    }
}
