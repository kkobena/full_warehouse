package com.kobe.warehouse.web.rest.sales;

import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.security.navaccess.NavAction;
import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.dto.CashSaleDTO;
import com.kobe.warehouse.service.dto.ResponseDTO;
import com.kobe.warehouse.service.dto.SaleDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.UtilisationCleSecuriteDTO;
import com.kobe.warehouse.service.dto.records.UpdateSaleInfo;
import com.kobe.warehouse.service.errors.BadRequestAlertException;
import com.kobe.warehouse.service.errors.CashRegisterException;
import com.kobe.warehouse.service.sale.SaleDataService;
import com.kobe.warehouse.service.sale.SaleService;
import com.kobe.warehouse.service.sale.dto.FinalyseSaleDTO;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URISyntaxException;
import java.time.LocalDate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for managing {@link com.kobe.warehouse.domain.Sales}.
 */
@RestController
@RequestMapping("/api")
@RequiresNavAccess({"ventes", "nouvelle-vente", "nouvelle-prevente"})
public class SalesResource {

    /**
     * Paramètres qui demandent, en réponse, la vente recalculée (voir les variantes « PuisRelire
     * »).
     */
    static final String VENTE_ID = "venteId";

    static final String VENTE_DATE = "venteDate";
    private static final String ENTITY_NAME = "sales";
    private final SaleService saleService;
    private final SaleDataService saleDataService;

    public SalesResource(SaleService saleService, SaleDataService saleDataService) {
        this.saleService = saleService;
        this.saleDataService = saleDataService;
    }

    @PutMapping("/sales/comptant/put-on-hold")
    public ResponseEntity<ResponseDTO> putCashSaleOnHold(@Valid @RequestBody CashSaleDTO sale) {
        if (sale.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        ResponseDTO result = saleService.putCashSaleOnHold(sale);
        return ResponseEntity.accepted().body(result);
    }

    @PostMapping("/sales/comptant")
    public ResponseEntity<CashSaleDTO> createCashSale(
            @Valid @RequestBody CashSaleDTO cashSaleDTO, HttpServletRequest request) throws URISyntaxException {
        if (cashSaleDTO.getId() != null) {
            throw new BadRequestAlertException("A new sales cannot already have an ID", ENTITY_NAME, "idexists");
        }
        cashSaleDTO.setCaisseNum(request.getRemoteAddr()).setPosteName(request.getRemoteHost());
        cashSaleDTO.setCaisseEndNum(cashSaleDTO.getCaisseNum());
        return ResponseEntity.accepted().body(saleService.createCashSale(cashSaleDTO));
    }

    @PutMapping("/sales/comptant/save")
    public ResponseEntity<FinalyseSaleDTO> closeCashSale(
            @Valid @RequestBody CashSaleDTO cashSaleDTO, HttpServletRequest request) {
        cashSaleDTO.setCaisseEndNum(request.getRemoteAddr()).setPosteName(request.getRemoteHost());

        return ResponseEntity.accepted().body(saleService.save(cashSaleDTO));
    }

    @PostMapping("/sales/add-item/comptant")
    public ResponseEntity<SaleLineDTO> addItemComptant(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.addOrUpdateSaleLine(saleLineDTO));
    }

    @PutMapping("/sales/update-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> updateItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/sales/increment-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> incrementItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/sales/set-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> setItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, false));
    }

    @PutMapping("/sales/update-item/price")
    public ResponseEntity<SaleLineDTO> updateItemPrice(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        return ResponseEntity.accepted().body(saleService.updateItemRegularPrice(saleLineDTO));
    }

    @PutMapping("/sales/update-item/quantity-sold")
    public ResponseEntity<SaleLineDTO> updateItemQtySold(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        return ResponseEntity.accepted().body(saleService.updateItemQuantitySold(saleLineDTO));
    }

    @DeleteMapping("/sales/delete-item/{id}/{saleDate}")
    public ResponseEntity<Void> deleteSaleItem(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/prevente/{id}/{saleDate}")
    public ResponseEntity<Void> deleteSalePrevente(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.deleteSalePrevente(new SaleId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/cancel/comptant/{id}/{saleDate}")
    @RequiresNavAccess(
            value = {"ventes.journal.cancel", "pr-annuler-vente"},
            action = NavAction.EXECUTE)
    public ResponseEntity<Void> cancelCashSale(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(required = false) String cancelComment)
            throws CashRegisterException {
        saleService.cancelCashSale(new SaleId(id, saleDate), cancelComment);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/sales/comptant/add-customer")
    public ResponseEntity<Void> addCustommerToCashSale(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleService.setCustomer(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @DeleteMapping("/sales/comptant/remove-customer/{id}/{saleDate}")
    public ResponseEntity<Void> removeCustommerToCashSale(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.removeCustomer(new SaleId(id, saleDate));
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/sales/comptant/authorize-action")
    @RequiresNavAccess(
            value = {"ventes", "nouvelle-vente", "nouvelle-prevente"},
            action = NavAction.ACCESS)
    public ResponseEntity<Void> authorizeAction(
            @Valid @RequestBody UtilisationCleSecuriteDTO utilisationCleSecurite, HttpServletRequest request) {
        utilisationCleSecurite.setCaisse(request.getRemoteHost());
        saleService.authorizeAction(utilisationCleSecurite);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/comptant/add-remise")
    public ResponseEntity<Void> addRemise(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleService.processDiscount(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @DeleteMapping("/sales/comptant/remove-remise/{id}/{saleDate}")
    public ResponseEntity<Void> removeRemiseFromCashSale(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.removeRemiseFromCashSale(new SaleId(id, saleDate));
        return ResponseEntity.ok().build();
    }

    @PutMapping("/sales/comptant/finalize-prevente")
    public ResponseEntity<Void> savePrevente(@Valid @RequestBody CashSaleDTO sale) {
        saleService.savePrevente(sale, false);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/comptant/finalize-prevente-and-transform")
    public ResponseEntity<Void> savePreventeAndTransform(@Valid @RequestBody CashSaleDTO sale) {
        saleService.savePrevente(sale, true);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/comptant/transform")
    public ResponseEntity<SaleId> transformToVenteEncour(
            @Valid @RequestBody SaleId saleId, @RequestParam(name = "version", required = false) Long version) {
        return ResponseEntity.accepted().body(saleService.transformToVenteEncour(saleId, version));
    }

    @PutMapping("/sales/comptant/clone-devis")
    public ResponseEntity<Void> cloneDevis(@Valid @RequestBody SaleId saleId) {
        saleService.cloneDevis(saleId);
        return ResponseEntity.accepted().build();
    }

    // ── Variantes qui renvoient la vente recalculée ───────────────────────────────────────────────

    @PostMapping(
            value = "/sales/add-item/comptant",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> addItemComptantPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.addOrUpdateSaleLine(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/increment-item/quantity-requested",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> incrementItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemQuantityRequested(saleLineDTO, true);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/set-item/quantity-requested",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> setItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemQuantityRequested(saleLineDTO, false);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/update-item/price",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> updateItemPricePuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemRegularPrice(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/update-item/quantity-sold",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> updateItemQtySoldPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemQuantitySold(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/delete-item/{id}/{saleDate}",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> deleteSaleItemPuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/comptant/add-remise",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> addRemisePuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.processDiscount(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/comptant/remove-remise/{id}/{saleDate}",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> removeRemiseFromCashSalePuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.removeRemiseFromCashSale(new SaleId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/comptant/add-customer",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> addCustommerToCashSalePuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.setCustomer(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/comptant/remove-customer/{id}/{saleDate}",
            params = {VENTE_ID, VENTE_DATE})
    public ResponseEntity<SaleDTO> removeCustommerToCashSalePuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(VENTE_ID) Long venteId,
            @RequestParam(VENTE_DATE) LocalDate venteDate) {
        saleService.removeCustomer(new SaleId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    private ResponseEntity<SaleDTO> relireVente(Long venteId, LocalDate venteDate) {
        return ResponseEntity.ok(saleDataService.fetchPurchaseBy(venteId, venteDate));
    }
}
