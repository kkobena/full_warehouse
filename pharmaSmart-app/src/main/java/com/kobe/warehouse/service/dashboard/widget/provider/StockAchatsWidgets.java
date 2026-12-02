package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.avecLien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.buildRow;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.lien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.service.DashboardAlertService;
import com.kobe.warehouse.service.dashboard.ResponsableCommandeDashboardService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.SeriesItem;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dto.AchatRecordParamDTO;
import com.kobe.warehouse.service.dto.DashboardAlertCountDTO;
import com.kobe.warehouse.service.dto.dashboard.AnalyseABCDTO;
import com.kobe.warehouse.service.dto.mobile.MobileTodoDTO;
import com.kobe.warehouse.service.dto.records.AchatRecord;
import com.kobe.warehouse.service.dto.report.StockRotationDTO;
import com.kobe.warehouse.service.dto.report.StockValuationSummaryDTO;
import com.kobe.warehouse.service.dto.report.SupplierPerformanceSummaryDTO;
import com.kobe.warehouse.service.mobile.MobileTodoService;
import com.kobe.warehouse.service.report.StockRotationReportService;
import com.kobe.warehouse.service.report.StockValuationReportService;
import com.kobe.warehouse.service.report.SupplierPerformanceReportService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stat.DashboardService;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Widgets « Stock » et « Achats ». Hormis les achats de la période, ce sont des états à l'instant
 * présent : ils ignorent la période du dashboard.
 */
@Configuration
public class StockAchatsWidgets extends AbstractWidgets {

    private static final java.util.Map<String, String> PRIORITES =
            java.util.Map.of("URGENT", "Urgent", "IMPORTANT", "Important", "NORMAL", "Normal");

    public StockAchatsWidgets(AppConfigurationService appConfigurationService) {
        super(appConfigurationService);
    }

    private static java.util.Map<String, Object> abcRow(String classe, AnalyseABCDTO.ClasseABCItem item) {
        if (item == null) {
            return buildRow("classe", classe, "produits", 0, "partProduits", 0, "partCa", 0, "valeur", 0);
        }
        return buildRow(
                "classe",
                classe,
                "produits",
                item.nombreProduits(),
                "partProduits",
                item.pourcentageProduits(),
                "partCa",
                item.pourcentageCA(),
                "valeur",
                item.valeur());
    }

    private static AchatRecordParamDTO achatParam(Period period) {
        AchatRecordParamDTO param = new AchatRecordParamDTO();
        param.setFromDate(period.start());
        param.setToDate(period.end());
        return param;
    }

    private static Long receipt(AchatRecord record) {
        return record == null ? 0L : zeroIfNull(record.receiptAmount());
    }

    /**
     * Valeur des lots qui périment dans les six mois : la perte à éviter (retour, mise en avant).
     */
    @Bean
    WidgetDataProvider peremptionsValoriseesWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("peremptions-valorisees", (context, params) -> {
            var p = service.getPeremptions();
            int produits = zeroIfNull(p.unMois()) + zeroIfNull(p.unATroisMois()) + zeroIfNull(p.troisASixMois());
            return new WidgetData.Kpi(
                    zeroIfNull(p.valeurTotale()),
                    null,
                    devise(),
                    "%d produit(s) · dont %d à moins d'1 mois".formatted(produits, zeroIfNull(p.unMois())));
        });
    }

    /**
     * Produits à rotation lente, classés par valeur immobilisée : l'argent qui dort en rayon.
     * Paramètre : {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider stockDormantWidget(StockRotationReportService stockRotationReportService) {
        return WidgetDataProvider.of("stock-dormant", (context, params) -> {
            List<StockRotationDTO> lents = stockRotationReportService.getSlowMovingProducts().stream()
                    .filter(s -> s.stockValue() != null && s.stockValue() > 0)
                    .sorted(Comparator.comparing(StockRotationDTO::stockValue).reversed())
                    .toList();
            long valeurTotale =
                    lents.stream().mapToLong(StockRotationDTO::stockValue).sum();
            return new WidgetData.Table(
                    List.of(
                            Column.text("produit", "Produit"),
                            Column.number("stock", "Stock"),
                            Column.amount("valeur", "Valeur achat TTC"),
                            Column.number("jours", "Jours en stock")),
                    lents.stream()
                            .limit(WidgetPeriods.intParam(params, "limite", 10, 1, 50))
                            .map(s -> avecLien(
                                    buildRow(
                                            "produit",
                                            s.libelle(),
                                            "stock",
                                            s.stockQuantity(),
                                            "valeur",
                                            s.stockValue(),
                                            "jours",
                                            s.avgDaysInStock()),
                                    lien("produit", s.produitId())))
                            .toList(),
                    "%d produit(s) dormant(s) · %s immobilisés".formatted(lents.size(), amount(valeurTotale)));
        });
    }

    /**
     * Les actions prioritaires du jour — commander, relancer, écouler — reprises du pense-bête de
     * l'application mobile. Paramètre : {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider aFaireWidget(MobileTodoService mobileTodoService) {
        return WidgetDataProvider.of(
                "a-faire",
                (context, params) -> new WidgetData.Table(
                        List.of(
                                Column.priorite("priorite", "Priorité"),
                                Column.text("tache", "Tâche"),
                                Column.text("detail", "Détail")),
                        mobileTodoService.getAllTodoItems().stream()
                                .limit(WidgetPeriods.intParam(params, "limite", 10, 1, 50))
                                .map(t -> avecLien(
                                        buildRow(
                                                "priorite",
                                                PRIORITES.getOrDefault(
                                                        t.priority().name(),
                                                        t.priority().name()),
                                                "tache",
                                                t.title(),
                                                "detail",
                                                t.description()),
                                        lienDeTache(t)))
                                .toList(),
                        null));
    }

    /**
     * Valeur d'achat du stock au jour, et marge potentielle à la revente.
     */
    @Bean
    WidgetDataProvider stockValoriseWidget(StockValuationReportService stockValuationReportService) {
        return WidgetDataProvider.of("stock-valorise", (context, params) -> {
            StockValuationSummaryDTO stock = stockValuationReportService.getStockValuationSummary();
            if (stock == null) {
                return new WidgetData.Kpi(null, null, devise(), null);
            }
            return new WidgetData.Kpi(
                    zeroIfNull(stock.totalPurchaseValue()),
                    null,
                    devise(),
                    String.format(
                            Locale.FRANCE,
                            "%d référence(s) · marge potentielle %.1f %%",
                            stock.totalProducts() == null ? 0 : stock.totalProducts(),
                            stock.averageMarginPercentage() == null
                                    ? 0
                                    : stock.averageMarginPercentage().doubleValue()));
        });
    }

    /**
     * Paramètre : {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider achatsParFournisseurWidget(SupplierPerformanceReportService supplierService) {
        return WidgetDataProvider.of("achats-par-fournisseur", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            int limite = WidgetPeriods.intParam(params, "limite", 10, 1, 50);
            var fournisseurs = supplierService.getTopSuppliersByPeriode(period.start(), period.end(), limite);
            long totalMontant = fournisseurs.stream()
                    .mapToLong(f -> f.montantAchat() == null ? 0L : f.montantAchat())
                    .sum();
            return new WidgetData.Table(
                    List.of(
                            Column.text("fournisseur", "Fournisseur"),
                            Column.number("commandes", "Commandes"),
                            Column.amount("montant", "Montant TTC"),
                            Column.number("delai", "Délai (j)"),
                            Column.number("score", "Score")),
                    fournisseurs.stream()
                            .map(f -> buildRow(
                                    "fournisseur",
                                    f.fournisseurName(),
                                    "commandes",
                                    f.nbCommandes(),
                                    "montant",
                                    f.montantAchat(),
                                    "delai",
                                    f.avgDeliveryDays(),
                                    "score",
                                    f.performanceScore()))
                            .toList(),
                    fournisseurs.isEmpty()
                            ? null
                            : "%d fournisseur(s) · total %s".formatted(fournisseurs.size(), amount(totalMontant)));
        });
    }

    /**
     * Qualité des livraisons sur douze mois : conformité moyenne et délai.
     */
    @Bean
    WidgetDataProvider qualiteFournisseursWidget(SupplierPerformanceReportService supplierService) {
        return WidgetDataProvider.of("qualite-fournisseurs", (context, params) -> {
            SupplierPerformanceSummaryDTO s = supplierService.getSupplierPerformanceSummary();
            if (s == null) {
                return new WidgetData.Kpi(null, null, "%", null);
            }
            return new WidgetData.Kpi(
                    s.avgConformityRate(),
                    null,
                    "%",
                    String.format(
                            Locale.FRANCE,
                            "Conformité · délai moyen %.1f j · %d fournisseur(s) · 12 mois",
                            s.avgDeliveryDays() == null
                                    ? 0
                                    : s.avgDeliveryDays().doubleValue(),
                            s.totalSuppliers() == null ? 0 : s.totalSuppliers()));
        });
    }

    @Bean
    WidgetDataProvider alertesOfficineWidget(DashboardAlertService dashboardAlertService) {
        return WidgetDataProvider.of("alertes-officine", (context, params) -> {
            DashboardAlertCountDTO a = dashboardAlertService.getAlertCounts();
            long peremptions = zeroIfNull(a.peremptionCount());
            long ruptures = zeroIfNull(a.ruptureCount());
            long urgents = zeroIfNull(a.urgentCount());
            long ajustements = zeroIfNull(a.ajustementCount());
            long prixModifs = zeroIfNull(a.prixModifCount());
            long facturesEchues = zeroIfNull(a.facturationOverdueCount());
            long total = peremptions + ruptures + urgents + ajustements + prixModifs + facturesEchues;
            return new WidgetData.Table(
                    List.of(Column.text("alerte", "Alerte"), Column.number("nombre", "Nombre")),
                    List.of(
                            buildRow("alerte", "Péremptions proches", "nombre", peremptions),
                            buildRow("alerte", "Ruptures de stock", "nombre", ruptures),
                            buildRow("alerte", "À commander en urgence", "nombre", urgents),
                            buildRow("alerte", "Ajustements (24 h)", "nombre", ajustements),
                            buildRow("alerte", "Modifications de prix (24 h)", "nombre", prixModifs),
                            buildRow("alerte", "Factures tiers payant échues", "nombre", facturesEchues)),
                    total > 0 ? "%d alerte(s) en cours".formatted(total) : "Aucune alerte");
        });
    }

    @Bean
    WidgetDataProvider alertesStockWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("alertes-stock", (context, params) -> {
            var a = service.getStockAlerts();
            return new WidgetData.Series(
                    List.of("Rupture", "Stock critique", "Bientôt en rupture", "Réassort rayon"),
                    List.of(new SeriesItem(
                            "Produits",
                            List.of(
                                    zeroIfNull(a.rupture()),
                                    zeroIfNull(a.stockCritique()),
                                    zeroIfNull(a.bientotEnRupture()),
                                    zeroIfNull(a.reassortStockRayon())))),
                    null);
        });
    }

    @Bean
    WidgetDataProvider peremptionsWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("peremptions", (context, params) -> {
            var p = service.getPeremptions();
            return new WidgetData.Series(
                    List.of("Moins d'1 mois", "1 à 3 mois", "3 à 6 mois"),
                    List.of(new SeriesItem(
                            "Produits",
                            List.of(
                                    zeroIfNull(p.unMois()),
                                    zeroIfNull(p.unATroisMois()),
                                    zeroIfNull(p.troisASixMois())))),
                    "Valeur totale : " + amount(p.valeurTotale()));
        });
    }

    @Bean
    WidgetDataProvider rotationStockWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("rotation-stock", (context, params) -> {
            var r = service.getRotationStock();
            return new WidgetData.Series(
                    List.of("Rapide (> 4×)", "Normale (2 à 4×)", "Lente (< 2×)"),
                    List.of(new SeriesItem(
                            "Produits", List.of(zeroIfNull(r.rapide()), zeroIfNull(r.normal()), zeroIfNull(r.lent())))),
                    r.rotationMoyenne() == null
                            ? null
                            : String.format(Locale.FRANCE, "Rotation moyenne : %.1f×", r.rotationMoyenne()));
        });
    }

    @Bean
    WidgetDataProvider analyseAbcWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("analyse-abc", (context, params) -> {
            AnalyseABCDTO abc = service.getAnalyseABC();
            return new WidgetData.Table(
                    List.of(
                            Column.text("classe", "Classe"),
                            Column.number("produits", "Produits"),
                            new Column("partProduits", "% produits", "percent"),
                            new Column("partCa", "% CA", "percent"),
                            Column.amount("valeur", "Valeur")),
                    List.of(abcRow("A", abc.classeA()), abcRow("B", abc.classeB()), abcRow("C", abc.classeC())),
                    null);
        });
    }

    @Bean
    WidgetDataProvider achatsPeriodeWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("achats-periode", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            AchatRecord current = dashboardService.getAchatPeriode(achatParam(period));
            AchatRecord previous = dashboardService.getAchatPeriode(achatParam(period.previous()));
            return new WidgetData.Kpi(
                    receipt(current),
                    receipt(previous),
                    devise(),
                    current == null
                            ? null
                            : "%d commande(s) · HT %s"
                                    .formatted(zeroIfNull(current.achatCount()), amount(current.netAmount())));
        });
    }

    @Bean
    WidgetDataProvider commandesEnCoursWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("commandes-en-cours", (context, params) -> {
            var c = service.getCommandesEnCours();
            return new WidgetData.Kpi(
                    zeroIfNull(c.totalMontant()),
                    null,
                    devise(),
                    "%d à réceptionner · %d en attente"
                            .formatted(zeroIfNull(c.aReceptionner()), zeroIfNull(c.enAttente())));
        });
    }

    @Bean
    WidgetDataProvider suggestionsReapproWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of(
                "suggestions-reappro",
                (context, params) -> new WidgetData.Table(
                        List.of(
                                Column.text("produit", "Produit"),
                                Column.number("stock", "Stock"),
                                Column.number("quantite", "À commander"),
                                Column.text("fournisseur", "Fournisseur")),
                        service.getSuggestionsReappro().stream()
                                .map(s -> avecLien(
                                        buildRow(
                                                "produit",
                                                s.produitLibelle(),
                                                "stock",
                                                s.stockActuel(),
                                                "quantite",
                                                s.quantiteSuggeree(),
                                                "fournisseur",
                                                s.fournisseurName()),
                                        lien("produit", s.produitId())))
                                .toList(),
                        null));
    }

    /**
     * Paramètre : {@code limite} = 5.
     */
    @Bean
    WidgetDataProvider performanceFournisseursWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of(
                "performance-fournisseurs",
                (context, params) -> new WidgetData.Table(
                        List.of(
                                Column.text("fournisseur", "Fournisseur"),
                                Column.number("commandes", "Commandes"),
                                Column.number("delai", "Délai moyen (j)"),
                                new Column("conformite", "Conformité", "percent"),
                                Column.number("note", "Note /5")),
                        service.getPerformanceFournisseurs(WidgetPeriods.intParam(params, "limite", 5, 1, 20)).stream()
                                .map(f -> buildRow(
                                        "fournisseur",
                                        f.fournisseurName(),
                                        "commandes",
                                        f.nombreCommandes(),
                                        "delai",
                                        f.delaiMoyenJours(),
                                        "conformite",
                                        f.tauxConformite(),
                                        "note",
                                        f.note()))
                                .toList(),
                        null));
    }

    /** Une tâche sur un produit ouvre sa fiche ; sur une facture, la liste des factures tiers payant. */
    private static Map<String, Object> lienDeTache(MobileTodoDTO.TodoItemDTO tache) {
        if ("PRODUCT".equals(tache.relatedEntityType())) {
            return lien("produit", tache.relatedEntityId());
        }
        if ("INVOICE".equals(tache.relatedEntityType())) {
            return lien("factures", tache.relatedEntityId());
        }
        return null;
    }
}
