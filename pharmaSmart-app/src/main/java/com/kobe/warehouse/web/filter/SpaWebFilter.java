package com.kobe.warehouse.web.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class SpaWebFilter extends OncePerRequestFilter {

    /**
     * Forwards any unmapped paths (except those containing a period) to the client
     * {@code index.html}.
     */
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (estRouteDuClient(chemin(request))) {
            request.getRequestDispatcher("/index.html").forward(request, response);
            return;
        }

        filterChain.doFilter(request, response);
    }

    /**
     * Route de l'application Angular ({@code /login}, {@code /sales-home}…) : tout chemin hors API
     * et sans point (un point désigne un fichier statique). Seul critère, partagé avec la chaîne de
     * sécurité : ce filtre, enregistré comme {@code @Component}, passe APRÈS Spring Security ; sans
     * règle qui laisse passer ces chemins, un lien direct ou un rechargement de page recevait un 401
     * avant d'atteindre {@code index.html}.
     */
    public static boolean estRouteDuClient(String path) {
        return !path.startsWith("/api")
                && !path.startsWith("/management")
                && !path.startsWith("/v3/api-docs")
                && !path.contains(".")
                && path.matches("/(.*)");
    }

    /** La même règle, pour un matcher de la chaîne de sécurité (requêtes de lecture seulement). */
    public static boolean estRouteDuClient(HttpServletRequest request) {
        String methode = request.getMethod();
        return ("GET".equals(methode) || "HEAD".equals(methode)) && estRouteDuClient(chemin(request));
    }

    // Request URI includes the contextPath if any, removed it.
    private static String chemin(HttpServletRequest request) {
        return request.getRequestURI().substring(request.getContextPath().length());
    }
}
