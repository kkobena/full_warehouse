package com.kobe.warehouse.web.rest;

import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.dto.metriques.MetriquesInstantDTO;
import com.kobe.warehouse.service.dto.metriques.ReleveHistoriqueDTO;
import com.kobe.warehouse.service.observability.MetriquesService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Métriques du poste pour l'écran de supervision.
 *
 * <p>L'écran ne tape pas {@code /management/**} : ces URL rendent le format brut d'Actuator, et le
 * front devrait y porter lui-même le jeton puisque l'intercepteur ne vise que {@code /api/**}. Le
 * backend lit donc le registre et rend ce que l'écran affiche. Les URL d'Actuator restent ouvertes
 * à l'exploitation en ligne de commande.
 */
@RestController
@RequestMapping("/api")
@RequiresNavAccess("metriques")
public class MetriquesResource {

    private static final int JOURS_PAR_DEFAUT = 30;
    private static final int JOURS_MAX = 370;

    private final MetriquesService metriquesService;

    public MetriquesResource(MetriquesService metriquesService) {
        this.metriquesService = metriquesService;
    }

    @GetMapping("/metriques")
    public MetriquesInstantDTO lireMetriques() {
        return this.metriquesService.lireInstant();
    }

    /** Le relevé garde douze mois : au-delà, la fenêtre demandée est ramenée à ce qui existe. */
    @GetMapping("/metriques/historique")
    public List<ReleveHistoriqueDTO> lireHistorique(@RequestParam(defaultValue = "30") int jours) {
        return this.metriquesService.lireHistorique(Math.clamp(jours, 1, JOURS_MAX));
    }
}
