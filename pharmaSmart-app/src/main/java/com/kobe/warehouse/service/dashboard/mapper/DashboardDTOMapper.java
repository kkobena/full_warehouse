package com.kobe.warehouse.service.dashboard.mapper;

import com.kobe.warehouse.domain.enumeration.StockAlertType;
import com.kobe.warehouse.service.dto.dashboard.AnalyseABCDTO;
import com.kobe.warehouse.service.dto.dashboard.PerformanceFournisseurDTO;
import com.kobe.warehouse.service.dto.dashboard.StockAlertsDTO;
import com.kobe.warehouse.service.dto.report.ABCParetoSummaryDTO;
import com.kobe.warehouse.service.dto.report.StockAlertDTO;
import com.kobe.warehouse.service.dto.report.SupplierPerformanceDTO;
import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Component;

/**
 * Mapper pour convertir les DTOs des services report vers les DTOs des dashboards
 */
@Component
public class DashboardDTOMapper {

    /**
     * Convertit un Map de compteurs d'alertes vers StockAlertsDTO
     *
     * @param alertsByType List d'alertes groupées par type
     * @return StockAlertsDTO pour le dashboard
     */
    public StockAlertsDTO toStockAlertsDTO(List<StockAlertDTO> alertsByType) {
        long rupture = alertsByType.stream()
                .filter(alert -> alert.alertType() == StockAlertType.RUPTURE)
                .count();

        long alerte = alertsByType.stream()
                .filter(alert -> alert.alertType() == StockAlertType.ALERTE)
                .count();

        long peremption = alertsByType.stream()
                .filter(alert -> alert.alertType() == StockAlertType.PEREMPTION)
                .count();

        // Pour bientôt en rupture, on compte les produits avec stock < seuil * 1.5
        // Cette info n'est pas dans StockAlertDTO, on la laisse à 0 pour l'instant
        // ou on peut la calculer séparément
        Integer bientotEnRupture = 0;

        return new StockAlertsDTO(
                (int) rupture, (int) alerte, bientotEnRupture, (int)
                        peremption // réassort stock rayon (approximation avec péremption)
                );
    }

    /**
     * Convertit ABCParetoSummaryDTO vers AnalyseABCDTO
     *
     * @param summary ABCParetoSummaryDTO du service report
     * @return AnalyseABCDTO pour le dashboard
     */
    public AnalyseABCDTO toAnalyseABCDTO(ABCParetoSummaryDTO summary) {
        if (summary == null) {
            return null;
        }

        // La classification compte cinq classes ; le tableau en garde trois, face aux repères 80/15/5 de
        // Pareto. A+ (les vitaux, le haut du classement) rejoint A, D (le bas) rejoint C : les laisser de
        // côté retirait du tableau les meilleures ventes de l'officine.
        return new AnalyseABCDTO(
                classeABC(
                        summary.nbProduitsAPlus(),
                        summary.nbProduitsA(),
                        summary.pctCaClasseAPlus(),
                        summary.pctCaClasseA(),
                        summary.caClasseAPlus(),
                        summary.caClasseA(),
                        80.0), // Repère de Pareto pour la classe A
                classeABC(summary.nbProduitsB(), null, summary.pctCaClasseB(), null, summary.caClasseB(), null, 15.0),
                classeABC(
                        summary.nbProduitsC(),
                        summary.nbProduitsD(),
                        summary.pctCaClasseC(),
                        summary.pctCaClasseD(),
                        summary.caClasseC(),
                        summary.caClasseD(),
                        5.0));
    }

    /** Une ligne du tableau ABC, somme de deux classes de la classification (la seconde peut manquer). */
    private static AnalyseABCDTO.ClasseABCItem classeABC(
            Integer nb1, Integer nb2, BigDecimal pct1, BigDecimal pct2, Long ca1, Long ca2, double repere) {
        return new AnalyseABCDTO.ClasseABCItem(
                Objects.requireNonNullElse(nb1, 0) + Objects.requireNonNullElse(nb2, 0),
                Objects.requireNonNullElse(pct1, BigDecimal.ZERO)
                        .add(Objects.requireNonNullElse(pct2, BigDecimal.ZERO))
                        .doubleValue(),
                repere,
                Objects.requireNonNullElse(ca1, 0L) + Objects.requireNonNullElse(ca2, 0L));
    }

    /**
     * Convertit SupplierPerformanceDTO vers PerformanceFournisseurDTO
     *
     * @param supplierPerf SupplierPerformanceDTO du service report
     * @return PerformanceFournisseurDTO pour le dashboard
     */
    public PerformanceFournisseurDTO toPerformanceFournisseurDTO(SupplierPerformanceDTO supplierPerf) {
        if (supplierPerf == null) {
            return null;
        }

        // Calculer une note sur 5 basée sur le score de performance
        int note = noteSur5(supplierPerf.performanceScore());

        return new PerformanceFournisseurDTO(
                supplierPerf.fournisseurId().longValue(),
                supplierPerf.fournisseurName(),
                supplierPerf.nbOrdersLast12Months(),
                supplierPerf.avgDeliveryDays() != null
                        ? supplierPerf.avgDeliveryDays().doubleValue()
                        : 0.0,
                supplierPerf.conformityRatePct() != null
                        ? supplierPerf.conformityRatePct().doubleValue()
                        : 0.0,
                supplierPerf.purchaseAmountLast12Months(),
                note);
    }

    /**
     * Convertit une liste de SupplierPerformanceDTO vers une liste de PerformanceFournisseurDTO
     */
    public List<PerformanceFournisseurDTO> toPerformanceFournisseurDTOList(List<SupplierPerformanceDTO> suppliers) {
        return suppliers.stream().map(this::toPerformanceFournisseurDTO).toList();
    }

    /**
     * Calcule une note sur 5 basée sur un score de performance
     *
     * @param performanceScore Score de performance (0-100)
     * @return Note de 1 à 5
     */
    public static int noteSur5(java.math.BigDecimal performanceScore) {
        if (performanceScore == null) {
            return 3; // Note moyenne par défaut
        }

        double score = performanceScore.doubleValue();
        if (score >= 90) return 5;
        if (score >= 75) return 4;
        if (score >= 60) return 3;
        if (score >= 40) return 2;
        return 1;
    }
}
