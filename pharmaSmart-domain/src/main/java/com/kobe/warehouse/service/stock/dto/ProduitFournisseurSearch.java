package com.kobe.warehouse.service.stock.dto;

/**
 * Référence fournisseur d'un produit trouvé par la recherche. Le prix d'achat sert aux écrans d'achat (bon d'entrée,
 * promotions) ; le comptoir le reçoit sans ({@link #sansPrixAchat()}).
 */
public record ProduitFournisseurSearch(Integer id, String codeCip, String codeEan, Integer prixUni, Integer prixAchat) {

    /** La même référence, prix d'achat retiré : nul, il n'est pas écrit dans la réponse. */
    public ProduitFournisseurSearch sansPrixAchat() {
        return new ProduitFournisseurSearch(id, codeCip, codeEan, prixUni, null);
    }
}
