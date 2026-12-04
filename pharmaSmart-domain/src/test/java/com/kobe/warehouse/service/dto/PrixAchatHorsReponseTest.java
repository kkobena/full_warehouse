package com.kobe.warehouse.service.dto;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Prix d'achat et marge d'une vente : jamais écrits dans une réponse, toujours lus à l'arrivée.
 *
 * <p>Ils partaient dans le navigateur du caissier à chaque opération, sans qu'aucun écran ni l'application Android ne
 * les affiche. L'import des ventes d'un ancien système les lit, lui : la désérialisation doit les garder.
 */
class PrixAchatHorsReponseTest {

    private final ObjectMapper json = JsonMapper.builder()
            .findAndAddModules()
            .serializationInclusion(JsonInclude.Include.NON_NULL)
            .build();

    @Test
    void venteComptantSansPrixAchatNiMarge() throws Exception {
        CashSaleDTO vente = new CashSaleDTO();
        vente.setCostAmount(1_400);
        vente.setMarge(1_100);
        vente.setMargeUg(50);
        vente.setSalesAmount(2_500);
        SaleLineDTO ligne = new SaleLineDTO();
        ligne.setCostAmount(700);
        ligne.setSalesAmount(1_250);
        vente.setSalesLines(List.of(ligne));

        JsonNode ecrit = json.readTree(json.writeValueAsString(vente));

        assertThat(ecrit.has("costAmount")).isFalse();
        assertThat(ecrit.has("marge")).isFalse();
        assertThat(ecrit.has("margeUg")).isFalse();
        assertThat(ecrit.get("salesAmount").asInt()).isEqualTo(2_500);
        assertThat(ecrit.get("salesLines").get(0).has("costAmount")).isFalse();
        assertThat(ecrit.get("salesLines").get(0).get("salesAmount").asInt()).isEqualTo(1_250);
    }

    @Test
    void venteAssuranceSansPrixAchatNiMarge() throws Exception {
        ThirdPartySaleDTO vente = new ThirdPartySaleDTO();
        vente.setCostAmount(1_400);
        vente.setMarge(1_100);

        JsonNode ecrit = json.readTree(json.writeValueAsString(vente));

        assertThat(ecrit.get("type").asText()).isEqualTo("VO");
        assertThat(ecrit.has("costAmount")).isFalse();
        assertThat(ecrit.has("marge")).isFalse();
    }

    @Test
    void lesChampsRestentLusALArrivee() throws Exception {
        SaleDTO lu = json.readValue("""
                {"type":"VNO","costAmount":1400,"marge":1100,"margeUg":50,
                 "salesLines":[{"costAmount":700}]}""", SaleDTO.class);

        assertThat(lu).isInstanceOf(CashSaleDTO.class);
        assertThat(lu.getCostAmount()).isEqualTo(1_400);
        assertThat(lu.getMarge()).isEqualTo(1_100);
        assertThat(lu.getMargeUg()).isEqualTo(50);
        assertThat(lu.getSalesLines().getFirst().getCostAmount()).isEqualTo(700);
    }
}
