package com.kobe.warehouse.service.dashboard.rapport;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kobe.warehouse.domain.Magasin;
import com.kobe.warehouse.domain.enumeration.SensFavorable;
import com.kobe.warehouse.service.DashboardLayoutService;
import com.kobe.warehouse.service.StorageService;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Alerte;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Complement;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Graphe;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.Tableau;
import com.kobe.warehouse.service.dashboard.rapport.BlocRapportAccueil.TuileKpi;
import com.kobe.warehouse.service.dashboard.rapport.MiseEnFormeTuile.SeriesATracer;
import com.kobe.warehouse.service.dashboard.rapport.RequeteRapportAccueilDTO.TuileDemandeeDTO;
import com.kobe.warehouse.service.dashboard.widget.DashboardWidgetService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dto.DashboardLayoutDTO;
import com.kobe.warehouse.service.dto.pilotage.rapport.FormatGraphe;
import com.kobe.warehouse.service.errors.ForbiddenOperationException;
import com.kobe.warehouse.service.errors.GenericError;
import com.kobe.warehouse.service.license.DemoWatermark;
import com.kobe.warehouse.service.pilotage.GraphiquePilotageService;
import com.kobe.warehouse.service.report.Constant;
import com.kobe.warehouse.service.report.pdf.AbstractStatistiqueReportService;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.security.concurrent.DelegatingSecurityContextExecutorService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.xhtmlrenderer.pdf.ITextRenderer;

/**
 * Les données passent par un {@link Context} propre à chaque appel, jamais par l'état du service : deux rapports peuvent
 * s'imprimer en même temps.
 *
 * <p>Chaque tuile se charge par {@link DashboardWidgetService#load}, le chemin de l'écran : le PDF et l'écran ne peuvent
 * pas donner deux chiffres différents.
 */
@Service
@Transactional(readOnly = true)
public class RapportAccueilServiceImpl extends AbstractStatistiqueReportService implements RapportAccueilService {

    static final String TITRE_SECTION = "titre-section";
    static final String NOTE = "note";
    static final String BANDEAU_ALERTES = "bandeau-alertes";
    static final String INDISPONIBLE = "Donnée indisponible";

    private static final String GABARIT = "reports/accueil/main";
    /** Tuiles chargées en même temps : assez pour ne pas attendre chacune, peu pour ne pas vider le pool de connexions. */
    private static final int TACHES_MAX = 4;
    /** Au-delà, une tuile est déclarée indisponible plutôt que de retenir tout l'export. */
    private static final long DELAI_TUILE_SECONDES = 60;
    /** Paramètres de tuile propres à l'écran, jamais envoyés au serveur ({@code FRONT_ONLY_PARAMS}). */
    private static final Set<String> PARAMS_ECRAN = Set.of("viz", "text", "periode", "seuil", "alerte");

    private static final Set<String> GRAPHIQUES = Set.of("LINE", "BAR", "HBAR", "PIE", "DOUGHNUT");
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter EDITION = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");

    private final SpringTemplateEngine templateEngine;
    private final StorageService storageService;
    private final DashboardLayoutService dashboardLayoutService;
    private final DashboardWidgetService dashboardWidgetService;
    private final GraphiquePilotageService graphiquePilotageService;
    private final ObjectMapper objectMapper;

    public RapportAccueilServiceImpl(
            SpringTemplateEngine templateEngine,
            StorageService storageService,
            DashboardLayoutService dashboardLayoutService,
            DashboardWidgetService dashboardWidgetService,
            GraphiquePilotageService graphiquePilotageService,
            ObjectMapper objectMapper) {
        super(storageService);
        this.templateEngine = templateEngine;
        this.storageService = storageService;
        this.dashboardLayoutService = dashboardLayoutService;
        this.dashboardWidgetService = dashboardWidgetService;
        this.graphiquePilotageService = graphiquePilotageService;
        this.objectMapper = objectMapper;
    }

    @Override
    public byte[] imprimerRapport(Integer accueilId, RequeteRapportAccueilDTO demande) {
        Preparation preparation = preparer(accueilId, demande);
        List<BlocRapportAccueil> blocs = composer(
                preparation.grille(), preparation.demandes(), preparation.chargements(), demande, LocalDate.now());

        Context context = getContext();
        Magasin magasin = storageService.getUser().getMagasin();
        context.setVariable(Constant.MAGASIN, magasin);
        context.setVariable(Constant.FOOTER, "\"" + builderFooter(magasin) + "\"");
        context.setVariable(
                Constant.REPORT_TITLE,
                preparation.accueil().getName() + " du " + buildPeriode(demande.du(), demande.au()));
        context.setVariable("contexte", lireContexte(demande.comparaison(), LocalDateTime.now()));
        context.setVariable("blocs", blocs);
        return convertirEnPdf(templateEngine.process(GABARIT, context));
    }

    @Override
    public byte[] exporterClasseur(Integer accueilId, RequeteRapportAccueilDTO demande) {
        Preparation preparation = preparer(accueilId, demande);
        String titre = preparation.accueil().getName() + " du " + demande.du().format(JOUR) + " au "
                + demande.au().format(JOUR);
        try (ClasseurAccueil classeur =
                new ClasseurAccueil(titre, lireContexte(demande.comparaison(), LocalDateTime.now()))) {
            remplirClasseur(
                    classeur,
                    preparation.grille(),
                    preparation.demandes(),
                    preparation.chargements(),
                    demande,
                    LocalDate.now());
            return classeur.ecrire();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Ce que le PDF et le classeur partagent : l'accueil, sa grille, les tuiles demandées, vérifiées et chargées. */
    record Preparation(
            DashboardLayoutDTO accueil,
            List<ElementGrille> grille,
            Map<String, TuileDemandeeDTO> demandes,
            Map<String, Chargement> chargements) {}

    private Preparation preparer(Integer accueilId, RequeteRapportAccueilDTO demande) {
        DashboardLayoutDTO accueil = dashboardLayoutService
                .findOne(accueilId)
                .orElseThrow(() -> new GenericError("Tableau de bord introuvable.", "layoutIntrouvable"));
        List<ElementGrille> grille = lireGrille(accueil.getLayoutConfig());
        Map<String, TuileDemandeeDTO> demandes = indexerDemandes(demande.tuiles(), grille);
        verifierDroits(grille, demandes);
        return new Preparation(accueil, grille, demandes, charger(grille, demandes, demande.comparaison()));
    }

    // ── Disposition et demande ────────────────────────────────────────────────────────────────

    /** Un élément de la grille enregistrée, avec ce qui ne se lit que là : le widget et ses paramètres. */
    record ElementGrille(String id, int x, int y, String widgetKey, String titre, Map<String, String> params) {}

    /** Éléments de la disposition dans l'ordre de lecture : par ligne, puis par colonne. */
    List<ElementGrille> lireGrille(String layoutConfig) {
        if (!StringUtils.hasText(layoutConfig)) {
            return List.of();
        }
        JsonNode items;
        try {
            items = objectMapper.readTree(layoutConfig).path("items");
        } catch (Exception e) {
            throw new GenericError("Configuration du dashboard illisible.", "layoutConfigInvalide");
        }
        List<ElementGrille> elements = new ArrayList<>();
        items.forEach(item -> {
            String cle = item.path("widgetKey").asText("");
            String id = item.path("id").asText("");
            if (cle.isBlank() || id.isBlank()) {
                return;
            }
            Map<String, String> params = new HashMap<>();
            item.path("params")
                    .properties()
                    .forEach(p -> params.put(p.getKey(), p.getValue().asText()));
            String titre = item.path("title").asText("");
            elements.add(new ElementGrille(
                    id, item.path("x").asInt(0), item.path("y").asInt(0), cle, titre.isBlank() ? null : titre, params));
        });
        elements.sort(Comparator.comparingInt(ElementGrille::y).thenComparingInt(ElementGrille::x));
        return elements;
    }

    /** Tuiles demandées, dédoublonnées ; refuse celle qui n'appartient pas à l'accueil. */
    private static Map<String, TuileDemandeeDTO> indexerDemandes(
            List<TuileDemandeeDTO> tuiles, List<ElementGrille> grille) {
        Set<String> ids = new HashSet<>();
        grille.forEach(element -> ids.add(element.id()));
        Map<String, TuileDemandeeDTO> demandes = new LinkedHashMap<>();
        for (TuileDemandeeDTO tuile : tuiles) {
            if (!ids.contains(tuile.id())) {
                throw new GenericError(
                        "La tuile « %s » ne fait pas partie de ce tableau de bord."
                                .formatted(tuile.titre() != null ? tuile.titre() : tuile.id()),
                        "tuileInconnue");
            }
            demandes.putIfAbsent(tuile.id(), tuile);
        }
        return demandes;
    }

    /** Toutes les tuiles de données avant d'en charger une : un seul refus arrête l'export, comme au pilotage. */
    private void verifierDroits(List<ElementGrille> grille, Map<String, TuileDemandeeDTO> demandes) {
        for (ElementGrille element : grille) {
            TuileDemandeeDTO tuile = demandes.get(element.id());
            if (tuile == null || estDeMiseEnPage(element)) {
                continue;
            }
            try {
                dashboardWidgetService.verifierChargeable(element.widgetKey());
            } catch (ForbiddenOperationException e) {
                throw new ForbiddenOperationException(
                        "Export de la tuile « %s » refusé : %s".formatted(lireTitre(tuile, element), e.getMessage()),
                        e.getErrorKey());
            }
        }
    }

    private static boolean estDeMiseEnPage(ElementGrille element) {
        return switch (element.widgetKey()) {
            case TITRE_SECTION, NOTE, BANDEAU_ALERTES -> true;
            default -> false;
        };
    }

    // ── Chargement ────────────────────────────────────────────────────────────────────────────

    /** Données d'une tuile, ou la raison de leur absence. */
    record Chargement(WidgetData donnees, String erreur) {}

    private Map<String, Chargement> charger(
            List<ElementGrille> grille, Map<String, TuileDemandeeDTO> demandes, String comparaison) {
        List<ElementGrille> aCharger = grille.stream()
                .filter(element -> demandes.containsKey(element.id()) && !estDeMiseEnPage(element))
                .toList();
        Map<String, Chargement> chargements = new HashMap<>();
        if (aCharger.isEmpty()) {
            return chargements;
        }
        // L'utilisateur suit chaque tâche : les fournisseurs lisent son login et son magasin
        ExecutorService taches = new DelegatingSecurityContextExecutorService(
                Executors.newFixedThreadPool(Math.min(TACHES_MAX, aCharger.size())));
        try {
            Map<String, Future<WidgetData>> enCours = new LinkedHashMap<>();
            for (ElementGrille element : aCharger) {
                TuileDemandeeDTO tuile = demandes.get(element.id());
                Map<String, String> params = lireParametresServeur(element, tuile, comparaison);
                enCours.put(
                        element.id(),
                        taches.submit(() -> dashboardWidgetService.load(
                                element.widgetKey(), tuile.du(), tuile.au(), null, params)));
            }
            enCours.forEach((id, tache) -> chargements.put(id, attendre(id, tache)));
        } finally {
            taches.shutdownNow();
        }
        return chargements;
    }

    private Chargement attendre(String id, Future<WidgetData> tache) {
        try {
            return new Chargement(tache.get(DELAI_TUILE_SECONDES, TimeUnit.SECONDS), null);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Chargement(null, INDISPONIBLE);
        } catch (ExecutionException | TimeoutException e) {
            tache.cancel(true);
            log.warn("Export de l'accueil : tuile {} indisponible", id, e.getCause() != null ? e.getCause() : e);
            return new Chargement(null, INDISPONIBLE);
        }
    }

    /** Ceux de l'écran ({@code parametresServeur}) : la tuile, sans ses réglages d'affichage, et la comparaison. */
    static Map<String, String> lireParametresServeur(
            ElementGrille element, TuileDemandeeDTO tuile, String comparaison) {
        Map<String, String> params = new HashMap<>(element.params());
        params.keySet().removeAll(PARAMS_ECRAN);
        params.values().removeIf(valeur -> valeur == null || valeur.isEmpty());
        // Une tuile hors période n'a pas de comparaison ; AUTO est la règle du serveur, sans paramètre
        if (tuile.du() != null && StringUtils.hasText(comparaison) && !"AUTO".equals(comparaison)) {
            params.put("comparaison", comparaison);
        }
        return params;
    }

    // ── Composition ───────────────────────────────────────────────────────────────────────────

    /**
     * Les blocs dans l'ordre de la grille. Un titre de section n'est imprimé que si une tuile cochée le suit avant le titre
     * suivant ; les indicateurs qui se suivent forment une rangée.
     */
    List<BlocRapportAccueil> composer(
            List<ElementGrille> grille,
            Map<String, TuileDemandeeDTO> demandes,
            Map<String, Chargement> chargements,
            RequeteRapportAccueilDTO demande,
            LocalDate aujourdhui) {
        List<BlocRapportAccueil> blocs = new ArrayList<>();
        List<TuileKpi> rangee = new ArrayList<>();
        String sectionEnAttente = null;
        for (ElementGrille element : grille) {
            if (TITRE_SECTION.equals(element.widgetKey())) {
                String texte = element.params().get("text");
                sectionEnAttente = StringUtils.hasText(texte) ? texte : "Section";
                continue;
            }
            TuileDemandeeDTO tuile = demandes.get(element.id());
            if (tuile == null) {
                continue;
            }
            if (sectionEnAttente != null) {
                viderRangee(rangee, blocs);
                blocs.add(BlocRapportAccueil.section(sectionEnAttente));
                sectionEnAttente = null;
            }
            String titre = lireTitre(tuile, element);
            switch (element.widgetKey()) {
                case NOTE -> {
                    String texte = element.params().get("text");
                    if (StringUtils.hasText(texte)) {
                        viderRangee(rangee, blocs);
                        blocs.add(BlocRapportAccueil.note(titre, texte));
                    }
                }
                case BANDEAU_ALERTES -> {
                    viderRangee(rangee, blocs);
                    blocs.add(BlocRapportAccueil.alertes(titre, lireAlertes(demande)));
                }
                default ->
                    ajouterTuile(
                            titre,
                            element,
                            tuile,
                            chargements.get(element.id()),
                            lireMention(tuile, demande),
                            aujourdhui,
                            rangee,
                            blocs);
            }
        }
        viderRangee(rangee, blocs);
        return blocs;
    }

    private void ajouterTuile(
            String titre,
            ElementGrille element,
            TuileDemandeeDTO tuile,
            Chargement chargement,
            String mention,
            LocalDate aujourdhui,
            List<TuileKpi> rangee,
            List<BlocRapportAccueil> blocs) {
        String visualisation = tuile.visualisation();
        if (chargement == null || chargement.donnees() == null) {
            if ("KPI".equals(visualisation)) {
                rangee.add(new TuileKpi(
                        titre, "—", null, List.of(new Complement(INDISPONIBLE, "defavorable")), null, mention));
            } else {
                viderRangee(rangee, blocs);
                blocs.add(BlocRapportAccueil.vide(titre, mention, INDISPONIBLE));
            }
            return;
        }
        WidgetData donnees = chargement.donnees();
        if (donnees instanceof WidgetData.Kpi kpi) {
            rangee.add(MiseEnFormeTuile.versTuileKpi(
                    titre, kpi, lireSens(tuile.sensFavorable()), element.params(), mention));
            return;
        }
        viderRangee(rangee, blocs);
        String libelleVide = tuile.du() == null ? "Rien à signaler" : "Aucune donnée sur la période";
        boolean enGraphique =
                visualisation == null ? donnees instanceof WidgetData.Series : GRAPHIQUES.contains(visualisation);
        if (enGraphique) {
            SeriesATracer series = MiseEnFormeTuile.versSeries(donnees, tuile.colonnesGraphe());
            if (series != null) {
                blocs.add(
                        series.estVide()
                                ? BlocRapportAccueil.vide(titre, mention, libelleVide)
                                : BlocRapportAccueil.graphe(
                                        titre, mention, dessiner(visualisation, series, lirePied(donnees))));
                return;
            }
        }
        // Un tableau, ou un graphique impossible à tracer (pas de colonne texte) : le tableau dit tout
        Tableau tableau = MiseEnFormeTuile.versTableau(donnees, aujourdhui);
        blocs.add(
                tableau == null || tableau.lignes().isEmpty()
                        ? BlocRapportAccueil.vide(titre, mention, libelleVide)
                        : BlocRapportAccueil.tableau(titre, mention, tableau));
    }

    // ── Classeur ──────────────────────────────────────────────────────────────────────────────

    /**
     * Le classeur dans l'ordre de la grille, avec les règles du PDF : un titre de section seulement si une tuile cochée le
     * suit. Un chiffre clé est une ligne de la synthèse ; un tableau ou un graphique, une feuille — un graphique s'y lit
     * en tableau, une colonne par série.
     */
    void remplirClasseur(
            ClasseurAccueil classeur,
            List<ElementGrille> grille,
            Map<String, TuileDemandeeDTO> demandes,
            Map<String, Chargement> chargements,
            RequeteRapportAccueilDTO demande,
            LocalDate aujourdhui) {
        String sectionEnAttente = null;
        for (ElementGrille element : grille) {
            if (TITRE_SECTION.equals(element.widgetKey())) {
                String texte = element.params().get("text");
                sectionEnAttente = StringUtils.hasText(texte) ? texte : "Section";
                continue;
            }
            TuileDemandeeDTO tuile = demandes.get(element.id());
            if (tuile == null) {
                continue;
            }
            if (sectionEnAttente != null) {
                classeur.ajouterSection(sectionEnAttente);
                sectionEnAttente = null;
            }
            String titre = lireTitre(tuile, element);
            String periode = lirePeriodeClasseur(tuile);
            switch (element.widgetKey()) {
                case NOTE -> {
                    String texte = element.params().get("text");
                    if (StringUtils.hasText(texte)) {
                        classeur.ajouterNote(titre, texte);
                    }
                }
                case BANDEAU_ALERTES -> classeur.ajouterAlertes(titre, lireAlertes(demande));
                default -> {
                    Chargement chargement = chargements.get(element.id());
                    if (chargement == null || chargement.donnees() == null) {
                        classeur.ajouterIndisponible(titre, periode, INDISPONIBLE);
                    } else if (chargement.donnees() instanceof WidgetData.Kpi kpi) {
                        classeur.ajouterIndicateur(
                                titre,
                                kpi,
                                lireSens(tuile.sensFavorable()),
                                periode,
                                MiseEnFormeTuile.lireAlerte(kpi.value(), element.params()));
                    } else {
                        classeur.ajouterTableau(
                                titre,
                                periode,
                                chargement.donnees(),
                                tuile.du() == null ? "Rien à signaler" : "Aucune donnée sur la période",
                                aujourdhui);
                    }
                }
            }
        }
    }

    /** Dans le classeur, chaque ligne dit sa période : il se trie et se filtre, une mention de bloc s'y perdrait. */
    static String lirePeriodeClasseur(TuileDemandeeDTO tuile) {
        if (tuile.du() == null) {
            return "Situation du jour";
        }
        LocalDate au = tuile.au() != null ? tuile.au() : tuile.du();
        return tuile.du().equals(au)
                ? "Le " + tuile.du().format(JOUR)
                : "Du " + tuile.du().format(JOUR) + " au " + au.format(JOUR);
    }

    /** Courbes et barres pleine largeur ; barres horizontales, camembert et anneau en barres classées, à leur hauteur. */
    private Graphe dessiner(String visualisation, SeriesATracer series, String pied) {
        String viz = visualisation == null ? "LINE" : visualisation;
        return switch (viz) {
            case "BAR" ->
                new Graphe(
                        graphiquePilotageService.dessinerBarres(
                                series.libelles(), series.series(), series.unite(), FormatGraphe.LARGE),
                        "graphe-large",
                        pied);
            case "HBAR", "PIE", "DOUGHNUT" ->
                new Graphe(
                        graphiquePilotageService.dessinerClassement(series.libelles(), series.series(), series.unite()),
                        "graphe-large-libre",
                        pied);
            default ->
                new Graphe(
                        graphiquePilotageService.dessinerCourbes(
                                series.libelles(), series.series(), series.unite(), FormatGraphe.LARGE),
                        "graphe-large",
                        pied);
        };
    }

    private static void viderRangee(List<TuileKpi> rangee, List<BlocRapportAccueil> blocs) {
        if (!rangee.isEmpty()) {
            blocs.add(BlocRapportAccueil.tuiles(List.copyOf(rangee)));
            rangee.clear();
        }
    }

    private static String lirePied(WidgetData donnees) {
        return switch (donnees) {
            case WidgetData.Series series -> series.footer();
            case WidgetData.Table table -> table.footer();
            case WidgetData.Kpi ignored -> null;
        };
    }

    private static String lireTitre(TuileDemandeeDTO tuile, ElementGrille element) {
        if (StringUtils.hasText(tuile.titre())) {
            return tuile.titre();
        }
        return element.titre() != null ? element.titre() : element.widgetKey();
    }

    private static SensFavorable lireSens(String sens) {
        if (sens == null) {
            return SensFavorable.HAUSSE;
        }
        try {
            return SensFavorable.valueOf(sens);
        } catch (IllegalArgumentException e) {
            return SensFavorable.HAUSSE;
        }
    }

    /** La période d'une tuile quand elle n'est pas celle de la barre ; « Situation du jour » pour une tuile hors période. */
    static String lireMention(TuileDemandeeDTO tuile, RequeteRapportAccueilDTO demande) {
        if (tuile.du() == null) {
            return "Situation du jour";
        }
        LocalDate au = tuile.au() != null ? tuile.au() : tuile.du();
        if (tuile.du().equals(demande.du()) && au.equals(demande.au())) {
            return null;
        }
        return tuile.du().equals(au)
                ? "Période de la tuile : le " + tuile.du().format(JOUR)
                : "Période de la tuile : du " + tuile.du().format(JOUR) + " au " + au.format(JOUR);
    }

    private static List<Alerte> lireAlertes(RequeteRapportAccueilDTO demande) {
        if (demande.alertes() == null) {
            return List.of();
        }
        return demande.alertes().stream()
                .map(alerte -> new Alerte(alerte.libelle(), alerte.nombre(), alerte.gravite(), alerte.contexte()))
                .toList();
    }

    static String lireContexte(String comparaison, LocalDateTime edition) {
        String reference = switch (comparaison == null ? "AUTO" : comparaison) {
            case "PRECEDENTE" -> "la même durée juste avant";
            case "N1" -> "les mêmes dates un an plus tôt";
            default -> "la période de référence de chaque indicateur";
        };
        return "Évolutions comparées à " + reference + ". Édité le " + edition.format(EDITION) + ".";
    }

    // ── Rendu ─────────────────────────────────────────────────────────────────────────────────

    /**
     * Les textes des tuiles (pieds, détails, contextes des alertes) groupent les milliers avec l'espace fine insécable
     * de la locale française (U+202F), que les polices du PDF n'ont pas : le séparateur disparaissait (« 9214308
     * FCFA »). L'espace insécable ordinaire (U+00A0) est dessinée et ne coupe pas le montant en fin de ligne.
     */
    static String remplacerEspacesFines(String html) {
        return html.replace(' ', ' ');
    }

    private static byte[] convertirEnPdf(String html) {
        try (ByteArrayOutputStream sortie = new ByteArrayOutputStream()) {
            ITextRenderer renderer = new ITextRenderer();
            renderer.setDocumentFromString(DemoWatermark.apply(remplacerEspacesFines(html)));
            renderer.layout();
            renderer.createPDF(sortie);
            return sortie.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    protected String getTemplateAsHtml(Context context) {
        return templateEngine.process(GABARIT, context);
    }

    @Override
    protected String getTemplateAsHtml() {
        throw new UnsupportedOperationException("Le rapport de l'accueil se construit par imprimerRapport");
    }

    @Override
    protected Map<String, Object> getParameters() {
        return Map.of();
    }

    @Override
    protected String getGenerateFileName() {
        return "accueil";
    }
}
