package com.kobe.warehouse.web.rest.sales;

import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.security.navaccess.NavAction;
import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.dto.DepotExtensionSaleDTO;
import com.kobe.warehouse.service.dto.SaleDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.records.UpdateSaleInfo;
import com.kobe.warehouse.service.errors.BadRequestAlertException;
import com.kobe.warehouse.service.sale.SaleDataService;
import com.kobe.warehouse.service.sale.SaleDepotExtensionService;
import com.kobe.warehouse.service.sale.dto.FinalyseSaleDTO;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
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
@RequestMapping("/api/vente-depot")
@RequiresNavAccess({"ventes.vente-depot", "depot.liste-depots", "depot"})
public class VenteDepotResource {

    private static final String ENTITY_NAME = "sales";

    private final SaleDepotExtensionService saleDepotExtensionService;
    private final SaleDataService saleDataService;

    public VenteDepotResource(SaleDepotExtensionService saleDepotExtensionService, SaleDataService saleDataService) {
        this.saleDepotExtensionService = saleDepotExtensionService;
        this.saleDataService = saleDataService;
    }

    @PostMapping
    public ResponseEntity<DepotExtensionSaleDTO> createSale(
            @Valid @RequestBody DepotExtensionSaleDTO depotExtensionSaleDTO, HttpServletRequest request) {
        if (depotExtensionSaleDTO.getId() != null) {
            throw new BadRequestAlertException("A new sales cannot already have an ID", ENTITY_NAME, "idexists");
        }
        depotExtensionSaleDTO.setCaisseNum(request.getRemoteAddr()).setPosteName(request.getRemoteHost());
        depotExtensionSaleDTO.setCaisseEndNum(depotExtensionSaleDTO.getCaisseNum());
        return ResponseEntity.accepted().body(saleDepotExtensionService.create(depotExtensionSaleDTO));
    }

    @PutMapping("/save")
    public ResponseEntity<FinalyseSaleDTO> closeSale(
            @Valid @RequestBody DepotExtensionSaleDTO depotExtensionSaleDTO, HttpServletRequest request) {
        depotExtensionSaleDTO.setCaisseEndNum(request.getRemoteAddr()).setPosteName(request.getRemoteHost());
        return ResponseEntity.accepted().body(saleDepotExtensionService.save(depotExtensionSaleDTO));
    }

    @PostMapping("/add-item")
    public ResponseEntity<SaleLineDTO> addItem(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleDepotExtensionService.addOrUpdateSaleLine(saleLineDTO));
    }

    @PutMapping("/update-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> updateItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {

        return ResponseEntity.accepted().body(saleDepotExtensionService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/increment-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> incrementItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {

        return ResponseEntity.accepted().body(saleDepotExtensionService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/set-item/quantity-requested")
    public ResponseEntity<SaleLineDTO> setItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted()
                .body(saleDepotExtensionService.updateItemQuantityRequested(saleLineDTO, false));
    }

    @PutMapping("/update-item/price")
    public ResponseEntity<SaleLineDTO> updateItemPrice(@Valid @RequestBody SaleLineDTO saleLineDTO) {

        return ResponseEntity.accepted().body(saleDepotExtensionService.updateItemRegularPrice(saleLineDTO));
    }

    @PutMapping("/update-item/quantity-sold")
    public ResponseEntity<SaleLineDTO> updateItemQtySold(@Valid @RequestBody SaleLineDTO saleLineDTO) {

        return ResponseEntity.accepted().body(saleDepotExtensionService.updateItemQuantitySold(saleLineDTO));
    }

    @DeleteMapping("/delete-item/{id}/{saleDate}")
    public ResponseEntity<Void> deleteSaleItem(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleDepotExtensionService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/prevente/{id}/{saleDate}")
    public ResponseEntity<Void> deleteSalePrevente(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleDepotExtensionService.deleteSalePrevente(new SaleId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/cancel/{id}/{saleDate}")
    public ResponseEntity<Void> cancel(@PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleDepotExtensionService.cancel(new SaleId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/add-remise")
    public ResponseEntity<Void> addRemise(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleDepotExtensionService.processDiscount(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @DeleteMapping("/remove-remise/{id}/{saleDate}")
    public ResponseEntity<Void> removeRemiseSale(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleDepotExtensionService.removeRemiseFromSale(new SaleId(id, saleDate));
        return ResponseEntity.ok().build();
    }

    /**
     * Relit la vente dépôt en cours : l'écran la recharge quand le caissier renonce à forcer le stock
     * après une correction de quantité dans la grille. Exposée ici plutôt que par {@code /api/sales},
     * gardé par les droits de la vente comptoir.
     */
    @GetMapping("/{id}/{saleDate}")
    public ResponseEntity<SaleDTO> getSale(@PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        return ResponseEntity.ok(saleDataService.fetchPurchaseBy(id, saleDate));
    }

    @GetMapping("/change-depot")
    @RequiresNavAccess(
            value = {"ventes.vente-depot", "depot.liste-depots", "depot"},
            action = NavAction.EDIT)
    public ResponseEntity<SaleId> changeDepot(
            @RequestParam(name = "saleId") Long saleId,
            @RequestParam(name = "saleDate") LocalDate SaleDate,
            @RequestParam(name = "depotId") Integer depotId) {
        if (saleId == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        var id = new SaleId(saleId, SaleDate);
        saleDepotExtensionService.changeDepot(id, depotId);
        return ResponseEntity.ok().body(id);
    }

    // ── Variantes qui renvoient la vente recalculée ───────────────────────────────────────────────

    @PostMapping(
            value = "/add-item",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addItemPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.addOrUpdateSaleLine(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/increment-item/quantity-requested",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> incrementItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.updateItemQuantityRequested(saleLineDTO, true);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/set-item/quantity-requested",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> setItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.updateItemQuantityRequested(saleLineDTO, false);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/update-item/price",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> updateItemPricePuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.updateItemRegularPrice(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/update-item/quantity-sold",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> updateItemQtySoldPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.updateItemQuantitySold(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/delete-item/{id}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> deleteSaleItemPuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/add-remise",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addRemisePuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.processDiscount(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/remove-remise/{id}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> removeRemiseSalePuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleDepotExtensionService.removeRemiseFromSale(new SaleId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    private ResponseEntity<SaleDTO> relireVente(Long venteId, LocalDate venteDate) {
        return ResponseEntity.ok(saleDataService.fetchPurchaseBy(venteId, venteDate));
    }
}
