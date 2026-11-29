package com.kobe.warehouse.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Une ligne prend la date de sa vente : les rapports joignent les lignes à leur vente sur l'égalité des dates, et une
 * vente reprise le lendemain perdait sinon les lignes ajoutées ce jour-là.
 */
@DisplayName("SalesLine — date de la ligne")
class SalesLineDateTest {

    private static CashSale venteDu(LocalDate date) {
        CashSale vente = new CashSale();
        vente.setSaleDate(date);
        return vente;
    }

    @Test
    @DisplayName("Une ligne neuve ajoutée à une vente de la veille est datée de la vente")
    void ligneNeuveDateeDeLaVente() {
        LocalDate hier = LocalDate.now().minusDays(1);
        SalesLine ligne = new SalesLine();

        ligne.setSales(venteDu(hier));

        assertEquals(hier, ligne.getSaleDate());
    }

    @Test
    @DisplayName("Le setter fluide aligne aussi la date")
    void setterFluide() {
        LocalDate hier = LocalDate.now().minusDays(1);

        assertEquals(hier, new SalesLine().sales(venteDu(hier)).getSaleDate());
    }

    @Test
    @DisplayName("Une ligne déjà enregistrée garde sa date, qui fait partie de sa clé")
    void ligneEnregistreeGardeSaDate() {
        LocalDate avantHier = LocalDate.now().minusDays(2);
        SalesLine ligne = new SalesLine();
        ligne.setSaleDate(avantHier);
        ligne.markNotNew();

        ligne.setSales(venteDu(LocalDate.now().minusDays(1)));

        assertEquals(avantHier, ligne.getSaleDate());
    }

    @Test
    @DisplayName("La copie d'une ligne, rattachée à la copie de la vente, prend la date de la copie")
    void copieDateeDeLaCopie() {
        SalesLine originale = new SalesLine();
        originale.setSaleDate(LocalDate.now().minusDays(3));
        originale.markNotNew();

        SalesLine copie = (SalesLine) originale.clone();
        copie.setSales(venteDu(LocalDate.now()));

        assertEquals(LocalDate.now(), copie.getSaleDate());
    }
}
