package com.kobe.warehouse.web.rest.sales;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.service.dto.SaleDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.records.UpdateSaleInfo;
import com.kobe.warehouse.service.errors.GenericError;
import com.kobe.warehouse.service.errors.PlafondVenteException;
import com.kobe.warehouse.service.sale.SaleDataService;
import com.kobe.warehouse.service.sale.SaleDepotExtensionService;
import com.kobe.warehouse.service.sale.SaleService;
import com.kobe.warehouse.service.sale.ThirdPartySaleService;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Lot 5 du plan d'amélioration du module des ventes : une opération sur une ligne peut renvoyer la
 * vente recalculée au lieu de la ligne, ce qui évite au comptoir web un second appel. La variante
 * n'est choisie que si la requête porte {@code venteId} et {@code venteDate} : sans eux, la réponse
 * reste celle d'avant, dont dépend l'application Android.
 */
@DisplayName("Opérations de vente — relecture de la vente dans la réponse")
class VenteRelueApresOperationTest {

    private static final LocalDate JOUR = LocalDate.of(2026, 12, 3);
    private static final String LIGNE = "{\"produitId\":200,\"quantityRequested\":1}";

    private SaleService saleService;
    private ThirdPartySaleService thirdPartySaleService;
    private SaleDepotExtensionService depotService;
    private SaleDataService saleDataService;
    private MockMvc mvc;

    @BeforeEach
    void monter() {
        saleService = mock(SaleService.class);
        thirdPartySaleService = mock(ThirdPartySaleService.class);
        saleDataService = mock(SaleDataService.class);
        depotService = mock(SaleDepotExtensionService.class);
        when(saleDataService.fetchPurchaseBy(7L, JOUR)).thenReturn(new SaleDTO());
        when(saleService.addOrUpdateSaleLine(any())).thenReturn(new SaleLineDTO());
        when(thirdPartySaleService.createOrUpdateSaleLine(any())).thenReturn(new SaleLineDTO());
        mvc = MockMvcBuilders.standaloneSetup(
                        new SalesResource(saleService, saleDataService),
                        new ThirdPartySaleResource(thirdPartySaleService, saleDataService),
                        new VenteDepotResource(depotService, saleDataService))
                .build();
    }

    @Test
    @DisplayName("sans venteId ni venteDate, l'ajout répond comme avant, sans relecture")
    void sansParametresReponseInchangee() throws Exception {
        mvc.perform(post("/api/sales/add-item/comptant")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE))
                .andExpect(status().isAccepted());

        verify(saleService).addOrUpdateSaleLine(any());
        verify(saleDataService, never()).fetchPurchaseBy(any(), any());
    }

    @Test
    @DisplayName("avec venteId et venteDate, l'ajout est suivi de la relecture de la vente")
    void avecParametresVenteRelue() throws Exception {
        mvc.perform(post("/api/sales/add-item/comptant")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE))
                .andExpect(status().isOk());

        InOrder ordre = inOrder(saleService, saleDataService);
        ordre.verify(saleService).addOrUpdateSaleLine(any());
        ordre.verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("la suppression d'une ligne relit la vente désignée par les paramètres")
    void suppressionPuisRelecture() throws Exception {
        mvc.perform(delete("/api/sales/delete-item/41/2026-12-03")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03"))
                .andExpect(status().isOk());

        verify(saleService).deleteSaleLineById(new SaleLineId(41L, JOUR));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("sans paramètres, la suppression répond 204 comme avant")
    void suppressionSansParametres() throws Exception {
        mvc.perform(delete("/api/sales/delete-item/41/2026-12-03")).andExpect(status().isNoContent());

        verify(saleDataService, never()).fetchPurchaseBy(any(), any());
    }

    @Test
    @DisplayName("la remise retirée au comptant est suivie de la relecture")
    void remiseRetireePuisRelecture() throws Exception {
        mvc.perform(delete("/api/sales/comptant/remove-remise/7/2026-12-03")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03"))
                .andExpect(status().isOk());

        verify(saleService).removeRemiseFromCashSale(new SaleId(7L, JOUR));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("assurance : la quantité remplacée est suivie de la relecture")
    void assuranceQuantitePuisRelecture() throws Exception {
        mvc.perform(put("/api/sales/set-item/quantity-requested/assurance")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE))
                .andExpect(status().isOk());

        verify(thirdPartySaleService).updateItemQuantityRequested(any(), eq(false));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("assurance : un plafond atteint remonte comme avant, sans relecture")
    void plafondRemonteSansRelecture() {
        when(thirdPartySaleService.updateItemQuantityRequested(any(), anyBoolean()))
                .thenThrow(new PlafondVenteException(null, "Plafond atteint"));

        assertThatThrownBy(() -> mvc.perform(put("/api/sales/increment-item/quantity-requested/assurance")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE)))
                .hasRootCauseInstanceOf(PlafondVenteException.class);

        verify(saleDataService, never()).fetchPurchaseBy(any(), any());
    }

    @Test
    @DisplayName("client d'une vente comptant : changé puis vente relue")
    void clientComptantPuisRelecture() throws Exception {
        mvc.perform(put("/api/sales/comptant/add-customer")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":{\"id\":7,\"saleDate\":\"2026-12-03\"},\"value\":15}"))
                .andExpect(status().isOk());

        verify(saleService).setCustomer(any(UpdateSaleInfo.class));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("tiers payant retiré puis vente relue ; sans paramètres, 204 comme avant")
    void tiersPayantRetire() throws Exception {
        mvc.perform(delete("/api/sales/remove-tiers-payant/assurance/3/7/2026-12-03")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03"))
                .andExpect(status().isOk());
        verify(thirdPartySaleService).removeThirdPartySaleLineToSales(3, new SaleId(7L, JOUR));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);

        mvc.perform(delete("/api/sales/remove-tiers-payant/assurance/3/7/2026-12-03"))
                .andExpect(status().isNoContent());
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("ayant droit changé puis vente relue")
    void ayantDroitPuisRelecture() throws Exception {
        mvc.perform(put("/api/sales/assurance/ayant-droit")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":{\"id\":7,\"saleDate\":\"2026-12-03\"},\"value\":15}"))
                .andExpect(status().isOk());

        verify(thirdPartySaleService).addAyantDroitToSale(any(UpdateSaleInfo.class));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("taux d'un tiers payant changé puis vente relue ; sans paramètres, 202 comme avant")
    void tauxTiersPayantPuisRelecture() throws Exception {
        String corps = "{\"saleId\":{\"id\":7,\"saleDate\":\"2026-12-03\"},\"clientTiersPayantId\":3,\"taux\":80}";
        mvc.perform(put("/api/sales/assurance/update-tiers-payant-taux")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(corps))
                .andExpect(status().isOk());
        verify(thirdPartySaleService).updateTiersPayantTaux(3, new SaleId(7L, JOUR), 80);
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);

        mvc.perform(put("/api/sales/assurance/update-tiers-payant-taux")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(corps))
                .andExpect(status().isAccepted());
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("vente dépôt : ajout puis vente relue ; sans paramètres, réponse inchangée")
    void venteDepot() throws Exception {
        mvc.perform(post("/api/vente-depot/add-item")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE))
                .andExpect(status().isOk());
        verify(depotService).addOrUpdateSaleLine(any());
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);

        mvc.perform(post("/api/vente-depot/add-item")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(LIGNE))
                .andExpect(status().isAccepted());
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("vente dépôt : remise retirée puis vente relue")
    void venteDepotRemise() throws Exception {
        mvc.perform(delete("/api/vente-depot/remove-remise/7/2026-12-03")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03"))
                .andExpect(status().isOk());

        verify(depotService).removeRemiseFromSale(new SaleId(7L, JOUR));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("client retiré d'une vente comptant puis vente relue ; sans paramètres, 202 comme avant")
    void clientRetire() throws Exception {
        mvc.perform(delete("/api/sales/comptant/remove-customer/7/2026-12-03")
                        .param("venteId", "7")
                        .param("venteDate", "2026-12-03"))
                .andExpect(status().isOk());
        verify(saleService).removeCustomer(new SaleId(7L, JOUR));
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);

        mvc.perform(delete("/api/sales/comptant/remove-customer/7/2026-12-03")).andExpect(status().isAccepted());
        verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("assurance → carnet : transformée puis vente relue")
    void passerEnCarnet() throws Exception {
        mvc.perform(put("/api/sales/assurance/7/2026-12-03/en-carnet")).andExpect(status().isOk());

        InOrder ordre = inOrder(thirdPartySaleService, saleDataService);
        ordre.verify(thirdPartySaleService).changerAssuranceEnCarnet(new SaleId(7L, JOUR));
        ordre.verify(saleDataService).fetchPurchaseBy(7L, JOUR);
    }

    @Test
    @DisplayName("assurance → carnet refusé : l'erreur remonte, sans relecture")
    void passerEnCarnetRefuse() {
        doThrow(new GenericError("pas de compte carnet"))
                .when(thirdPartySaleService)
                .changerAssuranceEnCarnet(any());

        assertThatThrownBy(() -> mvc.perform(put("/api/sales/assurance/7/2026-12-03/en-carnet")))
                .hasRootCauseInstanceOf(GenericError.class);
        verify(saleDataService, never()).fetchPurchaseBy(any(), any());
    }
}
