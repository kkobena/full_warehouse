package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.canceled;
import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.closed;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.formaterEntier;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.domain.enumeration.PaymentStatus;
import com.kobe.warehouse.service.dashboard.ResponsableCommandeDashboardService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Reference;
import com.kobe.warehouse.service.dto.AchatRecordParamDTO;
import com.kobe.warehouse.service.dto.records.AchatRecord;
import com.kobe.warehouse.service.dto.records.VenteByTypeRecord;
import com.kobe.warehouse.service.dto.records.VenteRecord;
import com.kobe.warehouse.service.dto.records.VenteRecordWrapper;
import com.kobe.warehouse.service.dto.report.MargeSummaryDTO;
import com.kobe.warehouse.service.dto.report.StockRotationDTO;
import com.kobe.warehouse.service.dto.report.StockValuationSummaryDTO;
import com.kobe.warehouse.service.dto.report.SupplierPerformanceSummaryDTO;
import com.kobe.warehouse.service.reglement.differe.dto.DiffereSummary;
import com.kobe.warehouse.service.reglement.differe.service.ReglementDiffereService;
import com.kobe.warehouse.service.report.MargeReportService;
import com.kobe.warehouse.service.report.StockRotationReportService;
import com.kobe.warehouse.service.report.StockValuationReportService;
import com.kobe.warehouse.service.report.SupplierPerformanceReportService;
import com.kobe.warehouse.service.report.TiersPayantReportService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stat.DashboardService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Widgets composites : une tuile regroupe plusieurs métriques connexes pour réduire la densité de la
 * grille sans perdre d'informations.
 */
@Configuration
public class CompositeWidgets extends AbstractWidgets {

    private static final int SEUIL_MARGE_BASSE = 10;
    private static final int SEUIL_MARGE_HAUTE = 20;

    public CompositeWidgets(AppConfigurationService appConfigurationService) {
        super(appConfigurationService);
    }

    /**
     * L'activité de vente en une tuile : CA net comparé à la période de référence <b>et</b> à l'an dernier, marge,
     * taux, panier, nombre de ventes, annulations, et la part comptant / tiers payant. Remplace ca-net, ca-vs-n1,
     * marge-brute, panier-moyen, ventes-annulees et ventes-par-type, qui répétaient les mêmes chiffres.
     */
    @Bean
    WidgetDataProvider syntheseActiviteWidget(DashboardService dashboardService) {
        return WidgetDataProvider.enCache("synthese-activite", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            LocalDateTime maintenant = LocalDateTime.now();
            VenteRecordWrapper wrapper = dashboardService.getPeridiqueCa(period.toVenteParam());
            VenteRecord current = closed(wrapper);
            Reference reference = period.reference(maintenant, WidgetPeriods.comparaison(params));
            VenteRecord previous = closed(dashboardService.getPeridiqueCa(reference.toVenteParam()));
            boolean sansVente = zeroIfNull(previous.saleCount()) == 0;
            VenteRecord anneePrecedente = VentesCalculs.anneePrecedente(dashboardService, period, maintenant);
            VenteRecord annulees = canceled(wrapper);
            int net = zeroIfNull(current.netAmount());
            double taux = net > 0 ? current.marge() * 100.0 / net : 0;

            List<VenteByTypeRecord> parType = dashboardService.getCaGroupingByType(period.toVenteParam());
            List<WidgetData.Kpi.Part> repartition = parType.stream()
                    .filter(r -> !VentesCalculs.TYPE_DEPOT.equals(r.typeVente()) && r.venteRecord() != null)
                    .map(r -> new WidgetData.Kpi.Part(
                            VentesCalculs.TYPES_VENTE.getOrDefault(r.typeVente(), r.typeVente()),
                            zeroIfNull(r.venteRecord().netAmount())))
                    .toList();
            String depot = parType.stream()
                    .filter(r -> VentesCalculs.TYPE_DEPOT.equals(r.typeVente()) && r.venteRecord() != null)
                    .filter(r -> zeroIfNull(r.venteRecord().saleCount()) > 0)
                    .findFirst()
                    .map(r -> " · dépôt (hors CA) " + amount(r.venteRecord().netAmount()))
                    .orElse("");

            return new WidgetData.Kpi(
                    net,
                    sansVente ? null : zeroIfNull(previous.netAmount()),
                    devise(),
                    "%s annulation(s) · %s%s"
                            .formatted(formaterEntier(annulees.saleCount()), amount(annulees.netAmount()), depot),
                    reference.libelle(sansVente),
                    // Marge, panier et nombre de ventes évoluent contre la même période comparée que le CA.
                    List.of(
                            new WidgetData.Kpi.Secondary(
                                    "Marge brute", current.marge(), devise(), sansVente ? null : previous.marge()),
                            new WidgetData.Kpi.Secondary("Taux marge", taux, "%"),
                            new WidgetData.Kpi.Secondary(
                                    "Panier HT",
                                    current.panierMoyen(),
                                    devise(),
                                    sansVente ? null : previous.panierMoyen()),
                            new WidgetData.Kpi.Secondary(
                                    "Ventes",
                                    zeroIfNull(current.saleCount()),
                                    null,
                                    sansVente ? null : zeroIfNull(previous.saleCount()))),
                    null,
                    List.of(new WidgetData.Kpi.Comparaison(
                            "vs l'an dernier",
                            zeroIfNull(anneePrecedente.saleCount()) == 0
                                    ? null
                                    : zeroIfNull(anneePrecedente.netAmount()))),
                    repartition);
        });
    }

    /**
     * La santé du stock : sa valeur au prix d'achat HT, et ce qui la menace — la valeur qui périme dans les six mois,
     * celle qui dort, la rotation moyenne. Remplace stock-valorise, peremptions-valorisees et rotation-stock.
     */
    @Bean
    WidgetDataProvider santeStockWidget(
            StockValuationReportService stockService,
            ResponsableCommandeDashboardService commandeService,
            StockRotationReportService rotationService) {
        return WidgetDataProvider.enCache("sante-stock", (context, params) -> {
            StockValuationSummaryDTO stock = stockService.getStockValuationSummary();
            var peremptions = commandeService.getPeremptions();
            if (stock == null) {
                return new WidgetData.Kpi(null, null, devise(), null);
            }
            long valeurDormante = rotationService.getSlowMovingProducts().stream()
                    .map(StockRotationDTO::stockValue)
                    .filter(java.util.Objects::nonNull)
                    .mapToLong(Long::longValue)
                    .sum();
            Double rotation = commandeService.getRotationStock().rotationMoyenne();
            double tauxMarge = stock.averageMarginPercentage() == null
                    ? 0
                    : stock.averageMarginPercentage().doubleValue();
            return new WidgetData.Kpi(
                    zeroIfNull(stock.totalPurchaseValue()),
                    null,
                    devise(),
                    String.format(
                            Locale.FRANCE,
                            "%s référence(s) · marge potentielle %.1f %%",
                            formaterEntier(stock.totalProducts()),
                            tauxMarge),
                    null,
                    // Toutes au prix d'achat HT, comme la valeur du stock : elles s'en lisent comme des parts.
                    List.of(
                            new WidgetData.Kpi.Secondary(
                                    "Périme sous 6 mois", zeroIfNull(peremptions.valeurTotale()), devise()),
                            new WidgetData.Kpi.Secondary("Dort en rayon", valeurDormante, devise()),
                            // La même règle que la tuile « Rotation du stock » (`rotationStockWidget`)
                            WidgetData.Kpi.Secondary.decrite(
                                    "Rotation / an",
                                    rotation == null ? 0 : rotation,
                                    "×",
                                    "Ventes des 12 derniers mois rapportées au stock, en quantités. Rapide : plus de 4 fois par an ; lente : moins de 2.")),
                    null);
        });
    }

    /**
     * Achats de la période + commandes en attente + qualité fournisseurs.
     * Remplace achats-periode, commandes-en-cours et qualite-fournisseurs séparés.
     */
    @Bean
    WidgetDataProvider syntheseAchatsWidget(
            DashboardService dashboardService,
            ResponsableCommandeDashboardService commandeService,
            SupplierPerformanceReportService supplierService) {
        return WidgetDataProvider.enCache("synthese-achats", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            AchatRecord current = dashboardService.getAchatPeriode(achatParam(period));
            // Même période de comparaison que les ventes (journées entières : les achats ne se comparent pas à l'heure)
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            AchatRecord previous = dashboardService.getAchatPeriode(achatParam(reference.period()));
            var commandes = commandeService.getCommandesEnCours();
            SupplierPerformanceSummaryDTO qualite = supplierService.getSupplierPerformanceSummary();
            double conformite = qualite == null || qualite.avgConformityRate() == null
                    ? 0
                    : qualite.avgConformityRate().doubleValue();
            return new WidgetData.Kpi(
                    receipt(current),
                    receipt(previous),
                    devise(),
                    current == null
                            ? null
                            : "%s réception(s) · %s commande(s) à réceptionner"
                                    .formatted(
                                            formaterEntier(current.achatCount()),
                                            formaterEntier(commandes.aReceptionner())),
                    "vs " + reference.dates(),
                    List.of(
                            new WidgetData.Kpi.Secondary(
                                    "Commandes en cours", zeroIfNull(commandes.totalMontant()), devise()),
                            new WidgetData.Kpi.Secondary("Qualité fournisseurs", conformite, "%")),
                    null);
        });
    }

    /**
     * Différés clients + marge 12 mois + créances tiers payant : le bilan financier de l'officine.
     * Remplace differes-encours, marge-12-mois et donne un aperçu des créances TP.
     */
    @Bean
    WidgetDataProvider bilanFinancesWidget(
            ReglementDiffereService differesService,
            MargeReportService margeService,
            TiersPayantReportService creancesService) {
        return WidgetDataProvider.enCache("bilan-finances", (context, params) -> {
            DiffereSummary differes = differesService.getDiffereSummary(null, Set.of(PaymentStatus.IMPAYE));
            MargeSummaryDTO marge = margeService.getMargeSummary(null, SEUIL_MARGE_BASSE, SEUIL_MARGE_HAUTE);
            long totalCreances = safe(creancesService.getCreancesSummary()).stream()
                    .mapToLong(c -> zeroIfNull(c.montantEncours()))
                    .sum();
            long differesRest = differes == null ? 0L : zeroIfNull(differes.rest());
            double tauxMarge = marge == null || marge.tauxMargeMoyen() == null
                    ? 0
                    : marge.tauxMargeMoyen().doubleValue();
            long creancesPlus90 = safe(creancesService.getCreancesSummary()).stream()
                    .mapToLong(c -> zeroIfNull(c.montantPlusDe90Jours()))
                    .sum();
            // Ce qui reste à encaisser en tête, réparti entre tiers payant et différés ; la marge sur douze mois
            // glissants en secondaire (ex-« Marge sur 12 mois »).
            return new WidgetData.Kpi(
                    totalCreances + differesRest,
                    null,
                    devise(),
                    differes == null
                            ? null
                            : "Différés : accordé %s · remboursé %s"
                                    .formatted(amount(differes.saleAmount()), amount(differes.paidAmount())),
                    null,
                    List.of(
                            new WidgetData.Kpi.Secondary(
                                    "Marge 12 mois", marge == null ? null : marge.margeBruteGlobale(), devise()),
                            new WidgetData.Kpi.Secondary("Taux marge", tauxMarge, "%"),
                            new WidgetData.Kpi.Secondary("Créances > 90 j", creancesPlus90, devise())),
                    null,
                    null,
                    List.of(
                            new WidgetData.Kpi.Part("Tiers payant", totalCreances),
                            new WidgetData.Kpi.Part("Différés clients", differesRest)));
        });
    }

    private static AchatRecordParamDTO achatParam(Period period) {
        AchatRecordParamDTO param = new AchatRecordParamDTO();
        param.setFromDate(period.start());
        param.setToDate(period.end());
        return param;
    }

    private static long receipt(AchatRecord record) {
        return record == null ? 0L : zeroIfNull(record.receiptAmount());
    }

    private static <T> List<T> safe(List<T> list) {
        return list == null ? List.of() : list;
    }
}
