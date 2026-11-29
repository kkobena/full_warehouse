package com.kobe.warehouse.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Une part tiers-payant prend la date de sa vente : les rapports la joignent à sa vente sur l'égalité des dates, et une
 * vente reprise le lendemain la perdait sinon.
 */
@DisplayName("ThirdPartySaleLine — date de la ligne")
class ThirdPartySaleLineDateTest {

    private static ThirdPartySales venteDu(LocalDate date) {
        ThirdPartySales vente = new ThirdPartySales();
        vente.setSaleDate(date);
        return vente;
    }

    @Test
    @DisplayName("Une ligne neuve rattachée à une vente de la veille est datée de la vente")
    void ligneNeuveDateeDeLaVente() {
        LocalDate hier = LocalDate.now().minusDays(1);

        ThirdPartySaleLine ligne = new ThirdPartySaleLine().setSale(venteDu(hier));

        assertEquals(hier, ligne.getSaleDate());
    }

    @Test
    @DisplayName("Une ligne déjà enregistrée garde sa date, qui fait partie de sa clé")
    void ligneEnregistreeGardeSaDate() {
        LocalDate avantHier = LocalDate.now().minusDays(2);
        ThirdPartySaleLine ligne = new ThirdPartySaleLine();
        ligne.setSaleDate(avantHier);
        ligne.markNotNew();

        ligne.setSale(venteDu(LocalDate.now().minusDays(1)));

        assertEquals(avantHier, ligne.getSaleDate());
    }

    @Test
    @DisplayName("La copie d'une ligne, rattachée à la copie de la vente, prend la date de la copie")
    void copieDateeDeLaCopie() {
        ThirdPartySaleLine originale = new ThirdPartySaleLine();
        originale.setSaleDate(LocalDate.now().minusDays(3));
        originale.markNotNew();

        ThirdPartySaleLine copie = (ThirdPartySaleLine) originale.clone();
        copie.setSale(venteDu(LocalDate.now()));

        assertEquals(LocalDate.now(), copie.getSaleDate());
    }
}
