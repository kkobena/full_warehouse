package com.kobe.warehouse.service.stock.integration;

import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

import com.kobe.warehouse.domain.enumeration.CategorieChiffreAffaire;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.service.UserService;
import com.kobe.warehouse.service.dashboard.widget.WidgetContext;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.provider.VentesWidgets;
import com.kobe.warehouse.service.dto.filter.CommandeFilterDTO;
import com.kobe.warehouse.service.financiel_transaction.TableauPharmacienService;
import com.kobe.warehouse.service.financiel_transaction.dto.MvtParam;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stock.CommandeDataService;
import com.kobe.warehouse.test.EspionDePlans;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import jakarta.persistence.EntityManager;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.Parameter;
import java.lang.reflect.ParameterizedType;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Savepoint;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.core.type.filter.AssignableTypeFilter;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

/**
 * Mesure, sur le volume des mesures du catalogue, les requêtes du module de commandes, des rapports et des widgets de
 * l'accueil, ainsi que le rafraîchissement des vues matérialisées que lisent les rapports.
 *
 * <p>Les services sont construits avec leurs vrais repositories ; seuls les rendus (PDF, Excel, CSV) et les
 * services hors lecture sont simulés. Les méthodes de lecture des rapports sont découvertes par réflexion, leurs
 * paramètres tirés de leur nom : une période d'un an, une limite de 10, une page de 20.
 *
 * <p>Lancement : {@code -Dtest=MesureCommandesRapportsAccueilIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-commandes-rapports-accueil.md}. {@code -Dmesure.filtre=<texte>} ne garde que les cas dont
 * le nom le contient.
 */
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
class MesureCommandesRapportsAccueilIntegrationTest extends AbstractMesureVolumeIntegrationTest {

    private static final LocalDate AUJOURDHUI = LocalDate.now();

    /** Les tables dont une lecture complète est signalée. */
    private static final Set<String> TABLES_SURVEILLEES = Set.of(
            "produit",
            "stock_produit",
            "fournisseur_produit",
            "order_line",
            "commande",
            "sales",
            "sales_line",
            "payment_transaction",
            "third_party_sale_line",
            "lot",
            "suggestion_line",
            "inventory_transaction");

    private static final List<String> ORDRE_DES_VUES = List.of(
            "mv_dashboard_ca_daily",
            "mv_dashboard_ca_payment_methods",
            "mv_stock_alerts",
            "mv_daily_sales_summary",
            "mv_dashboard_ca_product_families",
            "mv_monthly_top_products",
            "mv_produits_frequents_comptoir",
            "mv_stock_valuation",
            "mv_stock_valuation_by_rayon",
            "mv_customer_rfm",
            "mv_supplier_performance",
            "mv_marge_produit");

    record Resultat(
            String nom,
            double ms,
            int requetes,
            TreeSet<String> parcoursComplets,
            List<String> lentes,
            String erreur) {}

    private final Map<Class<?>, Object> instances = new HashMap<>();
    private final Set<Class<?>> enConstruction = new HashSet<>();
    private final StringBuilder detail = new StringBuilder();

    @Test
    @Timeout(3600)
    void mesurer() throws Exception {
        AppConfigurationService configuration = services.appConfigurationService;
        lenient().when(configuration.getNombreJourRetentionCommande()).thenReturn(30);
        UserService userService = mock(UserService.class);
        lenient().when(userService.getUser()).thenReturn(utilisateur);
        instances.put(AppConfigurationService.class, configuration);
        instances.put(UserService.class, userService);
        instances.put(EntityManager.class, em);
        instances.put(
                com.fasterxml.jackson.databind.ObjectMapper.class,
                new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules());

        long t0 = System.nanoTime();
        genererLeVolume();
        progression("volume généré", t0);
        String vues = rafraichirLesVues();
        progression("vues rafraîchies", t0);
        em.flush();
        em.unwrap(Session.class).setHibernateFlushMode(org.hibernate.FlushMode.MANUAL);
        em.unwrap(Session.class).setDefaultReadOnly(true);

        Map<String, Appel> cas = new LinkedHashMap<>();
        ajouterLesCommandes(cas);
        ajouterLeTableauPharmacien(cas);
        ajouterLesRapports(cas);
        ajouterLesWidgets(cas, configuration);

        String filtre = System.getProperty("mesure.filtre", "");
        List<Resultat> resultats = new ArrayList<>();
        for (var e : cas.entrySet()) {
            if (e.getKey().contains(filtre)) {
                long t = System.nanoTime();
                resultats.add(mesurer(e.getKey(), e.getValue()));
                progression("cas « " + e.getKey() + " »", t);
            }
        }
        progression("tous les cas mesurés", t0);

        StringBuilder sb = new StringBuilder("# Commandes, rapports, accueil — mesure sur volume\n\n");
        sb.append(vues);
        sb.append("\n## Cas, du plus lent au plus rapide\n\n");
        sb.append("| Cas | Durée (ms) | Requêtes SQL | Tables lues en entier | Erreur |\n|---|---:|---:|---|---|\n");
        resultats.stream()
                .sorted(Comparator.comparingDouble(Resultat::ms).reversed())
                .forEach(r -> sb.append("| ")
                        .append(r.nom())
                        .append(String.format(Locale.ROOT, " | %.1f | ", r.ms()))
                        .append(r.requetes())
                        .append(" | ")
                        .append(String.join(", ", r.parcoursComplets()))
                        .append(" | ")
                        .append(r.erreur() == null ? "" : r.erreur().replace('|', '/'))
                        .append(" |\n"));
        sb.append("\n## Requêtes les plus longues des cas de plus de 20 ms\n");
        resultats.stream()
                .filter(r -> r.ms() > 20)
                .sorted(Comparator.comparingDouble(Resultat::ms).reversed())
                .forEach(r -> {
                    sb.append("\n### ").append(r.nom()).append("\n\n");
                    r.lentes().forEach(l -> sb.append("- ").append(l).append('\n'));
                });
        sb.append(detail);
        Path fichier = Path.of("target", "mesure-commandes-rapports-accueil.md");
        Files.createDirectories(fichier.getParent());
        Files.writeString(fichier, sb.toString(), StandardCharsets.UTF_8);
        System.out.println("\n===== MESURE COMMANDES RAPPORTS ACCUEIL\n" + sb);
    }

    // ------------------------------------------------------------------ cas

    private void ajouterLesCommandes(Map<String, Appel> cas) {
        CommandeDataService commandes = construire(CommandeDataService.class);
        Pageable page = PageRequest.of(0, 20);
        cas.put(
                "Commandes : liste, bons clôturés",
                () -> commandes.fetchCommandes(
                        new CommandeFilterDTO().setOrderStatuts(EnumSet.of(OrderStatut.CLOSED)), page));
        cas.put(
                "Commandes : liste, en cours",
                () -> commandes.fetchCommandes(
                        new CommandeFilterDTO().setOrderStatuts(EnumSet.of(OrderStatut.REQUESTED)), page));
        cas.put(
                "Commandes : liste, recherche de bon « CMD99 »",
                () -> commandes.fetchCommandes(
                        new CommandeFilterDTO()
                                .setOrderStatuts(EnumSet.of(OrderStatut.CLOSED))
                                .setSearchCommande("CMD99"),
                        page));
        cas.put(
                "Commandes : liste, recherche de produit « AB »",
                () -> commandes.fetchCommandes(
                        new CommandeFilterDTO()
                                .setOrderStatuts(EnumSet.of(OrderStatut.CLOSED))
                                .setSearch("AB"),
                        page));
        cas.put(
                "Commandes : liste, recherche de produit par CIP « 10012 »",
                () -> commandes.fetchCommandes(
                        new CommandeFilterDTO()
                                .setOrderStatuts(EnumSet.of(OrderStatut.REQUESTED, OrderStatut.RECEIVED))
                                .setSearch("10012"),
                        page));
        cas.put("Commandes : tableau de bord", commandes::getDashboard);
        Object[] derniere = (Object[])
                em.createNativeQuery("select id, order_date from commande where id >= 1000000 order by id desc limit 1")
                        .getSingleResult();
        var id = new com.kobe.warehouse.domain.CommandeId(((Number) derniere[0]).intValue(), (LocalDate) derniere[1]);
        cas.put("Commandes : détail d'un bon (findOneById)", () -> commandes.findOneById(id));
        cas.put(
                "Commandes : lignes d'un bon, filtrées",
                () -> commandes.filterCommandeLines(new CommandeFilterDTO()
                        .setCommandeId(id.getId())
                        .setOrderDate(id.getOrderDate())
                        .setOrderBy(com.kobe.warehouse.service.dto.Sort.PRODUIT_LIBELLE)));
        cas.put("Commandes : lignes d'un bon, paginées", () -> commandes.filterCommandeLines(id, page));
        cas.put("Commandes : saisie d'un bon (getCommandeById)", () -> commandes.getCommandeById(id));
        MvtParam annee = new MvtParam();
        annee.setFromDate(AUJOURDHUI.minusYears(1));
        annee.setToDate(AUJOURDHUI);
        cas.put("Commandes : tableau pharmacien, par jour", () -> commandes.fetchReportTableauPharmacienData(annee));
        MvtParam mensuel = new MvtParam();
        mensuel.setFromDate(AUJOURDHUI.minusYears(1));
        mensuel.setToDate(AUJOURDHUI);
        mensuel.setGroupeBy("month");
        cas.put("Commandes : tableau pharmacien, par mois", () -> commandes.fetchReportTableauPharmacienData(mensuel));
    }

    /** L'écran du tableau pharmacien en entier : ventes, achats et avoirs fournisseur, par jour et par mois. */
    private void ajouterLeTableauPharmacien(Map<String, Appel> cas) {
        TableauPharmacienService tableau = construire(TableauPharmacienService.class);
        cas.put(
                "Tableau pharmacien : un mois, par jour",
                () -> tableau.getTableauPharmacien(parametres(AUJOURDHUI.withDayOfMonth(1), null)));
        cas.put(
                "Tableau pharmacien : un an, par jour",
                () -> tableau.getTableauPharmacien(parametres(AUJOURDHUI.minusYears(1), null)));
        cas.put(
                "Tableau pharmacien : un an, par mois",
                () -> tableau.getTableauPharmacien(parametres(AUJOURDHUI.minusYears(1), "month")));
    }

    private static MvtParam parametres(LocalDate debut, String regroupement) {
        MvtParam p = new MvtParam();
        p.setFromDate(debut);
        p.setToDate(AUJOURDHUI);
        p.setGroupeBy(regroupement);
        p.setCategorieChiffreAffaires(CategorieChiffreAffaire.officine());
        return p;
    }

    /** Chaque méthode de lecture de chaque service de rapport, paramètres tirés de leur nom. */
    private void ajouterLesRapports(Map<String, Appel> cas) throws Exception {
        var scanner = new ClassPathScanningCandidateComponentProvider(false) {
            @Override
            protected boolean isCandidateComponent(
                    org.springframework.beans.factory.annotation.AnnotatedBeanDefinition definition) {
                return definition.getMetadata().isInterface();
            }
        };
        scanner.addIncludeFilter((reader, factory) -> reader.getClassMetadata().isInterface()
                && reader.getClassMetadata().getClassName().endsWith("Service"));
        List<String> interfaces = scanner.findCandidateComponents("com.kobe.warehouse.service.report").stream()
                .map(BeanDefinition::getBeanClassName)
                .filter(n -> n.matches("com\\.kobe\\.warehouse\\.service\\.report\\.[A-Za-z]+"))
                .sorted()
                .toList();
        for (String nom : interfaces) {
            Class<?> type = Class.forName(nom);
            Object service;
            try {
                service = construire(type);
            } catch (RuntimeException e) {
                detail.append("\n- service non construit : ")
                        .append(type.getSimpleName())
                        .append(" — ")
                        .append(e);
                continue;
            }
            if (org.mockito.Mockito.mockingDetails(service).isMock()) {
                continue;
            }
            for (Method m : type.getMethods()) {
                if (m.isDefault() || Modifier.isStatic(m.getModifiers()) || !estUneLecture(m)) {
                    continue;
                }
                cas.put(
                        "Rapport : " + type.getSimpleName() + "." + m.getName() + "("
                                + Arrays.stream(m.getParameters())
                                        .map(Parameter::getName)
                                        .reduce((a, b) -> a + ", " + b)
                                        .orElse("")
                                + ")",
                        () -> invoquer(service, m));
            }
        }
    }

    private void ajouterLesWidgets(Map<String, Appel> cas, AppConfigurationService configuration) throws Exception {
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Configuration.class));
        WidgetContext contexte =
                new WidgetContext(AUJOURDHUI.withDayOfMonth(1), AUJOURDHUI, MAGASIN_ID, utilisateur.getLogin());
        for (BeanDefinition definition : scanner.findCandidateComponents(VentesWidgets.class.getPackageName())) {
            Class<?> type = Class.forName(definition.getBeanClassName());
            Constructor<?> constructeur = type.getDeclaredConstructor(AppConfigurationService.class);
            constructeur.setAccessible(true);
            Object widgets = constructeur.newInstance(configuration);
            for (Method m : type.getDeclaredMethods()) {
                if (!m.isAnnotationPresent(Bean.class)
                        || !WidgetDataProvider.class.isAssignableFrom(m.getReturnType())) {
                    continue;
                }
                m.setAccessible(true);
                Object[] args = Arrays.stream(m.getParameterTypes())
                        .map(this::construire)
                        .toArray();
                WidgetDataProvider widget = (WidgetDataProvider) m.invoke(widgets, args);
                cas.put("Accueil : widget " + widget.key(), () -> widget.load(contexte, Map.of()));
            }
        }
    }

    // ------------------------------------------------------------------ vues matérialisées

    /** Rafraîchit les vues matérialisées dans l'ordre du job, chacune chronométrée. */
    private String rafraichirLesVues() {
        StringBuilder sb =
                new StringBuilder("## Rafraîchissement des vues matérialisées\n\n| Vue | Durée (ms) |\n|---|---:|\n");
        List<String> existantes = new ArrayList<>();
        executer(st -> {
            try (var rs = st.executeQuery("select matviewname from pg_matviews where schemaname = current_schema()")) {
                while (rs.next()) {
                    existantes.add(rs.getString(1));
                }
            }
        });
        List<String> ordre = new ArrayList<>(
                ORDRE_DES_VUES.stream().filter(existantes::contains).toList());
        existantes.stream().filter(v -> !ordre.contains(v)).sorted().forEach(ordre::add);
        for (String vue : ordre) {
            em.unwrap(Session.class).doWork(c -> {
                Savepoint sp = c.setSavepoint();
                try (var st = c.createStatement()) {
                    long t0 = System.nanoTime();
                    st.execute("refresh materialized view " + vue);
                    st.execute("analyze " + vue);
                    sb.append(
                            String.format(Locale.ROOT, "| %s | %.0f |%n", vue, (System.nanoTime() - t0) / 1_000_000.0));
                    c.releaseSavepoint(sp);
                } catch (java.sql.SQLException e) {
                    c.rollback(sp);
                    sb.append("| ")
                            .append(vue)
                            .append(" | échec : ")
                            .append(e.getMessage().lines().findFirst().orElse(""))
                            .append(" |\n");
                }
            });
        }
        return sb.toString();
    }

    // ------------------------------------------------------------------ mesure

    private Resultat mesurer(String nom, Appel appel) {
        em.clear();
        List<Double> temps = new ArrayList<>();
        try {
            double premier = executerDansUnPointDeSauvegarde(appel);
            int repetitions = premier > 2_000 ? 1 : 3;
            for (int i = 0; i < repetitions; i++) {
                em.clear();
                temps.add(executerDansUnPointDeSauvegarde(appel));
            }
        } catch (Throwable e) {
            Throwable cause = e;
            while ((cause instanceof InvocationTargetException || cause.getCause() != null)
                    && cause.getCause() != null
                    && cause.getCause() != cause) {
                cause = cause.getCause();
            }
            String message = cause.getClass().getSimpleName() + " : "
                    + String.valueOf(cause.getMessage()).lines().findFirst().orElse("");
            return new Resultat(
                    nom, 0, 0, new TreeSet<>(), List.of(), message.substring(0, Math.min(200, message.length())));
        }
        em.clear();
        executer(st -> {
            st.execute("load 'auto_explain'");
            st.execute("set auto_explain.log_min_duration = 0");
            st.execute("set auto_explain.log_analyze = on");
            st.execute("set auto_explain.log_timing = off");
            st.execute("set auto_explain.log_nested_statements = on");
            st.execute("set auto_explain.log_format = json");
        });
        String debut = "mesure:debut:" + System.nanoTime();
        String fin = "mesure:fin:" + System.nanoTime();
        IntegrationPostgresDatabase.oublierLeJournal();
        executer(st -> st.execute(EspionDePlans.baliser(debut)));
        try {
            executerDansUnPointDeSauvegarde(appel);
        } catch (Throwable ignore) {
            // déjà mesuré sans erreur
        }
        executer(st -> {
            st.execute("close all");
            st.execute(EspionDePlans.baliser(fin));
            st.execute("set auto_explain.log_min_duration = -1");
        });
        TreeSet<String> complets = new TreeSet<>();
        for (EspionDePlans.Plan plan : EspionDePlans.plansEntre(debut, fin)) {
            plan.acces().stream()
                    .filter(a -> a.contains(" : Seq Scan"))
                    .map(a -> a.substring(0, a.indexOf(" : ")).replaceAll("_\\d{4}(_\\d{2})?$", ""))
                    .filter(TABLES_SURVEILLEES::contains)
                    .forEach(complets::add);
        }
        int requetes = EspionDePlans.nombreDeRequetesEntre(debut, fin);
        List<String> lentes = EspionDePlans.dureesEntre(debut, fin).stream()
                .limit(4)
                .map(l -> l.length() > 400 ? l.substring(0, 400) + "…" : l)
                .toList();
        double[] tri = temps.stream().mapToDouble(Double::doubleValue).sorted().toArray();
        return new Resultat(nom, tri[tri.length / 2], requetes, complets, lentes, null);
    }

    /** Une trace horodatée sur la sortie standard : sans elle, une mesure de plus d'une heure ne dit pas où elle en est. */
    private static void progression(String etape, long depuis) {
        System.out.printf(
                Locale.ROOT,
                "%s mesure : %s (%.1f s)%n",
                java.time.LocalTime.now().withNano(0),
                etape,
                (System.nanoTime() - depuis) / 1e9);
    }

    /** Une erreur SQL annulerait la transaction du test : chaque appel a son point de sauvegarde. */
    private double executerDansUnPointDeSauvegarde(Appel appel) throws Throwable {
        Savepoint[] sp = new Savepoint[1];
        em.unwrap(Session.class).doWork(c -> sp[0] = c.setSavepoint());
        long t0 = System.nanoTime();
        try {
            appel.run();
            double ms = (System.nanoTime() - t0) / 1_000_000.0;
            em.unwrap(Session.class).doWork(c -> c.releaseSavepoint(sp[0]));
            return ms;
        } catch (Throwable e) {
            em.clear();
            em.unwrap(Session.class).doWork(c -> c.rollback(sp[0]));
            throw e;
        }
    }

    // ------------------------------------------------------------------ assemblage des services

    private static boolean estUneLecture(Method m) {
        String n = m.getName();
        return (n.startsWith("get") || n.startsWith("fetch") || n.startsWith("detect"))
                && m.getReturnType() != byte[].class
                && !m.getReturnType().getName().contains("Resource")
                && !m.getReturnType().getName().contains("ResponseEntity");
    }

    private Object invoquer(Object service, Method m) throws Exception {
        Object[] args = Arrays.stream(m.getParameters()).map(this::valeur).toArray();
        try {
            return m.invoke(service, args);
        } catch (InvocationTargetException e) {
            if (e.getCause() instanceof Exception ex) {
                throw ex;
            }
            throw e;
        }
    }

    /** La valeur d'un paramètre, d'après son type et son nom. */
    private Object valeur(Parameter p) {
        Class<?> t = p.getType();
        String n = p.getName().toLowerCase(Locale.ROOT);
        if (t == LocalDate.class) {
            if (n.contains("start") || n.contains("from") || n.contains("debut")) {
                return AUJOURDHUI.minusYears(1);
            }
            if (n.contains("end") || n.contains("to") || n.contains("fin")) {
                return AUJOURDHUI;
            }
            if (n.contains("month") || n.contains("mois")) {
                return AUJOURDHUI.withDayOfMonth(1);
            }
            return AUJOURDHUI.minusDays(1);
        }
        if (t == LocalDateTime.class) {
            return n.contains("end") || n.contains("to")
                    ? LocalDateTime.now()
                    : LocalDateTime.now().minusYears(1);
        }
        if (t == Integer.class || t == int.class) {
            Integer v = null;
            if (n.contains("year")) {
                v = n.contains("previous") ? AUJOURDHUI.getYear() - 1 : AUJOURDHUI.getYear();
            } else if (n.contains("limit") || n.contains("topn") || n.equals("size")) {
                v = n.equals("size") ? 20 : 10;
            } else if (n.equals("page")) {
                v = 0;
            } else if (n.contains("month")) {
                v = 6;
            } else if (n.contains("seuil")) {
                v = n.contains("haut") ? 40 : 20;
            } else if (n.contains("fournisseurid") || n.contains("produitid")) {
                v = 1_000_001;
            }
            return v == null && t == int.class ? (Object) 0 : v;
        }
        if (t == Long.class || t == long.class) {
            return n.contains("product") || n.contains("produit") ? 1_000_001L : (t == long.class ? 0L : null);
        }
        if (t == Double.class || t == double.class) {
            return 50.0;
        }
        if (t == BigDecimal.class) {
            return n.contains("support") ? new BigDecimal("0.01") : new BigDecimal("0.1");
        }
        if (t == boolean.class || t == Boolean.class) {
            return false;
        }
        if (t == String.class) {
            return switch (n) {
                case "periode" -> "year";
                case "period" -> "monthly";
                case "method" -> null;
                default -> null;
            };
        }
        if (Pageable.class.isAssignableFrom(t)) {
            return PageRequest.of(0, 20);
        }
        if (t.isEnum()) {
            return t.getEnumConstants()[0];
        }
        if (List.class.isAssignableFrom(t) || Set.class.isAssignableFrom(t)) {
            if (p.getParameterizedType() instanceof ParameterizedType pt
                    && pt.getActualTypeArguments()[0] instanceof Class<?> e
                    && e.isEnum()) {
                List<Object> tous = Arrays.asList(e.getEnumConstants());
                return List.class.isAssignableFrom(t) ? tous : new HashSet<>(tous);
            }
            return List.class.isAssignableFrom(t) ? List.of() : Set.of();
        }
        if (t.isRecord()) {
            try {
                Constructor<?> canonique = t.getDeclaredConstructor(Arrays.stream(t.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getType)
                        .toArray(Class<?>[]::new));
                return canonique.newInstance(Arrays.stream(canonique.getParameters())
                        .map(this::valeur)
                        .toArray());
            } catch (ReflectiveOperationException e) {
                return null;
            }
        }
        // Un objet de paramètres : construit vide, ses dates renseignées d'après leur nom
        try {
            Object o = t.getDeclaredConstructor().newInstance();
            for (Field f : t.getDeclaredFields()) {
                if (f.getType() == LocalDate.class && !Modifier.isStatic(f.getModifiers())) {
                    f.setAccessible(true);
                    String fn = f.getName().toLowerCase(Locale.ROOT);
                    f.set(
                            o,
                            fn.contains("end") || fn.contains("to") || fn.contains("fin")
                                    ? AUJOURDHUI
                                    : AUJOURDHUI.minusYears(1));
                }
            }
            return o;
        } catch (ReflectiveOperationException e) {
            return null;
        }
    }

    /**
     * Le service réel d'un type : repository du contexte, sinon implémentation construite avec ses dépendances, sinon
     * simulation. Sont simulés les rendus (PDF, Excel, CSV, impression) et tout ce qui n'est pas un service de
     * lecture des modules mesurés.
     */
    @SuppressWarnings("unchecked")
    private <T> T construire(Class<T> type) {
        Object deja = instances.get(type);
        if (deja != null) {
            return (T) deja;
        }
        Object o;
        var bean = IntegrationPostgresDatabase.context().getBeanProvider(type).getIfUnique();
        if (bean != null) {
            o = bean;
        } else if (!aConstruire(type) || enConstruction.contains(type)) {
            o = mock(type);
        } else {
            Class<?> impl = implementation(type);
            if (impl == null) {
                o = mock(type);
            } else {
                enConstruction.add(type);
                try {
                    o = instancier(impl);
                } finally {
                    enConstruction.remove(type);
                }
            }
        }
        instances.put(type, o);
        return (T) o;
    }

    private static boolean aConstruire(Class<?> type) {
        String n = type.getName();
        if (!n.startsWith("com.kobe.warehouse.")) {
            return false;
        }
        if (n.matches(".*(Pdf|Excel|Csv|Export|Print|Receipt|Mail|Sms|Report(Report)?Service$|Sevice).*")
                && !n.startsWith("com.kobe.warehouse.service.report.")) {
            return false;
        }
        if (n.startsWith("com.kobe.warehouse.service.report.")
                && n.matches(".*(Pdf|Excel|Csv|Export|ReportReport|CommonReport|SaleInvoice|InventoryReport).*")) {
            return false;
        }
        if (n.startsWith("com.kobe.warehouse.repository.")) {
            return true;
        }
        return n.startsWith("com.kobe.warehouse.service.report.")
                || n.startsWith("com.kobe.warehouse.service.stat.")
                || n.startsWith("com.kobe.warehouse.service.dashboard.")
                || n.startsWith("com.kobe.warehouse.service.ap.")
                || n.startsWith("com.kobe.warehouse.service.mobile.MobileTodo")
                || n.startsWith("com.kobe.warehouse.service.financiel_transaction.")
                || Set.of(
                                "com.kobe.warehouse.service.DashboardAlertService",
                                "com.kobe.warehouse.service.declaration_ca.ModeChiffreAffaireResolver",
                                "com.kobe.warehouse.service.stock.CommandeDataService",
                                "com.kobe.warehouse.repository.CustomizedCommandeService",
                                "com.kobe.warehouse.service.reglement.differe.service.ReglementDiffereService",
                                "com.kobe.warehouse.service.TiersPayantService")
                        .contains(n);
    }

    private static Class<?> implementation(Class<?> type) {
        if (!type.isInterface() && !Modifier.isAbstract(type.getModifiers())) {
            return type;
        }
        for (String candidat :
                List.of(type.getName() + "Impl", type.getPackageName() + ".impl." + type.getSimpleName() + "Impl")) {
            try {
                return Class.forName(candidat);
            } catch (ClassNotFoundException ignore) {
                // candidat suivant
            }
        }
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AssignableTypeFilter(type));
        for (BeanDefinition d : scanner.findCandidateComponents("com.kobe.warehouse")) {
            try {
                Class<?> c = Class.forName(d.getBeanClassName());
                if (!c.isInterface() && !Modifier.isAbstract(c.getModifiers())) {
                    return c;
                }
            } catch (ClassNotFoundException ignore) {
                // suivant
            }
        }
        return null;
    }

    private Object instancier(Class<?> impl) {
        Constructor<?> constructeur = Arrays.stream(impl.getDeclaredConstructors())
                .max(Comparator.comparingInt(Constructor::getParameterCount))
                .orElseThrow();
        constructeur.setAccessible(true);
        Object[] args = Arrays.stream(constructeur.getParameterTypes())
                .map(this::construire)
                .toArray();
        try {
            Object o = constructeur.newInstance(args);
            for (Class<?> c = impl; c != null && c != Object.class; c = c.getSuperclass()) {
                for (Field f : c.getDeclaredFields()) {
                    if (f.getType() == EntityManager.class && !Modifier.isStatic(f.getModifiers())) {
                        f.setAccessible(true);
                        if (f.get(o) == null) {
                            f.set(o, em);
                        }
                    }
                }
            }
            return o;
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("construction de " + impl.getName(), e);
        }
    }
}
