package com.kobe.warehouse.service.dto.metriques;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Une réponse en échec, groupée par endpoint, code HTTP et exception. */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record ErreurMetriqueDTO(String uri, String methode, String statut, String exception, long nombre) {}
