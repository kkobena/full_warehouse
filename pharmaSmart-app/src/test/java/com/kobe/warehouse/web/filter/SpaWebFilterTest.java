package com.kobe.warehouse.web.filter;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;

/**
 * Le critère « route de l'application Angular » est partagé par SpaWebFilter (renvoi vers
 * index.html) et par la chaîne de sécurité (accès sans jeton). Il doit laisser passer les liens
 * directs de l'application, et jamais l'API, l'administration ou un fichier.
 */
@DisplayName("Routes de l'application Angular")
class SpaWebFilterTest {

    @ParameterizedTest
    @ValueSource(strings = {"/", "/login", "/sales-home", "/ventes/journal", "/produits/42/fiche"})
    @DisplayName("un lien direct de l'application est une route du client")
    void routesDuClient(String chemin) {
        assertThat(SpaWebFilter.estRouteDuClient(chemin)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "/api/sales",
                "/api-user-account",
                "/api/auth/login",
                "/management/health",
                "/management/loggers",
                "/v3/api-docs",
                "/main.js",
                "/content/logo.png",
                "/index.html"
            })
    @DisplayName("l'API, l'administration et les fichiers n'en sont jamais")
    void horsRoutesDuClient(String chemin) {
        assertThat(SpaWebFilter.estRouteDuClient(chemin)).isFalse();
    }

    @Test
    @DisplayName("seules les lectures sont ouvertes par la chaîne de sécurité")
    void seulesLesLectures() {
        assertThat(SpaWebFilter.estRouteDuClient(new MockHttpServletRequest("GET", "/sales-home")))
                .isTrue();
        assertThat(SpaWebFilter.estRouteDuClient(new MockHttpServletRequest("HEAD", "/sales-home")))
                .isTrue();
        assertThat(SpaWebFilter.estRouteDuClient(new MockHttpServletRequest("POST", "/sales-home")))
                .isFalse();
        assertThat(SpaWebFilter.estRouteDuClient(new MockHttpServletRequest("GET", "/api/sales")))
                .isFalse();
    }

    @Test
    @DisplayName("le chemin se lit sans le contexte de l'application")
    void sansContexte() {
        MockHttpServletRequest requete = new MockHttpServletRequest("GET", "/pharma/sales-home");
        requete.setContextPath("/pharma");

        assertThat(SpaWebFilter.estRouteDuClient(requete)).isTrue();
    }
}
