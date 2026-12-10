package com.kobe.warehouse.service.observability;

import com.kobe.warehouse.service.dto.metriques.MetriquesInstantDTO;
import com.kobe.warehouse.service.dto.metriques.ReleveHistoriqueDTO;
import java.util.List;

/** Lecture des métriques pour l'écran de supervision. */
public interface MetriquesService {
    /** État du registre depuis le démarrage. */
    MetriquesInstantDTO lireInstant();

    /** Relevés horaires des derniers jours, du plus ancien au plus récent. */
    List<ReleveHistoriqueDTO> lireHistorique(int jours);
}
