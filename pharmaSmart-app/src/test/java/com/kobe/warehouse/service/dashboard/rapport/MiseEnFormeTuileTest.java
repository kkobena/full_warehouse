package com.kobe.warehouse.service.dashboard.rapport;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.enumeration.SensFavorable;
import com.kobe.warehouse.domain.enumeration.UniteIndicateur;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Cellule;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Complement;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.TuileKpi;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dto.pilotage.rapport.SerieGraphiqueDTO.StyleSerie;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MiseEnFormeTuileTest {

    private static final LocalDate AUJOURDHUI = LocalDate.of(2026, 12, 5);

    @Test
    void metEnFormeLesCellulesCommeLEcran() {
        assertThat(cellule(1_250_000, "amount")).isEqualTo(new Cellule("1 250 000", "nombre"));
        assertThat(cellule(-5_000, "amount")).isEqualTo(new Cellule("-5 000", "negatif"));
        assertThat(cellule(12.345, "percent")).isEqualTo(new Cellule("12,3 %", "nombre"));
        assertThat(cellule(2.5, "number")).isEqualTo(new Cellule("2,5", "nombre"));
        // « -0 » n'est pas un manque
        assertThat(cellule(-0.0001, "amount")).isEqualTo(new Cellule("-0", "nombre"));
        assertThat(cellule("Ouverte", "string")).isEqualTo(new Cellule("Ouverte", null));
        assertThat(cellule(null, "amount")).isEqualTo(new Cellule("", null));
    }

    @Test
    void signeLesEcartsSelonLeurSens() {
        assertThat(cellule(-6_300, "ecart")).isEqualTo(new Cellule("-6 300", "ecart-manquant"));
        assertThat(cellule(8_000, "ecart")).isEqualTo(new Cellule("+8 000", "ecart-excedent"));
        assertThat(cellule(0, "ecart")).isEqualTo(new Cellule("0", "nombre"));
    }

    @Test
    void ecritLHeureSeulePourAujourdhui() {
        assertThat(cellule(LocalDateTime.of(2026, 12, 5, 18, 27), "datetime").texte())
                .isEqualTo("18:27");
        assertThat(cellule("2026-11-25T08:00:00", "datetime").texte()).isEqualTo("25/11 08:00");
        assertThat(cellule("2026-11-25", "date").texte()).isEqualTo("25/11/2026");
    }

    @Test
    void colorieLEvolutionSelonLeSensFavorableDeLaTuile() {
        WidgetData.Kpi annulations = new WidgetData.Kpi(6, 4, null, null);

        TuileKpi baisse =
                MiseEnFormeTuile.versTuileKpi("Annulations", annulations, SensFavorable.BAISSE, Map.of(), null);
        TuileKpi hausse =
                MiseEnFormeTuile.versTuileKpi("Annulations", annulations, SensFavorable.HAUSSE, Map.of(), null);

        assertThat(baisse.valeur()).isEqualTo("6");
        assertThat(baisse.variation().texte()).isEqualTo("+ 50,0 %");
        assertThat(baisse.variation().appreciation()).isEqualTo("defavorable");
        assertThat(hausse.variation().appreciation()).isEqualTo("favorable");
    }

    @Test
    void repriseLesComplementsDeLIndicateur() {
        WidgetData.Kpi kpi = new WidgetData.Kpi(
                1_000_000,
                null,
                "FCFA",
                null,
                "aucune vente le lundi 30 novembre",
                List.of(new WidgetData.Kpi.Secondary("Taux de marge", 31.25, "%", 30)),
                1_200_000,
                List.of(new WidgetData.Kpi.Comparaison("N-1", 800_000)),
                List.of(new WidgetData.Kpi.Part("Comptant", 750_000), new WidgetData.Kpi.Part("Assurance", 250_000)));

        TuileKpi tuile = MiseEnFormeTuile.versTuileKpi("CA", kpi, SensFavorable.HAUSSE, Map.of(), null);

        assertThat(tuile.variation()).isNull();
        assertThat(tuile.complements())
                .extracting(Complement::texte)
                .containsExactly(
                        "aucune vente le lundi 30 novembre",
                        "N-1 : + 25,0 %",
                        "Taux de marge : 31,3 % (+ 4,2 %)",
                        "Objectif : 1 200 000 FCFA",
                        "Comptant : 75 % (750 000 FCFA)",
                        "Assurance : 25 % (250 000 FCFA)");
    }

    @Test
    void signaleLeSeuilRegleSurLaTuile() {
        assertThat(MiseEnFormeTuile.lireAlerte(900, Map.of("seuil", "1000"))).isEqualTo("Sous le seuil (1 000)");
        assertThat(MiseEnFormeTuile.lireAlerte(900, Map.of("seuil", "800", "alerte", "DESSUS")))
                .isEqualTo("Au-dessus du seuil (800)");
        assertThat(MiseEnFormeTuile.lireAlerte(900, Map.of("seuil", "800"))).isNull();
        assertThat(MiseEnFormeTuile.lireAlerte(900, Map.of())).isNull();
    }

    @Test
    void traceLesColonnesChoisiesDUnTableauLaPeriodePrecedenteEnPointilles() {
        WidgetData.Table table = new WidgetData.Table(
                List.of(
                        Column.text("mode", "Mode"),
                        Column.number("nombre", "Nombre"),
                        Column.amount("montant", "Montant")),
                List.of(Map.of("mode", "Espèces", "nombre", 12, "montant", 150_000)),
                null);

        MiseEnFormeTuile.SeriesATracer series = MiseEnFormeTuile.versSeries(table, List.of("montant"));

        assertThat(series.libelles()).containsExactly("Espèces");
        assertThat(series.series()).singleElement().satisfies(serie -> {
            assertThat(serie.libelle()).isEqualTo("Montant");
            assertThat(serie.style()).isEqualTo(StyleSerie.REALISE);
        });
        assertThat(series.unite()).isEqualTo(UniteIndicateur.MONTANT);

        WidgetData.Series evolution = new WidgetData.Series(
                List.of("1 déc."),
                List.of(
                        new WidgetData.SeriesItem("CA TTC", List.of(10)),
                        new WidgetData.SeriesItem("Période précédente (1 nov.)", List.of(8))),
                null);
        assertThat(MiseEnFormeTuile.versSeries(evolution, null).series())
                .extracting(serie -> serie.style())
                .containsExactly(StyleSerie.REALISE, StyleSerie.REFERENCE);
    }

    @Test
    void metUneSerieEnTableau() {
        WidgetData.Series evolution = new WidgetData.Series(
                List.of("1 déc.", "2 déc."), List.of(new WidgetData.SeriesItem("CA TTC", List.of(10, -2))), "pied");

        BlocRapportAccueil.Tableau tableau = MiseEnFormeTuile.versTableau(evolution, AUJOURDHUI);

        assertThat(tableau.colonnes())
                .extracting(BlocRapportAccueil.Colonne::entete)
                .containsExactly("", "CA TTC");
        assertThat(tableau.lignes().get(1)).containsExactly(new Cellule("2 déc.", null), new Cellule("-2", "negatif"));
        assertThat(tableau.pied()).isEqualTo("pied");
    }

    @Test
    void neTraceRienQuiNeSoitQueDesZeros() {
        WidgetData.Series vide =
                new WidgetData.Series(List.of("1 déc."), List.of(new WidgetData.SeriesItem("CA", List.of(0))), null);

        assertThat(MiseEnFormeTuile.versSeries(vide, null).estVide()).isTrue();
    }

    private static Cellule cellule(Object valeur, String type) {
        return MiseEnFormeTuile.formaterCellule(valeur, type, AUJOURDHUI);
    }
}
