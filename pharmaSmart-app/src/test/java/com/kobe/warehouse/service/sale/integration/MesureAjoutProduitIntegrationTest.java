package com.kobe.warehouse.service.sale.integration;

import com.kobe.warehouse.domain.ClientTiersPayant;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.enumeration.NatureVente;
import com.kobe.warehouse.domain.enumeration.PrioriteTiersPayant;
import com.kobe.warehouse.domain.enumeration.TypePrescription;
import com.kobe.warehouse.repository.partition.MesureIndexVentesIntegrationTest;
import com.kobe.warehouse.service.dto.CashSaleDTO;
import com.kobe.warehouse.service.dto.ClientTiersPayantDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.ThirdPartySaleDTO;
import com.kobe.warehouse.test.EspionDePlans;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.function.Function;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

/**
 * Mesure l'ajout d'un produit à une vente en cours — comptant, assurance, carnet — par les vrais services, sur le
 * volume de {@link MesureIndexVentesIntegrationTest}, avec les index d'avant puis ceux de
 * {@code V2.1.72__index_module_ventes}.
 *
 * <p>Chaque ajout est un appel de service suivi du {@code flush} et d'un {@code clear}, comme une requête HTTP. Un
 * passage instrumenté (auto_explain) relève en plus le mode d'accès de chaque table des ventes lue pendant un ajout.
 *
 * <p>Lancement : {@code -Dtest=MesureAjoutProduitIntegrationTest -Dmesure.volume=true}. Rapport :
 * {@code target/mesure-ajout-produit.md}.
 */
@EnabledIfSystemProperty(named = "mesure.volume", matches = "true")
class MesureAjoutProduitIntegrationTest extends AbstractSaleIntegrationTest {

    private static final int AJOUTS = 9;
    private static final List<NatureVente> NATURES =
            List.of(NatureVente.COMPTANT, NatureVente.ASSURANCE, NatureVente.CARNET);

    private int bon;

    record Resultat(double ms, double min, double max, TreeSet<String> acces) {}

    @Test
    @Timeout(900)
    void mesurer() {
        Map<String, Long> volume = new LinkedHashMap<>();
        executer(st -> {
            volume.putAll(MesureIndexVentesIntegrationTest.generer(st));
            // Les données du volume ne référencent rien de réel ; celles des services, si : on remet les contrôles.
            st.execute("set local session_replication_role = origin");
        });
        ClientTiersPayant assurance = compte("MESURE ASSURANCE", 80, PrioriteTiersPayant.R0);
        ClientTiersPayant carnet = compte("MESURE CARNET", 100, PrioriteTiersPayant.R0);
        em.flush();

        // « Après » d'abord, sur les index posés par Flyway. Un index construit dans une transaction qui a déjà
        // mis à jour des lignes de la table (indcheckxmin) reste invisible jusqu'à la fin de cette transaction :
        // recréés après les ajouts, les index de la migration ne serviraient pas. Ceux d'avant, qui ne sont que
        // des index peu sélectifs de sales, ne sont pas lus par l'ajout : les recréer ensuite ne fausse rien.
        Map<NatureVente, Resultat> apres = new LinkedHashMap<>();
        for (NatureVente nature : NATURES) {
            apres.put(nature, mesurer(nature, assurance, carnet));
        }

        executer(st -> {
            for (String index : MesureIndexVentesIntegrationTest.INDEX_AJOUTES) {
                st.execute("drop index if exists " + index);
            }
            for (String index : MesureIndexVentesIntegrationTest.INDEX_SUPPRIMES) {
                st.execute(index);
            }
        });
        Map<NatureVente, Resultat> avant = new LinkedHashMap<>();
        for (NatureVente nature : NATURES) {
            avant.put(nature, mesurer(nature, assurance, carnet));
        }

        StringBuilder sb = new StringBuilder("# Ajout d'un produit à une vente en cours — mesure sur volume\n\n");
        volume.forEach((t, n) -> sb.append('`').append(t).append("` ").append(n).append(" · "));
        sb.setLength(sb.length() - 3);
        sb.append("\n\nAppel du service + flush, médiane de ").append(AJOUTS).append(" ajouts (min – max).\n\n");
        sb.append("| Vente | Avant (ms) | Après (ms) |\n|---|---:|---:|\n");
        for (NatureVente n : NATURES) {
            Resultat a = avant.get(n);
            Resultat b = apres.get(n);
            sb.append("| ")
                    .append(n)
                    .append(" | %.1f (%.1f – %.1f)".formatted(a.ms(), a.min(), a.max()))
                    .append(" | %.1f (%.1f – %.1f)".formatted(b.ms(), b.min(), b.max()))
                    .append(" |\n");
        }
        for (NatureVente n : NATURES) {
            sb.append("\n## ").append(n).append(" — tables des ventes lues pendant un ajout\n\n");
            sb.append("| Avant | Après |\n|---|---|\n");
            sb.append("| ")
                    .append(String.join("<br>", avant.get(n).acces()))
                    .append(" | ")
                    .append(String.join("<br>", apres.get(n).acces()))
                    .append(" |\n");
        }
        try {
            Path fichier = Path.of("target", "mesure-ajout-produit.md");
            Files.createDirectories(fichier.getParent());
            Files.writeString(fichier, sb.toString(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        System.out.println("\n===== MESURE AJOUT\n" + sb);
    }

    private Resultat mesurer(NatureVente nature, ClientTiersPayant assurance, ClientTiersPayant carnet) {
        Produit premier = produitEnStock(nature + " P0-" + System.nanoTime(), 2_000, 1_200, 0, 10_000);
        SaleId vente = creer(nature, premier, nature == NatureVente.CARNET ? carnet : assurance);
        em.flush();
        em.clear();

        Function<Integer, Produit> produit =
                i -> produitEnStock(nature + " P" + i + "-" + System.nanoTime(), 2_000, 1_200, 0, 10_000);
        // Tours de chauffe.
        for (int i = 0; i < 2; i++) {
            ajouter(nature, vente, produit.apply(i));
        }
        List<Double> temps = new ArrayList<>();
        for (int i = 0; i < AJOUTS; i++) {
            Produit p = produit.apply(100 + i);
            em.flush();
            em.clear();
            long t0 = System.nanoTime();
            ajouter(nature, vente, p);
            temps.add((System.nanoTime() - t0) / 1_000_000.0);
        }
        // Passage instrumenté.
        Produit p = produit.apply(999);
        em.flush();
        em.clear();
        executer(st -> {
            st.execute("load 'auto_explain'");
            st.execute("set auto_explain.log_min_duration = 0");
            st.execute("set auto_explain.log_analyze = on");
            st.execute("set auto_explain.log_timing = off");
            st.execute("set auto_explain.log_nested_statements = on");
            st.execute("set auto_explain.log_format = json");
        });
        String debut = "ajout:debut:" + nature + ":" + System.nanoTime();
        String fin = "ajout:fin:" + nature + ":" + System.nanoTime();
        executer(st -> st.execute(EspionDePlans.baliser(debut)));
        ajouter(nature, vente, p);
        executer(st -> {
            st.execute("close all");
            st.execute(EspionDePlans.baliser(fin));
            st.execute("set auto_explain.log_min_duration = -1");
        });
        TreeSet<String> acces = new TreeSet<>();
        for (EspionDePlans.Plan plan : EspionDePlans.plansEntre(debut, fin)) {
            plan.acces().stream()
                    .filter(a ->
                            a.matches("^(sales|sales_line|payment_transaction|third_party_sale_line)(_\\d{4})? : .*"))
                    // Un parcours séquentiel garde l'année : sur la partition vide de l'an prochain, il ne coûte rien.
                    .map(a -> a.contains("Seq Scan")
                            ? a.replaceAll(" \\[cond .*\\]$", "")
                            : a.replaceAll("_(\\d{4})( :| via|_)", "_*$2").replaceAll(" \\[cond .*\\]$", ""))
                    .forEach(acces::add);
        }
        double[] tri = temps.stream().mapToDouble(Double::doubleValue).sorted().toArray();
        return new Resultat(tri[tri.length / 2], tri[0], tri[tri.length - 1], acces);
    }

    private SaleId creer(NatureVente nature, Produit produit, ClientTiersPayant compte) {
        if (nature == NatureVente.COMPTANT) {
            CashSaleDTO dto = new CashSaleDTO();
            dto.setNatureVente(NatureVente.COMPTANT);
            dto.setTypePrescription(TypePrescription.PRESCRIPTION);
            dto.setSalesLines(List.of(ligne(produit)));
            return services.saleService.createCashSale(dto).getSaleId();
        }
        ThirdPartySaleDTO dto = new ThirdPartySaleDTO();
        dto.setNatureVente(nature);
        dto.setTypePrescription(TypePrescription.PRESCRIPTION);
        dto.setCustomerId(compte.getAssuredCustomer().getId());
        dto.setSalesLines(List.of(ligne(produit)));
        ClientTiersPayantDTO tp = new ClientTiersPayantDTO();
        tp.setId(compte.getId());
        tp.setTaux(compte.getTaux());
        tp.setNumBon("MESURE-" + nature + "-" + (++bon) + "-" + System.nanoTime());
        dto.setTiersPayants(new ArrayList<>(List.of(tp)));
        return services.thirdPartySaleService.createSale(dto).getSaleId();
    }

    private void ajouter(NatureVente nature, SaleId vente, Produit produit) {
        SaleLineDTO ajout = ligne(produit);
        ajout.setSaleCompositeId(vente);
        if (nature == NatureVente.COMPTANT) {
            services.saleService.addOrUpdateSaleLine(ajout);
        } else {
            services.thirdPartySaleService.createOrUpdateSaleLine(ajout);
        }
        em.flush();
    }

    private static SaleLineDTO ligne(Produit produit) {
        SaleLineDTO ligne = new SaleLineDTO();
        ligne.setProduitId(produit.getId());
        ligne.setQuantityRequested(1);
        ligne.setQuantitySold(1);
        ligne.setRegularUnitPrice(produit.getRegularUnitPrice());
        return ligne;
    }

    @FunctionalInterface
    private interface Travail {
        void sur(Statement st) throws Exception;
    }

    private static void executer(Travail travail) {
        em.unwrap(Session.class).doWork(connexion -> {
            try (Statement st = connexion.createStatement()) {
                travail.sur(st);
            } catch (java.sql.SQLException e) {
                throw e;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
    }
}
