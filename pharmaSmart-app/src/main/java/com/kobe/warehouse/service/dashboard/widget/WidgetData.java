package com.kobe.warehouse.service.dashboard.widget;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;
import java.util.Map;

/**
 * Données d'un widget, dans une forme indépendante de la visualisation : la même série s'affiche en
 * courbe, en barres ou en tableau.
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = WidgetData.Kpi.class, name = "KPI"),
    @JsonSubTypes.Type(value = WidgetData.Series.class, name = "SERIES"),
    @JsonSubTypes.Type(value = WidgetData.Table.class, name = "TABLE"),
})
public sealed interface WidgetData {

    /**
     * Une valeur, et la valeur de comparaison pour calculer l'évolution ({@code null} si elle n'a
     * pas de sens). {@code detail} : ligne de contexte sous la valeur (texte libre).
     * {@code secondary} : métrique secondaire structurée affichée avec son libellé (remplace ou
     * complète {@code detail}). {@code objective} : objectif de la période ; affiché comme repère,
     * jamais comme seuil d'alerte.
     */
    record Kpi(
            Number value,
            Number previousValue,
            String unit,
            String detail,
            String previousLabel,
            List<Secondary> secondary,
            Number objective,
            List<Comparaison> comparaisons,
            List<Part> repartition)
            implements WidgetData {

        public Kpi(Number value, Number previousValue, String unit, String detail) {
            this(value, previousValue, unit, detail, null, null, null);
        }

        public Kpi(Number value, Number previousValue, String unit, String detail, String previousLabel) {
            this(value, previousValue, unit, detail, previousLabel, null, null);
        }

        public Kpi(
                Number value,
                Number previousValue,
                String unit,
                String detail,
                String previousLabel,
                List<Secondary> secondary,
                Number objective) {
            this(value, previousValue, unit, detail, previousLabel, secondary, objective, null, null);
        }

        /**
         * Métrique secondaire. {@code previousValue} : sa valeur sur la période comparée, pour en afficher l'évolution
         * (null : pas d'évolution, rien à comparer).
         */
        public record Secondary(String label, Number value, String unit, Number previousValue, String description) {

            public Secondary(String label, Number value, String unit) {
                this(label, value, unit, null, null);
            }

            public Secondary(String label, Number value, String unit, Number previousValue) {
                this(label, value, unit, previousValue, null);
            }

            /** Métrique accompagnée de sa règle de calcul, affichée en info-bulle sur son libellé. */
            public static Secondary decrite(String label, Number value, String unit, String description) {
                return new Secondary(label, value, unit, null, description);
            }
        }

        /**
         * Autre point de comparaison de la valeur principale, affiché sous l'évolution principale : l'an dernier aux
         * mêmes dates, par exemple. {@code valeur} nulle quand il n'y a rien à comparer (officine fermée).
         */
        public record Comparaison(String libelle, Number valeur) {}

        /** Une part de la valeur principale, pour la barre de répartition à 100 %. */
        public record Part(String libelle, Number valeur) {}
    }

    record Series(List<String> labels, List<SeriesItem> series, String footer) implements WidgetData {}

    record SeriesItem(String name, List<? extends Number> values) {}

    /**
     * {@code compteurs} : totaux affichés en bande au-dessus du tableau (ruptures, produits critiques…), quand la liste
     * n'en montre qu'une partie.
     */
    record Table(List<Column> columns, List<Map<String, Object>> rows, String footer, List<Compteur> compteurs)
            implements WidgetData {

        public Table(List<Column> columns, List<Map<String, Object>> rows, String footer) {
            this(columns, rows, footer, null);
        }
    }

    /**
     * Un total en tête de tableau. {@code ton} : danger, warning, ou null pour neutre ; {@code type} : celui d'une
     * colonne (number par défaut, amount pour un montant).
     */
    record Compteur(String libelle, Number valeur, String ton, String type) {

        public Compteur(String libelle, Number valeur, String ton) {
            this(libelle, valeur, ton, null);
        }
    }

    /**
     * {@code type} : string, number, amount, percent, date, datetime, ecart (montant signalé dès qu'il n'est pas nul),
     * priorite (Urgent, Important, Normal : affiché en pastille).
     */
    record Column(String field, String header, String type) {

        public static Column text(String field, String header) {
            return new Column(field, header, "string");
        }

        public static Column number(String field, String header) {
            return new Column(field, header, "number");
        }

        public static Column amount(String field, String header) {
            return new Column(field, header, "amount");
        }

        /** Niveau de priorité (Urgent, Important, Normal) : l'écran l'affiche en pastille de couleur. */
        public static Column priorite(String field, String header) {
            return new Column(field, header, "priorite");
        }

        /** Montant qui devrait être nul (écart de caisse…) : l'écran le signale dès qu'il ne l'est pas. */
        public static Column ecart(String field, String header) {
            return new Column(field, header, "ecart");
        }
    }
}
