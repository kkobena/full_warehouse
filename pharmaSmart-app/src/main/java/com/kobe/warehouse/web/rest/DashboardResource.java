package com.kobe.warehouse.web.rest;

import com.kobe.warehouse.security.navaccess.NavAccessExempt;
import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.DashboardAlertService;
import com.kobe.warehouse.service.dto.*;
import com.kobe.warehouse.service.dto.records.AchatRecord;
import com.kobe.warehouse.service.dto.records.VenteByTypeRecord;
import com.kobe.warehouse.service.dto.records.VenteModePaimentRecord;
import com.kobe.warehouse.service.dto.records.VentePeriodeRecord;
import com.kobe.warehouse.service.dto.records.VenteRecordWrapper;
import com.kobe.warehouse.service.stat.DashboardService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiresNavAccess({"ventes.kpi", "rapport-ventes", "comptabilite"})
public class DashboardResource {

    private final DashboardService dashboardService;
    private final DashboardAlertService dashboardAlertService;

    public DashboardResource(DashboardService dashboardService, DashboardAlertService dashboardAlertService) {
        this.dashboardService = dashboardService;
        this.dashboardAlertService = dashboardAlertService;
    }

    @GetMapping("/dashboard/ca")
    public ResponseEntity<VenteRecordWrapper> getCa(@Valid VenteRecordParamDTO venteRecordParam) {
        return ResponseEntity.ok().body(dashboardService.getPeridiqueCa(venteRecordParam));
    }

    @GetMapping("/dashboard/ca-achats")
    public ResponseEntity<AchatRecord> getCaAchats(@Valid AchatRecordParamDTO achatRecordParam) {
        return ResponseEntity.ok().body(dashboardService.getAchatPeriode(achatRecordParam));
    }

    @GetMapping("/dashboard/ca-by-type-vente")
    public ResponseEntity<List<VenteByTypeRecord>> getCaByTypeVente(@Valid VenteRecordParamDTO venteRecordParam) {
        return ResponseEntity.ok().body(dashboardService.getCaGroupingByType(venteRecordParam));
    }

    @GetMapping("/dashboard/ca-by-mode-paiment")
    public ResponseEntity<List<VenteModePaimentRecord>> getCaByModePaiment(
            @Valid VenteRecordParamDTO venteRecordParam) {
        return ResponseEntity.ok().body(dashboardService.getCaGroupingByPaimentMode(venteRecordParam));
    }

    @GetMapping("/dashboard/ca-by-periode")
    public ResponseEntity<List<VentePeriodeRecord>> getCaGroupingByPeriode(
            @Valid VenteRecordParamDTO venteRecordParam) {
        return ResponseEntity.ok().body(dashboardService.getCaGroupingByPeriode(venteRecordParam));
    }

    /**
     * GET /dashboard/alert-counts : Get all dashboard alert counts
     * Returns counts for: péremptions, ruptures stock, entrées stock, ajustements, modifications prix
     *
     * @return the ResponseEntity with status 200 (OK) and the alert counts in body
     */
    @GetMapping("/dashboard/alert-counts")
    @NavAccessExempt("compteurs d'alertes des badges de la barre de navigation, pour tous les rôles")
    public ResponseEntity<DashboardAlertCountDTO> getAlertCounts() {
        return ResponseEntity.ok().body(dashboardAlertService.getAlertCounts());
    }

    /**
     * POST /dashboard/alert-counts/verification : « Vérifier maintenant » du panneau d'alertes.
     * Recompte sans le cache, après avoir rafraîchi les alertes de stock (au plus une fois par minute).
     */
    @PostMapping("/dashboard/alert-counts/verification")
    @NavAccessExempt("vérification à la demande des compteurs d'alertes, ouverte aux mêmes rôles que leur lecture")
    public ResponseEntity<DashboardAlertCountDTO> verifierAlertCounts() {
        return ResponseEntity.ok().body(dashboardAlertService.verifierMaintenant());
    }
}
