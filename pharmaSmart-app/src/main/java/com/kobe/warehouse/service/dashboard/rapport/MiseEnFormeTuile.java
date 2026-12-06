package com.kobe.warehouse.service.dashboard.rapport;

import com.kobe.warehouse.domain.enumeration.SensFavorable;
import com.kobe.warehouse.domain.enumeration.UniteIndicateur;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Cellule;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Colonne;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Complement;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Compteur;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Tableau;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.TuileKpi;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dto.pilotage.rapport.SerieGraphiqueDTO;
import com.kobe.warehouse.service.dto.pilotage.rapport.SerieGraphiqueDTO.StyleSerie;
import com.kobe.warehouse.service.dto.pilotage.rapport.VariationRapportDTO;
import com.kobe.warehouse.service.pilotage.calcul.FormatRapport;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Données d'une tuile mises en forme pour le PDF, avec les règles de l'écran ({@code widget-data.ts}) : mêmes formats de
 * valeurs, même évolution, mêmes conversions entre tableau et série. Aucun chiffre n'est recalculé.
 *
 * <p>Espace ordinaire comme séparateur de milliers et signes ASCII, comme {@link FormatRapport} : les polices de base du
 * PDF n'ont pas d'espace fine.
 */
final class MiseEnFormeTuile {

    /** Préfixe de la série de comparaison envoyée par les fournisseurs, comme {@code PREVIOUS_SERIES_PREFIX} de l'écran. */
    static final String PREFIXE_PERIODE_PRECEDENTE = "Période précédente";

    private static final String ABSENT = "—";
    private static final Set<String> NUMERIQUES = Set.of("number", "amount", "percent", "ecart");
    private static final Set<String> MONETAIRES = Set.of("FCFA", "€", "$", "XOF", "EUR", "USD");
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter JOUR_HEURE = DateTimeFormatter.ofPattern("dd/MM HH:mm");
    private static final DateTimeFormatter HEURE = DateTimeFormatter.ofPattern("HH:mm");

    private MiseEnFormeTuile() {}

    // ── Indicateur ────────────────────────────────────────────────────────────────────────────

    /**
     * @param params paramètres de la tuile dans la disposition : le seuil d'alerte y est réglé
     * @param mention période de la tuile quand elle n'est pas celle de la barre ; null sinon
     */
    static TuileKpi versTuileKpi(
            String titre, WidgetData.Kpi kpi, SensFavorable sens, Map<String, String> params, String mention) {
        List<Complement> complements = new ArrayList<>();
        Double pct = ecartPct(kpi.value(), kpi.previousValue());
        VariationRapportDTO variation = pct == null ? null : varier(pct, sens);
        // Le libellé du serveur se lit tel quel, comme à l'écran : il porte déjà son « vs » (« vs sam. 28 nov. »)
        // ou dit pourquoi il n'y a pas d'évolution (« aucune vente le sam. 28 nov. à 21 h 44 »)
        if (variation != null) {
            complements.add(
                    new Complement(kpi.previousLabel() != null ? kpi.previousLabel() : "vs période précédente", null));
        } else if (kpi.previousLabel() != null) {
            complements.add(new Complement(kpi.previousLabel(), null));
        }
        if (kpi.comparaisons() != null) {
            for (WidgetData.Kpi.Comparaison comparaison : kpi.comparaisons()) {
                Double ecart = ecartPct(kpi.value(), comparaison.valeur());
                VariationRapportDTO autre = ecart == null ? null : varier(ecart, sens);
                complements.add(new Complement(
                        comparaison.libelle() + " : " + (autre == null ? "n.s." : autre.texte()),
                        autre == null ? null : autre.appreciation()));
            }
        }
        if (kpi.detail() != null && !kpi.detail().isBlank()) {
            complements.add(new Complement(kpi.detail(), null));
        }
        if (kpi.secondary() != null) {
            for (WidgetData.Kpi.Secondary secondaire : kpi.secondary()) {
                Double ecart = ecartPct(secondaire.value(), secondaire.previousValue());
                VariationRapportDTO evolution = ecart == null ? null : varier(ecart, sens);
                complements.add(new Complement(
                        secondaire.label() + " : " + formaterSecondaire(secondaire)
                                + (evolution == null ? "" : " (" + evolution.texte() + ")"),
                        evolution == null ? null : evolution.appreciation()));
            }
        }
        if (kpi.objective() != null) {
            complements.add(new Complement("Objectif : " + formaterValeurKpi(kpi.objective(), kpi.unit()), null));
        }
        complements.addAll(formaterParts(kpi.repartition(), kpi.unit()));
        return new TuileKpi(
                titre,
                formaterValeurKpi(kpi.value(), kpi.unit()),
                variation,
                complements,
                lireAlerte(kpi.value(), params),
                mention);
    }

    /** Évolution en % de {@code valeur} par rapport à {@code reference} ; null quand il n'y a rien à comparer. */
    static Double ecartPct(Number valeur, Number reference) {
        if (valeur == null || reference == null || reference.doubleValue() == 0) {
            return null;
        }
        return (valeur.doubleValue() - reference.doubleValue()) * 100 / Math.abs(reference.doubleValue());
    }

    private static VariationRapportDTO varier(double pct, SensFavorable sens) {
        // L'unité MONTANT fait lire l'écart en % de la référence, comme l'évolution de l'écran
        return FormatRapport.formaterVariation(null, pct, UniteIndicateur.MONTANT, sens);
    }

    /** Valeur d'un indicateur : montant entier, une décimale pour un taux ou une rotation, « — » sans valeur. */
    static String formaterValeurKpi(Number valeur, String unite) {
        if (valeur == null) {
            return ABSENT;
        }
        if ("%".equals(unite)) {
            return decimales(valeur.doubleValue(), 1) + " %";
        }
        if ("×".equals(unite)) {
            return decimales(valeur.doubleValue(), 1) + "×";
        }
        String nombre = entier(valeur.doubleValue());
        return unite == null || unite.isBlank() ? nombre : nombre + " " + unite;
    }

    private static String formaterSecondaire(WidgetData.Kpi.Secondary secondaire) {
        if (secondaire.value() == null) {
            return ABSENT;
        }
        String unite = secondaire.unit();
        double valeur = secondaire.value().doubleValue();
        if ("%".equals(unite)) {
            return decimales(valeur, 1) + " %";
        }
        if ("×".equals(unite)) {
            return decimales(valeur, 1) + "×";
        }
        String nombre = entier(valeur);
        return unite == null || unite.isBlank() ? nombre : nombre + " " + unite;
    }

    /** Parts strictement positives, avec leur poids dans le total ; rien quand le total est nul. */
    private static List<Complement> formaterParts(List<WidgetData.Kpi.Part> parts, String unite) {
        if (parts == null) {
            return List.of();
        }
        List<WidgetData.Kpi.Part> positives = parts.stream()
                .filter(part -> part.valeur() != null && part.valeur().doubleValue() > 0)
                .toList();
        double total = positives.stream()
                .mapToDouble(part -> part.valeur().doubleValue())
                .sum();
        if (total <= 0) {
            return List.of();
        }
        boolean monetaire = unite != null && MONETAIRES.contains(unite);
        return positives.stream()
                .map(part -> {
                    double valeur = part.valeur().doubleValue();
                    String montant = monetaire ? entier(valeur) + " " + unite : entier(Math.round(valeur));
                    return new Complement(
                            part.libelle() + " : " + decimales(valeur * 100 / total, 0) + " % (" + montant + ")", null);
                })
                .toList();
    }

    /** Alerte au regard du seuil réglé sur la tuile ({@code kpiAlert} de l'écran) ; null sans seuil ou hors alerte. */
    static String lireAlerte(Number valeur, Map<String, String> params) {
        String brut = params == null ? null : params.get("seuil");
        if (valeur == null || brut == null || brut.isBlank()) {
            return null;
        }
        double seuil;
        try {
            seuil = Double.parseDouble(brut.trim());
        } catch (NumberFormatException e) {
            return null;
        }
        if ("DESSUS".equals(params.get("alerte"))) {
            return valeur.doubleValue() > seuil ? "Au-dessus du seuil (" + entier(seuil) + ")" : null;
        }
        return valeur.doubleValue() < seuil ? "Sous le seuil (" + entier(seuil) + ")" : null;
    }

    // ── Tableau ───────────────────────────────────────────────────────────────────────────────

    /** Un tableau tel quel, ou une série mise en tableau (libellé, puis une colonne par série) ; null pour un indicateur. */
    static Tableau versTableau(WidgetData donnees, LocalDate aujourdhui) {
        WidgetData.Table table = versTable(donnees);
        if (table == null) {
            return null;
        }
        List<Colonne> colonnes = table.columns().stream()
                .map(colonne -> new Colonne(colonne.header(), NUMERIQUES.contains(colonne.type())))
                .toList();
        List<List<Cellule>> lignes = table.rows().stream()
                .map(ligne -> table.columns().stream()
                        .map(colonne -> formaterCellule(ligne.get(colonne.field()), colonne.type(), aujourdhui))
                        .toList())
                .toList();
        List<Compteur> compteurs = table.compteurs() == null
                ? List.of()
                : table.compteurs().stream()
                        .map(compteur -> new Compteur(
                                compteur.libelle(),
                                "amount".equals(compteur.type())
                                        ? entier(valeurNumerique(compteur.valeur()))
                                        : nombre(valeurNumerique(compteur.valeur())),
                                compteur.ton()))
                        .toList();
        return new Tableau(compteurs, colonnes, lignes, table.footer());
    }

    static WidgetData.Table versTable(WidgetData donnees) {
        if (donnees instanceof WidgetData.Table table) {
            return table;
        }
        if (!(donnees instanceof WidgetData.Series series)) {
            return null;
        }
        List<Column> colonnes = new ArrayList<>();
        colonnes.add(Column.text("_libelle", ""));
        for (int rang = 0; rang < series.series().size(); rang++) {
            colonnes.add(Column.number("s" + rang, series.series().get(rang).name()));
        }
        List<Map<String, Object>> lignes = new ArrayList<>();
        for (int tranche = 0; tranche < series.labels().size(); tranche++) {
            Map<String, Object> ligne = new HashMap<>();
            ligne.put("_libelle", series.labels().get(tranche));
            for (int rang = 0; rang < series.series().size(); rang++) {
                List<? extends Number> valeurs = series.series().get(rang).values();
                ligne.put("s" + rang, tranche < valeurs.size() ? valeurs.get(tranche) : null);
            }
            lignes.add(ligne);
        }
        return new WidgetData.Table(colonnes, lignes, series.footer());
    }

    /** {@code formatCell} de l'écran, et la classe de la cellule : un négatif en rouge, un écart selon son sens. */
    static Cellule formaterCellule(Object valeur, String type, LocalDate aujourdhui) {
        if (valeur == null || "".equals(valeur)) {
            return new Cellule("", null);
        }
        return switch (type == null ? "string" : type) {
            case "number" -> celluleNombre(valeurNumerique(valeur), nombre(valeurNumerique(valeur)));
            case "amount" -> celluleNombre(valeurNumerique(valeur), entier(valeurNumerique(valeur)));
            case "percent" -> celluleNombre(valeurNumerique(valeur), decimales(valeurNumerique(valeur), 1) + " %");
            case "ecart" -> {
                double ecart = valeurNumerique(valeur);
                // Le signe dit le sens : « + » pour un excédent, le « - » d'un manquant vient du nombre
                String texte = (ecart > 0 ? "+" : "") + entier(ecart);
                yield new Cellule(texte, ecart < 0 ? "ecart-manquant" : ecart > 0 ? "ecart-excedent" : "nombre");
            }
            case "date" -> new Cellule(formaterDate(valeur), null);
            case "datetime" -> new Cellule(formaterDateHeure(valeur, aujourdhui), null);
            default -> new Cellule(String.valueOf(valeur), null);
        };
    }

    private static Cellule celluleNombre(double valeur, String texte) {
        // « -0 » n'est pas un manque : pas de rouge pour un zéro
        return new Cellule(texte, valeur < 0 && !texte.matches("[^1-9]*") ? "negatif" : "nombre");
    }

    private static String formaterDate(Object valeur) {
        if (valeur instanceof LocalDate jour) {
            return jour.format(JOUR);
        }
        if (valeur instanceof LocalDateTime moment) {
            return moment.format(JOUR);
        }
        String texte = String.valueOf(valeur);
        try {
            return LocalDate.parse(texte.length() >= 10 ? texte.substring(0, 10) : texte)
                    .format(JOUR);
        } catch (DateTimeParseException e) {
            return texte;
        }
    }

    /** Heure seule pour aujourd'hui, date et heure sinon. */
    private static String formaterDateHeure(Object valeur, LocalDate aujourdhui) {
        LocalDateTime moment = lireMoment(valeur);
        if (moment == null) {
            return String.valueOf(valeur);
        }
        return moment.toLocalDate().equals(aujourdhui) ? moment.format(HEURE) : moment.format(JOUR_HEURE);
    }

    static LocalDateTime lireMoment(Object valeur) {
        if (valeur instanceof LocalDateTime moment) {
            return moment;
        }
        if (valeur instanceof OffsetDateTime moment) {
            return moment.toLocalDateTime();
        }
        if (valeur instanceof ZonedDateTime moment) {
            return moment.toLocalDateTime();
        }
        String texte = String.valueOf(valeur);
        try {
            return LocalDateTime.parse(texte);
        } catch (DateTimeParseException e) {
            try {
                return OffsetDateTime.parse(texte).toLocalDateTime();
            } catch (DateTimeParseException ignored) {
                return null;
            }
        }
    }

    // ── Graphique ─────────────────────────────────────────────────────────────────────────────

    /** Séries à tracer, et l'unité de l'axe des valeurs. */
    record SeriesATracer(List<String> libelles, List<SerieGraphiqueDTO> series, UniteIndicateur unite) {

        /** Rien à représenter : pas de tranche, ou que des valeurs nulles. */
        boolean estVide() {
            return libelles.isEmpty()
                    || series.stream()
                            .allMatch(serie -> serie.valeurs().stream().allMatch(v -> v == null || v == 0));
        }
    }

    /**
     * Une série telle quelle, ou un tableau tracé ({@code toSeries} de l'écran) : la première colonne texte donne les
     * libellés, les colonnes numériques (ou celles de {@code colonnesGraphe}) les séries. Null quand ce n'est pas
     * traçable.
     */
    static SeriesATracer versSeries(WidgetData donnees, List<String> colonnesGraphe) {
        if (donnees instanceof WidgetData.Series series) {
            List<SerieGraphiqueDTO> traces = styler(series.series().stream()
                    .map(serie -> new SerieGraphiqueDTO(serie.name(), enDoubles(serie.values()), null))
                    .toList());
            return new SeriesATracer(series.labels(), traces, UniteIndicateur.MONTANT);
        }
        if (!(donnees instanceof WidgetData.Table table)) {
            return null;
        }
        Column colonneLibelle = table.columns().stream()
                .filter(colonne -> "string".equals(colonne.type()))
                .findFirst()
                .orElse(null);
        List<Column> colonnesValeurs = table.columns().stream()
                .filter(colonne -> NUMERIQUES.contains(colonne.type()))
                .filter(colonne -> colonnesGraphe == null || colonnesGraphe.contains(colonne.field()))
                .toList();
        if (colonneLibelle == null || colonnesValeurs.isEmpty()) {
            return null;
        }
        List<String> libelles = table.rows().stream()
                .map(ligne -> Objects.toString(ligne.get(colonneLibelle.field()), ""))
                .toList();
        List<SerieGraphiqueDTO> traces = styler(colonnesValeurs.stream()
                .map(colonne -> new SerieGraphiqueDTO(
                        colonne.header(),
                        table.rows().stream()
                                .map(ligne -> versDouble(ligne.get(colonne.field())))
                                .toList(),
                        null))
                .toList());
        boolean pourcentages = colonnesValeurs.stream().allMatch(colonne -> "percent".equals(colonne.type()));
        return new SeriesATracer(
                libelles, traces, pourcentages ? UniteIndicateur.POURCENTAGE : UniteIndicateur.MONTANT);
    }

    /** La période précédente en pointillés gris ; une série seule dans la couleur du réalisé, plusieurs en palette. */
    private static List<SerieGraphiqueDTO> styler(List<SerieGraphiqueDTO> series) {
        long realisees = series.stream()
                .filter(serie -> !serie.libelle().startsWith(PREFIXE_PERIODE_PRECEDENTE))
                .count();
        return series.stream()
                .map(serie -> new SerieGraphiqueDTO(
                        serie.libelle(),
                        serie.valeurs(),
                        serie.libelle().startsWith(PREFIXE_PERIODE_PRECEDENTE)
                                ? StyleSerie.REFERENCE
                                : realisees > 1 ? StyleSerie.PALETTE : StyleSerie.REALISE))
                .toList();
    }

    private static List<Double> enDoubles(List<? extends Number> valeurs) {
        return valeurs.stream().map(v -> v == null ? null : v.doubleValue()).toList();
    }

    static Double versDouble(Object valeur) {
        if (valeur instanceof Number nombre) {
            return nombre.doubleValue();
        }
        if (valeur == null) {
            return null;
        }
        try {
            return Double.parseDouble(String.valueOf(valeur));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    // ── Nombres ───────────────────────────────────────────────────────────────────────────────

    private static double valeurNumerique(Object valeur) {
        Double nombre = versDouble(valeur);
        return nombre == null ? 0 : nombre;
    }

    /** Montant entier : « 1 250 000 ». */
    static String entier(double valeur) {
        return format(0, 0).format(valeur);
    }

    /** Nombre au format de l'écran ({@code Intl.NumberFormat('fr-FR')}) : trois décimales au plus. */
    static String nombre(double valeur) {
        return format(0, 3).format(valeur);
    }

    /** Exactement {@code nombre} décimales : « 12,5 ». */
    static String decimales(double valeur, int nombre) {
        return format(nombre, nombre).format(valeur);
    }

    private static DecimalFormat format(int minimum, int maximum) {
        DecimalFormatSymbols symboles = DecimalFormatSymbols.getInstance(Locale.FRENCH);
        symboles.setGroupingSeparator(' ');
        symboles.setMinusSign('-');
        DecimalFormat format = new DecimalFormat("#,##0", symboles);
        format.setMinimumFractionDigits(minimum);
        format.setMaximumFractionDigits(maximum);
        format.setRoundingMode(RoundingMode.HALF_UP);
        return format;
    }
}
