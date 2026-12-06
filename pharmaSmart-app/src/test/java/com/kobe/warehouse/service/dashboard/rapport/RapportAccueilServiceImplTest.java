package com.kobe.warehouse.service.dashboard.rapport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.config.JacksonConfiguration;
import com.kobe.warehouse.domain.AppUser;
import com.kobe.warehouse.domain.Magasin;
import com.kobe.warehouse.service.DashboardLayoutService;
import com.kobe.warehouse.service.StorageService;
import com.kobe.warehouse.service.dashboard.rapport.RequeteRapportAccueilDTO.AlerteDemandeeDTO;
import com.kobe.warehouse.service.dashboard.rapport.RequeteRapportAccueilDTO.TuileDemandeeDTO;
import com.kobe.warehouse.service.dashboard.widget.DashboardWidgetService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dto.DashboardLayoutDTO;
import com.kobe.warehouse.service.errors.ForbiddenOperationException;
import com.kobe.warehouse.service.errors.GenericError;
import com.kobe.warehouse.service.pilotage.impl.GraphiquePilotageServiceImpl;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.openpdf.text.pdf.PdfReader;
import org.openpdf.text.pdf.parser.PdfTextExtractor;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

class RapportAccueilServiceImplTest {

    private static final LocalDate DU = LocalDate.of(2026, 12, 1);
    private static final LocalDate AU = LocalDate.of(2026, 12, 5);
    private static final int ACCUEIL = 7;

    /**
     * Trois sections. « Stock » ne contient que la tuile des alertes de stock, jamais cochée ici : son titre ne doit pas
     * s'imprimer.
     */
    static final String DISPOSITION = """
            {"version":3,"items":[
              {"id":"n1","x":0,"y":30,"w":12,"h":4,"widgetKey":"note","params":{"text":"Penser à l'inventaire"}},
              {"id":"c1","x":0,"y":22,"w":12,"h":8,"widgetKey":"caisses-du-jour"},
              {"id":"t3","x":0,"y":20,"w":12,"h":2,"widgetKey":"titre-section","params":{"text":"Caisse"}},
              {"id":"s1","x":0,"y":12,"w":12,"h":8,"widgetKey":"alertes-stock"},
              {"id":"t2","x":0,"y":10,"w":12,"h":2,"widgetKey":"titre-section","params":{"text":"Stock"}},
              {"id":"g1","x":0,"y":4,"w":12,"h":6,"widgetKey":"ca-evolution","params":{"viz":"LINE","periode":"THIS_MONTH"}},
              {"id":"k2","x":6,"y":2,"w":6,"h":2,"widgetKey":"ventes-annulees"},
              {"id":"k1","x":0,"y":2,"w":6,"h":2,"widgetKey":"ca-net","params":{"seuil":"2000000","alerte":"DESSOUS"}},
              {"id":"t1","x":0,"y":0,"w":12,"h":2,"widgetKey":"titre-section","params":{"text":"Ventes"}}
            ]}
            """;

    private final DashboardLayoutService dashboardLayoutService = mock(DashboardLayoutService.class);
    private final DashboardWidgetService dashboardWidgetService = mock(DashboardWidgetService.class);

    @BeforeEach
    void preparerAccueil() {
        DashboardLayoutDTO accueil = new DashboardLayoutDTO();
        accueil.setId(ACCUEIL);
        accueil.setName("Pilotage officine");
        accueil.setLayoutConfig(DISPOSITION);
        when(dashboardLayoutService.findOne(ACCUEIL)).thenReturn(Optional.of(accueil));
        when(dashboardWidgetService.load(eq("ca-net"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Kpi(1_500_000, 1_200_000, "FCFA", null, "vs semaine dernière"));
        when(dashboardWidgetService.load(eq("ventes-annulees"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Kpi(6, 4, null, null));
        when(dashboardWidgetService.load(eq("ca-evolution"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Series(
                        List.of("1 déc.", "2 déc.", "3 déc."),
                        List.of(
                                new WidgetData.SeriesItem("CA TTC", List.of(410_000, 380_000, 452_000)),
                                new WidgetData.SeriesItem(
                                        "Période précédente (1 nov. – 3 nov.)", List.of(400_000, 350_000, 420_000))),
                        "Pointillés : la même durée juste avant"));
        when(dashboardWidgetService.load(eq("caisses-du-jour"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Table(
                        List.of(
                                Column.text("caissier", "Caissier"),
                                Column.amount("attendu", "Attendu"),
                                Column.ecart("ecart", "Écart")),
                        List.of(
                                Map.of("caissier", "A. Koné", "attendu", 85_900, "ecart", -6_300),
                                Map.of("caissier", "B. Yao", "attendu", 53_000, "ecart", 8_000)),
                        "2 caisse(s) ouverte(s)"));
    }

    @Test
    @Timeout(60)
    void imprimeLesTuilesDansLOrdreDeLaGrilleQuelQueSoitLOrdreDemande() throws Exception {
        byte[] pdf = lireService().imprimerRapport(ACCUEIL, lireDemande("c1", "n1", "g1", "k2", "k1"));

        String texte = lireTexte(pdf);
        assertThat(texte)
                .contains("Pharmacie du Test")
                // Dates du titre au format des autres rapports (CommonReportService.buildPeriode)
                .contains("Pilotage officine du 01-12-2026 au 05-12-2026")
                .contains("Penser à l'inventaire");
        assertThat(Arrays.asList(
                        texte.indexOf("Ventes"),
                        texte.indexOf("Chiffre d'affaires"),
                        texte.indexOf("Ventes annulées"),
                        texte.indexOf("Évolution du CA"),
                        texte.indexOf("Caisse"),
                        texte.indexOf("Caisses du jour"),
                        texte.indexOf("Note")))
                .doesNotContain(-1)
                .isSorted();
    }

    @Test
    @Timeout(60)
    void nImprimeUnTitreDeSectionQueSiUneTuileDeSaSectionEstCochee() throws Exception {
        byte[] pdf = lireService().imprimerRapport(ACCUEIL, lireDemande("k1", "c1"));

        assertThat(lireTexte(pdf)).contains("Ventes").contains("Caisse").doesNotContain("Stock");
    }

    @Test
    @Timeout(60)
    void chargeUneSeuleFoisUneTuileDemandeeDeuxFois() {
        lireService().imprimerRapport(ACCUEIL, lireDemande("k1", "k1", "k2"));

        verify(dashboardWidgetService, times(1)).load(eq("ca-net"), any(), any(), isNull(), anyMap());
    }

    @Test
    void refuseUneTuileQuiNAppartientPasALAccueil() {
        RequeteRapportAccueilDTO demande = lireDemande("k1", "autre-accueil-42");

        assertThatThrownBy(() -> lireService().imprimerRapport(ACCUEIL, demande))
                .isInstanceOf(GenericError.class)
                .hasMessageContaining("ne fait pas partie de ce tableau de bord");
        verify(dashboardWidgetService, never()).load(any(), any(), any(), any(), any());
    }

    @Test
    void refuseLExportEntierSiUneTuileNEstPasPermise() {
        doThrow(new ForbiddenOperationException("Widget non autorisé.", "widgetNonAutorise"))
                .when(dashboardWidgetService)
                .verifierChargeable("caisses-du-jour");

        assertThatThrownBy(() -> lireService().imprimerRapport(ACCUEIL, lireDemande("k1", "c1")))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("« Caisses du jour »");
        // Rien n'est chargé, pas même la tuile permise
        verify(dashboardWidgetService, never()).load(any(), any(), any(), any(), any());
    }

    @Test
    @Timeout(60)
    void uneTuileEnEchecNArretePasLExport() throws Exception {
        when(dashboardWidgetService.load(eq("ca-evolution"), any(), any(), isNull(), anyMap()))
                .thenThrow(new IllegalStateException("base indisponible"));

        byte[] pdf = lireService().imprimerRapport(ACCUEIL, lireDemande("k1", "g1", "c1"));

        assertThat(lireTexte(pdf))
                .contains("Évolution du CA")
                .contains("Donnée indisponible")
                .contains("Chiffre d'affaires")
                .contains("Caisses du jour");
    }

    @Test
    @Timeout(60)
    void imprimeLesValeursCommeLEcran() throws Exception {
        byte[] pdf = lireService().imprimerRapport(ACCUEIL, lireDemande("k1", "k2", "c1", "n1"));

        String texte = lireTexte(pdf);
        assertThat(texte)
                // Indicateur : valeur entière, évolution signée, référence, alerte du seuil réglé sur la tuile
                .contains("1 500 000 FCFA")
                .contains("+ 25,0 %")
                .contains("vs semaine dernière")
                .contains("Sous le seuil (2 000 000)")
                // Tableau : écarts signés, compteur de pied
                .contains("-6 300")
                .contains("+8 000")
                .contains("2 caisse(s) ouverte(s)")
                // Hors période : la tuile le dit
                .contains("Situation du jour");
    }

    @Test
    @Timeout(60)
    void imprimeLeBandeauDAlertesTelQueLEcranLeCalcule() throws Exception {
        String disposition = DISPOSITION.replace(
                "{\"id\":\"t1\"",
                "{\"id\":\"b1\",\"x\":0,\"y\":1,\"w\":12,\"h\":1,\"widgetKey\":\"bandeau-alertes\"},{\"id\":\"t1\"");
        DashboardLayoutDTO accueil = new DashboardLayoutDTO();
        accueil.setName("Pilotage officine");
        accueil.setLayoutConfig(disposition);
        when(dashboardLayoutService.findOne(ACCUEIL)).thenReturn(Optional.of(accueil));
        RequeteRapportAccueilDTO demande = new RequeteRapportAccueilDTO(
                DU,
                AU,
                null,
                List.of(tuile("b1", "Bandeau d'alertes", null, null, null)),
                List.of(
                        new AlerteDemandeeDTO("produits en rupture", 1_250, "CRITIQUE", null),
                        // L'écran groupe les milliers avec U+202F, que la police du PDF n'a pas.
                        new AlerteDemandeeDTO(
                                "périmés en stock",
                                19,
                                "CRITIQUE",
                                "598\u202F720 FCFA immobilisés au prix d'achat HT")));

        byte[] pdf = lireService().imprimerRapport(ACCUEIL, demande);

        String texte = lireTexte(pdf).replace('\u00A0', ' ');
        // L'extracteur lit l'espace insécable dessinée comme deux espaces : avant, il n'y en avait aucune (« 598720 »).
        assertThat(texte.replaceAll(" +", " "))
                .contains("1 250 produits en rupture")
                .contains("598 720 FCFA immobilisés");
        verify(dashboardWidgetService, never()).verifierChargeable(any());
    }

    @Test
    void transmetLesParametresDeLaTuileSansSesReglagesDAffichageEtLaComparaisonDeLaBarre() {
        var element = new RapportAccueilServiceImpl.ElementGrille(
                "g1", 0, 4, "top-produits", null, Map.of("viz", "BAR", "periode", "THIS_MONTH", "limite", "10"));

        assertThat(RapportAccueilServiceImpl.lireParametresServeur(element, tuile("g1", "Top", "BAR", DU, AU), "N1"))
                .containsExactlyInAnyOrderEntriesOf(Map.of("limite", "10", "comparaison", "N1"));
        // AUTO est la règle du serveur ; une tuile hors période n'a pas de comparaison
        assertThat(RapportAccueilServiceImpl.lireParametresServeur(element, tuile("g1", "Top", "BAR", DU, AU), "AUTO"))
                .containsExactlyEntriesOf(Map.of("limite", "10"));
        assertThat(RapportAccueilServiceImpl.lireParametresServeur(
                        element, tuile("g1", "Top", "BAR", null, null), "N1"))
                .containsExactlyEntriesOf(Map.of("limite", "10"));
    }

    @Test
    void ditLaPeriodeDUneTuileQuandElleNEstPasCelleDeLaBarre() {
        RequeteRapportAccueilDTO demande = lireDemande("k1");

        assertThat(RapportAccueilServiceImpl.lireMention(tuile("k1", "CA", "KPI", DU, AU), demande))
                .isNull();
        assertThat(RapportAccueilServiceImpl.lireMention(tuile("k1", "CA", "KPI", AU, AU), demande))
                .isEqualTo("Période de la tuile : le 05/12/2026");
        assertThat(RapportAccueilServiceImpl.lireMention(
                        tuile("k1", "CA", "KPI", LocalDate.of(2026, 1, 1), AU), demande))
                .isEqualTo("Période de la tuile : du 01/01/2026 au 05/12/2026");
        assertThat(RapportAccueilServiceImpl.lireMention(tuile("k1", "CA", "KPI", null, null), demande))
                .isEqualTo("Situation du jour");
    }

    // ── Jeu d'essai ───────────────────────────────────────────────────────────────────────────

    /** Les tuiles telles que l'écran les décrit : titre, visualisation, période propre et sens favorable. */
    private static RequeteRapportAccueilDTO lireDemande(String... ids) {
        List<TuileDemandeeDTO> tuiles = Arrays.stream(ids)
                .map(id -> switch (id) {
                    case "k1" -> tuile(id, "Chiffre d'affaires", "KPI", DU, AU);
                    case "k2" -> new TuileDemandeeDTO(id, "Ventes annulées", "KPI", DU, AU, "BAISSE", null);
                    case "g1" -> tuile(id, "Évolution du CA", "LINE", LocalDate.of(2026, 12, 1), AU);
                    case "c1" -> tuile(id, "Caisses du jour", "TABLE", null, null);
                    case "s1" -> tuile(id, "Alertes de stock", "TABLE", null, null);
                    case "n1" -> tuile(id, "Note", null, null, null);
                    default -> tuile(id, "Tuile étrangère", "KPI", DU, AU);
                })
                .toList();
        return new RequeteRapportAccueilDTO(DU, AU, null, tuiles, null);
    }

    private static TuileDemandeeDTO tuile(String id, String titre, String viz, LocalDate du, LocalDate au) {
        return new TuileDemandeeDTO(id, titre, viz, du, au, null, null);
    }

    private RapportAccueilServiceImpl lireService() {
        StorageService storageService = mock(StorageService.class);
        Magasin magasin = new Magasin();
        magasin.setName("Pharmacie du Test");
        AppUser utilisateur = new AppUser();
        utilisateur.setMagasin(magasin);
        when(storageService.getUser()).thenReturn(utilisateur);
        return new RapportAccueilServiceImpl(
                lireMoteur(),
                storageService,
                dashboardLayoutService,
                dashboardWidgetService,
                new GraphiquePilotageServiceImpl(),
                new JacksonConfiguration().objectMapper());
    }

    private static String lireTexte(byte[] pdf) throws Exception {
        assertThat(pdf).startsWith("%PDF".getBytes());
        try (PdfReader reader = new PdfReader(pdf)) {
            PdfTextExtractor extracteur = new PdfTextExtractor(reader);
            StringBuilder texte = new StringBuilder();
            for (int page = 1; page <= reader.getNumberOfPages(); page++) {
                texte.append(extracteur.getTextFromPage(page)).append('\n');
            }
            return texte.toString();
        }
    }

    private static SpringTemplateEngine lireMoteur() {
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setCharacterEncoding("UTF-8");
        resolver.setTemplateMode("HTML");
        SpringTemplateEngine engine = new SpringTemplateEngine();
        engine.setTemplateResolver(resolver);
        return engine;
    }
}
