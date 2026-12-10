package com.kobe.warehouse.service.dto.metriques;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Un traitement Spring Batch — travail ou étape — et le temps qu'il a pris. */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record TraitementMetriqueDTO(String nom, String etape, long executions, long moyenneMs, long maxMs) {}
