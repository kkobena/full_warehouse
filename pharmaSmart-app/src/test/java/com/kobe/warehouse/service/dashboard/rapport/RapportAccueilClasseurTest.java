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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.config.JacksonConfiguration;
import com.kobe.warehouse.service.DashboardLayoutService;
import com.kobe.warehouse.service.StorageService;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Alerte;
import com.kobe.warehouse.service.dashboard.rapport.RequeteRapportAccueilDTO.TuileDemandeeDTO;
import com.kobe.warehouse.service.dashboard.widget.DashboardWidgetService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dto.DashboardLayoutDTO;
import com.kobe.warehouse.service.errors.ForbiddenOperationException;
import com.kobe.warehouse.service.pilotage.impl.GraphiquePilotageServiceImpl;
import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/** Le classeur de l'accueil : la grille de {@link RapportAccueilServiceImplTest}, en vraies cellules. */
class RapportAccueilClasseurTest {

    private static final LocalDate DU = LocalDate.of(2026, 12, 1);
    private static final LocalDate AU = LocalDate.of(2026, 12, 5);
    private static final int ACCUEIL = 7;

    private final DashboardLayoutService dashboardLayoutService = mock(DashboardLayoutService.class);
    private final DashboardWidgetService dashboardWidgetService = mock(DashboardWidgetService.class);

    @BeforeEach
    void preparerAccueil() {
        DashboardLayoutDTO accueil = new DashboardLayoutDTO();
        accueil.setId(ACCUEIL);
        accueil.setName("Pilotage officine");
        accueil.setLayoutConfig(RapportAccueilServiceImplTest.DISPOSITION);
        when(dashboardLayoutService.findOne(ACCUEIL)).thenReturn(Optional.of(accueil));
        when(dashboardWidgetService.load(eq("ca-net"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Kpi(
                        1_500_000,
                        1_200_000,
                        "FCFA",
                        null,
                        "vs semaine dernière",
                        List.of(new WidgetData.Kpi.Secondary("Taux de marge", 31.25, "%", 30)),
                        null,
                        null,
                        List.of(
                                new WidgetData.Kpi.Part("Comptant", 750_000),
                                new WidgetData.Kpi.Part("Assurance", 250_000))));
        when(dashboardWidgetService.load(eq("ventes-annulees"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Kpi(6, 4, null, null));
        when(dashboardWidgetService.load(eq("ca-evolution"), any(), any(), isNull(), anyMap()))
                .thenReturn(new WidgetData.Series(
                        List.of("1 déc.", "2 déc."),
                        List.of(
                                new WidgetData.SeriesItem("CA TTC", List.of(410_000, 380_000)),
                                new WidgetData.SeriesItem(
                                        "Période précédente (1 nov. – 2 nov.)", List.of(400_000, 350_000))),
                        null));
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
    void suitLaGrilleUneLigneParChiffreCleUneFeuilleParTableau() throws Exception {
        try (Workbook classeur = lire(lireService().exporterClasseur(ACCUEIL, demande("c1", "n1", "g1", "k2", "k1")))) {
            assertThat(nomsDesFeuilles(classeur)).containsExactly("Synthèse", "Évolution du CA", "Caisses du jour");

            Sheet synthese = classeur.getSheet("Synthèse");
            assertThat(texte(synthese, 0, 0)).isEqualTo("Pilotage officine du 01/12/2026 au 05/12/2026");
            assertThat(colonneA(synthese))
                    .containsSubsequence(
                            "Indicateur",
                            "Ventes",
                            "Chiffre d'affaires",
                            "    Taux de marge",
                            "    Comptant",
                            "Ventes annulées",
                            "Évolution du CA",
                            "Caisse",
                            "Caisses du jour",
                            "Note")
                    // La section « Stock » n'a pas de tuile cochée
                    .doesNotContain("Stock");

            Row ca = ligne(synthese, "Chiffre d'affaires");
            assertThat(ca.getCell(1).getNumericCellValue()).isEqualTo(1_500_000);
            assertThat(ca.getCell(2).getStringCellValue()).isEqualTo("FCFA");
            assertThat(ca.getCell(3).getNumericCellValue()).isEqualTo(1_200_000);
            // L'évolution en fraction, au format pourcentage : Excel en fait « +25,0 % »
            assertThat(ca.getCell(4).getNumericCellValue()).isEqualTo(0.25);
            assertThat(ca.getCell(4).getCellStyle().getDataFormatString()).isEqualTo("+0.0%;-0.0%;0.0%");
            assertThat(couleur(ca.getCell(4))).isEqualTo(IndexedColors.GREEN.getIndex());
            assertThat(ca.getCell(5).getStringCellValue()).isEqualTo("vs semaine dernière");
            assertThat(ca.getCell(6).getStringCellValue()).isEqualTo("Du 01/12/2026 au 05/12/2026");
            assertThat(ca.getCell(7).getStringCellValue()).isEqualTo("Sous le seuil (2 000 000)");

            // Un taux en fraction, et la part de chaque mode en fraction du total
            assertThat(ligne(synthese, "    Taux de marge").getCell(1).getNumericCellValue())
                    .isEqualTo(0.3125);
            assertThat(ligne(synthese, "    Comptant").getCell(4).getNumericCellValue())
                    .isEqualTo(0.75);

            // Une hausse des annulations est défavorable : en rouge
            assertThat(couleur(ligne(synthese, "Ventes annulées").getCell(4))).isEqualTo(IndexedColors.RED.getIndex());

            // Le renvoi vers la feuille du tableau, cliquable
            Cell renvoi = ligne(synthese, "Caisses du jour").getCell(7);
            assertThat(renvoi.getStringCellValue()).isEqualTo("Voir la feuille « Caisses du jour » (2 ligne(s))");
            assertThat(renvoi.getHyperlink().getAddress()).isEqualTo("'Caisses du jour'!A1");
            assertThat(ligne(synthese, "Caisses du jour").getCell(6).getStringCellValue())
                    .isEqualTo("Situation du jour");
            assertThat(ligne(synthese, "Note").getCell(7).getStringCellValue()).isEqualTo("Penser à l'inventaire");
        }
    }

    @Test
    @Timeout(60)
    void ecritUnTableauEnVraisNombresEtUnGraphiqueEnColonnesDeSeries() throws Exception {
        try (Workbook classeur = lire(lireService().exporterClasseur(ACCUEIL, demande("c1", "g1")))) {
            Sheet caisses = classeur.getSheet("Caisses du jour");
            Row entete = ligne(caisses, "Caissier");
            assertThat(texte(entete, 1)).isEqualTo("Attendu");
            Row kone = caisses.getRow(entete.getRowNum() + 1);
            assertThat(kone.getCell(0).getStringCellValue()).isEqualTo("A. Koné");
            assertThat(kone.getCell(1).getCellType()).isEqualTo(CellType.NUMERIC);
            assertThat(kone.getCell(2).getNumericCellValue()).isEqualTo(-6_300);
            assertThat(kone.getCell(2).getCellStyle().getDataFormatString()).isEqualTo("+#,##0;-#,##0;0");
            assertThat(colonneA(caisses)).contains("2 caisse(s) ouverte(s)");
            // L'en-tête reste visible quand on fait défiler
            assertThat(caisses.getPaneInformation().getHorizontalSplitPosition())
                    .isEqualTo((short) (entete.getRowNum() + 1));

            Sheet courbe = classeur.getSheet("Évolution du CA");
            Row series = ligne(courbe, "Libellé");
            assertThat(texte(series, 1)).isEqualTo("CA TTC");
            assertThat(texte(series, 2)).isEqualTo("Période précédente (1 nov. – 2 nov.)");
            assertThat(courbe.getRow(series.getRowNum() + 1).getCell(1).getNumericCellValue())
                    .isEqualTo(410_000);
        }
    }

    @Test
    void refuseLeClasseurCommeLePdfSurUneTuileNonPermise() {
        doThrow(new ForbiddenOperationException("Widget non autorisé.", "widgetNonAutorise"))
                .when(dashboardWidgetService)
                .verifierChargeable("caisses-du-jour");

        assertThatThrownBy(() -> lireService().exporterClasseur(ACCUEIL, demande("k1", "c1")))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("« Caisses du jour »");
        verify(dashboardWidgetService, never()).load(any(), any(), any(), any(), anyMap());
    }

    @Test
    void nommeLesFeuillesSelonLesReglesDExcel() throws Exception {
        try (ClasseurAccueil classeur = new ClasseurAccueil("Titre", "Contexte")) {
            // Caractères interdits, 31 caractères au plus, doublons numérotés sans égard à la casse
            assertThat(classeur.nommerFeuille("Ventes [N/N-1] : top*?")).isEqualTo("Ventes  N N-1    top");
            assertThat(classeur.nommerFeuille("Meilleures ventes de la période en cours"))
                    .isEqualTo("Meilleures ventes de la période");
            assertThat(classeur.nommerFeuille("Meilleures ventes de la période en cours"))
                    .isEqualTo("Meilleures ventes de la pér (2)");
            assertThat(classeur.nommerFeuille("SYNTHÈSE")).isEqualTo("SYNTHÈSE (2)");
            assertThat(classeur.nommerFeuille("  ")).isEqualTo("Tuile");
            // L'apostrophe est permise dans le nom, pas au bord
            assertThat(classeur.nommerFeuille("À faire aujourd'hui")).isEqualTo("À faire aujourd'hui");
            assertThat(classeur.nommerFeuille("'Notes'")).isEqualTo("Notes");
        }
    }

    @Test
    void ecritLeBandeauLesPourcentagesEtLesDates() throws Exception {
        byte[] octets;
        try (ClasseurAccueil classeur = new ClasseurAccueil("Titre", "Contexte")) {
            classeur.ajouterAlertes(
                    "Bandeau d'alertes",
                    List.of(
                            new Alerte("produits en rupture", 14, "CRITIQUE", "dont 3 de classe A"),
                            new Alerte("à commander", 63, "A_TRAITER", null)));
            classeur.ajouterTableau(
                    "Pareto",
                    "Le 05/12/2026",
                    new WidgetData.Table(
                            List.of(
                                    Column.text("libelle", "Produit"),
                                    new Column("part", "Part", "percent"),
                                    new Column("le", "Le", "date"),
                                    new Column("a", "À", "datetime")),
                            List.of(Map.of(
                                    "libelle",
                                    "DOLIPRANE",
                                    "part",
                                    38.5,
                                    "le",
                                    "2026-12-01",
                                    "a",
                                    "2026-12-05T08:30:00")),
                            null),
                    "Aucune donnée",
                    AU);
            classeur.ajouterTableau(
                    "Vide",
                    null,
                    new WidgetData.Table(List.of(Column.text("x", "X")), List.of(), null),
                    "Rien à signaler",
                    AU);
            octets = classeur.ecrire();
        }
        try (Workbook classeur = lire(octets)) {
            Sheet synthese = classeur.getSheet("Synthèse");
            Row rupture = ligne(synthese, "    produits en rupture");
            assertThat(rupture.getCell(1).getNumericCellValue()).isEqualTo(14);
            assertThat(rupture.getCell(7).getStringCellValue()).isEqualTo("Critique · dont 3 de classe A");
            assertThat(ligne(synthese, "    à commander").getCell(7).getStringCellValue())
                    .isEqualTo("À traiter");
            // Sans ligne, pas de feuille : la synthèse dit pourquoi
            assertThat(nomsDesFeuilles(classeur)).containsExactly("Synthèse", "Pareto");
            assertThat(ligne(synthese, "Vide").getCell(7).getStringCellValue()).isEqualTo("Rien à signaler");

            Sheet pareto = classeur.getSheet("Pareto");
            Row doliprane = pareto.getRow(ligne(pareto, "Produit").getRowNum() + 1);
            assertThat(doliprane.getCell(1).getNumericCellValue()).isEqualTo(0.385);
            assertThat(doliprane.getCell(1).getCellStyle().getDataFormatString())
                    .isEqualTo("0.0%");
            assertThat(doliprane.getCell(2).getLocalDateTimeCellValue()).isEqualTo(LocalDateTime.of(2026, 12, 1, 0, 0));
            assertThat(doliprane.getCell(3).getLocalDateTimeCellValue())
                    .isEqualTo(LocalDateTime.of(2026, 12, 5, 8, 30));
        }
    }

    // ── Outils ───────────────────────────────────────────────────────────────────────────────

    private static Workbook lire(byte[] octets) throws Exception {
        assertThat(octets).startsWith(new byte[] {'P', 'K'});
        return new XSSFWorkbook(new ByteArrayInputStream(octets));
    }

    private static List<String> nomsDesFeuilles(Workbook classeur) {
        List<String> noms = new ArrayList<>();
        classeur.forEach(feuille -> noms.add(feuille.getSheetName()));
        return noms;
    }

    private static List<String> colonneA(Sheet feuille) {
        List<String> valeurs = new ArrayList<>();
        feuille.forEach(ligne -> {
            Cell cellule = ligne.getCell(0);
            if (cellule != null && cellule.getCellType() == CellType.STRING) {
                valeurs.add(cellule.getStringCellValue());
            }
        });
        return valeurs;
    }

    private static Row ligne(Sheet feuille, String libelle) {
        for (Row ligne : feuille) {
            Cell cellule = ligne.getCell(0);
            if (cellule != null
                    && cellule.getCellType() == CellType.STRING
                    && libelle.equals(cellule.getStringCellValue())) {
                return ligne;
            }
        }
        throw new AssertionError("Pas de ligne « " + libelle + " » dans " + feuille.getSheetName());
    }

    private static String texte(Sheet feuille, int ligne, int colonne) {
        return feuille.getRow(ligne).getCell(colonne).getStringCellValue();
    }

    private static String texte(Row ligne, int colonne) {
        return ligne.getCell(colonne).getStringCellValue();
    }

    private static short couleur(Cell cellule) {
        return ((XSSFWorkbook) cellule.getSheet().getWorkbook())
                .getFontAt(cellule.getCellStyle().getFontIndex())
                .getColor();
    }

    private static RequeteRapportAccueilDTO demande(String... ids) {
        List<TuileDemandeeDTO> tuiles = java.util.Arrays.stream(ids)
                .map(id -> switch (id) {
                    case "k1" -> new TuileDemandeeDTO(id, "Chiffre d'affaires", "KPI", DU, AU, "HAUSSE", null);
                    case "k2" -> new TuileDemandeeDTO(id, "Ventes annulées", "KPI", DU, AU, "BAISSE", null);
                    case "g1" -> new TuileDemandeeDTO(id, "Évolution du CA", "LINE", DU, AU, null, null);
                    case "c1" -> new TuileDemandeeDTO(id, "Caisses du jour", "TABLE", null, null, null, null);
                    case "n1" -> new TuileDemandeeDTO(id, "Note", null, null, null, null, null);
                    default -> throw new IllegalArgumentException(id);
                })
                .toList();
        return new RequeteRapportAccueilDTO(DU, AU, null, tuiles, null);
    }

    private RapportAccueilServiceImpl lireService() {
        return new RapportAccueilServiceImpl(
                null,
                mock(StorageService.class),
                dashboardLayoutService,
                dashboardWidgetService,
                new GraphiquePilotageServiceImpl(),
                new JacksonConfiguration().objectMapper());
    }
}
