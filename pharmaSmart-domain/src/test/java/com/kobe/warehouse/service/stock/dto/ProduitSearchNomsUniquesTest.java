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
 * Un champ de la recherche produit n'est écrit qu'une fois, sous son nom camelCase. Le nom en minuscules (celui de la
 * colonne dans le JSON de la base) reste lu à l'arrivée.
 */
class ProduitSearchNomsUniquesTest {

    private static final String JSON_BASE = """
            [{"id":118,"codecipprincipalid":176,"libelle":"DOLIPRANE 500 mg","codeeanlabo":"3400934507786",
              "parentid":90,"deconditionnable":true,"itemqty":10,"vatrate":18,"regularunitprice":5850,"costamount":4500,
              "fournisseurs":[{"id":176,"codeCip":"3450778","codeEan":"3400934507786","prixUni":5900,"prixAchat":4410}],
              "rayons":[],"stocks":[],"forme":"Gélules","dci":"PARACETAMOL","dosage":"500 mg",
              "typegenerique":"PRINCEPS","statutlegal":"LISTE_I","peremptionlot":"L42","peremptiondate":"2027-01-31"}]""";

    /** Nom en minuscules lu dans la base → nom écrit dans la réponse, avec la valeur attendue. */
    private static final String[][] NOMS = {
        {"codecipprincipalid", "codeCipPrincipalId", "176"},
        {"codeeanlabo", "codeEanLabo", "3400934507786"},
        {"parentid", "parentId", "90"},
        {"itemqty", "itemQty", "10"},
        {"vatrate", "vatRate", "18"},
        {"regularunitprice", "baseRegularUnitPrice", "5850"},
        {"typegenerique", "typeGenerique", "PRINCEPS"},
        {"statutlegal", "statutLegal", "LISTE_I"},
        {"peremptionlot", "peremptionLot", "L42"},
        {"peremptiondate", "peremptionDate", "2027-01-31"},
    };

    private final ObjectMapper json = JsonMapper.builder()
            .findAndAddModules()
            .serializationInclusion(JsonInclude.Include.NON_NULL)
            .build();

    private ProduitSearch lireDepuisLaBase() throws Exception {
        List<ProduitSearch> produits = json.readValue(JSON_BASE, new TypeReference<>() {});
        return produits.getFirst();
    }

    @Test
    void chaqueChampNEstEcritQuUneFois() throws Exception {
        JsonNode ecrit = json.readTree(json.writeValueAsString(lireDepuisLaBase()));

        for (String[] nom : NOMS) {
            assertThat(ecrit.has(nom[0]))
                    .as("%s ne doit plus être écrit", nom[0])
                    .isFalse();
            assertThat(ecrit.path(nom[1]).asText()).as(nom[1]).isEqualTo(nom[2]);
        }
    }

    @Test
    void lesNomsEnMinusculesRestentLusDepuisLaBase() throws Exception {
        ProduitSearch produit = lireDepuisLaBase();

        assertThat(produit.codecipprincipalid()).isEqualTo(176);
        assertThat(produit.parentid()).isEqualTo(90);
        assertThat(produit.regularunitprice()).isEqualTo(5_850);
        assertThat(produit.statutlegal()).isEqualTo("LISTE_I");
        assertThat(produit.peremptiondate()).isEqualTo("2027-01-31");
    }

    @Test
    void lesChampsCalculesEtCeuxDeMemeNomSontIntacts() throws Exception {
        JsonNode ecrit =
                json.readTree(json.writeValueAsString(lireDepuisLaBase().sansPrixAchat()));

        assertThat(ecrit.get("regularUnitPrice").asInt()).isEqualTo(5_900);
        assertThat(ecrit.get("codeProduit").asText()).isEqualTo("3450778");
        assertThat(ecrit.get("deconditionnable").asBoolean()).isTrue();
        assertThat(ecrit.get("libelle").asText()).isEqualTo("DOLIPRANE 500 mg");
        assertThat(ecrit.get("dci").asText()).isEqualTo("PARACETAMOL");
        assertThat(ecrit.get("fournisseurProduit").get("id").asInt()).isEqualTo(176);
    }
}
