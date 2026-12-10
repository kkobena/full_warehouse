package com.kobe.warehouse.service.dto.metriques;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Un endpoint et sa durée, telle que la mesure {@code http.server.requests} la porte. */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record EndpointMetriqueDTO(String uri, String methode, long appels, long moyenneMs, long maxMs) {}
