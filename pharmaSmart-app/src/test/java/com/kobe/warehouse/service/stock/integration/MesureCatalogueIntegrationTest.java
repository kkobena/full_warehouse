package com.kobe.warehouse.service.stock.integration;

import static org.mockito.Mockito.lenient;

import com.kobe.warehouse.domain.enumeration.Status;
import com.kobe.warehouse.repository.CustomizedProductRepository;
import com.kobe.warehouse.repository.MagasinRepository;
import com.kobe.warehouse.repository.OrderLineRepository;
import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.repository.SuggestionLineRepository;
import com.kobe.warehouse.service.EtatProduitServiceImpl;
import com.kobe.warehouse.service.dto.ProduitCriteria;
import com.kobe.warehouse.test.EspionDePlans;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.data.domain.PageRequest;

/**
 * Mesure, sur un catalogue réaliste, les recherches du catalogue : la recherche du comptoir
 * ({@code search_produits_json}), la liste paginée de l'écran Catalogue et la liste « lite ».
 *
 * <p>Volume généré dans la transaction du test, annulée à la fin, clés étrangères désactivées pendant la
 * génération : 15 000 produits (2 stocks, 1 rayon, 1,5 fournisseur chacun), 10 000 commandes de 30 lignes sur deux
 * ans, 20 suggestions de 150 lignes, et les ventes de {@code MesureIndexVentesIntegrationTest} (627 000 lignes)
 * reportées sur ces produits.
 *
 * <p>Pour chaque recherche : la médiane de {@value #REPETITIONS} exécutions, le nombre de requêtes SQL qu'elle
 * déclenche et les tables du catalogue lues en entier (partitions vides comprises). La couverture de stock d'une
 * page est mesurée des deux façons, la vue d'origine et la fonction de V2.1.73. {@code -Dmesure.detail=true}
 * ajoute au rapport les plans qui lisent une table en entier et les requêtes les plus longues.
 *
 * <p>Lancement : {@code -Dtest=MesureCatalogueIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-catalogue.md}.
 */
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
class MesureCatalogueIntegrationTest extends AbstractMesureVolumeIntegrationTest {

    private static final int REPETITIONS = 5;

    private static final StringBuilder DETAIL = new StringBuilder();

    record Resultat(double ms, int requetes, TreeSet<String> parcoursComplets) {}

    @Test
    @Timeout(900)
    void mesurer() throws Exception {
        lenient()
                .when(services.appConfigurationService.getNombreJourRetentionCommande())
                .thenReturn(30);
        genererLeVolume();
        // Comme en production, où les lectures du catalogue sont @Transactional(readOnly = true) : Spring met la
        // session en FlushMode.MANUAL et en lecture seule, sans vérification des entités avant chaque requête.
        em.flush();
        em.unwrap(Session.class).setHibernateFlushMode(org.hibernate.FlushMode.MANUAL);
        em.unwrap(Session.class).setDefaultReadOnly(true);

        CustomizedProductRepository catalogue = new CustomizedProductRepository(
                services.stockProduitRepository,
                services.produitRepository,
                services.storageService,
                new EtatProduitServiceImpl(
                        IntegrationPostgresDatabase.bean(SuggestionLineRepository.class),
                        IntegrationPostgresDatabase.bean(OrderLineRepository.class),
                        services.appConfigurationService),
                IntegrationPostgresDatabase.bean(SalesLineRepository.class),
                IntegrationPostgresDatabase.bean(OrderLineRepository.class),
                em,
                IntegrationPostgresDatabase.bean(MagasinRepository.class));
        PageRequest page = PageRequest.of(0, 20);

        Map<String, Appel> cas = new LinkedHashMap<>();
        cas.put(
                "Comptoir : recherche par libellé (« AB »)",
                () -> services.produitRepository.searchProduitsJson("AB", MAGASIN_ID, 10));
        cas.put(
                "Comptoir : recherche par libellé (« ABC »)",
                () -> services.produitRepository.searchProduitsJson("ABC", MAGASIN_ID, 10));
        cas.put(
                "Comptoir : début de code CIP (« 10012 »)",
                () -> services.produitRepository.searchProduitsJson("10012", MAGASIN_ID, 10));
        cas.put(
                "Comptoir : code EAN scanné (13 chiffres)",
                () -> services.produitRepository.searchProduitsJson("3400900012345", MAGASIN_ID, 10));
        cas.put("Catalogue : 1re page, sans filtre", () -> catalogue.findAll(new ProduitCriteria(), page));
        cas.put(
                "Catalogue : 1re page, produits actifs",
                () -> catalogue.findAll(new ProduitCriteria().setStatus(Status.ENABLE), page));
        cas.put("Catalogue : recherche « AB »", () -> catalogue.findAll(new ProduitCriteria().setSearch("AB"), page));
        cas.put(
                "Catalogue : filtré par rayon",
                () -> catalogue.findAll(new ProduitCriteria().setRayonId(1_000_007), page));
        cas.put("Catalogue : filtré par famille", () -> catalogue.findAll(new ProduitCriteria().setFamilleId(2), page));
        cas.put(
                "Liste lite : recherche « AB »",
                () -> catalogue.productsLiteList(new ProduitCriteria().setSearch("AB"), page));
        cas.put("Liste lite : sans filtre", () -> catalogue.productsLiteList(new ProduitCriteria(), page));
        cas.put(
                "Liste lite : recherche « AB » en réserve",
                () -> catalogue.productsLiteList(
                        new ProduitCriteria().setSearch("AB").setStorageId(STORAGE_RESERVE_ID), page));

        List<Integer> idsDeLaPage = catalogue.findAll(new ProduitCriteria(), page).stream()
                .map(com.kobe.warehouse.service.dto.ProduitDTO::getId)
                .toList();
        cas.put(
                "Couverture de stock d'une page : vue v_stock_rotation (avant)",
                () -> em.createNativeQuery("SELECT vsr.produit_id, vsr.couverture_stock_jours FROM v_stock_rotation vsr"
                                + " WHERE vsr.produit_id IN (:ids)")
                        .setParameter("ids", idsDeLaPage)
                        .getResultList());
        cas.put(
                "Couverture de stock d'une page : couverture_stock_produits (après)",
                () -> em.createNativeQuery(
                                "SELECT c.produit_id, c.couverture_stock_jours FROM couverture_stock_produits("
                                        + "ARRAY(SELECT p.id FROM produit p WHERE p.id IN (:ids))) c")
                        .setParameter("ids", idsDeLaPage)
                        .getResultList());

        if (Boolean.getBoolean("mesure.detail")) {
            String liste = idsDeLaPage.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));
            executer(st -> {
                for (String sql : List.of(
                        "select count(*), count(distinct produit_id) from sales_line where produit_id in (" + liste
                                + ")",
                        "explain (analyze, costs off) SELECT vsr.produit_id, vsr.couverture_stock_jours FROM"
                                + " v_stock_rotation vsr WHERE vsr.produit_id IN (" + liste + ")",
                        "explain (analyze, costs off) SELECT * FROM couverture_stock_produits(ARRAY[" + liste + "])")) {
                    DETAIL.append("\n```\n");
                    try (var rs = st.executeQuery(sql)) {
                        while (rs.next()) {
                            DETAIL.append(rs.getString(1));
                            if (rs.getMetaData().getColumnCount() > 1) {
                                DETAIL.append(" | ").append(rs.getString(2));
                            }
                            DETAIL.append("\n");
                        }
                    }
                    DETAIL.append("```\n");
                }
            });
        }

        Map<String, Resultat> resultats = new LinkedHashMap<>();
        for (var e : cas.entrySet()) {
            resultats.put(e.getKey(), mesurer(e.getKey(), e.getValue()));
        }
        if (Boolean.getBoolean("mesure.detail")) {
            decomposerUnePage(catalogue, page);
        }

        StringBuilder sb = new StringBuilder("# Catalogue — mesure sur volume\n\n");
        sb.append("Médiane de ")
                .append(REPETITIONS)
                .append(" exécutions, contexte de persistance vidé avant chacune.\n\n");
        sb.append(
                "| Recherche | Durée (ms) | Requêtes SQL | Tables du catalogue lues en entier |\n|---|---:|---:|---|\n");
        resultats.forEach((nom, r) -> sb.append("| ")
                .append(nom)
                .append(" | %.1f".formatted(r.ms()))
                .append(" | ")
                .append(r.requetes())
                .append(" | ")
                .append(String.join(", ", r.parcoursComplets()))
                .append(" |\n"));
        try {
            Path fichier = Path.of("target", "mesure-catalogue.md");
            Files.createDirectories(fichier.getParent());
            Files.writeString(fichier, sb.append(DETAIL).toString(), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
        System.out.println("\n===== MESURE CATALOGUE\n" + sb);
    }

    /**
     * Le temps d'une page du catalogue, étape par étape, sur le chemin de getProduits : la page complète, puis la
     * lecture des produits seule, la construction des DTO (chargements paresseux compris), l'état des produits.
     */
    private void decomposerUnePage(CustomizedProductRepository catalogue, PageRequest page) throws Exception {
        java.util.function.Function<Runnable, Double> chrono = travail -> {
            List<Double> t = new ArrayList<>();
            for (int i = 0; i < 15; i++) {
                em.clear();
                long t0 = System.nanoTime();
                travail.run();
                t.add((System.nanoTime() - t0) / 1_000_000.0);
            }
            return t.stream().sorted().toList().get(t.size() / 2);
        };
        var storage = magasin.getPrimaryStorage();
        String jpql = "SELECT p FROM Produit p WHERE EXISTS (SELECT 1 FROM StockProduit s WHERE s.produit = p"
                + " AND s.storage.id IN :emplacements) ORDER BY p.libelle";
        List<Integer> emplacements = em.createQuery("SELECT s.id FROM Storage s WHERE s.magasin.id = :m", Integer.class)
                .setParameter("m", MAGASIN_ID)
                .getResultList();
        java.util.function.Supplier<List<com.kobe.warehouse.domain.Produit>> lire =
                () -> em.createQuery(jpql, com.kobe.warehouse.domain.Produit.class)
                        .setParameter("emplacements", emplacements)
                        .setMaxResults(page.getPageSize())
                        .getResultList();
        Map<String, Double> etapes = new LinkedHashMap<>();
        etapes.put("page complète (findAll)", chrono.apply(() -> {
            try {
                catalogue.findAll(new ProduitCriteria(), page);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }));
        etapes.put("lecture des 20 produits", chrono.apply(lire::get));
        etapes.put(
                "lecture + construction des DTO",
                chrono.apply(() -> lire.get()
                        .forEach(p -> com.kobe.warehouse.service.dto.builder.ProduitBuilder.buildFromProduit(
                                p,
                                magasin,
                                p.getStockProduits().stream()
                                        .filter(s -> s.getStorage().equals(storage))
                                        .findFirst()
                                        .orElse(null)))));
        // Boucle à profiler (JFR) : -Dmesure.profil=<nombre de pages>
        for (int i = 0; i < Integer.getInteger("mesure.profil", 0); i++) {
            em.clear();
            catalogue.findAll(new ProduitCriteria(), page);
        }
        DETAIL.append("\n### Décomposition d'une page (médianes, ms)\n\n");
        etapes.forEach((k, v) -> DETAIL.append(String.format(java.util.Locale.ROOT, "- %s : %.1f%n", k, v)));
    }

    private Resultat mesurer(String nom, Appel appel) throws Exception {
        em.flush();
        em.clear();
        appel.run(); // chauffe
        List<Double> temps = new ArrayList<>();
        for (int i = 0; i < REPETITIONS; i++) {
            em.clear();
            long t0 = System.nanoTime();
            appel.run();
            temps.add((System.nanoTime() - t0) / 1_000_000.0);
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
        String debut = "catalogue:debut:" + System.nanoTime();
        String fin = "catalogue:fin:" + System.nanoTime();
        executer(st -> st.execute(EspionDePlans.baliser(debut)));
        appel.run();
        executer(st -> {
            st.execute("close all");
            st.execute(EspionDePlans.baliser(fin));
            st.execute("set auto_explain.log_min_duration = -1");
        });
        TreeSet<String> complets = new TreeSet<>();
        List<EspionDePlans.Plan> plans = EspionDePlans.plansEntre(debut, fin);
        for (EspionDePlans.Plan plan : plans) {
            if (Boolean.getBoolean("mesure.detail") && plan.acces().stream().anyMatch(a -> a.contains(" : Seq Scan"))) {
                String requete = plan.requete().replaceAll("\\s+", " ");
                DETAIL.append("\n- `")
                        .append(requete, 0, Math.min(300, requete.length()))
                        .append("`\n");
                plan.acces().forEach(a -> DETAIL.append("  - ").append(a).append('\n'));
            }
            plan.acces().stream()
                    .filter(a -> a.contains(" : Seq Scan"))
                    .map(a -> a.substring(0, a.indexOf(" : ")).replaceAll("_\\d{4}$", ""))
                    .filter(t -> List.of(
                                    "produit",
                                    "stock_produit",
                                    "rayon_produit",
                                    "fournisseur_produit",
                                    "order_line",
                                    "suggestion_line",
                                    "produit_dci",
                                    "commande",
                                    "sales",
                                    "sales_line")
                            .contains(t))
                    .forEach(complets::add);
        }
        int requetes = EspionDePlans.nombreDeRequetesEntre(debut, fin);
        if (Boolean.getBoolean("mesure.detail")) {
            DETAIL.append("\n### Requêtes les plus longues — ").append(nom).append("\n\n");
            EspionDePlans.dureesEntre(debut, fin).stream()
                    .limit(nom.startsWith("Catalogue") ? 40 : 6)
                    .forEach(d -> DETAIL.append("- ").append(d).append('\n'));
            if (nom.startsWith("Catalogue") || nom.startsWith("Comptoir")) {
                DETAIL.append("\n```\n")
                        .append(EspionDePlans.plansLesPlusLongsEntre(debut, fin, 2))
                        .append("```\n");
            }
        }
        double[] tri = temps.stream().mapToDouble(Double::doubleValue).sorted().toArray();
        return new Resultat(tri[tri.length / 2], requetes, complets);
    }
}
