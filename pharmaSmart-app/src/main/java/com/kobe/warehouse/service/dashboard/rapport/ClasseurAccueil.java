package com.kobe.warehouse.service.dashboard.rapport;

import com.kobe.warehouse.domain.enumeration.SensFavorable;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Alerte;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.apache.poi.common.usermodel.HyperlinkType;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormat;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Hyperlink;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/**
 * Le classeur de l'accueil : une feuille « Synthèse » qui suit la grille (une ligne par chiffre clé, ses compléments
 * en dessous, un renvoi vers la feuille de chaque tableau), puis une feuille par tableau ou par graphique.
 *
 * <p>Les nombres sont de vraies cellules numériques — c'est ce qui distingue le classeur du PDF : on y refait les
 * calculs. Un pourcentage est écrit en fraction (0,25 pour 25 %) au format pourcentage, comme Excel l'attend.
 *
 * <p>Quelques dizaines de lignes par feuille : un classeur en mémoire (XSSF) suffit et permet d'ajuster les colonnes.
 */
final class ClasseurAccueil implements AutoCloseable {

    static final String SYNTHESE = "Synthèse";

    /** Colonnes de la synthèse. */
    static final List<String> COLONNES_SYNTHESE =
            List.of("Indicateur", "Valeur", "Unité", "Référence", "Évolution", "Comparée à", "Période", "Détail");

    private static final int COL_VALEUR = 1;
    private static final int COL_UNITE = 2;
    private static final int COL_REFERENCE = 3;
    private static final int COL_EVOLUTION = 4;
    private static final int COL_COMPAREE = 5;
    private static final int COL_PERIODE = 6;
    private static final int COL_DETAIL = 7;
    /** Une colonne ajustée au plus long libellé, mais pas au-delà : un nom de produit ne doit pas tout pousser. */
    private static final int LARGEUR_MAX = 60 * 256;

    private static final int NOM_FEUILLE_MAX = 31;
    private static final String RETRAIT = "    ";

    private final XSSFWorkbook classeur = new XSSFWorkbook();
    private final Sheet synthese;
    private final Set<String> nomsPris = new HashSet<>();
    private final CellStyle titre;
    private final CellStyle gras;
    private final CellStyle discret;
    private final CellStyle entete;
    private final CellStyle entier;
    private final CellStyle decimal;
    private final CellStyle pourcentage;
    private final CellStyle evolutionFavorable;
    private final CellStyle evolutionDefavorable;
    private final CellStyle evolutionNeutre;
    private final CellStyle ecart;
    private final CellStyle date;
    private final CellStyle dateHeure;
    private final CellStyle lien;
    private int ligneSynthese;

    ClasseurAccueil(String titreRapport, String contexte) {
        DataFormat format = classeur.createDataFormat();
        titre = style(null, police(true, false, (short) 14, null));
        gras = style(null, police(true, false, null, null));
        discret = style(null, police(false, true, null, IndexedColors.GREY_50_PERCENT));
        entete = style(null, police(true, false, null, null));
        entete.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        entete.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        entier = style(format.getFormat("#,##0"), null);
        decimal = style(format.getFormat("#,##0.0"), null);
        pourcentage = style(format.getFormat("0.0%"), null);
        String formatEvolution = "+0.0%;-0.0%;0.0%";
        evolutionFavorable = style(format.getFormat(formatEvolution), police(true, false, null, IndexedColors.GREEN));
        evolutionDefavorable = style(format.getFormat(formatEvolution), police(true, false, null, IndexedColors.RED));
        evolutionNeutre = style(format.getFormat(formatEvolution), null);
        ecart = style(format.getFormat("+#,##0;-#,##0;0"), null);
        date = style(format.getFormat("dd/mm/yyyy"), null);
        dateHeure = style(format.getFormat("dd/mm/yyyy hh:mm"), null);
        lien = style(null, police(false, false, null, IndexedColors.BLUE));

        synthese = classeur.createSheet(SYNTHESE);
        nomsPris.add(SYNTHESE.toLowerCase(Locale.ROOT));
        texte(synthese.createRow(0), 0, titreRapport, titre);
        texte(synthese.createRow(1), 0, contexte, discret);
        Row entetes = synthese.createRow(3);
        for (int rang = 0; rang < COLONNES_SYNTHESE.size(); rang++) {
            texte(entetes, rang, COLONNES_SYNTHESE.get(rang), entete);
        }
        synthese.createFreezePane(0, 4);
        ligneSynthese = 4;
    }

    // ── Synthèse ─────────────────────────────────────────────────────────────────────────────

    void ajouterSection(String libelle) {
        ligneSynthese++;
        texte(synthese.createRow(ligneSynthese++), 0, libelle, gras);
    }

    /**
     * Le chiffre clé, puis ses compléments en retrait : comparaisons, indicateurs secondaires, objectif, répartition.
     *
     * @param periode période de la tuile ; « Situation du jour » pour une tuile hors période
     * @param alerte le seuil franchi, réglé sur la tuile ; null sinon
     */
    void ajouterIndicateur(String libelle, WidgetData.Kpi kpi, SensFavorable sens, String periode, String alerte) {
        String unite = kpi.unit();
        Row ligne = synthese.createRow(ligneSynthese++);
        texte(ligne, 0, libelle, gras);
        valeur(ligne, COL_VALEUR, kpi.value(), unite);
        texte(ligne, COL_UNITE, unite, null);
        valeur(ligne, COL_REFERENCE, kpi.previousValue(), unite);
        evolution(ligne, kpi.value(), kpi.previousValue(), sens);
        if (kpi.previousValue() != null || kpi.previousLabel() != null) {
            texte(
                    ligne,
                    COL_COMPAREE,
                    kpi.previousLabel() != null ? kpi.previousLabel() : "vs période précédente",
                    null);
        }
        texte(ligne, COL_PERIODE, periode, null);
        texte(ligne, COL_DETAIL, joindre(kpi.detail(), alerte), null);

        if (kpi.comparaisons() != null) {
            for (WidgetData.Kpi.Comparaison comparaison : kpi.comparaisons()) {
                if (comparaison.valeur() == null) {
                    // Rien à quoi comparer (pas de vente l'an dernier ce jour-là) : une ligne vide n'apprend rien
                    continue;
                }
                Row sous = sousLigne(comparaison.libelle());
                valeur(sous, COL_REFERENCE, comparaison.valeur(), unite);
                evolution(sous, kpi.value(), comparaison.valeur(), sens);
                texte(sous, COL_COMPAREE, comparaison.libelle(), null);
            }
        }
        if (kpi.secondary() != null) {
            for (WidgetData.Kpi.Secondary secondaire : kpi.secondary()) {
                Row sous = sousLigne(secondaire.label());
                valeur(sous, COL_VALEUR, secondaire.value(), secondaire.unit());
                texte(sous, COL_UNITE, secondaire.unit(), null);
                valeur(sous, COL_REFERENCE, secondaire.previousValue(), secondaire.unit());
                evolution(sous, secondaire.value(), secondaire.previousValue(), sens);
                texte(sous, COL_DETAIL, secondaire.description(), null);
            }
        }
        if (kpi.objective() != null) {
            Row sous = sousLigne("Objectif");
            valeur(sous, COL_VALEUR, kpi.objective(), unite);
            texte(sous, COL_UNITE, unite, null);
        }
        if (kpi.repartition() != null && !kpi.repartition().isEmpty()) {
            double total = kpi.repartition().stream()
                    .mapToDouble(
                            part -> part.valeur() == null ? 0 : part.valeur().doubleValue())
                    .sum();
            for (WidgetData.Kpi.Part part : kpi.repartition()) {
                Row sous = sousLigne(part.libelle());
                valeur(sous, COL_VALEUR, part.valeur(), unite);
                texte(sous, COL_UNITE, unite, null);
                if (total > 0 && part.valeur() != null) {
                    // La part en vraie fraction, dans la colonne de l'évolution : c'est ce qu'on additionne
                    Cell cellule = sous.createCell(COL_EVOLUTION);
                    cellule.setCellValue(part.valeur().doubleValue() / total);
                    cellule.setCellStyle(pourcentage);
                    texte(sous, COL_COMPAREE, "part du total", null);
                }
            }
        }
    }

    /** Une tuile sans données : son libellé, et pourquoi. */
    void ajouterIndisponible(String libelle, String periode, String raison) {
        Row ligne = synthese.createRow(ligneSynthese++);
        texte(ligne, 0, libelle, gras);
        texte(ligne, COL_PERIODE, periode, null);
        texte(ligne, COL_DETAIL, raison, discret);
    }

    void ajouterNote(String libelle, String note) {
        Row ligne = synthese.createRow(ligneSynthese++);
        texte(ligne, 0, libelle, gras);
        texte(ligne, COL_DETAIL, note, null);
    }

    /** Le bandeau : une ligne par alerte, le nombre en vrai nombre. */
    void ajouterAlertes(String libelle, List<Alerte> alertes) {
        texte(synthese.createRow(ligneSynthese++), 0, libelle, gras);
        if (alertes.isEmpty()) {
            sousLigne("Aucune alerte");
            return;
        }
        for (Alerte alerte : alertes) {
            Row sous = sousLigne(alerte.libelle());
            Cell nombre = sous.createCell(COL_VALEUR);
            nombre.setCellValue(alerte.nombre());
            nombre.setCellStyle(entier);
            texte(sous, COL_PERIODE, "Situation du jour", null);
            texte(sous, COL_DETAIL, joindre(lireGravite(alerte.gravite()), alerte.contexte()), null);
        }
    }

    // ── Feuilles des tableaux ─────────────────────────────────────────────────────────────────

    /**
     * Une feuille pour un tableau, ou pour une série mise en tableau (une colonne par série), et son renvoi dans la
     * synthèse. Sans ligne, la feuille n'est pas créée : la synthèse dit pourquoi.
     */
    void ajouterTableau(String libelle, String periode, WidgetData donnees, String siVide, LocalDate aujourdhui) {
        WidgetData.Table table = MiseEnFormeTuile.versTable(donnees);
        if (table == null || table.rows().isEmpty()) {
            ajouterIndisponible(libelle, periode, siVide);
            return;
        }
        String nom = nommerFeuille(libelle);
        Sheet feuille = classeur.createSheet(nom);
        int rang = 0;
        texte(feuille.createRow(rang++), 0, libelle, titre);
        if (periode != null) {
            texte(feuille.createRow(rang++), 0, periode, discret);
        }
        if (table.compteurs() != null && !table.compteurs().isEmpty()) {
            rang++;
            for (WidgetData.Compteur compteur : table.compteurs()) {
                Row ligne = feuille.createRow(rang++);
                texte(ligne, 0, compteur.libelle(), null);
                Cell cellule = ligne.createCell(1);
                if (compteur.valeur() != null) {
                    cellule.setCellValue(compteur.valeur().doubleValue());
                    cellule.setCellStyle(entier);
                }
            }
        }
        rang++;
        List<WidgetData.Column> colonnes = table.columns();
        Row entetes = feuille.createRow(rang++);
        for (int col = 0; col < colonnes.size(); col++) {
            String entete = colonnes.get(col).header();
            texte(entetes, col, entete == null || entete.isBlank() ? "Libellé" : entete, this.entete);
        }
        feuille.createFreezePane(0, rang);
        for (Map<String, Object> donneesLigne : table.rows()) {
            Row ligne = feuille.createRow(rang++);
            for (int col = 0; col < colonnes.size(); col++) {
                WidgetData.Column colonne = colonnes.get(col);
                remplir(ligne.createCell(col), donneesLigne.get(colonne.field()), colonne.type(), aujourdhui);
            }
        }
        if (table.footer() != null && !table.footer().isBlank()) {
            texte(feuille.createRow(rang + 1), 0, table.footer(), discret);
        }
        ajuster(feuille, colonnes.size());

        Row renvoi = synthese.createRow(ligneSynthese++);
        texte(renvoi, 0, libelle, gras);
        texte(renvoi, COL_PERIODE, periode, null);
        Hyperlink vers = classeur.getCreationHelper().createHyperlink(HyperlinkType.DOCUMENT);
        vers.setAddress("'" + nom.replace("'", "''") + "'!A1");
        Cell cellule = renvoi.createCell(COL_DETAIL);
        cellule.setCellValue("Voir la feuille « " + nom + " » ("
                + MiseEnFormeTuile.entier(table.rows().size()) + " ligne(s))");
        cellule.setHyperlink(vers);
        cellule.setCellStyle(lien);
    }

    byte[] ecrire() {
        ajuster(synthese, COLONNES_SYNTHESE.size());
        try (ByteArrayOutputStream sortie = new ByteArrayOutputStream()) {
            classeur.write(sortie);
            return sortie.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public void close() throws IOException {
        classeur.close();
    }

    // ── Cellules ──────────────────────────────────────────────────────────────────────────────

    private void remplir(Cell cellule, Object valeur, String type, LocalDate aujourdhui) {
        if (valeur == null) {
            cellule.setBlank();
            return;
        }
        switch (type == null ? "string" : type) {
            case "number", "amount", "percent", "ecart" -> {
                Double nombre = MiseEnFormeTuile.versDouble(valeur);
                if (nombre == null) {
                    cellule.setCellValue(String.valueOf(valeur));
                    return;
                }
                switch (type) {
                    case "percent" -> {
                        cellule.setCellValue(nombre / 100);
                        cellule.setCellStyle(pourcentage);
                    }
                    case "ecart" -> {
                        cellule.setCellValue(nombre);
                        cellule.setCellStyle(ecart);
                    }
                    case "amount" -> {
                        cellule.setCellValue(nombre);
                        cellule.setCellStyle(entier);
                    }
                    default -> {
                        cellule.setCellValue(nombre);
                        cellule.setCellStyle(nombre == Math.rint(nombre) ? entier : decimal);
                    }
                }
            }
            case "date" -> {
                LocalDate jour = lireDate(valeur);
                if (jour == null) {
                    cellule.setCellValue(String.valueOf(valeur));
                } else {
                    cellule.setCellValue(jour);
                    cellule.setCellStyle(date);
                }
            }
            case "datetime" -> {
                LocalDateTime moment = MiseEnFormeTuile.lireMoment(valeur);
                if (moment == null) {
                    cellule.setCellValue(String.valueOf(valeur));
                } else {
                    cellule.setCellValue(moment);
                    cellule.setCellStyle(dateHeure);
                }
            }
            default -> cellule.setCellValue(String.valueOf(valeur));
        }
    }

    private static LocalDate lireDate(Object valeur) {
        if (valeur instanceof LocalDate jour) {
            return jour;
        }
        LocalDateTime moment = MiseEnFormeTuile.lireMoment(valeur);
        if (moment != null) {
            return moment.toLocalDate();
        }
        try {
            return LocalDate.parse(String.valueOf(valeur));
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** Valeur d'un chiffre clé : un taux en fraction au format pourcentage, une rotation à une décimale. */
    private void valeur(Row ligne, int colonne, Number valeur, String unite) {
        if (valeur == null) {
            return;
        }
        Cell cellule = ligne.createCell(colonne);
        double nombre = valeur.doubleValue();
        if ("%".equals(unite)) {
            cellule.setCellValue(nombre / 100);
            cellule.setCellStyle(pourcentage);
        } else {
            cellule.setCellValue(nombre);
            cellule.setCellStyle("×".equals(unite) || nombre != Math.rint(nombre) ? decimal : entier);
        }
    }

    /** L'évolution en fraction, colorée comme à l'écran : verte si elle va dans le bon sens, rouge sinon. */
    private void evolution(Row ligne, Number valeur, Number reference, SensFavorable sens) {
        Double pct = MiseEnFormeTuile.ecartPct(valeur, reference);
        if (pct == null) {
            return;
        }
        Cell cellule = ligne.createCell(COL_EVOLUTION);
        cellule.setCellValue(pct / 100);
        boolean hausse = pct > 0;
        CellStyle style;
        if (pct == 0 || sens == SensFavorable.NEUTRE) {
            style = evolutionNeutre;
        } else if (hausse == (sens != SensFavorable.BAISSE)) {
            style = evolutionFavorable;
        } else {
            style = evolutionDefavorable;
        }
        cellule.setCellStyle(style);
    }

    private Row sousLigne(String libelle) {
        Row ligne = synthese.createRow(ligneSynthese++);
        texte(ligne, 0, RETRAIT + libelle, null);
        return ligne;
    }

    private static void texte(Row ligne, int colonne, String texte, CellStyle style) {
        if (texte == null) {
            return;
        }
        Cell cellule = ligne.createCell(colonne);
        cellule.setCellValue(texte);
        if (style != null) {
            cellule.setCellStyle(style);
        }
    }

    private static String joindre(String premier, String second) {
        if (premier == null || premier.isBlank()) {
            return second;
        }
        return second == null || second.isBlank() ? premier : premier + " · " + second;
    }

    private static String lireGravite(String gravite) {
        if (gravite == null) {
            return null;
        }
        return switch (gravite) {
            // Les groupes du bandeau (GROUPES_ALERTES de l'écran)
            case "CRITIQUE" -> "Critique";
            case "A_TRAITER" -> "À traiter";
            case "ACTIVITE" -> "Activité des dernières 24 h";
            default -> gravite;
        };
    }

    /**
     * Un nom de feuille valide et unique : sans {@code []:*?/\} ni apostrophe au début ou à la fin, au plus 31
     * caractères, « (2) » en cas de doublon. La comparaison ignore la casse, comme Excel.
     */
    String nommerFeuille(String libelle) {
        String base = libelle == null ? "" : sansApostropheAuBord(libelle.replaceAll("[\\[\\]:*?/\\\\]", " "));
        if (base.isEmpty()) {
            base = "Tuile";
        }
        base = tronquer(base, NOM_FEUILLE_MAX);
        String nom = base;
        for (int rang = 2; !nomsPris.add(nom.toLowerCase(Locale.ROOT)); rang++) {
            String suffixe = " (" + rang + ")";
            nom = tronquer(base, NOM_FEUILLE_MAX - suffixe.length()) + suffixe;
        }
        return nom;
    }

    private static String tronquer(String texte, int longueur) {
        // Coupé, le nom ne doit pas finir sur une apostrophe, qu'Excel refuse en fin de nom
        return texte.length() <= longueur ? texte : sansApostropheAuBord(texte.substring(0, longueur));
    }

    private static String sansApostropheAuBord(String texte) {
        return texte.strip().replaceAll("^'+|'+$", "").strip();
    }

    private static void ajuster(Sheet feuille, int colonnes) {
        for (int col = 0; col < colonnes; col++) {
            feuille.autoSizeColumn(col);
            if (feuille.getColumnWidth(col) > LARGEUR_MAX) {
                feuille.setColumnWidth(col, LARGEUR_MAX);
            }
        }
    }

    private Font police(boolean enGras, boolean italique, Short taille, IndexedColors couleur) {
        Font police = classeur.createFont();
        police.setBold(enGras);
        police.setItalic(italique);
        if (taille != null) {
            police.setFontHeightInPoints(taille);
        }
        if (couleur != null) {
            police.setColor(couleur.getIndex());
        }
        return police;
    }

    private CellStyle style(Short format, Font police) {
        CellStyle style = classeur.createCellStyle();
        if (format != null) {
            style.setDataFormat(format);
        }
        if (police != null) {
            style.setFont(police);
        }
        return style;
    }
}
