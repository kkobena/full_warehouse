package com.kobe.warehouse.service.dto.metriques;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Une ligne du relevé horaire, relue depuis {@code metriques.jsonl}.
 *
 * <p>Le fichier omet la clé d'une mesure absente, d'où des nullables : une heure sans requête n'a
 * pas d'endpoint le plus lent, et le pool de connexions ne figure que s'il a servi.
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record ReleveHistoriqueDTO(
        String horodatage,
        long requetes,
        long erreursClient,
        long erreursServeur,
        long dureeMoyenneMs,
        String endpointPlusLent,
        Long dureePlusLentMs,
        long gcPauseMs,
        Long heapMaxMo,
        Long heapPlafondMo,
        Long heapTauxMaxPct,
        Long heapApresGcPctMax,
        Long connexionsMax,
        Long attenteMax,
        Long threadsPlateformeMax) {}
