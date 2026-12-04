package com.kobe.warehouse.service.stock.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.kobe.warehouse.domain.enumeration.StorageType;
import java.util.List;
import java.util.Objects;
import org.springframework.util.CollectionUtils;

/**
 * Résultat de recherche produit, lu dans le JSON de la fonction {@code search_produits_json} de la base.
 *
 * <p>Les composants en minuscules sont les noms de colonnes de la base : ils servent à la lecture. Ceux qui ont un nom
 * public en camelCase (accesseur annoté plus bas) sont {@code WRITE_ONLY}, pour n'être écrits qu'une fois dans la
 * réponse ; ils partaient sous les deux noms (docs/PLAN-ALLEGEMENT-PAYLOADS-VENTE.md, § 14).
 */
public record ProduitSearch(
        Integer id,

        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer codecipprincipalid,

        String libelle,

        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        String codeeanlabo,

        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer parentid,

        boolean deconditionnable,

        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer itemqty,

        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer vatrate,
        /** Prix de vente du produit ; écrit sous {@code baseRegularUnitPrice}. */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer regularunitprice,
        /**
         * Prix d'achat du produit : lu dans le JSON de la base, jamais écrit dans une réponse. Aucun écran ne s'en sert
         * (les écrans d'achat lisent celui du fournisseur) et il partait au comptoir à chaque recherche.
         */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        Integer costamount,

        List<ProduitFournisseurSearch> fournisseurs,

        List<ProduitRayonSearch> rayons,
        List<ProduitStockSearch> stocks,
        /** Forme galénique (« Comprimés »…), pour reconnaître le bon produit dans la liste de résultats. */
        String forme,
        /** Molécules, jointes par « + » (association). */
        String dci,
        /** Dosages des molécules, dans le même ordre que {@code dci}. */
        String dosage,
        /** PRINCEPS ou GENERIQUE…, d'après le rapprochement avec le référentiel médicament ; nul sinon. */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        String typegenerique,
        /** Statut légal (SANS_LISTE, LISTE_I, LISTE_II, STUPEFIANTS, PSO). */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        String statutlegal,
        /** Lot en stock le plus proche de sa péremption, s'il est périmé ou proche de l'être (seuil APP_EXPIRY_ALERT_DAYS_BEFORE). */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        String peremptionlot,
        /** Date de péremption de ce lot (AAAA-MM-JJ) : seul un lot porte une date. */
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
        String peremptiondate) {

    /**
     * Le même produit pour le comptoir : sans le prix d'achat de ses fournisseurs. Les écrans de vente ne s'en servent
     * pas ; il n'a pas à passer par le poste de caisse (docs/PLAN-ALLEGEMENT-PAYLOADS-VENTE.md, § 13).
     */
    public ProduitSearch sansPrixAchat() {
        List<ProduitFournisseurSearch> references = fournisseurs == null
                ? null
                : fournisseurs.stream()
                        .map(ProduitFournisseurSearch::sansPrixAchat)
                        .toList();
        return new ProduitSearch(
                id,
                codecipprincipalid,
                libelle,
                codeeanlabo,
                parentid,
                deconditionnable,
                itemqty,
                vatrate,
                regularunitprice,
                null,
                references,
                rayons,
                stocks,
                forme,
                dci,
                dosage,
                typegenerique,
                statutlegal,
                peremptionlot,
                peremptiondate);
    }

    @JsonProperty("statutLegal")
    public String statutLegal() {
        return statutlegal;
    }

    @JsonProperty("peremptionLot")
    public String peremptionLot() {
        return peremptionlot;
    }

    @JsonProperty("peremptionDate")
    public String peremptionDate() {
        return peremptiondate;
    }

    @JsonProperty("typeGenerique")
    public String typeGenerique() {
        return typegenerique;
    }

    /**
     * Stock rayon (PRINCIPAL) uniquement : qty_stock + qty_ug. Cohérent avec
     * {@code findPointVenteStock} et la validation backend à la vente. Ne jamais sommer rayon +
     * réserve ici : le backend valide contre le rayon seul.
     */
    @JsonProperty("totalQuantity")
    public int totalQuantity() {
        if (CollectionUtils.isEmpty(stocks)) {
            return 0;
        }
        return stocks.stream()
                .filter(s -> s.storageType() == StorageType.PRINCIPAL)
                .mapToInt(s -> s.quantite() + s.qteUg())
                .sum();
    }

    @JsonProperty("fournisseurProduit")
    public ProduitFournisseurSearch fournisseurProduit() {
        return fournisseurs.stream()
                .filter(e -> Objects.equals(codecipprincipalid, e.id()))
                .findFirst()
                .orElse(fournisseurs.getFirst());
    }

    @JsonProperty("regularUnitPrice")
    public int regularUnitPrice() {
        return fournisseurProduit().prixUni();
    }

    @JsonProperty("codeCipPrincipalId")
    public Integer codeCipPrincipalId() {
        return codecipprincipalid;
    }

    @JsonProperty("itemQty")
    public Integer itemQty() {
        return itemqty;
    }

    @JsonProperty("vatRate")
    public Integer vatRate() {
        return vatrate;
    }

    @JsonProperty("codeEanLabo")
    public String codeEanLabo() {
        return codeeanlabo;
    }

    @JsonProperty("codeProduit")
    public String codeProduit() {
        var fournisseur = fournisseurProduit();
        if (fournisseur != null) {
            return fournisseur.codeCip();
        }
        return null;
    }

    @JsonProperty("parentId")
    public Integer parentId() {
        return parentid;
    }

    @JsonProperty("baseRegularUnitPrice")
    public Integer baseRegularUnitPrice() {
        return regularunitprice;
    }

    /**
     * Alias de {@link #totalQuantity()} — stock rayon disponible à la vente. Exposé séparément pour
     * la lisibilité côté frontend (badge "dispo vente").
     */
    @JsonProperty("stockDisponibleEnVente")
    public int stockDisponibleEnVente() {
        return totalQuantity();
    }

    /**
     * Stock réserve (SAFETY_STOCK) : qty_stock + qty_ug. Informatif uniquement — la réserve n'est
     * pas directement vendable sans transfert rayon. Retourne 0 si aucun stock réserve n'existe
     * pour ce produit.
     */
    @JsonProperty("reserveQuantity")
    public int reserveQuantity() {
        if (CollectionUtils.isEmpty(stocks)) {
            return 0;
        }
        return stocks.stream()
                .filter(s -> s.storageType() == StorageType.SAFETY_STOCK)
                .mapToInt(s -> s.quantite() + s.qteUg())
                .sum();
    }
}
