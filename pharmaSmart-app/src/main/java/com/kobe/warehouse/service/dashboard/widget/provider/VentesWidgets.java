package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.TYPES_VENTE;
import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.TYPE_DEPOT;
import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.canceled;
import static com.kobe.warehouse.service.dashboard.widget.provider.VentesCalculs.closed;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.CHAMP_CODE;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.ENTETE_CODE;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.buildRow;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.codeProduit;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.formaterEntier;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.service.TiersPayantService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.SeriesItem;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Reference;
import com.kobe.warehouse.service.dto.OrderBy;
import com.kobe.warehouse.service.dto.ProduitRecordParamDTO;
import com.kobe.warehouse.service.dto.VenteRecordParamDTO;
import com.kobe.warehouse.service.dto.records.VenteModePaimentRecord;
import com.kobe.warehouse.service.dto.records.VenteRecord;
import com.kobe.warehouse.service.dto.report.DashboardCAEvolutionDTO;
import com.kobe.warehouse.service.report.DashboardCAService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stat.DashboardService;
import com.kobe.warehouse.service.stat.ProductStatService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.PageRequest;

/**
 * Widgets « Ventes » : chiffre d'affaires, marge, panier, répartitions et meilleures ventes.
 */
@Configuration
public class VentesWidgets extends AbstractWidgets {

    private static final int PARETO_MAX_LIGNES = 100;

    public VentesWidgets(AppConfigurationService appConfigurationService) {
        super(appConfigurationService);
    }

    @Bean
    WidgetDataProvider caNetWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("ca-net", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            VenteRecord current = closed(dashboardService.getPeridiqueCa(period.toVenteParam()));
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            VenteRecord previous = closed(dashboardService.getPeridiqueCa(reference.toVenteParam()));
            // Officine fermée ce jour-là : pas d'évolution à calculer, le libellé le dit.
            boolean sansVente = zeroIfNull(previous.saleCount()) == 0;
            int net = zeroIfNull(current.netAmount());
            double tauxMarge = net > 0 ? current.marge() * 100.0 / net : 0;
            return new WidgetData.Kpi(
                    net,
                    sansVente ? null : zeroIfNull(previous.netAmount()),
                    devise(),
                    null,
                    reference.libelle(sansVente),
                    List.of(
                            new WidgetData.Kpi.Secondary("Ventes", zeroIfNull(current.saleCount()), null),
                            new WidgetData.Kpi.Secondary("Taux marge", tauxMarge, "%"),
                            new WidgetData.Kpi.Secondary("Panier HT", current.panierMoyen(), devise())),
                    null);
        });
    }

    /**
     * CA de la période comparé aux mêmes dates de l'année précédente : neutralise la saisonnalité.
     */
    @Bean
    WidgetDataProvider caVsN1Widget(DashboardService dashboardService) {
        return WidgetDataProvider.of("ca-vs-n1", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            VenteRecord current = closed(dashboardService.getPeridiqueCa(period.toVenteParam()));
            VenteRecord previous = VentesCalculs.anneePrecedente(dashboardService, period, LocalDateTime.now());
            return new WidgetData.Kpi(
                    zeroIfNull(current.netAmount()),
                    zeroIfNull(previous.netAmount()),
                    devise(),
                    "%s l'an dernier aux mêmes dates".formatted(amount(previous.netAmount())),
                    "vs l'an dernier");
        });
    }

    @Bean
    WidgetDataProvider margeBruteWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("marge-brute", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            VenteRecord current = closed(dashboardService.getPeridiqueCa(period.toVenteParam()));
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            VenteRecord previous = closed(dashboardService.getPeridiqueCa(reference.toVenteParam()));
            // Officine fermée ce jour-là : pas d'évolution à calculer, le libellé le dit.
            boolean sansVente = zeroIfNull(previous.saleCount()) == 0;
            int net = zeroIfNull(current.netAmount());
            double taux = net > 0 ? current.marge() * 100.0 / net : 0;
            String detail = String.format(Locale.FRANCE, "%.1f %% · coût %s", taux, amount(current.costAmount()));
            return new WidgetData.Kpi(
                    current.marge(),
                    sansVente ? null : previous.marge(),
                    devise(),
                    detail,
                    reference.libelle(sansVente),
                    List.of(new WidgetData.Kpi.Secondary("Coût d'achat", current.costAmount(), devise())),
                    null);
        });
    }

    @Bean
    WidgetDataProvider panierMoyenWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("panier-moyen", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            VenteRecord current = closed(dashboardService.getPeridiqueCa(period.toVenteParam()));
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            VenteRecord previous = closed(dashboardService.getPeridiqueCa(reference.toVenteParam()));
            // Officine fermée ce jour-là : pas d'évolution à calculer, le libellé le dit.
            boolean sansVente = zeroIfNull(previous.saleCount()) == 0;
            return new WidgetData.Kpi(
                    current.panierMoyen(),
                    sansVente ? null : previous.panierMoyen(),
                    devise(),
                    "HT",
                    reference.libelle(sansVente),
                    List.of(
                            new WidgetData.Kpi.Secondary("Ventes", zeroIfNull(current.saleCount()), null),
                            new WidgetData.Kpi.Secondary("CA net", zeroIfNull(current.netAmount()), devise())),
                    null);
        });
    }

    @Bean
    WidgetDataProvider ventesAnnuleesWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("ventes-annulees", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            VenteRecord current = canceled(dashboardService.getPeridiqueCa(period.toVenteParam()));
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            VenteRecord previous = canceled(dashboardService.getPeridiqueCa(reference.toVenteParam()));
            return new WidgetData.Kpi(
                    zeroIfNull(current.netAmount()),
                    zeroIfNull(previous.netAmount()),
                    devise(),
                    "%s vente(s) annulée(s)".formatted(formaterEntier(current.saleCount())),
                    reference.libelle(false));
        });
    }

    @Bean
    WidgetDataProvider ventesParTypeWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("ventes-par-type", (context, params) -> {
            var tous = dashboardService.getCaGroupingByType(
                    WidgetPeriods.of(context).toVenteParam());
            // Le dépôt est un transfert, hors CA déclaré : il n'est pas une part du CA, il est mentionné à part.
            var records =
                    tous.stream().filter(r -> !TYPE_DEPOT.equals(r.typeVente())).toList();
            String footer = tous.stream()
                    .filter(r -> TYPE_DEPOT.equals(r.typeVente()) && r.venteRecord() != null)
                    .findFirst()
                    .filter(r -> zeroIfNull(r.venteRecord().saleCount()) > 0)
                    .map(r -> "Ventes dépôt (hors CA) : %s · %s vente(s)"
                            .formatted(
                                    amount(zeroIfNull(r.venteRecord().netAmount())),
                                    formaterEntier(r.venteRecord().saleCount())))
                    .orElse(null);
            List<String> labels = records.stream()
                    .map(r -> TYPES_VENTE.getOrDefault(r.typeVente(), r.typeVente()))
                    .toList();
            List<Integer> values = records.stream()
                    .map(r -> zeroIfNull(r.venteRecord().netAmount()))
                    .toList();
            return new WidgetData.Series(labels, List.of(new SeriesItem("CA net", values)), footer);
        });
    }

    @Bean
    WidgetDataProvider modesReglementWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("modes-reglement", (context, params) -> {
            var records = dashboardService.getCaGroupingByPaimentMode(
                    WidgetPeriods.of(context).toVenteParam());
            List<String> labels =
                    records.stream().map(VenteModePaimentRecord::libelle).toList();
            List<Integer> values =
                    records.stream().map(r -> zeroIfNull(r.paidAmount())).toList();
            return new WidgetData.Series(labels, List.of(new SeriesItem("Montant encaissé", values)), null);
        });
    }

    @Bean
    WidgetDataProvider caEvolutionWidget(DashboardCAService dashboardCAService) {
        return WidgetDataProvider.of("ca-evolution", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            // La courbe de comparaison suit le choix de la barre de contexte, comme les indicateurs
            Reference reference = period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            // Une seule journée : heure par heure (en journalier, la courbe n'aurait qu'un point)
            DashboardCAEvolutionDTO evolution = period.days() == 1
                    ? dashboardCAService.getEvolutionHoraire(
                            period.start(), reference.period().start(), reference.heureMax())
                    : dashboardCAService.getEvolutionData(
                            period.evolutionGranularity(),
                            period.start(),
                            period.end(),
                            reference.period().start(),
                            reference.period().end());
            return new WidgetData.Series(
                    evolution.labels(),
                    List.of(
                            new SeriesItem("CA", evolution.caValues()),
                            // Le préfixe « Période précédente » désigne la série de comparaison pour l'écran
                            new SeriesItem(
                                    "Période précédente (" + reference.dates() + ")", evolution.caPreviousValues())),
                    null);
        });
    }

    /**
     * Paramètres : {@code tri} = montant (défaut) | quantite, {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider topProduitsWidget(ProductStatService productStatService) {
        return WidgetDataProvider.of("top-produits", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            ProduitRecordParamDTO param = new ProduitRecordParamDTO();
            param.setFromDate(period.start());
            param.setToDate(period.end());
            param.setOrder("quantite".equals(params.get("tri")) ? OrderBy.QUANTITY_SOLD : OrderBy.AMOUNT);
            int limite = WidgetPeriods.intParam(params, "limite", 10, 1, 50);

            List<Map<String, Object>> rows =
                    productStatService.fetchProductStat(param, PageRequest.of(0, limite)).getContent().stream()
                            .map(p -> buildRow(
                                    "libelle",
                                    p.libelle(),
                                    CHAMP_CODE,
                                    codeProduit(p.codeCip(), p.codeEan()),
                                    "quantite",
                                    p.quantitySold(),
                                    "montant",
                                    p.salesAmount()))
                            .toList();
            return new WidgetData.Table(
                    List.of(
                            Column.text("libelle", "Produit"),
                            Column.text(CHAMP_CODE, ENTETE_CODE),
                            Column.number("quantite", "Quantité"),
                            Column.amount("montant", "Montant TTC")),
                    rows,
                    null);
        });
    }

    /**
     * Paramètre : {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider ventesParTiersPayantWidget(TiersPayantService tiersPayantService) {
        return WidgetDataProvider.of("ventes-par-tiers-payant", (context, params) -> {
            VenteRecordParamDTO param = WidgetPeriods.of(context).toVenteParam();
            param.setLimit(WidgetPeriods.intParam(params, "limite", 10, 1, 50));
            return new WidgetData.Table(
                    List.of(Column.text("tiersPayant", "Tiers payant"), Column.amount("montant", "Montant TTC")),
                    tiersPayantService.fetchAchatTiersPayant(param).stream()
                            .map(tp -> buildRow("tiersPayant", tp.tiersPayantName(), "montant", tp.montantTtc()))
                            .toList(),
                    null);
        });
    }

    /**
     * Produits qui font 80 % des ventes. Paramètre : {@code tri} = montant (défaut) | quantite. La
     * liste peut être longue ; elle est coupée à {@link #PARETO_MAX_LIGNES} lignes.
     */
    @Bean
    WidgetDataProvider paretoProduitsWidget(ProductStatService productStatService) {
        return WidgetDataProvider.of("pareto-produits", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            ProduitRecordParamDTO param = new ProduitRecordParamDTO();
            param.setFromDate(period.start());
            param.setToDate(period.end());
            boolean parQuantite = "quantite".equals(params.get("tri"));
            param.setOrder(parQuantite ? OrderBy.QUANTITY_SOLD : OrderBy.AMOUNT);

            var produits = productStatService.fetch20x80(param);
            List<Map<String, Object>> rows = produits.stream()
                    .limit(PARETO_MAX_LIGNES)
                    .map(p -> buildRow(
                            "libelle",
                            p.libelle(),
                            CHAMP_CODE,
                            codeProduit(p.codeCip(), null),
                            "total",
                            p.total(),
                            "part",
                            p.pourcentage()))
                    .toList();
            return new WidgetData.Table(
                    List.of(
                            Column.text("libelle", "Produit"),
                            Column.text(CHAMP_CODE, ENTETE_CODE),
                            parQuantite ? Column.number("total", "Quantité") : Column.amount("total", "Montant TTC"),
                            new Column("part", "Part", "percent")),
                    rows,
                    "%s produit(s) font 80 %% des ventes".formatted(formaterEntier(produits.size())));
        });
    }
}
