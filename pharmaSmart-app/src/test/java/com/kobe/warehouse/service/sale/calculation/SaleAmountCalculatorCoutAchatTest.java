package com.kobe.warehouse.service.sale.calculation;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.CashSale;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.Sales;
import com.kobe.warehouse.domain.SalesLine;
import java.util.LinkedHashSet;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/**
 * Le coût d'achat d'une ligne ne compte que ses unités payées : une UG n'a rien coûté
 * (docs/PLAN-COUT-ACHAT-UG.md). Compter le coût sur toute la quantité sous-estimait toute marge de
 * {@code quantity_ug × cost_amount}.
 */
@DisplayName("Coût d'achat d'une ligne — les UG n'ont rien coûté")
class SaleAmountCalculatorCoutAchatTest {

    private SaleAmountCalculator calculateur;

    @BeforeEach
    void setUp() {
        calculateur = new SaleAmountCalculator(null);
    }

    @Nested
    @DisplayName("Une ligne")
    class UneLigne {

        @Test
        @DisplayName("10 unités dont 3 UG à 600 coûtent 4 200, et non 6 000")
        void sansLesUg() {
            assertThat(SaleAmountCalculator.calculerCoutAchat(10, 3, 600)).isEqualTo(4_200);
        }

        @Test
        @DisplayName("une ligne sans UG garde son coût")
        void sansUg() {
            assertThat(SaleAmountCalculator.calculerCoutAchat(10, 0, 600)).isEqualTo(6_000);
        }

        @Test
        @DisplayName("la contre-passation d'une annulation, en négatif, coûte l'opposé")
        void contrePassation() {
            assertThat(SaleAmountCalculator.calculerCoutAchat(-10, -3, 600)).isEqualTo(-4_200);
        }

        @Test
        @DisplayName("des UG plus nombreuses que la quantité ne rendent pas le coût négatif")
        void borneAZero() {
            assertThat(SaleAmountCalculator.calculerCoutAchat(2, 3, 600)).isZero();
        }

        @Test
        @DisplayName("une valeur absente compte pour zéro")
        void valeursAbsentes() {
            assertThat(SaleAmountCalculator.calculerCoutAchat(10, null, 600)).isEqualTo(6_000);
            assertThat(SaleAmountCalculator.calculerCoutAchat(10, 3, null)).isZero();
            assertThat(SaleAmountCalculator.calculerCoutAchat(null, null, 600)).isZero();
        }
    }

    @Nested
    @DisplayName("La vente")
    class LaVente {

        @Test
        @DisplayName("le coût de la vente est la somme des unités payées de ses lignes")
        void coutDeLaVente() {
            Sales vente = vendre(ligne(10, 3, 600), ligne(2, 0, 1_000));

            calculateur.computeSaleEagerAmount(vente);

            assertThat(vente.getCostAmount()).isEqualTo(4_200 + 2_000);
        }

        @Test
        @DisplayName("le retrait d'une ligne porteuse d'UG ne retire que son coût réel")
        void retraitDUneLigne() {
            SalesLine avecUg = ligne(10, 3, 600);
            Sales vente = vendre(avecUg, ligne(2, 0, 1_000));
            calculateur.computeSaleEagerAmount(vente);

            calculateur.computeSaleLazyAmountOnRemovingItem(vente, avecUg);

            assertThat(vente.getCostAmount()).isEqualTo(2_000);
        }
    }

    private static Sales vendre(SalesLine... lignes) {
        Sales vente = new CashSale();
        LinkedHashSet<SalesLine> set = new LinkedHashSet<>();
        long id = 1;
        for (SalesLine ligne : List.of(lignes)) {
            ligne.setId(id++);
            set.add(ligne);
        }
        vente.setSalesLines(set);
        return vente;
    }

    private static SalesLine ligne(int quantite, int ug, int prixAchat) {
        SalesLine ligne = new SalesLine();
        ligne.setProduit(new Produit());
        ligne.setQuantityRequested(quantite);
        ligne.setQuantitySold(quantite);
        ligne.setQuantityUg(ug);
        ligne.setRegularUnitPrice(1_000);
        ligne.setNetUnitPrice(1_000);
        ligne.setCostAmount(prixAchat);
        ligne.setTaxValue(0);
        ligne.setDiscountAmount(0);
        return ligne;
    }
}
