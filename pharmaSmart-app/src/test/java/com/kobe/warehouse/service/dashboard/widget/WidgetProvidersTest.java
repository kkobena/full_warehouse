package com.kobe.warehouse.service.dashboard.widget;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.domain.enumeration.PaymentStatus;
import com.kobe.warehouse.repository.ProduitRepository;
import com.kobe.warehouse.service.cash_register.CashRegisterService;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.dashboard.CaissierDashboardService;
import com.kobe.warehouse.service.dashboard.ResponsableCommandeDashboardService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.provider.CaisseWidgets;
import com.kobe.warehouse.service.dashboard.widget.provider.CompositeWidgets;
import com.kobe.warehouse.service.dashboard.widget.provider.FinancesWidgets;
import com.kobe.warehouse.service.dashboard.widget.provider.StockAchatsWidgets;
import com.kobe.warehouse.service.dashboard.widget.provider.VentesWidgets;
import com.kobe.warehouse.service.dto.UserDTO;
import com.kobe.warehouse.service.dto.dashboard.CaisseStatusDTO;
import com.kobe.warehouse.service.dto.dashboard.DiffereARelancerDTO;
import com.kobe.warehouse.service.dto.dashboard.EncaissementParModeDTO;
import com.kobe.warehouse.service.dto.dashboard.PeremptionsDTO;
import com.kobe.warehouse.service.dto.dashboard.ResumeDifferesDTO;
import com.kobe.warehouse.service.dto.dashboard.RotationStockDTO;
import com.kobe.warehouse.service.dto.dashboard.SessionEncaissementsDTO;
import com.kobe.warehouse.service.dto.dashboard.StockAlertsDTO;
import com.kobe.warehouse.service.dto.dashboard.SuggestionReapproDTO;
import com.kobe.warehouse.service.dto.mobile.MobileTodoDTO;
import com.kobe.warehouse.service.dto.mobile.MobileTodoDTO.TodoPriority;
import com.kobe.warehouse.service.dto.records.VenteByTypeRecord;
import com.kobe.warehouse.service.dto.records.VenteModePaimentRecord;
import com.kobe.warehouse.service.dto.records.VenteRecord;
import com.kobe.warehouse.service.dto.records.VenteRecordWrapper;
import com.kobe.warehouse.service.dto.report.MargeSummaryDTO;
import com.kobe.warehouse.service.dto.report.StockRotationDTO;
import com.kobe.warehouse.service.dto.report.SupplierPerformanceDTO;
import com.kobe.warehouse.service.dto.report.SupplierPurchaseDTO;
import com.kobe.warehouse.service.dto.report.TiersPayantCreancesSummaryDTO;
import com.kobe.warehouse.service.mobile.MobileTodoService;
import com.kobe.warehouse.service.reglement.differe.dto.DiffereSummary;
import com.kobe.warehouse.service.reglement.differe.service.ReglementDiffereService;
import com.kobe.warehouse.service.report.MargeReportService;
import com.kobe.warehouse.service.report.StockRotationReportService;
import com.kobe.warehouse.service.report.SupplierPerformanceReportService;
import com.kobe.warehouse.service.report.TiersPayantReportService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stat.DashboardService;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;

@DisplayName("Widgets — périodes et fournisseurs")
class WidgetProvidersTest {

    private static final WidgetContext SEPTEMBRE =
            new WidgetContext(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30), null, "pharmacien");
    private static final AppConfigurationService DEVISE = mock(AppConfigurationService.class);

    static {
        when(DEVISE.getDevise()).thenReturn("FCFA");
    }

    @Nested
    @DisplayName("WidgetPeriods")
    class Periodes {

        @Test
        @DisplayName("la période précédente a la même durée et finit la veille")
        void periodePrecedente() {
            WidgetPeriods.Period precedente = WidgetPeriods.of(SEPTEMBRE).previous();
            assertThat(precedente.start()).isEqualTo(LocalDate.of(2026, 8, 2));
            assertThat(precedente.end()).isEqualTo(LocalDate.of(2026, 8, 31));
        }

        @Test
        @DisplayName("sans dates, la journée en cours ; dates inversées, remises dans l'ordre")
        void bornes() {
            assertThat(WidgetPeriods.of(new WidgetContext(null, null, null, "x"))
                            .days())
                    .isEqualTo(1);
            WidgetPeriods.Period inversee =
                    WidgetPeriods.of(new WidgetContext(LocalDate.of(2026, 9, 30), LocalDate.of(2026, 9, 1), null, "x"));
            assertThat(inversee.start()).isBefore(inversee.end());
        }

        @Test
        @DisplayName("la granularité de la courbe suit la durée")
        void granularite() {
            assertThat(WidgetPeriods.of(SEPTEMBRE).evolutionGranularity()).isEqualTo("daily");
            assertThat(new WidgetPeriods.Period(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 5, 31))
                            .evolutionGranularity())
                    .isEqualTo("weekly");
            assertThat(new WidgetPeriods.Period(LocalDate.of(2025, 1, 1), LocalDate.of(2026, 1, 1))
                            .evolutionGranularity())
                    .isEqualTo("monthly");
        }

        @Test
        @DisplayName("un paramètre numérique est borné, et remplacé s'il est invalide")
        void parametres() {
            assertThat(WidgetPeriods.intParam(Map.of("limite", "500"), "limite", 10, 1, 50))
                    .isEqualTo(50);
            assertThat(WidgetPeriods.intParam(Map.of("limite", "abc"), "limite", 10, 1, 50))
                    .isEqualTo(10);
            assertThat(WidgetPeriods.intParam(Map.of(), "limite", 10, 1, 50)).isEqualTo(10);
        }
    }

    @Test
    @DisplayName("marge brute : un mois entier se compare au mois précédent entier")
    void margeBrute() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(100_000, 60_000), null));
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 8, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(80_000, 50_000), null));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new VentesWidgets(DEVISE), "margeBruteWidget", dashboardService)
                .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(40_000);
        assertThat(kpi.previousValue()).isEqualTo(30_000);
        assertThat(kpi.previousLabel()).isEqualTo("vs 1 août – 31 août");
        assertThat(kpi.detail()).startsWith("40,0 %").endsWith("FCFA");
        assertThat(kpi.unit()).isEqualTo("FCFA");
    }

    @Test
    @DisplayName("CA vs N-1 : comparé aux mêmes dates un an plus tôt, pas à la période précédente")
    void caVsN1() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(120_000, 0), null));
        when(dashboardService.getPeridiqueCa(argThat(p -> p != null
                        && p.getFromDate().equals(LocalDate.of(2025, 9, 1))
                        && p.getToDate().equals(LocalDate.of(2025, 9, 30)))))
                .thenReturn(new VenteRecordWrapper(vente(100_000, 0), null));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new VentesWidgets(DEVISE), "caVsN1Widget", dashboardService)
                .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(120_000);
        assertThat(kpi.previousValue()).isEqualTo(100_000);
        assertThat(kpi.previousLabel()).isEqualTo("vs l'an dernier");
    }

    @Test
    @DisplayName("stock dormant : classé par valeur immobilisée, sans les produits à valeur nulle")
    void stockDormant() throws Exception {
        StockRotationReportService service = mock(StockRotationReportService.class);
        when(service.getSlowMovingProducts())
                .thenReturn(List.of(lent("Petit", 1_000L), lent("Gros", 50_000L), lent("Vide", 0L)));

        WidgetData.Table table =
                (WidgetData.Table) provider(new StockAchatsWidgets(DEVISE), "stockDormantWidget", service)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.rows()).extracting(r -> r.get("produit")).containsExactly("Gros", "Petit");
        assertThat(table.footer()).startsWith("2 produit(s) dormant(s)").endsWith("FCFA immobilisés");
        // Chaque ligne ouvre la fiche de son produit
        assertThat(table.rows().getFirst().get("_lien")).isEqualTo(Map.of("cible", "produit", "id", 1));
        // Le code du produit, après son libellé : la première colonne texte reste le libellé d'un graphique
        assertThat(table.columns()).extracting(Column::field).startsWith("produit", "code");
        assertThat(table.rows().getFirst().get("code")).isEqualTo("CIP");
    }

    @Test
    @DisplayName("à faire : le titre entier, sans la coupe de l'application mobile, et le code des seuls produits")
    void aFaireTitreCompletEtCode() throws Exception {
        MobileTodoService todoService = mock(MobileTodoService.class);
        when(todoService.getAllTodoItems())
                .thenReturn(List.of(
                        tache("Commander ABILIFY 10 mg, comprim...", "PRODUCT", 12L, "ABILIFY 10 mg, comprimé"),
                        tache("Relancer MUTUELLE GENERALE DE...", "INVOICE", 7L, "MUTUELLE GENERALE DE L'EDUCATION")));
        ProduitRepository produitRepository = mock(ProduitRepository.class);
        when(produitRepository.findCodesByIdIn(Set.of(12))).thenReturn(List.of(codes(12, null, "3400930000123")));

        WidgetData.Table table = (WidgetData.Table)
                provider(new StockAchatsWidgets(DEVISE), "aFaireWidget", todoService, produitRepository)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.rows())
                .extracting(r -> r.get("tache"))
                .containsExactly("Commander ABILIFY 10 mg, comprimé", "Relancer MUTUELLE GENERALE DE L'EDUCATION");
        // Sans CIP, l'EAN ; une facture n'a pas de code produit
        assertThat(table.rows()).extracting(r -> r.get("code")).containsExactly("3400930000123", null);
    }

    private static MobileTodoDTO.TodoItemDTO tache(String titre, String type, Long id, String nom) {
        return MobileTodoDTO.itemBuilder()
                .id(id)
                .title(titre)
                .description("détail")
                .priority(TodoPriority.URGENT)
                .relatedEntityId(id)
                .relatedEntityType(type)
                .relatedEntityName(nom)
                .build();
    }

    private static ProduitRepository.CodesProduit codes(Integer id, String cip, String ean) {
        return new ProduitRepository.CodesProduit() {
            @Override
            public Integer getId() {
                return id;
            }

            @Override
            public String getCodeCip() {
                return cip;
            }

            @Override
            public String getCodeEan() {
                return ean;
            }
        };
    }

    @Test
    @DisplayName("marge brute : la comparaison choisie (N-1) remplace la règle automatique")
    void margeBruteComparaisonN1() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(100_000, 60_000), null));
        when(dashboardService.getPeridiqueCa(argThat(p -> p != null
                        && p.getFromDate().equals(LocalDate.of(2025, 9, 1))
                        && p.getToDate().equals(LocalDate.of(2025, 9, 30)))))
                .thenReturn(new VenteRecordWrapper(vente(90_000, 60_000), null));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new VentesWidgets(DEVISE), "margeBruteWidget", dashboardService)
                .load(SEPTEMBRE, Map.of("comparaison", "N1"));

        assertThat(kpi.previousValue()).isEqualTo(30_000);
        assertThat(kpi.previousLabel()).contains("2025");
    }

    @Test
    @DisplayName("ventes par type : le dépôt, hors CA, sort du graphe et passe au pied")
    void ventesParTypeSansDepot() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getCaGroupingByType(argThat(p -> p != null)))
                .thenReturn(List.of(
                        new VenteByTypeRecord("CashSale", vente(70_000, 0)),
                        new VenteByTypeRecord("ThirdPartySales", vente(30_000, 0)),
                        new VenteByTypeRecord("VenteDepot", vente(25_000, 0))));

        WidgetData.Series series =
                (WidgetData.Series) provider(new VentesWidgets(DEVISE), "ventesParTypeWidget", dashboardService)
                        .load(SEPTEMBRE, Map.of());

        assertThat(series.labels()).containsExactly("Comptant", "Tiers payant");
        assertThat(series.footer()).startsWith("Ventes dépôt (hors CA) :").contains("10 vente(s)");
    }

    @Test
    @DisplayName("synthèse d'activité : deux comparaisons, et la part comptant / tiers payant sans le dépôt")
    void syntheseActivite() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(120_000, 90_000), null));
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 8, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(100_000, 70_000), null));
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2025, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(150_000, 0), null));
        when(dashboardService.getCaGroupingByType(argThat(p -> p != null)))
                .thenReturn(List.of(
                        new VenteByTypeRecord("CashSale", vente(70_000, 0)),
                        new VenteByTypeRecord("ThirdPartySales", vente(50_000, 0)),
                        new VenteByTypeRecord("VenteDepot", vente(25_000, 0))));

        WidgetData.Kpi kpi =
                (WidgetData.Kpi) provider(new CompositeWidgets(DEVISE), "syntheseActiviteWidget", dashboardService)
                        .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(120_000);
        assertThat(kpi.previousValue()).isEqualTo(100_000);
        assertThat(kpi.comparaisons()).containsExactly(new WidgetData.Kpi.Comparaison("vs l'an dernier", 150_000));
        assertThat(kpi.repartition())
                .containsExactly(
                        new WidgetData.Kpi.Part("Comptant", 70_000), new WidgetData.Kpi.Part("Tiers payant", 50_000));
        assertThat(kpi.secondary())
                .extracting(WidgetData.Kpi.Secondary::label)
                .containsExactly("Marge brute", "Taux marge", "Panier HT", "Ventes");
        // Marge, panier et ventes portent leur valeur sur la période comparée ; le taux, non.
        assertThat(kpi.secondary().get(0).previousValue())
                .isEqualTo(vente(100_000, 70_000).marge());
        assertThat(kpi.secondary().get(1).previousValue()).isNull();
        assertThat(kpi.secondary().get(2).previousValue()).isNotNull();
        assertThat(kpi.secondary().get(3).previousValue())
                .isEqualTo(vente(100_000, 70_000).saleCount());
        assertThat(kpi.detail()).contains("dépôt (hors CA) 25");
    }

    @Test
    @DisplayName("bilan financier : le reste à encaisser en tête, réparti entre tiers payant et différés")
    void bilanFinancier() throws Exception {
        ReglementDiffereService differes = mock(ReglementDiffereService.class);
        when(differes.getDiffereSummary(null, Set.of(PaymentStatus.IMPAYE)))
                .thenReturn(new DiffereSummary(90_000L, 30_000L, 60_000L));
        MargeReportService marges = mock(MargeReportService.class);
        when(marges.getMargeSummary(
                        org.mockito.ArgumentMatchers.isNull(),
                        org.mockito.ArgumentMatchers.anyInt(),
                        org.mockito.ArgumentMatchers.anyInt()))
                .thenReturn(
                        new MargeSummaryDTO(800, 1_000_000L, 750_000L, 250_000L, new BigDecimal("25"), 0, 0L, 0, 0L));
        TiersPayantReportService creances = mock(TiersPayantReportService.class);
        when(creances.getCreancesSummary())
                .thenReturn(List.of(new TiersPayantCreancesSummaryDTO(2, "CNAM", 5, 500_000, 0, 0, 0, 200_000)));

        WidgetData.Kpi kpi = (WidgetData.Kpi)
                provider(new CompositeWidgets(DEVISE), "bilanFinancesWidget", differes, marges, creances)
                        .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(560_000L);
        assertThat(kpi.repartition())
                .containsExactly(
                        new WidgetData.Kpi.Part("Tiers payant", 500_000L),
                        new WidgetData.Kpi.Part("Différés clients", 60_000L));
        assertThat(kpi.secondary())
                .extracting(WidgetData.Kpi.Secondary::value)
                .containsExactly(250_000L, 25.0, 200_000L);
    }

    @Test
    @DisplayName("synthèse d'activité : sans vente l'an dernier, la comparaison reste vide plutôt qu'à -100 %")
    void syntheseActiviteSansAnneePrecedente() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        when(dashboardService.getPeridiqueCa(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.of(2026, 9, 1)))))
                .thenReturn(new VenteRecordWrapper(vente(120_000, 90_000), null));

        WidgetData.Kpi kpi =
                (WidgetData.Kpi) provider(new CompositeWidgets(DEVISE), "syntheseActiviteWidget", dashboardService)
                        .load(SEPTEMBRE, Map.of());

        assertThat(kpi.comparaisons())
                .singleElement()
                .extracting(WidgetData.Kpi.Comparaison::valeur)
                .isNull();
        assertThat(kpi.repartition()).isEmpty();
    }

    @Test
    @DisplayName("réapprovisionnement : les totaux d'alerte en bande, l'état de chaque produit dans la liste")
    void reapprovisionnement() throws Exception {
        ResponsableCommandeDashboardService service = mock(ResponsableCommandeDashboardService.class);
        when(service.getStockAlerts()).thenReturn(new StockAlertsDTO(282, 9, 0, 68));
        when(service.getSuggestionsReappro())
                .thenReturn(List.of(
                        new SuggestionReapproDTO(1L, "SAVON", "CIP1", 0, 4, 15, 7L, "UBIPHARM", 3, 900L, "RUPTURE"),
                        new SuggestionReapproDTO(
                                2L, "ZYRTEC", "CIP2", 3, 6, 10, 8L, "COPHARMED", 3, 2_000L, "A_REASSORTIR")));
        when(service.compterSuggestionsReappro()).thenReturn(2L);

        WidgetData.Table table =
                (WidgetData.Table) provider(new StockAchatsWidgets(DEVISE), "suggestionsReapproWidget", service)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.compteurs())
                .containsExactly(
                        new WidgetData.Compteur("Ruptures", 282, "danger"),
                        new WidgetData.Compteur("Stock critique", 9, "warning"),
                        new WidgetData.Compteur("À commander", 2L, null));
        assertThat(table.rows()).extracting(r -> r.get("etat")).containsExactly("Rupture", "Réassort");
        // Liste complète : pas de mention de la borne.
        assertThat(table.footer()).isNull();

        // Liste coupée : le compteur donne le vrai total, le pied dit que la liste n'en montre qu'une partie.
        when(service.compterSuggestionsReappro()).thenReturn(1_250L);
        WidgetData.Table coupee =
                (WidgetData.Table) provider(new StockAchatsWidgets(DEVISE), "suggestionsReapproWidget", service)
                        .load(SEPTEMBRE, Map.of());
        assertThat(coupee.compteurs().getLast().valeur()).isEqualTo(1_250L);
        // Entiers groupés comme à l'écran, avec l'espace fine insécable de la locale française.
        assertThat(coupee.footer()).isEqualTo("Les 2 plus urgents sur 1\u202F250 à commander");
    }

    @Test
    @DisplayName("péremptions : la valeur à risque en tête, les produits par tranche, la valeur répartie, les périmés")
    void peremptions() throws Exception {
        ResponsableCommandeDashboardService service = mock(ResponsableCommandeDashboardService.class);
        when(service.getPeremptions())
                .thenReturn(new PeremptionsDTO(31, 34, 19, 900_000L, 300_000L, 400_000L, 200_000L, 4, 70_065L));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new StockAchatsWidgets(DEVISE), "peremptionsWidget", service)
                .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(900_000L);
        assertThat(kpi.secondary()).extracting(WidgetData.Kpi.Secondary::value).containsExactly(31, 34, 19);
        assertThat(kpi.repartition())
                .extracting(WidgetData.Kpi.Part::valeur)
                .containsExactly(300_000L, 400_000L, 200_000L);
        assertThat(kpi.detail()).startsWith("4 produit(s) déjà périmé(s) en stock");
    }

    @Test
    @DisplayName("péremptions : sans périmé, pas de ligne de détail")
    void peremptionsSansPerime() throws Exception {
        ResponsableCommandeDashboardService service = mock(ResponsableCommandeDashboardService.class);
        when(service.getPeremptions()).thenReturn(new PeremptionsDTO(1, 0, 0, 5_000L, 5_000L, 0L, 0L, 0, 0L));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new StockAchatsWidgets(DEVISE), "peremptionsWidget", service)
                .load(SEPTEMBRE, Map.of());

        assertThat(kpi.detail()).isNull();
    }

    @Test
    @DisplayName("fournisseurs : ceux de la période d'abord, complétés par les principaux sur 12 mois, sans doublon")
    void fournisseurs() throws Exception {
        SupplierPerformanceReportService service = mock(SupplierPerformanceReportService.class);
        when(service.getTopSuppliersByPeriode(argThat(d -> d != null), argThat(d -> d != null), argThat(l -> l == 3)))
                .thenReturn(List.of(new SupplierPurchaseDTO(
                        1, "LABOREX", 2, 900_000L, 1, new BigDecimal("95"), new BigDecimal("97.5"))));
        when(service.getTopSuppliersByVolume(3))
                .thenReturn(List.of(performance(1, "LABOREX"), performance(2, "COPHARMED"), performance(3, "DPCI")));

        WidgetData.Table table =
                (WidgetData.Table) provider(new StockAchatsWidgets(DEVISE), "achatsParFournisseurWidget", service)
                        .load(SEPTEMBRE, Map.of("limite", "3"));

        assertThat(table.rows()).extracting(r -> r.get("fournisseur")).containsExactly("LABOREX", "COPHARMED", "DPCI");
        assertThat(table.rows()).extracting(r -> r.get("montant")).containsExactly(900_000L, 0L, 0L);
        assertThat(table.rows().getFirst())
                .containsEntry("note", 5)
                .containsEntry("conformite", new BigDecimal("97.5"));
        assertThat(table.footer()).endsWith("complété par les principaux sur 12 mois");
    }

    private static SupplierPerformanceDTO performance(int id, String nom) {
        return new SupplierPerformanceDTO(
                id,
                nom,
                "C" + id,
                null,
                null,
                0,
                0L,
                10,
                1_000_000L,
                2,
                1,
                3,
                new BigDecimal("98"),
                new BigDecimal("80"));
    }

    @Test
    @DisplayName(
            "caisses du jour : une caisse ouverte depuis trois jours mène à ses mouvements, de l'ouverture à ce jour")
    void caisseOuverteMeneASesMouvements() throws Exception {
        UserDTO caissier = new UserDTO();
        caissier.setId(42);
        caissier.setFullName("KOFFI KONE");
        // Le DTO ne se construit que depuis l'entité : un mock porte les seuls champs lus
        CashRegisterDTO caisse = mock(CashRegisterDTO.class);
        when(caisse.getId()).thenReturn(1);
        when(caisse.getUser()).thenReturn(caissier);
        when(caisse.getStatut()).thenReturn(CashRegisterStatut.OPEN);
        when(caisse.getBeginTime()).thenReturn(LocalDate.now().minusDays(3).atTime(9, 0));
        CashRegisterService caisses = mock(CashRegisterService.class);
        when(caisses.fetchCashRegisters(argThat(p -> p != null), argThat(p -> p != null)))
                .thenReturn(new PageImpl<>(List.of(caisse)));
        DashboardService ventes = mock(DashboardService.class);

        WidgetData.Table table =
                (WidgetData.Table) provider(new CaisseWidgets(DEVISE), "caissesDuJourWidget", caisses, ventes)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.rows().getFirst().get("_lien"))
                .isEqualTo(Map.of(
                        "cible", "mvt-caisse", "id", 42, "du", LocalDate.now().minusDays(3), "au", LocalDate.now()));
    }

    @Test
    @DisplayName("caisses du jour : les encaissements du jour par mode en bande, en montant, les plus gros d'abord")
    void caissesEtEncaissements() throws Exception {
        CashRegisterService caisses = mock(CashRegisterService.class);
        when(caisses.fetchCashRegisters(argThat(p -> p != null), argThat(p -> p != null)))
                .thenReturn(new PageImpl<>(List.of()));
        DashboardService ventes = mock(DashboardService.class);
        when(ventes.getCaGroupingByPaimentMode(
                        argThat(p -> p != null && p.getFromDate().equals(LocalDate.now()))))
                .thenReturn(List.of(
                        new VenteModePaimentRecord("CB", "Carte bancaire", 0, 200_000),
                        new VenteModePaimentRecord("ESP", "Espèces", 0, 430_000),
                        new VenteModePaimentRecord("CHQ", "Chèque", 0, 0)));

        WidgetData.Table table =
                (WidgetData.Table) provider(new CaisseWidgets(DEVISE), "caissesDuJourWidget", caisses, ventes)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.compteurs())
                .containsExactly(
                        new WidgetData.Compteur("Espèces", 430_000, null, "amount"),
                        new WidgetData.Compteur("Carte bancaire", 200_000, null, "amount"));
    }

    @Test
    @DisplayName("rotation : la moyenne en tête, les produits par vitesse en secondaires et en répartition")
    void rotation() throws Exception {
        ResponsableCommandeDashboardService service = mock(ResponsableCommandeDashboardService.class);
        when(service.getRotationStock()).thenReturn(new RotationStockDTO(2.16, 321, 147, 394));

        WidgetData.Kpi kpi = (WidgetData.Kpi) provider(new StockAchatsWidgets(DEVISE), "rotationStockWidget", service)
                .load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(2.16);
        assertThat(kpi.unit()).isEqualTo("×");
        assertThat(kpi.secondary()).extracting(WidgetData.Kpi.Secondary::value).containsExactly(321, 147, 394);
        assertThat(kpi.repartition()).extracting(WidgetData.Kpi.Part::valeur).containsExactly(321, 147, 394);
    }

    private static StockRotationDTO lent(String libelle, Long valeur) {
        return new StockRotationDTO(1, libelle, "CIP", null, 10, 100, valeur, 0, 0, 0, 0, 0, null, 400, null);
    }

    @Test
    @DisplayName("ventes annulées : un service qui ne renvoie rien donne zéro, pas une erreur")
    void serviceVide() throws Exception {
        DashboardService dashboardService = mock(DashboardService.class);
        WidgetData.Kpi kpi =
                (WidgetData.Kpi) provider(new VentesWidgets(DEVISE), "ventesAnnuleesWidget", dashboardService)
                        .load(SEPTEMBRE, Map.of());
        assertThat(kpi.value()).isEqualTo(0);
    }

    @Test
    @DisplayName("créances : l'ancienneté en bande, les organismes du plus gros encours au plus petit")
    void creances() throws Exception {
        TiersPayantReportService service = mock(TiersPayantReportService.class);
        when(service.getCreancesSummary())
                .thenReturn(List.of(
                        new TiersPayantCreancesSummaryDTO(1, "MUGEF", 3, 100_000, 60_000, 40_000, 0, 0),
                        new TiersPayantCreancesSummaryDTO(2, "CNAM", 5, 500_000, 100_000, 100_000, 100_000, 200_000)));

        WidgetData.Table table =
                (WidgetData.Table) provider(new FinancesWidgets(DEVISE), "creancesParOrganismeWidget", service)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.rows()).extracting(r -> r.get("organisme")).containsExactly("CNAM", "MUGEF");
        assertThat(table.compteurs())
                .extracting(WidgetData.Compteur::valeur)
                .containsExactly(160_000, 140_000, 100_000, 200_000);
        assertThat(table.compteurs().get(3).ton()).isEqualTo("danger");
        assertThat(table.footer()).startsWith("Encours total : ").endsWith("8 facture(s)");
    }

    @Test
    @DisplayName("différés : le restant dû de toute l'officine en bande, au-dessus des clients à relancer")
    void differes() throws Exception {
        CaissierDashboardService caisse = mock(CaissierDashboardService.class);
        when(caisse.getDifferesRelance())
                .thenReturn(new ResumeDifferesDTO(
                        1,
                        15_000L,
                        List.of(new DiffereARelancerDTO(
                                9L, "AKA Paul", "0700", 15_000L, LocalDate.now(), 0, "AUJOURD_HUI", 4L))));
        ReglementDiffereService differes = mock(ReglementDiffereService.class);
        when(differes.getDiffereSummary(null, Set.of(PaymentStatus.IMPAYE)))
                .thenReturn(new DiffereSummary(90_000L, 30_000L, 60_000L));

        WidgetData.Table table =
                (WidgetData.Table) provider(new CaisseWidgets(DEVISE), "differesARelancerWidget", caisse, differes)
                        .load(SEPTEMBRE, Map.of());

        assertThat(table.compteurs())
                .containsExactly(
                        new WidgetData.Compteur("Restant dû", 60_000L, "warning", "amount"),
                        new WidgetData.Compteur("Accordé", 90_000L, null, "amount"),
                        new WidgetData.Compteur("Remboursé", 30_000L, null, "amount"));
        assertThat(table.rows()).hasSize(1);
        assertThat(table.footer()).isEqualTo("1 échéance(s) aujourd'hui");
    }

    @Test
    @DisplayName("ma caisse : ouverte, les encaissements de la session en secondaires et répartis par mode")
    void caisseOuverte() throws Exception {
        CaissierDashboardService service = mock(CaissierDashboardService.class);
        when(service.getCaisseStatus())
                .thenReturn(new CaisseStatusDTO(10_000L, 50_000L, 60_000L, "08:00", "OUVERTE", null));
        when(service.getSessionEncaissements())
                .thenReturn(new SessionEncaissementsDTO(
                        List.of(
                                new EncaissementParModeDTO("ESP", "Espèces", "CASH", 50_000L),
                                new EncaissementParModeDTO("CB", "Carte", "CB", 0L),
                                new EncaissementParModeDTO("OM", "Orange", "MOBILE", 20_000L)),
                        0L,
                        5_000L,
                        70_000L,
                        5_000L,
                        12));

        WidgetData.Kpi kpi = (WidgetData.Kpi)
                provider(new CaisseWidgets(DEVISE), "maCaisseWidget", service).load(SEPTEMBRE, Map.of());

        assertThat(kpi.value()).isEqualTo(60_000L);
        assertThat(kpi.secondary()).extracting(WidgetData.Kpi.Secondary::value).containsExactly(70_000L, 12, 5_000L);
        assertThat(kpi.repartition()).extracting(WidgetData.Kpi.Part::libelle).containsExactly("Espèces", "Orange");
    }

    @Test
    @DisplayName("ma caisse : fermée, aucune valeur n'est affichée")
    void caisseFermee() throws Exception {
        CaissierDashboardService service = mock(CaissierDashboardService.class);
        when(service.getCaisseStatus()).thenReturn(new CaisseStatusDTO(10_000L, 0L, 10_000L, null, "FERMEE", null));
        WidgetData.Kpi kpi = (WidgetData.Kpi)
                provider(new CaisseWidgets(DEVISE), "maCaisseWidget", service).load(SEPTEMBRE, Map.of());
        assertThat(kpi.value()).isNull();
        assertThat(kpi.detail()).isEqualTo("Caisse fermée");
    }

    private static VenteRecord vente(int netAmount, int costAmount) {
        return new VenteRecord(
                netAmount,
                0,
                0,
                costAmount,
                0,
                netAmount,
                (double) netAmount,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                10L,
                null,
                null,
                null,
                null);
    }

    private static WidgetDataProvider provider(Object configuration, String beanMethod, Object... services)
            throws Exception {
        for (Method method : configuration.getClass().getDeclaredMethods()) {
            if (method.getName().equals(beanMethod)) {
                method.setAccessible(true);
                return (WidgetDataProvider) method.invoke(configuration, services);
            }
        }
        throw new IllegalArgumentException(beanMethod);
    }
}
