package com.kobe.warehouse.service.stock.dto;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Prix d'achat dans la recherche produit.
 *
 * <ul>
 *   <li>celui du produit ({@code costamount}) : lu dans le JSON de la base, jamais écrit dans une réponse ;
 *   <li>celui des fournisseurs ({@code prixAchat}) : écrit pour les écrans d'achat, retiré pour le comptoir.
 * </ul>
 */
class ProduitSearchPrixAchatTest {

    /** Forme du JSON produit par la fonction de recherche de la base (clés en minuscules). */
    private static final String JSON_BASE = """
            [{"id":118,"codecipprincipalid":176,"libelle":"DOLIPRANE 500 mg","codeeanlabo":"3400934507786",
              "deconditionnable":false,"itemqty":1,"vatrate":0,"regularunitprice":5850,"costamount":4500,
              "fournisseurs":[{"id":176,"codeCip":"3450778","codeEan":"3400934507786","prixUni":5850,"prixAchat":4410},
                              {"id":177,"codeCip":"3450779","codeEan":null,"prixUni":5850,"prixAchat":4300}],
              "rayons":[],"stocks":[],"statutlegal":"SANS_LISTE"}]""";

    private final ObjectMapper json = JsonMapper.builder()
            .findAndAddModules()
            .serializationInclusion(JsonInclude.Include.NON_NULL)
            .build();

    private ProduitSearch lireDepuisLaBase() throws Exception {
        List<ProduitSearch> produits = json.readValue(JSON_BASE, new TypeReference<>() {});
        return produits.getFirst();
    }

    @Test
    void lePrixAchatDuProduitEstLuMaisJamaisEcrit() throws Exception {
        ProduitSearch produit = lireDepuisLaBase();

        assertThat(produit.costamount()).isEqualTo(4_500);
        JsonNode ecrit = json.readTree(json.writeValueAsString(produit));
        assertThat(ecrit.has("costAmount")).isFalse();
        assertThat(ecrit.has("costamount")).isFalse();
        assertThat(ecrit.get("regularUnitPrice").asInt()).isEqualTo(5_850);
    }

    @Test
    void lesEcransDAchatGardentLePrixDesFournisseurs() throws Exception {
        JsonNode ecrit = json.readTree(json.writeValueAsString(lireDepuisLaBase()));

        assertThat(ecrit.get("fournisseurProduit").get("prixAchat").asInt()).isEqualTo(4_410);
        assertThat(ecrit.get("fournisseurs").get(1).get("prixAchat").asInt()).isEqualTo(4_300);
    }

    @Test
    void leComptoirNeRecoitAucunPrixAchat() throws Exception {
        ProduitSearch auComptoir = lireDepuisLaBase().sansPrixAchat();

        String ecrit = json.writeValueAsString(auComptoir);
        assertThat(ecrit).doesNotContainIgnoringCase("prixAchat").doesNotContainIgnoringCase("costAmount");
        // Tout le reste de ce dont la vente se sert est intact.
        JsonNode lu = json.readTree(ecrit);
        assertThat(lu.get("fournisseurProduit").get("codeCip").asText()).isEqualTo("3450778");
        assertThat(lu.get("fournisseurProduit").get("prixUni").asInt()).isEqualTo(5_850);
        assertThat(lu.get("fournisseurs")).hasSize(2);
        assertThat(lu.get("libelle").asText()).isEqualTo("DOLIPRANE 500 mg");
        assertThat(lu.get("statutLegal").asText()).isEqualTo("SANS_LISTE");
        assertThat(lu.get("codeProduit").asText()).isEqualTo("3450778");
    }
}
