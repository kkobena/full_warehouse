package com.kobe.warehouse.web.rest.sales;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.domain.Sales;
import com.kobe.warehouse.domain.enumeration.NatureVente;
import com.kobe.warehouse.security.navaccess.NavAction;
import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.dto.ClientTiersPayantDTO;
import com.kobe.warehouse.service.dto.ResponseDTO;
import com.kobe.warehouse.service.dto.SaleDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.ThirdPartySaleDTO;
import com.kobe.warehouse.service.dto.UtilisationCleSecuriteDTO;
import com.kobe.warehouse.service.dto.records.UpdateSaleInfo;
import com.kobe.warehouse.service.dto.records.UpdateTiersPayantTauxInfo;
import com.kobe.warehouse.service.errors.BadRequestAlertException;
import com.kobe.warehouse.service.errors.CashRegisterException;
import com.kobe.warehouse.service.errors.PlafondVenteException;
import com.kobe.warehouse.service.sale.SaleDataService;
import com.kobe.warehouse.service.sale.ThirdPartySaleService;
import com.kobe.warehouse.service.sale.dto.FinalyseSaleDTO;
import com.kobe.warehouse.service.sale.dto.UpdateSale;
import com.kobe.warehouse.web.util.HeaderUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URISyntaxException;
import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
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
 * REST controller for managing {@link Sales}.
 */
@RestController
@RequestMapping("/api")
@RequiresNavAccess({"ventes", "nouvelle-vente", "nouvelle-prevente"})
public class ThirdPartySaleResource {

    private static final String ENTITY_NAME = "sales";
    private final Logger log = LoggerFactory.getLogger(ThirdPartySaleResource.class);
    private final ThirdPartySaleService saleService;
    private final SaleDataService saleDataService;

    @Value("${pharma-smart.clientApp.name}")
    private String applicationName;

    public ThirdPartySaleResource(ThirdPartySaleService saleService, SaleDataService saleDataService) {
        this.saleService = saleService;
        this.saleDataService = saleDataService;
    }

    @PutMapping("/sales/assurance/put-on-hold")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<ResponseDTO> putSaleOnHold(@Valid @RequestBody ThirdPartySaleDTO sale) {
        if (sale.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        ResponseDTO result = saleService.putThirdPartySaleOnHold(sale);
        return ResponseEntity.ok()
                .headers(HeaderUtil.createEntityUpdateAlert(
                        applicationName, true, ENTITY_NAME, sale.getId().toString()))
                .body(result);
    }

    @PostMapping("/sales/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<ThirdPartySaleDTO> createSale(
            @Valid @RequestBody ThirdPartySaleDTO thirdPartySaleDTO, HttpServletRequest request) {
        log.debug("REST request to save thirdPartySaleDTO : {}", thirdPartySaleDTO);
        if (thirdPartySaleDTO.getId() != null) {
            throw new BadRequestAlertException("A new sales cannot already have an ID", ENTITY_NAME, "idexists");
        }
        thirdPartySaleDTO.setCaisseNum(request.getRemoteHost());
        thirdPartySaleDTO.setCaisseEndNum(request.getRemoteHost());

        ThirdPartySaleDTO result = saleService.createSale(thirdPartySaleDTO);
        return ResponseEntity.accepted().body(result);
    }

    @PutMapping("/sales/assurance/save")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<FinalyseSaleDTO> closeSale(@Valid @RequestBody ThirdPartySaleDTO thirdPartySaleDTO) {
        if (thirdPartySaleDTO.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        FinalyseSaleDTO result = saleService.save(thirdPartySaleDTO);
        return ResponseEntity.accepted().body(result);
    }

    @PostMapping("/sales/add-item/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> addItem(@Valid @RequestBody SaleLineDTO saleLineDTO) throws URISyntaxException {
        SaleLineDTO result = saleService.createOrUpdateSaleLine(saleLineDTO);
        return ResponseEntity.accepted().body(result);
    }

    @PutMapping("/sales/update-item/quantity-requested/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> updateItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/sales/increment-item/quantity-requested/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> incrementItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, true));
    }

    @PutMapping("/sales/set-item/quantity-requested/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> setItemQtyRequested(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.updateItemQuantityRequested(saleLineDTO, false));
    }

    @PutMapping("/sales/update-item/price/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> updateItemPrice(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        SaleLineDTO result = saleService.updateItemRegularPrice(saleLineDTO);
        return ResponseEntity.accepted().body(result);
    }

    @PutMapping("/sales/update-item/non-rembourse/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> updateItemNonRembourse(@Valid @RequestBody SaleLineDTO saleLineDTO) {
        return ResponseEntity.accepted().body(saleService.updateItemNonRembourse(saleLineDTO));
    }

    @PutMapping("/sales/update-item/quantity-sold/assurance")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleLineDTO> updateItemQtySold(@Valid @RequestBody SaleLineDTO saleLineDTO)
            throws URISyntaxException {
        SaleLineDTO result = saleService.updateItemQuantitySold(saleLineDTO);
        return ResponseEntity.accepted().body(result);
    }

    @DeleteMapping("/sales/delete-item/assurance/{id}/{saleDate}")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> deleteSaleItem(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/prevente/assurance/{id}/{saleDate}")
    public ResponseEntity<Void> deleteSalePrevente(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.deleteSalePrevente(new SaleId(id, saleDate));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/cancel/assurance/{id}/{saleDate}")
    @RequiresNavAccess(
            value = {"ventes.journal.cancel", "pr-annuler-vente"},
            action = NavAction.EXECUTE)
    public ResponseEntity<Void> cancelSale(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(required = false) String cancelComment)
            throws CashRegisterException {
        saleService.cancelSale(new SaleId(id, saleDate), cancelComment);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/remove-tiers-payant/assurance/{id}/{saleId}/{saleDate}")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> removeThirdPartySaleLineToSales(
            @PathVariable("id") Integer clientTiersPayantId,
            @PathVariable("saleId") Long saleId,
            @PathVariable("saleDate") LocalDate saleDate) {
        saleService.removeThirdPartySaleLineToSales(clientTiersPayantId, new SaleId(saleId, saleDate));
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/sales/add-assurance/assurance/{id}/{saleDate}")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> addThirdPartySaleLineToSales(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @Valid @RequestBody ClientTiersPayantDTO dto) {
        saleService.addThirdPartySaleLineToSales(dto, new SaleId(id, saleDate));
        return ResponseEntity.accepted().build();
    }

    @GetMapping("/sales/assurance/transform")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    @RequiresNavAccess(
            value = {"ventes", "nouvelle-vente", "nouvelle-prevente"},
            action = NavAction.EDIT)
    public ResponseEntity<SaleId> transform(
            @RequestParam(name = "natureVente") NatureVente natureVente,
            @RequestParam(name = "saleId") Long saleId,
            @RequestParam(name = "sale_date") LocalDate SaleDate) {
        if (saleId == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }

        return ResponseEntity.ok()
                .body(saleService.changeCashSaleToThirdPartySale(new SaleId(saleId, SaleDate), natureVente));
    }

    /**
     * Assurance → carnet, client et lignes gardés (lot 7). Sans {@code @Transactional} ici : la
     * transformation est validée, puis la vente est relue et renvoyée. Refus (client sans compte carnet,
     * plafond) : rien n'est modifié, l'erreur remonte telle quelle.
     */
    @PutMapping("/sales/assurance/{id}/{saleDate}/en-carnet")
    @RequiresNavAccess(
            value = {"ventes", "nouvelle-vente", "nouvelle-prevente"},
            action = NavAction.EDIT)
    public ResponseEntity<SaleDTO> passerEnCarnet(@PathVariable Long id, @PathVariable LocalDate saleDate) {
        saleService.changerAssuranceEnCarnet(new SaleId(id, saleDate));
        return relireVente(id, saleDate);
    }

    @PutMapping("/sales/assurance/transform/add-customer")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> updateTransformedSale(@Valid @RequestBody ThirdPartySaleDTO thirdPartySale) {
        saleService.updateTransformedSale(thirdPartySale);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/change/customer")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> changeCustomer(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleService.changeCustomer(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/save/completed-sale")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    @RequiresNavAccess(value = "pr-modifier-vente", action = NavAction.EXECUTE)
    public ResponseEntity<FinalyseSaleDTO> editSale(@Valid @RequestBody ThirdPartySaleDTO thirdPartySaleDTO) {
        if (thirdPartySaleDTO.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        FinalyseSaleDTO result = saleService.editSale(thirdPartySaleDTO);
        return ResponseEntity.accepted().body(result);
    }

    @PostMapping("/sales/assurance/authorize-action")
    @RequiresNavAccess(
            value = {"ventes", "nouvelle-vente", "nouvelle-prevente"},
            action = NavAction.ACCESS)
    public ResponseEntity<Void> authorizeAction(
            @Valid @RequestBody UtilisationCleSecuriteDTO utilisationCleSecurite, HttpServletRequest request) {
        utilisationCleSecurite.setCaisse(request.getRemoteHost());
        saleService.authorizeAction(utilisationCleSecurite);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/add-remise")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> addRemise(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleService.processDiscount(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/date")
    public ResponseEntity<Void> updateDate(@Valid @RequestBody ThirdPartySaleDTO sale) {
        saleService.updateDate(sale);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/update-customer-information")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> updateCustomerInformation(@Valid @RequestBody UpdateSale updateSale)
            throws JsonProcessingException {
        saleService.updateCustomerInformation(updateSale);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/finalize-prevente")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> savePrevente(@Valid @RequestBody ThirdPartySaleDTO sale) {
        saleService.savePrevente(sale, false);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/finalize-prevente-and-transform")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> savePreventeAndTransform(@Valid @RequestBody ThirdPartySaleDTO sale) {
        saleService.savePrevente(sale, true);
        return ResponseEntity.accepted().build();
    }

    @DeleteMapping("/sales/assurance/remove-remise/{id}/{saleDate}")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> removeRemiseSale(
            @PathVariable("id") Long id, @PathVariable("saleDate") LocalDate saleDate) {
        saleService.removeDiscount(new SaleId(id, saleDate));
        return ResponseEntity.ok().build();
    }

    /**
     * Permet de modifier une vente cloturer en supprimant la vente et faire une copie en vue de ma
     * modifier.
     *
     * @return ThirdPartySaleDTO
     */
    @PutMapping("/sales/assurance/copier")
    @RequiresNavAccess(value = "pr-modifier-vente", action = NavAction.EXECUTE)
    public ResponseEntity<SaleId> copiePourEdition(@Valid @RequestBody SaleId sale) {
        return ResponseEntity.accepted().body(saleService.copiePourEdition(sale));
    }

    @PutMapping("/sales/assurance/transform")
    public ResponseEntity<SaleId> transformToVenteEncour(
            @Valid @RequestBody SaleId saleId, @RequestParam(name = "version", required = false) Long version) {
        return ResponseEntity.accepted().body(saleService.transformToVenteEncour(saleId, version));
    }

    @PutMapping("/sales/assurance/clone-devis")
    public ResponseEntity<Void> cloneDevis(@Valid @RequestBody SaleId saleId) {
        saleService.cloneDevis(saleId);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/ayant-droit")
    public ResponseEntity<Void> addAyantDroit(@Valid @RequestBody UpdateSaleInfo updateSaleInfo) {
        saleService.addAyantDroitToSale(updateSaleInfo);
        return ResponseEntity.accepted().build();
    }

    @PutMapping("/sales/assurance/update-tiers-payant-taux")
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<Void> updateTiersPayantTaux(@Valid @RequestBody UpdateTiersPayantTauxInfo request) {
        saleService.updateTiersPayantTaux(request.clientTiersPayantId(), request.saleId(), request.taux());
        return ResponseEntity.accepted().build();
    }

    // ── Variantes qui renvoient la vente recalculée ───────────────────────────────────────────────
    //

    @PostMapping(
            value = "/sales/add-item/assurance",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addItemPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.createOrUpdateSaleLine(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/increment-item/quantity-requested/assurance",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> incrementItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemQuantityRequested(saleLineDTO, true);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/set-item/quantity-requested/assurance",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> setItemQtyRequestedPuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemQuantityRequested(saleLineDTO, false);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/update-item/non-rembourse/assurance",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> updateItemNonRemboursePuisRelire(
            @Valid @RequestBody SaleLineDTO saleLineDTO,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.updateItemNonRembourse(saleLineDTO);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/delete-item/assurance/{id}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> deleteSaleItemPuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.deleteSaleLineById(new SaleLineId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/assurance/add-remise",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addRemisePuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.processDiscount(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/assurance/remove-remise/{id}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> removeRemiseSalePuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.removeDiscount(new SaleId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @DeleteMapping(
            value = "/sales/remove-tiers-payant/assurance/{id}/{saleId}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> removeThirdPartySaleLineToSalesPuisRelire(
            @PathVariable("id") Integer clientTiersPayantId,
            @PathVariable("saleId") Long saleId,
            @PathVariable("saleDate") LocalDate saleDate,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.removeThirdPartySaleLineToSales(clientTiersPayantId, new SaleId(saleId, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/add-assurance/assurance/{id}/{saleDate}",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addThirdPartySaleLineToSalesPuisRelire(
            @PathVariable("id") Long id,
            @PathVariable("saleDate") LocalDate saleDate,
            @Valid @RequestBody ClientTiersPayantDTO dto,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.addThirdPartySaleLineToSales(dto, new SaleId(id, saleDate));
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/assurance/change/customer",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> changeCustomerPuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.changeCustomer(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    @PutMapping(
            value = "/sales/assurance/ayant-droit",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    public ResponseEntity<SaleDTO> addAyantDroitPuisRelire(
            @Valid @RequestBody UpdateSaleInfo updateSaleInfo,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.addAyantDroitToSale(updateSaleInfo);
        return relireVente(venteId, venteDate);
    }

    /**
     * Comme {@link #updateTiersPayantTaux}, mais renvoie la vente recalculée (parts des tiers
     * payants, reste à payer) : plus de relecture côté client. Le dépassement de plafond garde sa
     * sémantique — le taux est enregistré, l'erreur remonte.
     */
    @PutMapping(
            value = "/sales/assurance/update-tiers-payant-taux",
            params = {SalesResource.VENTE_ID, SalesResource.VENTE_DATE})
    @Transactional(noRollbackFor = {PlafondVenteException.class})
    public ResponseEntity<SaleDTO> updateTiersPayantTauxPuisRelire(
            @Valid @RequestBody UpdateTiersPayantTauxInfo request,
            @RequestParam(SalesResource.VENTE_ID) Long venteId,
            @RequestParam(SalesResource.VENTE_DATE) LocalDate venteDate) {
        saleService.updateTiersPayantTaux(request.clientTiersPayantId(), request.saleId(), request.taux());
        return relireVente(venteId, venteDate);
    }

    private ResponseEntity<SaleDTO> relireVente(Long venteId, LocalDate venteDate) {
        return ResponseEntity.ok(saleDataService.fetchPurchaseBy(venteId, venteDate));
    }
}
