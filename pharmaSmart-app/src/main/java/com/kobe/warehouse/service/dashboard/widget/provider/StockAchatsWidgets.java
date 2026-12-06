package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.CHAMP_CODE;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.ENTETE_CODE;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.avecLien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.buildRow;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.codeProduit;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.formaterEntier;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.lien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.repository.ProduitRepository;
import com.kobe.warehouse.service.DashboardAlertService;
import com.kobe.warehouse.service.dashboard.ResponsableCommandeDashboardService;
import com.kobe.warehouse.service.dashboard.mapper.DashboardDTOMapper;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.SeriesItem;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dto.AchatRecordParamDTO;
import com.kobe.warehouse.service.dto.DashboardAlertCountDTO;
import com.kobe.warehouse.service.dto.dashboard.AnalyseABCDTO;
import com.kobe.warehouse.service.dto.dashboard.SuggestionReapproDTO;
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
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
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
                    "%s produit(s) · dont %s à moins d'1 mois"
                            .formatted(formaterEntier(produits), formaterEntier(p.unMois())));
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
                            Column.text(CHAMP_CODE, ENTETE_CODE),
                            Column.number("stock", "Stock"),
                            // Coût unitaire de `v_stock_rotation` : le prix d'achat fournisseur, HT.
                            Column.amount("valeur", "Valeur achat HT"),
                            // Et non « jours en stock » : le service n'a que la couverture, qui vaut 999 pour un
                            // produit jamais vendu — la sentinelle s'affichait telle quelle sur presque toutes les
                            // lignes. Ce qui dit qu'un produit dort, c'est ce qu'il a vendu.
                            Column.number("vendus", "Vendus sur 12 mois")),
                    lents.stream()
                            .limit(WidgetPeriods.intParam(params, "limite", 10, 1, 50))
                            .map(s -> avecLien(
                                    buildRow(
                                            "produit",
                                            s.libelle(),
                                            CHAMP_CODE,
                                            codeProduit(s.codeCip(), null),
                                            "stock",
                                            s.stockQuantity(),
                                            "valeur",
                                            s.stockValue(),
                                            "vendus",
                                            s.qtySoldLast12Months()),
                                    lien("produit", s.produitId())))
                            .toList(),
                    "%s produit(s) dormant(s) · %s immobilisés"
                            .formatted(formaterEntier(lents.size()), amount(valeurTotale)));
        });
    }

    /**
     * Les actions prioritaires du jour — commander, relancer, écouler — reprises du pense-bête de
     * l'application mobile. Paramètre : {@code limite} = 10.
     */
    @Bean
    WidgetDataProvider aFaireWidget(MobileTodoService mobileTodoService, ProduitRepository produitRepository) {
        return WidgetDataProvider.of("a-faire", (context, params) -> {
            List<MobileTodoDTO.TodoItemDTO> taches = mobileTodoService.getAllTodoItems().stream()
                    .limit(WidgetPeriods.intParam(params, "limite", 10, 1, 50))
                    .toList();
            Map<Integer, String> codes = lireCodesDesProduits(taches, produitRepository);
            return new WidgetData.Table(
                    List.of(
                            Column.priorite("priorite", "Priorité"),
                            Column.text("tache", "Tâche"),
                            Column.text(CHAMP_CODE, ENTETE_CODE),
                            Column.text("detail", "Détail")),
                    taches.stream()
                            .map(t -> avecLien(
                                    buildRow(
                                            "priorite",
                                            PRIORITES.getOrDefault(
                                                    t.priority().name(),
                                                    t.priority().name()),
                                            "tache",
                                            lireTitreComplet(t),
                                            CHAMP_CODE,
                                            estUnProduit(t)
                                                    ? codes.get(
                                                            t.relatedEntityId().intValue())
                                                    : null,
                                            "detail",
                                            t.description()),
                                    lienDeTache(t)))
                            .toList(),
                    null);
        });
    }

    /**
     * Le titre sans la coupe de l'application mobile, faite pour son écran étroit (« Commander ABILIFY 10 mg,
     * comprim... ») : le verbe de la tâche, puis le nom entier de ce qu'elle concerne.
     */
    static String lireTitreComplet(MobileTodoDTO.TodoItemDTO tache) {
        String titre = tache.title();
        String nom = tache.relatedEntityName();
        if (titre == null || nom == null || nom.isBlank()) {
            return titre;
        }
        int espace = titre.indexOf(' ');
        return espace < 0 ? titre : titre.substring(0, espace) + " " + nom;
    }

    private static boolean estUnProduit(MobileTodoDTO.TodoItemDTO tache) {
        return "PRODUCT".equals(tache.relatedEntityType()) && tache.relatedEntityId() != null;
    }

    /** Les codes des produits des tâches affichées, en une requête : le service mobile ne les donne pas tous. */
    private static Map<Integer, String> lireCodesDesProduits(
            List<MobileTodoDTO.TodoItemDTO> taches, ProduitRepository produitRepository) {
        Set<Integer> ids = new HashSet<>();
        taches.stream()
                .filter(StockAchatsWidgets::estUnProduit)
                .forEach(t -> ids.add(t.relatedEntityId().intValue()));
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Integer, String> codes = new HashMap<>();
        produitRepository.findCodesByIdIn(ids).forEach(c -> {
            String code = codeProduit(c.getCodeCip(), c.getCodeEan());
            if (code != null) {
                codes.put(c.getId(), code);
            }
        });
        return codes;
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
                            "%s référence(s) · marge potentielle %.1f %%",
                            formaterEntier(stock.totalProducts()),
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
            // Fournisseurs de la période d'abord ; la liste est complétée par les principaux sur douze mois, sans
            // achat sur la période : la tuile n'est jamais vide un matin, et elle remplace « Performance
            // fournisseurs », qui ne voyait pas la période.
            Set<Integer> dejaListes = new HashSet<>();
            List<Map<String, Object>> lignes = new ArrayList<>();
            for (var f : fournisseurs) {
                dejaListes.add(f.fournisseurId());
                lignes.add(ligneFournisseur(
                        f.fournisseurName(),
                        f.nbCommandes(),
                        f.montantAchat(),
                        f.avgDeliveryDays(),
                        f.conformityRatePct(),
                        f.performanceScore()));
            }
            int completes = 0;
            if (lignes.size() < limite) {
                for (var f : supplierService.getTopSuppliersByVolume(limite)) {
                    if (lignes.size() >= limite) {
                        break;
                    }
                    if (dejaListes.add(f.fournisseurId())) {
                        lignes.add(ligneFournisseur(
                                f.fournisseurName(),
                                0,
                                0L,
                                f.avgDeliveryDays(),
                                f.conformityRatePct(),
                                f.performanceScore()));
                        completes++;
                    }
                }
            }
            String pied = fournisseurs.isEmpty()
                    ? "Aucune réception sur la période"
                    : "%s fournisseur(s) livré(s) · total %s"
                            .formatted(formaterEntier(fournisseurs.size()), amount(totalMontant));
            return new WidgetData.Table(
                    List.of(
                            Column.text("fournisseur", "Fournisseur"),
                            Column.number("commandes", "Commandes"),
                            // `commande.final_amount` : le montant du bon saisi à la réception, « Montant HT »
                            // dans la fenêtre de livraison.
                            Column.amount("montant", "Achats HT"),
                            // Délai, conformité et note : douze mois glissants (`mv_supplier_performance`), une
                            // période d'un jour ne mesurant pas la qualité d'un fournisseur.
                            Column.number("delai", "Délai (j)"),
                            new Column("conformite", "Conformité", "percent"),
                            Column.number("note", "Note /5")),
                    lignes,
                    completes > 0 ? pied + " · complété par les principaux sur 12 mois" : pied);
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
                            "Conformité · délai moyen %.1f j · %s fournisseur(s) · 12 mois",
                            s.avgDeliveryDays() == null
                                    ? 0
                                    : s.avgDeliveryDays().doubleValue(),
                            formaterEntier(s.totalSuppliers())));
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
                    total > 0 ? "%s alerte(s) en cours".formatted(formaterEntier(total)) : "Aucune alerte");
        });
    }

    @Bean
    WidgetDataProvider alertesStockWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("alertes-stock", (context, params) -> {
            var a = service.getStockAlerts();
            // Deux barres seulement : `bientotEnRupture` vaut 0 en dur et `reassortStockRayon` compte en réalité les
            // alertes de péremption (voir DashboardDTOMapper.toStockAlertsDTO). Affichées, elles donnaient une barre
            // toujours vide et, sous le nom « Réassort rayon », le nombre de péremptions du bandeau.
            return new WidgetData.Series(
                    List.of("Rupture", "Stock critique"),
                    List.of(new SeriesItem(
                            "Produits", List.of(zeroIfNull(a.rupture()), zeroIfNull(a.stockCritique())))),
                    null);
        });
    }

    @Bean
    WidgetDataProvider peremptionsWidget(ResponsableCommandeDashboardService service) {
        // Un indicateur plutôt qu'un histogramme de trois barres : la valeur à risque en tête, le nombre de produits
        // par tranche, la valeur répartie par tranche, et les périmés encore en rayon. Tient en 6×2, comme en 3×2.
        return WidgetDataProvider.of("peremptions", (context, params) -> {
            var p = service.getPeremptions();
            int perimes = zeroIfNull(p.perimes());
            return new WidgetData.Kpi(
                    zeroIfNull(p.valeurTotale()),
                    null,
                    devise(),
                    perimes == 0
                            ? null
                            : "%s produit(s) déjà périmé(s) en stock · %s"
                                    .formatted(formaterEntier(perimes), amount(p.valeurPerimes())),
                    null,
                    List.of(
                            new WidgetData.Kpi.Secondary("Moins d'1 mois", zeroIfNull(p.unMois()), "produit(s)"),
                            new WidgetData.Kpi.Secondary("1 à 3 mois", zeroIfNull(p.unATroisMois()), "produit(s)"),
                            new WidgetData.Kpi.Secondary("3 à 6 mois", zeroIfNull(p.troisASixMois()), "produit(s)")),
                    null,
                    null,
                    List.of(
                            new WidgetData.Kpi.Part("Moins d'1 mois", zeroIfNull(p.valeurUnMois())),
                            new WidgetData.Kpi.Part("1 à 3 mois", zeroIfNull(p.valeurUnATroisMois())),
                            new WidgetData.Kpi.Part("3 à 6 mois", zeroIfNull(p.valeurTroisASixMois()))));
        });
    }

    @Bean
    WidgetDataProvider rotationStockWidget(ResponsableCommandeDashboardService service) {
        // Un indicateur plutôt qu'un anneau, qui laissait la moitié de la tuile vide : la rotation moyenne en tête,
        // le nombre de produits par vitesse, et leur répartition. Tient en 6×2.
        return WidgetDataProvider.of("rotation-stock", (context, params) -> {
            var r = service.getRotationStock();
            int rapide = zeroIfNull(r.rapide());
            int normale = zeroIfNull(r.normal());
            int lente = zeroIfNull(r.lent());
            return new WidgetData.Kpi(
                    r.rotationMoyenne(),
                    null,
                    "×",
                    "Ventes des 12 derniers mois rapportées au stock, en quantités",
                    null,
                    List.of(
                            new WidgetData.Kpi.Secondary("Rapide (> 4×)", rapide, "produit(s)"),
                            new WidgetData.Kpi.Secondary("Normale (2 à 4×)", normale, "produit(s)"),
                            new WidgetData.Kpi.Secondary("Lente (< 2×)", lente, "produit(s)")),
                    null,
                    null,
                    List.of(
                            new WidgetData.Kpi.Part("Rapide", rapide),
                            new WidgetData.Kpi.Part("Normale", normale),
                            new WidgetData.Kpi.Part("Lente", lente)));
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
                            // `pourcentageProduits` porte la part de CA mesurée, `pourcentageCA` le repère de
                            // Pareto (80/15/5) : voir `DashboardDTOMapper.toAnalyseABCDTO`. Les en-têtes disent
                            // ce que les colonnes contiennent, pas le nom des champs.
                            new Column("partProduits", "% CA", "percent"),
                            new Column("partCa", "Repère Pareto", "percent"),
                            // Somme de `sales_line.sales_amount` sur 12 mois glissants : TTC, avant remise.
                            Column.amount("valeur", "CA 12 mois TTC")),
                    List.of(abcRow("A", abc.classeA()), abcRow("B", abc.classeB()), abcRow("C", abc.classeC())),
                    null);
        });
    }

    @Bean
    WidgetDataProvider achatsPeriodeWidget(DashboardService dashboardService) {
        return WidgetDataProvider.of("achats-periode", (context, params) -> {
            Period period = WidgetPeriods.of(context);
            AchatRecord current = dashboardService.getAchatPeriode(achatParam(period));
            // Même période de comparaison que les ventes (journées entières : les achats ne se comparent pas à l'heure)
            WidgetPeriods.Reference reference =
                    period.reference(LocalDateTime.now(), WidgetPeriods.comparaison(params));
            AchatRecord previous = dashboardService.getAchatPeriode(achatParam(reference.period()));
            return new WidgetData.Kpi(
                    receipt(current),
                    receipt(previous),
                    devise(),
                    current == null
                            ? null
                            : "%s commande(s) · net de remises %s"
                                    .formatted(formaterEntier(current.achatCount()), amount(current.netAmount())),
                    "vs " + reference.dates());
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
                    "%s à réceptionner · %s en attente"
                            .formatted(formaterEntier(c.aReceptionner()), formaterEntier(c.enAttente())));
        });
    }

    private static final Map<String, String> NIVEAUX =
            Map.of("RUPTURE", "Rupture", "URGENT", "Urgent", "A_REASSORTIR", "Réassort");

    /**
     * Réapprovisionnement : les totaux de « Alertes de stock » en bande, puis les produits à commander, les plus
     * dégarnis d'abord, avec leur état. Une tuile au lieu de deux qui parlaient des mêmes produits.
     */
    @Bean
    WidgetDataProvider suggestionsReapproWidget(ResponsableCommandeDashboardService service) {
        return WidgetDataProvider.of("suggestions-reappro", (context, params) -> {
            var alertes = service.getStockAlerts();
            List<SuggestionReapproDTO> suggestions = service.getSuggestionsReappro();
            long aCommander = service.compterSuggestionsReappro();
            return new WidgetData.Table(
                    List.of(
                            Column.text("produit", "Produit"),
                            Column.text(CHAMP_CODE, ENTETE_CODE),
                            Column.text("etat", "État"),
                            Column.number("stock", "Stock"),
                            Column.number("quantite", "À commander"),
                            Column.text("fournisseur", "Fournisseur")),
                    suggestions.stream()
                            .map(s -> avecLien(
                                    buildRow(
                                            "produit",
                                            s.produitLibelle(),
                                            CHAMP_CODE,
                                            codeProduit(s.codeCip(), null),
                                            "etat",
                                            NIVEAUX.getOrDefault(s.niveau(), s.niveau()),
                                            "stock",
                                            s.stockActuel(),
                                            "quantite",
                                            s.quantiteSuggeree(),
                                            "fournisseur",
                                            s.fournisseurName()),
                                    lien("produit", s.produitId())))
                            .toList(),
                    // La requête s'arrête à 50 produits : le dire, plutôt que laisser croire que la liste est complète.
                    aCommander > suggestions.size()
                            ? "Les %s plus urgents sur %s à commander"
                                    .formatted(formaterEntier(suggestions.size()), formaterEntier(aCommander))
                            : null,
                    List.of(
                            new WidgetData.Compteur("Ruptures", zeroIfNull(alertes.rupture()), "danger"),
                            new WidgetData.Compteur("Stock critique", zeroIfNull(alertes.stockCritique()), "warning"),
                            new WidgetData.Compteur("À commander", aCommander, null)));
        });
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

    private static Map<String, Object> ligneFournisseur(
            String nom,
            Integer commandes,
            Long montant,
            Integer delai,
            java.math.BigDecimal conformite,
            java.math.BigDecimal score) {
        return buildRow(
                "fournisseur",
                nom,
                "commandes",
                commandes,
                "montant",
                montant,
                "delai",
                delai,
                "conformite",
                conformite,
                "note",
                DashboardDTOMapper.noteSur5(score));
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
