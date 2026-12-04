package com.kobe.warehouse.service.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.kobe.warehouse.domain.FournisseurProduit;
import com.kobe.warehouse.domain.LotSold;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.domain.SalesLine;
import com.kobe.warehouse.domain.enumeration.MotifForcageStock;
import com.kobe.warehouse.service.sale.calculation.dto.Rate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public class SaleLineDTO {

    private Long id;

    private Integer quantitySold;

    private Integer quantityRequested;

    private Integer regularUnitPrice;

    private Integer discountUnitPrice;
    private Integer netUnitPrice;

    private Integer discountAmount;

    /**
     * Taux de remise de la ligne, en fraction (0,10 pour 10 %), comme {@code sales_line.taux_remise}.
     * La FNE déclare la remise par ce taux, pas par le montant : une ligne qui ne le porte pas est
     * déclarée sans remise.
     */
    private Float tauxRemise;

    /** Promotion posée par le moteur sur la ligne, et son libellé figé à la vente ; nuls sinon. */
    private Long promotionId;

    private String promotionLibelle;

    private Integer salesAmount;

    private Integer htAmount;

    private Integer netAmount;

    private Integer taxAmount;

    // Prix d'achat : lus à l'arrivée (import), jamais écrits dans une réponse. Ils partaient dans le
    // navigateur du caissier à chaque opération sans qu'aucun écran ne les affiche ; les états de marge ont
    // leurs propres DTO (docs/PLAN-ALLEGEMENT-PAYLOADS-VENTE.md, § 10).
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Integer costAmount;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    private String produitLibelle;

    private String code;

    private Integer produitId;

    private Long saleId;

    private Integer quantityStock;

    private Integer quantiyAvoir;

    private Integer calculationBasePrice;
    private boolean nonRembourse;
    /** Lots réellement prélevés pour cette ligne (numéro, quantité, péremption) ; vide sans gestion de lots. */
    private List<LotSold> lots = new ArrayList<>();

    private Integer montantTvaUg = 0;
    private Integer quantityUg;
    private Integer amountToBeTakenIntoAccount;
    private boolean toIgnore;
    private LocalDateTime effectiveUpdateDate;

    private Integer taxValue;

    private boolean forceStock; // mis pour forcer le stock a la vente
    // Pourquoi on force ; un motif renseigné vaut forçage. Jamais renvoyé : un DTO relu puis renvoyé forcerait sans
    // confirmation.
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private MotifForcageStock motifForcage;

    private String codeScan;
    private SaleLineId saleLineId;
    private SaleId saleCompositeId;

    private List<Rate> rates;

    public SaleLineDTO() {}

    public SaleLineDTO(SalesLine salesLine) {
        super();
        saleLineId = salesLine.getId();
        id = salesLine.getId().getId();
        quantitySold = salesLine.getQuantitySold();
        quantityRequested = salesLine.getQuantityRequested();
        regularUnitPrice = salesLine.getRegularUnitPrice();
        discountUnitPrice = salesLine.getDiscountUnitPrice();
        netUnitPrice = salesLine.getNetUnitPrice();
        discountAmount = salesLine.getDiscountAmount();
        tauxRemise = salesLine.getTauxRemise();
        promotionId = salesLine.getPromotionId();
        promotionLibelle = salesLine.getPromotionLibelle();
        salesAmount = salesLine.getSalesAmount();
        costAmount = salesLine.getCostAmount();
        createdAt = salesLine.getCreatedAt();
        updatedAt = salesLine.getUpdatedAt();
        Produit produit = salesLine.getProduit();
        FournisseurProduit fournisseurProduit = produit.getFournisseurProduitPrincipal();
        if (fournisseurProduit != null) {
            code = fournisseurProduit.getCodeCip();
        }
        produitLibelle = produit.getLibelle();
        produitId = produit.getId();
        quantiyAvoir = salesLine.getQuantityAvoir();
        calculationBasePrice = salesLine.getCalculationBasePrice();
        rates = salesLine.getRates();
        nonRembourse = salesLine.isNonRembourse();
        lots = new ArrayList<>(salesLine.getLots());
        codeScan = salesLine.getCodeScan();
    }

    public MotifForcageStock getMotifForcage() {
        return motifForcage;
    }

    public SaleLineDTO setMotifForcage(MotifForcageStock motifForcage) {
        this.motifForcage = motifForcage;
        return this;
    }

    public SaleId getSaleCompositeId() {
        return saleCompositeId;
    }

    public void setSaleCompositeId(SaleId saleCompositeId) {
        this.saleCompositeId = saleCompositeId;
    }

    public List<LotSold> getLots() {
        return lots;
    }

    public void setLots(List<LotSold> lots) {
        this.lots = lots;
    }

    public boolean isNonRembourse() {
        return nonRembourse;
    }

    public void setNonRembourse(boolean nonRembourse) {
        this.nonRembourse = nonRembourse;
    }

    public List<Rate> getRates() {
        return rates;
    }

    public void setRates(List<Rate> rates) {
        this.rates = rates;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Integer getQuantitySold() {
        return quantitySold;
    }

    public void setQuantitySold(Integer quantitySold) {
        this.quantitySold = quantitySold;
    }

    public Integer getQuantityRequested() {
        return quantityRequested;
    }

    public SaleLineDTO setQuantityRequested(Integer quantityRequested) {
        this.quantityRequested = quantityRequested;
        return this;
    }

    public Integer getRegularUnitPrice() {
        return regularUnitPrice;
    }

    public void setRegularUnitPrice(Integer regularUnitPrice) {
        this.regularUnitPrice = regularUnitPrice;
    }

    public Integer getDiscountUnitPrice() {
        return discountUnitPrice;
    }

    public void setDiscountUnitPrice(Integer discountUnitPrice) {
        this.discountUnitPrice = discountUnitPrice;
    }

    public Integer getNetUnitPrice() {
        return netUnitPrice;
    }

    public void setNetUnitPrice(Integer netUnitPrice) {
        this.netUnitPrice = netUnitPrice;
    }

    public Integer getDiscountAmount() {
        return discountAmount;
    }

    public void setDiscountAmount(Integer discountAmount) {
        this.discountAmount = discountAmount;
    }

    public Float getTauxRemise() {
        return tauxRemise;
    }

    public void setTauxRemise(Float tauxRemise) {
        this.tauxRemise = tauxRemise;
    }

    public Long getPromotionId() {
        return promotionId;
    }

    public void setPromotionId(Long promotionId) {
        this.promotionId = promotionId;
    }

    public String getPromotionLibelle() {
        return promotionLibelle;
    }

    public void setPromotionLibelle(String promotionLibelle) {
        this.promotionLibelle = promotionLibelle;
    }

    public Integer getSalesAmount() {
        return salesAmount;
    }

    public void setSalesAmount(Integer salesAmount) {
        this.salesAmount = salesAmount;
    }

    public Integer getHtAmount() {
        return htAmount;
    }

    public SaleLineDTO setHtAmount(Integer htAmount) {
        this.htAmount = htAmount;
        return this;
    }

    public SaleLineId getSaleLineId() {
        return saleLineId;
    }

    public void setSaleLineId(SaleLineId saleLineId) {
        this.saleLineId = saleLineId;
    }

    public Integer getNetAmount() {
        return netAmount;
    }

    public void setNetAmount(Integer netAmount) {
        this.netAmount = netAmount;
    }

    public Integer getTaxAmount() {
        return taxAmount;
    }

    public void setTaxAmount(Integer taxAmount) {
        this.taxAmount = taxAmount;
    }

    public Integer getCostAmount() {
        return costAmount;
    }

    public void setCostAmount(Integer costAmount) {
        this.costAmount = costAmount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getProduitLibelle() {
        return produitLibelle;
    }

    public void setProduitLibelle(String produitLibelle) {
        this.produitLibelle = produitLibelle;
    }

    public String getCode() {
        return code;
    }

    public SaleLineDTO setCode(String code) {
        this.code = code;
        return this;
    }

    public Integer getCalculationBasePrice() {
        return calculationBasePrice;
    }

    public void setCalculationBasePrice(Integer calculationBasePrice) {
        this.calculationBasePrice = calculationBasePrice;
    }

    public Integer getProduitId() {
        return produitId;
    }

    public void setProduitId(Integer produitId) {
        this.produitId = produitId;
    }

    public Long getSaleId() {
        return saleId;
    }

    public void setSaleId(Long saleId) {
        this.saleId = saleId;
    }

    public Integer getQuantityStock() {
        return quantityStock;
    }

    public void setQuantityStock(Integer quantityStock) {
        this.quantityStock = quantityStock;
    }

    public Integer getQuantiyAvoir() {
        return quantiyAvoir;
    }

    public SaleLineDTO setQuantiyAvoir(Integer quantiyAvoir) {
        this.quantiyAvoir = quantiyAvoir;
        return this;
    }

    public Integer getMontantTvaUg() {
        return montantTvaUg;
    }

    public SaleLineDTO setMontantTvaUg(Integer montantTvaUg) {
        this.montantTvaUg = montantTvaUg;
        return this;
    }

    public Integer getQuantityUg() {
        return quantityUg;
    }

    public SaleLineDTO setQuantityUg(Integer quantityUg) {
        this.quantityUg = quantityUg;
        return this;
    }

    public Integer getAmountToBeTakenIntoAccount() {
        return amountToBeTakenIntoAccount;
    }

    public SaleLineDTO setAmountToBeTakenIntoAccount(Integer amountToBeTakenIntoAccount) {
        this.amountToBeTakenIntoAccount = amountToBeTakenIntoAccount;
        return this;
    }

    public boolean isToIgnore() {
        return toIgnore;
    }

    public SaleLineDTO setToIgnore(boolean toIgnore) {
        this.toIgnore = toIgnore;
        return this;
    }

    public LocalDateTime getEffectiveUpdateDate() {
        return effectiveUpdateDate;
    }

    public SaleLineDTO setEffectiveUpdateDate(LocalDateTime effectiveUpdateDate) {
        this.effectiveUpdateDate = effectiveUpdateDate;
        return this;
    }

    public Integer getTaxValue() {
        return taxValue;
    }

    public SaleLineDTO setTaxValue(Integer taxValue) {
        this.taxValue = taxValue;
        return this;
    }

    public boolean isForceStock() {
        return forceStock;
    }

    /** Forçage effectif : le drapeau historique ou un motif explicite. */
    @JsonIgnore
    public boolean isForcage() {
        return forceStock || motifForcage != null;
    }

    public SaleLineDTO setForceStock(boolean forceStock) {
        this.forceStock = forceStock;
        return this;
    }

    public String getCodeScan() {
        return codeScan;
    }

    public SaleLineDTO setCodeScan(String codeScan) {
        this.codeScan = codeScan;
        return this;
    }
}
