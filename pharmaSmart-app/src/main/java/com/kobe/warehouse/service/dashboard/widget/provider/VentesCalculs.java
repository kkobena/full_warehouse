package com.kobe.warehouse.service.dashboard.widget.provider;

import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dto.records.VenteRecord;
import com.kobe.warehouse.service.dto.records.VenteRecordWrapper;
import com.kobe.warehouse.service.stat.DashboardService;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

/** Calculs de vente partagés par les widgets atomiques et composites : une seule définition de « l'an dernier ». */
final class VentesCalculs {

    /** Le dépôt est un transfert, hors CA déclaré : jamais une part du CA. */
    static final String TYPE_DEPOT = "VenteDepot";

    static final Map<String, String> TYPES_VENTE =
            Map.of("CashSale", "Comptant", "ThirdPartySales", "Tiers payant", TYPE_DEPOT, "Dépôt");

    private VentesCalculs() {}

    /** Ventes clôturées des mêmes dates l'an dernier ; pour la journée en cours, jusqu'à la même heure. */
    static VenteRecord anneePrecedente(DashboardService dashboardService, Period period, LocalDateTime maintenant) {
        Period anneePrecedente =
                new Period(period.start().minusYears(1), period.end().minusYears(1));
        var param = anneePrecedente.toVenteParam();
        if (period.end().equals(maintenant.toLocalDate())) {
            param.setHeureMax(maintenant.toLocalTime().withSecond(0).withNano(0));
        }
        return closed(dashboardService.getPeridiqueCa(param));
    }

    static VenteRecord closed(VenteRecordWrapper wrapper) {
        return Optional.ofNullable(wrapper).map(VenteRecordWrapper::close).orElse(WidgetFormat.EMPTY_VENTE);
    }

    static VenteRecord canceled(VenteRecordWrapper wrapper) {
        return Optional.ofNullable(wrapper).map(VenteRecordWrapper::canceled).orElse(WidgetFormat.EMPTY_VENTE);
    }
}
