package com.kobe.warehouse.service.dashboard.rapport;

/** Export PDF d'un accueil en tuiles, sur le modèle du rapport du pilotage : l'utilisateur choisit les tuiles. */
public interface RapportAccueilService {
    /**
     * Rapport des tuiles demandées, dans l'ordre de la grille, avec les chiffres de l'écran.
     *
     * <p>Refusé en entier si l'accueil n'est pas lisible par l'utilisateur, si une tuile n'en fait pas partie, ou si une
     * tuile de données ne lui est pas permise. Une tuile dont le chargement échoue n'arrête pas l'export : son bloc dit
     * « Donnée indisponible ».
     */
    byte[] imprimerRapport(Integer accueilId, RequeteRapportAccueilDTO demande);

    /**
     * Les mêmes tuiles en classeur Excel : une feuille « Synthèse » qui suit la grille, une ligne par chiffre clé, puis
     * une feuille par tableau ou graphique. Les nombres sont de vraies cellules numériques. Mêmes refus que le PDF.
     */
    byte[] exporterClasseur(Integer accueilId, RequeteRapportAccueilDTO demande);
}
