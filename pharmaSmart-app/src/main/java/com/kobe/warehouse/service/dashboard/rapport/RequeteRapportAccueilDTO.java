package com.kobe.warehouse.service.dashboard.rapport;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

/**
 * Demande d'export d'un accueil en PDF : la période de la barre de contexte, les tuiles cochées et ce que seul l'écran
 * connaît d'elles.
 *
 * <p>Le widget d'une tuile et ses paramètres ne viennent PAS de la demande : le serveur les relit dans la disposition
 * enregistrée, pour que l'export ne charge que ce que l'accueil contient. La demande apporte la présentation, décrite par
 * le registre des widgets du front (titre, visualisation, sens favorable, période propre de la tuile).
 *
 * @param du début de la période de la barre, pour le titre du rapport
 * @param au fin de la période de la barre
 * @param comparaison mode de comparaison de la barre (AUTO, PRECEDENTE, N1) ; null : AUTO
 * @param tuiles tuiles cochées, dans un ordre quelconque : le rapport suit l'ordre de la grille
 * @param alertes lignes du bandeau d'alertes, calculées par l'écran ; imprimées si le bandeau est coché
 */
public record RequeteRapportAccueilDTO(
        @NotNull LocalDate du,
        @NotNull LocalDate au,
        String comparaison,
        @NotEmpty List<@Valid @NotNull TuileDemandeeDTO> tuiles,
        List<@Valid @NotNull AlerteDemandeeDTO> alertes) {

    /**
     * Une tuile cochée.
     *
     * @param id identifiant de l'élément dans la disposition
     * @param titre titre affiché sur la tuile ; à défaut, celui de la disposition
     * @param visualisation KPI, LINE, BAR, HBAR, PIE, DOUGHNUT ou TABLE ; null : selon la forme des données
     * @param du début de la période de la tuile (la sienne, ou celle de la barre) ; null : tuile hors période
     * @param au fin de la période de la tuile
     * @param sensFavorable HAUSSE, BAISSE ou NEUTRE ; null : HAUSSE
     * @param colonnesGraphe colonnes d'un tableau tracées en graphique ; null : toutes les colonnes numériques
     */
    public record TuileDemandeeDTO(
            @NotBlank String id,
            String titre,
            String visualisation,
            LocalDate du,
            LocalDate au,
            String sensFavorable,
            List<String> colonnesGraphe) {}

    /** Une ligne du bandeau d'alertes, telle que l'écran l'affiche. */
    public record AlerteDemandeeDTO(@NotBlank String libelle, long nombre, String gravite, String contexte) {}
}
