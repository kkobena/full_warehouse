package com.kobe.warehouse.config;

import static org.springframework.security.config.Customizer.withDefaults;

import com.kobe.warehouse.security.AuthoritiesConstants;
import com.kobe.warehouse.security.jwt.JwtAuthenticationConverter;
import com.kobe.warehouse.web.filter.SpaWebFilter;
import org.springframework.boot.security.autoconfigure.web.servlet.PathRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;

@Configuration
@EnableMethodSecurity(securedEnabled = true)
public class SecurityConfiguration {

    private final LogProperties logProperties;
    private final JwtAuthenticationConverter jwtAuthenticationConverter;
    private final Environment environment;

    public SecurityConfiguration(
            LogProperties logProperties,
            JwtAuthenticationConverter jwtAuthenticationConverter,
            Environment environment) {
        this.logProperties = logProperties;
        this.jwtAuthenticationConverter = jwtAuthenticationConverter;
        this.environment = environment;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authenticationConfiguration) {
        return authenticationConfiguration.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) {
        http.cors(withDefaults())
                // Disable CSRF for stateless JWT authentication
                .csrf(AbstractHttpConfigurer::disable)
                // Stateless session management (no server-side sessions)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Security headers
                .headers(
                        headers -> headers.contentSecurityPolicy(csp -> csp.policyDirectives(
                                        logProperties.getSecurity().getContentSecurityPolicy()))
                                .frameOptions(HeadersConfigurer.FrameOptionsConfig::sameOrigin)
                                .referrerPolicy(referrer -> referrer.policy(
                                        ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                                .permissionsPolicyHeader(
                                        permissions -> permissions.policy(
                                                "camera=(), fullscreen=(self), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), sync-xhr=()")))
                // Apply to all requests
                .securityMatcher(request -> true)
                // Authorization rules
                .authorizeHttpRequests(authz -> authz
                        // Public endpoints
                        .requestMatchers(
                                PathRequest.toStaticResources().atCommonLocations(),
                                request -> request.getRequestURI()
                                        .matches(".*\\.(js|txt|json|map|css|ttf|woff2|eot|woff|ico|png|svg|webapp)$"),
                                request -> request.getRequestURI().startsWith("/app/"),
                                request -> request.getRequestURI().startsWith("/i18n/"),
                                request -> request.getRequestURI().startsWith("/content/"),
                                request -> request.getRequestURI().startsWith("/api/auth/"), // JWT login endpoint
                                request -> request.getRequestURI().equals("/api/register"),
                                request -> request.getRequestURI().equals("/api/activate"),
                                request -> request.getRequestURI().equals("/api/account/reset-password/init"),
                                request -> request.getRequestURI().equals("/api/account/reset-password/finish"),
                                // Relais de mise à jour des postes clients : l'updater interroge cet
                                // endpoint au démarrage du poste, avant toute session, et n'a aucun jeton à
                                // présenter. En lecture seule, sur le LAN de l'officine, et l'intégrité de
                                // ce qui est téléchargé repose sur la signature minisign, pas sur l'accès.
                                request -> request.getRequestURI().startsWith("/api/updates/"),
                                request -> request.getRequestURI().equals("/management/health"),
                                request -> request.getRequestURI().startsWith("/management/health/"),
                                request -> request.getRequestURI().equals("/management/info"),
                                request -> request.getRequestURI().equals("/index.html"),
                                request -> request.getRequestURI().equals("/"))
                        .permitAll()
                        // La description de l'API en donne la carte complète : publique en dev
                        // seulement, réservée à l'administrateur ailleurs.
                        .requestMatchers(
                                request -> request.getRequestURI().startsWith("/swagger-ui/"),
                                request -> request.getRequestURI().startsWith("/v3/api-docs"))
                        .access((authentication, context) ->
                                new AuthorizationDecision(environment.matchesProfiles("dev")
                                        || authentication.get().getAuthorities().stream()
                                                .anyMatch(a -> AuthoritiesConstants.ADMIN.equals(a.getAuthority()))))
                        // Admin-only endpoints (excluding public health/info endpoints)
                        .requestMatchers(request -> request.getRequestURI().startsWith("/api/admin/"), request -> {
                            String uri = request.getRequestURI();
                            return (uri.startsWith("/management/")
                                    && !uri.equals("/management/health")
                                    && !uri.startsWith("/management/health/"));
                        })
                        .hasAuthority(AuthoritiesConstants.ADMIN)
                        // All other /api/** endpoints require authentication
                        .requestMatchers(request -> request.getRequestURI().startsWith("/api/"))
                        .authenticated()
                        // Routes de l'application Angular (lien direct, rechargement de page) : servies par
                        // index.html via SpaWebFilter, qui passe APRÈS cette chaîne. Sans cette règle, elles
                        // ne correspondaient à rien et recevaient un 401 — l'application conteneurisée ne
                        // s'ouvrait que depuis « / ». En dernier : les règles précédentes gardent la main.
                        .requestMatchers(SpaWebFilter::estRouteDuClient)
                        .permitAll())
                // Return 401 Unauthorized for unauthenticated API requests
                .exceptionHandling(exceptionHandling -> exceptionHandling.defaultAuthenticationEntryPointFor(
                        new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                        request -> request.getRequestURI().startsWith("/api/")))
                // OAuth2 Resource Server: Validate JWT tokens
                .oauth2ResourceServer(
                        oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter)));
        return http.build();
    }
}
