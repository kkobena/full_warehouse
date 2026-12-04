package com.kobe.warehouse.web.rest.nav;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.kobe.warehouse.service.UserService;
import com.kobe.warehouse.service.dto.nav.NavNodeDTO;
import com.kobe.warehouse.service.nav.NavItemService;
import com.kobe.warehouse.service.nav.NavPathResolver;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/**
 * Le menu de l'utilisateur ({@code GET /api/nav/my-items}) porte une empreinte : redemandé avec elle, il revient en
 * 304 sans corps tant qu'il n'a pas changé. Le filtre est celui que {@code WebConfigurer} enregistre sur cette route.
 */
@DisplayName("Menu de l'utilisateur : empreinte et 304")
class MenuUtilisateurEtagTest {

    private final NavItemService navItemService = mock(NavItemService.class);
    private final UserService userService = mock(UserService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("caissier", "x"));
        when(userService.getUserWithAuthorities()).thenReturn(Optional.empty());
        when(navItemService.buildTreeForRoles(any(), eq("caissier"))).thenReturn(menu("Ventes"));
        mvc = MockMvcBuilders.standaloneSetup(
                        new NavItemResource(navItemService, mock(NavPathResolver.class), userService))
                .addFilters(new ShallowEtagHeaderFilter())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Première lecture : 200, empreinte, gardé par le navigateur mais toujours revalidé")
    void premiereLecture() throws Exception {
        MvcResult reponse =
                mvc.perform(get("/api/nav/my-items")).andExpect(status().isOk()).andReturn();

        assertThat(reponse.getResponse().getHeader(HttpHeaders.ETAG)).isNotBlank();
        assertThat(reponse.getResponse().getHeader(HttpHeaders.CACHE_CONTROL))
                .contains("no-cache")
                .contains("private")
                .doesNotContain("no-store");
        assertThat(reponse.getResponse().getContentAsString()).contains("Ventes");
    }

    @Test
    @DisplayName("Même empreinte : 304 sans corps")
    void memeEmpreinte() throws Exception {
        String empreinte =
                mvc.perform(get("/api/nav/my-items")).andReturn().getResponse().getHeader(HttpHeaders.ETAG);

        MvcResult reponse = mvc.perform(get("/api/nav/my-items").header(HttpHeaders.IF_NONE_MATCH, empreinte))
                .andExpect(status().isNotModified())
                .andReturn();

        assertThat(reponse.getResponse().getContentAsByteArray()).isEmpty();
    }

    @Test
    @DisplayName("Menu changé (droits modifiés) : 200 et nouvelle empreinte")
    void menuChange() throws Exception {
        String empreinte =
                mvc.perform(get("/api/nav/my-items")).andReturn().getResponse().getHeader(HttpHeaders.ETAG);
        when(navItemService.buildTreeForRoles(any(), eq("caissier"))).thenReturn(menu("Ventes", "Stock"));

        MvcResult reponse = mvc.perform(get("/api/nav/my-items").header(HttpHeaders.IF_NONE_MATCH, empreinte))
                .andExpect(status().isOk())
                .andReturn();

        assertThat(reponse.getResponse().getHeader(HttpHeaders.ETAG)).isNotEqualTo(empreinte);
        assertThat(reponse.getResponse().getContentAsString()).contains("Stock");
    }

    private static List<NavNodeDTO> menu(String... libelles) {
        return java.util.Arrays.stream(libelles)
                .map(l -> new NavNodeDTO(null, l.toLowerCase(), l, null, null, "/" + l, 0, null, null, List.of(), null))
                .toList();
    }
}
