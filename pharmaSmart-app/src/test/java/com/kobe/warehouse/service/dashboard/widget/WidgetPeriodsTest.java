package com.kobe.warehouse.service.dashboard.widget;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Reference;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("WidgetPeriods — période de comparaison")
class WidgetPeriodsTest {

    /** Mardi 1er décembre 2026, 10 h 05. */
    private static final LocalDateTime MARDI_10H05 = LocalDateTime.of(2026, 12, 1, 10, 5, 42);

    private static Period jour(LocalDate date) {
        return new Period(date, date);
    }

    @Test
    @DisplayName("un jour se compare au même jour de la semaine précédente, à la même heure s'il est en cours")
    void jourEnCours() {
        Reference reference = jour(MARDI_10H05.toLocalDate()).reference(MARDI_10H05);

        assertThat(reference.period()).isEqualTo(jour(LocalDate.of(2026, 11, 24)));
        assertThat(reference.heureMax()).isEqualTo(LocalTime.of(10, 5));
        assertThat(reference.libelle(false)).isEqualTo("vs mar. 24 nov. à 10 h 05");
        assertThat(reference.toVenteParam().getHeureMax()).isEqualTo(LocalTime.of(10, 5));
    }

    @Test
    @DisplayName("un jour passé se compare à la journée entière, une semaine avant")
    void jourPasse() {
        Reference reference = jour(LocalDate.of(2026, 11, 30)).reference(MARDI_10H05);

        assertThat(reference.period()).isEqualTo(jour(LocalDate.of(2026, 11, 23)));
        assertThat(reference.heureMax()).isNull();
        assertThat(reference.libelle(true)).isEqualTo("aucune vente le lun. 23 nov.");
    }

    @Test
    @DisplayName("un mois en cours se compare au mois précédent, du 1er au même quantième")
    void moisEnCours() {
        LocalDateTime le31Mars = LocalDateTime.of(2026, 3, 31, 9, 0);
        Reference reference = new Period(LocalDate.of(2026, 3, 1), LocalDate.of(2026, 3, 31)).reference(le31Mars);

        // Mars est complet le 31 : février est pris entier.
        assertThat(reference.period()).isEqualTo(new Period(LocalDate.of(2026, 2, 1), LocalDate.of(2026, 2, 28)));
        assertThat(reference.heureMax()).isEqualTo(LocalTime.of(9, 0));

        Reference le30 = new Period(LocalDate.of(2026, 3, 1), LocalDate.of(2026, 3, 30)).reference(le31Mars);
        // Février n'a pas de 30 : la référence s'arrête à son dernier jour.
        assertThat(le30.period()).isEqualTo(new Period(LocalDate.of(2026, 2, 1), LocalDate.of(2026, 2, 28)));
        assertThat(le30.heureMax()).isNull();
    }

    @Test
    @DisplayName("une année en cours se compare aux mêmes dates de l'année précédente")
    void anneeEnCours() {
        Reference reference = new Period(LocalDate.of(2026, 1, 1), MARDI_10H05.toLocalDate()).reference(MARDI_10H05);

        assertThat(reference.period()).isEqualTo(new Period(LocalDate.of(2025, 1, 1), LocalDate.of(2025, 12, 1)));
        assertThat(reference.libelle(false)).isEqualTo("vs 1 janv. – 1 déc. 2025 à 10 h 05");
    }

    @Test
    @DisplayName("la comparaison choisie remplace la règle : période précédente, ou N-1")
    void comparaisonChoisie() {
        Period jour = jour(MARDI_10H05.toLocalDate());

        assertThat(jour.reference(MARDI_10H05, WidgetPeriods.COMPARAISON_PRECEDENTE)
                        .period())
                .isEqualTo(jour(LocalDate.of(2026, 11, 30)));
        assertThat(jour.reference(MARDI_10H05, WidgetPeriods.COMPARAISON_N1).period())
                .isEqualTo(jour(LocalDate.of(2025, 12, 1)));
        assertThat(WidgetPeriods.comparaison(java.util.Map.of("comparaison", "n'importe quoi")))
                .isEqualTo(WidgetPeriods.COMPARAISON_AUTO);
    }

    @Test
    @DisplayName("un trimestre en cours se compare au trimestre précédent, à la même portion")
    void trimestreEnCours() {
        Reference reference = new Period(LocalDate.of(2026, 10, 1), MARDI_10H05.toLocalDate()).reference(MARDI_10H05);

        assertThat(reference.period()).isEqualTo(new Period(LocalDate.of(2026, 7, 1), LocalDate.of(2026, 9, 1)));

        // Novembre complet : le trimestre précédent va jusqu'à fin août.
        Reference finNovembre =
                new Period(LocalDate.of(2026, 10, 1), LocalDate.of(2026, 11, 30)).reference(MARDI_10H05);
        assertThat(finNovembre.period()).isEqualTo(new Period(LocalDate.of(2026, 7, 1), LocalDate.of(2026, 8, 31)));
    }

    @Test
    @DisplayName("une semaine en cours se compare aux mêmes jours de la semaine précédente")
    void semaineEnCours() {
        Reference reference = new Period(LocalDate.of(2026, 11, 30), MARDI_10H05.toLocalDate()).reference(MARDI_10H05);

        // Lundi et mardi, pas le samedi et le dimanche qui les précèdent.
        assertThat(reference.period()).isEqualTo(new Period(LocalDate.of(2026, 11, 23), LocalDate.of(2026, 11, 24)));
        assertThat(reference.heureMax()).isEqualTo(LocalTime.of(10, 5));
    }

    @Test
    @DisplayName("une plage quelconque se compare à la même durée, juste avant")
    void plageGlissante() {
        Period septJours = new Period(LocalDate.of(2026, 11, 25), MARDI_10H05.toLocalDate());

        assertThat(septJours.reference(MARDI_10H05).period())
                .isEqualTo(new Period(LocalDate.of(2026, 11, 18), LocalDate.of(2026, 11, 24)));
    }
}
