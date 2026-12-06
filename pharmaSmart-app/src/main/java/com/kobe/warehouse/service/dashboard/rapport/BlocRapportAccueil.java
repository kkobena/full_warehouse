package com.kobe.warehouse.service.dashboard.rapport;

import com.kobe.warehouse.service.dto.pilotage.rapport.VariationRapportDTO;
import java.util.List;

/**
 * Un bloc du rapport de l'accueil, dans l'ordre de la grille. Les indicateurs qui se suivent sont regroupés en une rangée de
 * tuiles, quatre par ligne comme dans le rapport du pilotage ; un tableau, un graphique ou une note prennent toute la
 * largeur.
 *
 * <p>Seuls les champs du type du bloc sont remplis : le gabarit choisit son fragment d'après {@link #type()}.
 */
public record BlocRapportAccueil(
        Type type,
        String titre,
        String mention,
        List<TuileKpi> tuiles,
        Tableau tableau,
        Graphe graphe,
        String texte,
        List<Alerte> alertes) {

    public enum Type {
        /** Intertitre d'une section de l'accueil. */
        SECTION,
        /** Rangée d'indicateurs. */
        TUILES,
        TABLEAU,
        GRAPHE,
        NOTE,
        ALERTES,
        /** Tuile en échec ou sans rien à représenter : son titre, et la raison. */
        VIDE,
    }

    static BlocRapportAccueil section(String titre) {
        return new BlocRapportAccueil(Type.SECTION, titre, null, null, null, null, null, null);
    }

    static BlocRapportAccueil tuiles(List<TuileKpi> tuiles) {
        return new BlocRapportAccueil(Type.TUILES, null, null, tuiles, null, null, null, null);
    }

    static BlocRapportAccueil tableau(String titre, String mention, Tableau tableau) {
        return new BlocRapportAccueil(Type.TABLEAU, titre, mention, null, tableau, null, null, null);
    }

    static BlocRapportAccueil graphe(String titre, String mention, Graphe graphe) {
        return new BlocRapportAccueil(Type.GRAPHE, titre, mention, null, null, graphe, null, null);
    }

    static BlocRapportAccueil note(String titre, String texte) {
        return new BlocRapportAccueil(Type.NOTE, titre, null, null, null, null, texte, null);
    }

    static BlocRapportAccueil alertes(String titre, List<Alerte> alertes) {
        return new BlocRapportAccueil(Type.ALERTES, titre, null, null, null, null, null, alertes);
    }

    static BlocRapportAccueil vide(String titre, String mention, String raison) {
        return new BlocRapportAccueil(Type.VIDE, titre, mention, null, null, null, raison, null);
    }

    /**
     * Un indicateur. {@code variation} : l'évolution contre la référence, colorée selon le sens favorable de la tuile ;
     * {@code complements} : référence, secondaires, comparaisons, objectif, parts, une ligne chacun.
     */
    public record TuileKpi(
            String titre,
            String valeur,
            VariationRapportDTO variation,
            List<Complement> complements,
            String alerte,
            String mention) {}

    /** Une ligne sous la valeur d'un indicateur ; {@code appreciation} : favorable, defavorable, neutre, ou null. */
    public record Complement(String texte, String appreciation) {}

    public record Tableau(List<Compteur> compteurs, List<Colonne> colonnes, List<List<Cellule>> lignes, String pied) {}

    /** {@code ton} : danger, warning, ou null. */
    public record Compteur(String libelle, String valeur, String ton) {}

    public record Colonne(String entete, boolean nombre) {}

    /** {@code classe} : nombre, negatif, ecart-manquant, ecart-excedent, ou null pour un texte. */
    public record Cellule(String texte, String classe) {}

    /** {@code classe} : la classe CSS de l'image, qui fixe sa taille imprimée. */
    public record Graphe(String image, String classe, String pied) {}

    /** {@code gravite} : CRITIQUE, A_TRAITER ou ACTIVITE, comme dans le bandeau de l'écran. */
    public record Alerte(String libelle, long nombre, String gravite, String contexte) {}
}
