package com.kobe.warehouse.service.dto.metriques;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDateTime;
import java.util.List;

/**
 * État du registre Micrometer à l'instant de l'appel, depuis le démarrage de l'application.
 *
 * <p>Les mesures nullables le sont parce qu'elles peuvent manquer : un pool Hikari ne paraît
 * qu'une fois sollicité, et G1 ne déclare un plafond de tas que sur l'ancienne génération. Un
 * {@code null} dit « pas mesuré », jamais « zéro », et l'écran l'affiche comme tel — d'où
 * {@code ALWAYS}, l'application omettant les nuls par défaut.
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record MetriquesInstantDTO(
        LocalDateTime horodatage,
        long demarreDepuisMinutes,
        long requetes,
        long erreursClient,
        long erreursServeur,
        long dureeMoyenneMs,
        Long heapUtiliseMo,
        Long heapPlafondMo,
        Long heapTauxPct,
        Long heapApresGcPct,
        long gcPauseMs,
        Long connexionsActives,
        Long connexionsEnAttente,
        Long connexionsPlafond,
        Long threadsPlateforme,
        List<EndpointMetriqueDTO> endpointsLents,
        List<ErreurMetriqueDTO> erreurs,
        List<TraitementMetriqueDTO> traitements) {}
