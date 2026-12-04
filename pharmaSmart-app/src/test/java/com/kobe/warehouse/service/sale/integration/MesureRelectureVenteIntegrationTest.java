package com.kobe.warehouse.service.sale.integration;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.kobe.warehouse.domain.AssuredCustomer;
import com.kobe.warehouse.domain.ClientTiersPayant;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.enumeration.NatureVente;
import com.kobe.warehouse.domain.enumeration.PrioriteTiersPayant;
import com.kobe.warehouse.domain.enumeration.TypePrescription;
import com.kobe.warehouse.service.dto.CashSaleDTO;
import com.kobe.warehouse.service.dto.ClientTiersPayantDTO;
import com.kobe.warehouse.service.dto.SaleDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.ThirdPartySaleDTO;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import jakarta.persistence.EntityManagerFactory;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

/**
 * Mesure la relecture d'une vente en cours telle que l'écran la reçoit après chaque opération (lot 5 du plan
 * d'amélioration : chaque opération sur une ligne renvoie la vente, par {@code SaleDataService.fetchPurchaseBy}).
 *
 * <p>Pour chaque scénario : requêtes SQL émises, chargements par entité et par collection (statistiques Hibernate),
 * médiane du temps, taille du JSON sérialisé comme en production (champs nuls omis). Le cache de second niveau est
 * coupé dans ce contexte : c'est le cas du cache froid, le pire. {@code default_batch_fetch_size} vaut 100, comme
 * en production.
 *
 * <p>Lancement : {@code -Dtest=MesureRelectureVenteIntegrationTest -Dmesure.relecture=true}. Rapport :
 * {@code target/mesure-relecture-vente.md}. Voir {@code docs/PLAN-ALLEGEMENT-PAYLOADS-VENTE.md}, § 7.
 */
@EnabledIfSystemProperty(named = "mesure.relecture", matches = "true")
class MesureRelectureVenteIntegrationTest extends AbstractSaleIntegrationTest {

    private static final int RELECTURES = 15;

    private final JsonMapper json = JsonMapper.builder()
            .findAndAddModules()
            .serializationInclusion(JsonInclude.Include.NON_NULL)
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
            .disable(SerializationFeature.FAIL_ON_EMPTY_BEANS)
            .build();

    private int numero;

    record Scenario(String nom, NatureVente nature, int lignes, int tiersPayants) {}

    record Resultat(
            Scenario scenario,
            long requetes,
            double ms,
            double min,
            double max,
            int octets,
            Map<String, Long> entites,
            Map<String, Long> collections) {}

    @Test
    @Timeout(600)
    void mesurer() throws Exception {
        List<Scenario> scenarios = List.of(
                new Scenario("Comptant, 1 ligne", NatureVente.COMPTANT, 1, 0),
                new Scenario("Comptant, 10 lignes", NatureVente.COMPTANT, 10, 0),
                new Scenario("Comptant, 30 lignes", NatureVente.COMPTANT, 30, 0),
                new Scenario("Assurance, 10 lignes, 1 tiers payant", NatureVente.ASSURANCE, 10, 1),
                new Scenario("Assurance, 10 lignes, 3 tiers payants", NatureVente.ASSURANCE, 10, 3),
                new Scenario("Assurance, 30 lignes, 3 tiers payants", NatureVente.ASSURANCE, 30, 3));

        Statistics stats = IntegrationPostgresDatabase.bean(EntityManagerFactory.class)
                .unwrap(SessionFactory.class)
                .getStatistics();
        stats.setStatisticsEnabled(true);

        List<Resultat> resultats = new ArrayList<>();
        for (Scenario scenario : scenarios) {
            resultats.add(mesurer(scenario, stats));
        }
        stats.setStatisticsEnabled(false);

        String rapport = rapport(resultats);
        Path fichier = Path.of("target", "mesure-relecture-vente.md");
        Files.createDirectories(fichier.getParent());
        Files.writeString(fichier, rapport, StandardCharsets.UTF_8);
        System.out.println("\n===== MESURE RELECTURE\n" + rapport);
    }

    private Resultat mesurer(Scenario scenario, Statistics stats) throws Exception {
        SaleId vente = construire(scenario);
        viderLeCache();

        // Tours de chauffe : JIT, plans préparés.
        for (int i = 0; i < 3; i++) {
            relire(vente);
            em.clear();
        }

        double[] temps = new double[RELECTURES];
        for (int i = 0; i < RELECTURES; i++) {
            em.clear();
            long t0 = System.nanoTime();
            relire(vente);
            temps[i] = (System.nanoTime() - t0) / 1_000_000.0;
        }

        // Passage compté, contexte vide : ce que coûte une requête HTTP.
        em.clear();
        stats.clear();
        SaleDTO dto = relire(vente);
        long requetes = stats.getPrepareStatementCount();
        Map<String, Long> entites = new TreeMap<>();
        for (String nom : stats.getEntityNames()) {
            long n = stats.getEntityStatistics(nom).getLoadCount();
            if (n > 0) {
                entites.put(
                        nom.substring(nom.lastIndexOf('.') + 1) + " ("
                                + stats.getEntityStatistics(nom).getFetchCount() + " fetch)",
                        n);
            }
        }
        Map<String, Long> collections = new TreeMap<>();
        for (String role : stats.getCollectionRoleNames()) {
            long n = stats.getCollectionStatistics(role).getFetchCount();
            if (n > 0) {
                collections.put(role.substring(role.lastIndexOf('.', role.lastIndexOf('.') - 1) + 1), n);
            }
        }
        int octets = json.writeValueAsBytes(dto).length;

        Arrays.sort(temps);
        return new Resultat(
                scenario,
                requetes,
                temps[temps.length / 2],
                temps[0],
                temps[temps.length - 1],
                octets,
                entites,
                collections);
    }

    private SaleDTO relire(SaleId vente) {
        return services.saleDataService.fetchPurchaseBy(vente.getId(), vente.getSaleDate());
    }

    private SaleId construire(Scenario scenario) {
        List<Produit> produits = new ArrayList<>();
        for (int i = 0; i < scenario.lignes(); i++) {
            Produit produit = produitEnStock(
                    "MESURE " + scenario.nature() + " " + (++numero), 1_500 + 100 * i, 900 + 60 * i, 0, 1_000);
            fournisseurProduit(produit, "CIP" + numero);
            produits.add(produit);
        }

        SaleId vente;
        if (scenario.nature() == NatureVente.COMPTANT) {
            CashSaleDTO dto = new CashSaleDTO();
            dto.setNatureVente(NatureVente.COMPTANT);
            dto.setTypePrescription(TypePrescription.PRESCRIPTION);
            dto.setSalesLines(List.of(ligne(produits.getFirst())));
            vente = services.saleService.createCashSale(dto).getSaleId();
        } else {
            AssuredCustomer assure = assure("MESURE", "ASSURE " + (++numero), "MES-" + numero);
            PrioriteTiersPayant[] priorites = {PrioriteTiersPayant.R0, PrioriteTiersPayant.R1, PrioriteTiersPayant.R2};
            int[] taux = {70, 20, 10};
            ThirdPartySaleDTO dto = new ThirdPartySaleDTO();
            dto.setNatureVente(scenario.nature());
            dto.setTypePrescription(TypePrescription.PRESCRIPTION);
            dto.setCustomerId(assure.getId());
            dto.setSalesLines(List.of(ligne(produits.getFirst())));
            List<ClientTiersPayantDTO> tiersPayants = new ArrayList<>();
            for (int i = 0; i < scenario.tiersPayants(); i++) {
                ClientTiersPayant compte = compte(assure, "MESURE ORG " + numero + "-" + i, taux[i], priorites[i]);
                ClientTiersPayantDTO tp = new ClientTiersPayantDTO();
                tp.setId(compte.getId());
                tp.setTaux(compte.getTaux());
                tp.setNumBon("MES-" + numero + "-" + i + "-" + System.nanoTime());
                tiersPayants.add(tp);
            }
            dto.setTiersPayants(tiersPayants);
            vente = services.thirdPartySaleService.createSale(dto).getSaleId();
        }
        em.flush();

        for (Produit produit : produits.subList(1, produits.size())) {
            SaleLineDTO ajout = ligne(produit);
            ajout.setSaleCompositeId(vente);
            if (scenario.nature() == NatureVente.COMPTANT) {
                services.saleService.addOrUpdateSaleLine(ajout);
            } else {
                services.thirdPartySaleService.createOrUpdateSaleLine(ajout);
            }
            em.flush();
        }
        return vente;
    }

    private static SaleLineDTO ligne(Produit produit) {
        SaleLineDTO ligne = new SaleLineDTO();
        ligne.setProduitId(produit.getId());
        ligne.setQuantityRequested(1);
        ligne.setQuantitySold(1);
        ligne.setRegularUnitPrice(produit.getRegularUnitPrice());
        return ligne;
    }

    private static String rapport(List<Resultat> resultats) {
        StringBuilder sb = new StringBuilder("# Relecture d'une vente en cours — mesure\n\n");
        sb.append("`SaleDataService.fetchPurchaseBy`, contexte de persistance vide, cache de second niveau coupé")
                .append(" (cache froid), `default_batch_fetch_size` = 100. Médiane de ")
                .append(RELECTURES)
                .append(" relectures (min – max). JSON : champs nuls omis, comme en production, non compressé.\n\n");
        sb.append("| Scénario | Requêtes SQL | Temps (ms) | JSON (octets) |\n|---|---:|---:|---:|\n");
        for (Resultat r : resultats) {
            sb.append("| ")
                    .append(r.scenario().nom())
                    .append(" | ")
                    .append(r.requetes())
                    .append(" | %.1f (%.1f – %.1f)".formatted(r.ms(), r.min(), r.max()))
                    .append(" | ")
                    .append(r.octets())
                    .append(" |\n");
        }
        for (Resultat r : resultats) {
            sb.append("\n## ").append(r.scenario().nom()).append("\n\n");
            sb.append("Entités chargées : ");
            r.entites().forEach((k, v) -> sb.append(k).append(" ×").append(v).append(" · "));
            sb.append("\n\nCollections chargées : ");
            r.collections()
                    .forEach((k, v) -> sb.append(k).append(" ×").append(v).append(" · "));
            sb.append('\n');
        }
        return sb.toString();
    }
}
