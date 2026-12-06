package com.kobe.warehouse.service.dashboard.widget;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.kobe.warehouse.security.SecurityUtils;
import com.kobe.warehouse.service.errors.GenericError;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Point d'entrée unique des données de widgets : vérifie les droits, puis délègue au fournisseur. */
@Service
@Transactional(readOnly = true)
public class DashboardWidgetService {

    /**
     * Durée de vie d'une synthèse en cache : assez courte pour que les chiffres du jour restent frais, assez longue
     * pour que plusieurs postes ouverts sur le même accueil ne refassent pas les mêmes agrégats.
     */
    static final Duration DUREE_CACHE_SYNTHESE = Duration.ofMinutes(2);

    private final Cache<CleSynthese, WidgetData> syntheses = Caffeine.newBuilder()
            .expireAfterWrite(DUREE_CACHE_SYNTHESE)
            .maximumSize(200)
            .build();

    private final Map<String, WidgetDataProvider> providers;
    private final WidgetAuthorizationService widgetAuthorizationService;

    public DashboardWidgetService(
            ObjectProvider<WidgetDataProvider> providers, WidgetAuthorizationService widgetAuthorizationService) {
        // toMap refuse les doublons : deux fournisseurs sur la même clé font échouer le démarrage
        this.providers =
                providers.orderedStream().collect(Collectors.toMap(WidgetDataProvider::key, Function.identity()));
        this.widgetAuthorizationService = widgetAuthorizationService;
    }

    /**
     * Tous les widgets autorisés, y compris ceux sans fournisseur : les widgets de mise en page
     * (note, titre) n'ont pas de données. Le front ne propose que ceux qu'il sait afficher.
     */
    public List<AllowedWidgetDTO> findAllowed() {
        return widgetAuthorizationService.findAllowedForCurrentUser();
    }

    /**
     * Les contrôles de {@link #load}, sans charger : widget connu, permis au rôle et inclus dans l'abonnement. L'export de
     * l'accueil les fait pour toutes les tuiles avant d'en charger une, pour refuser l'export en entier.
     */
    public void verifierChargeable(String key) {
        lireFournisseur(key);
        widgetAuthorizationService.checkCanLoad(key);
    }

    /** Vrai pour un widget de données ; faux pour un widget de mise en page (note, titre, bandeau). */
    public boolean aDesDonnees(String key) {
        return providers.containsKey(key);
    }

    public WidgetData load(
            String key, LocalDate startDate, LocalDate endDate, Integer magasinId, Map<String, String> params) {
        WidgetDataProvider provider = lireFournisseur(key);
        widgetAuthorizationService.checkCanLoad(key);
        String login = SecurityUtils.getCurrentUserLogin().orElseThrow();
        WidgetContext context = new WidgetContext(startDate, endDate, magasinId, login);
        if (!provider.miseEnCache()) {
            return provider.load(context, params);
        }
        // Les droits sont vérifiés avant : le cache ne sert qu'un utilisateur autorisé. Le login n'entre pas dans la
        // clé, une synthèse ne dépend pas de qui la demande.
        CleSynthese cle =
                new CleSynthese(key, startDate, endDate, magasinId, params == null ? Map.of() : new TreeMap<>(params));
        return syntheses.get(cle, ignored -> provider.load(context, params));
    }

    private WidgetDataProvider lireFournisseur(String key) {
        WidgetDataProvider provider = providers.get(key);
        if (provider == null) {
            throw new GenericError("Widget inconnu : « %s ».".formatted(key), "widgetInconnu");
        }
        return provider;
    }

    private record CleSynthese(
            String key, LocalDate startDate, LocalDate endDate, Integer magasinId, Map<String, String> params) {}
}
