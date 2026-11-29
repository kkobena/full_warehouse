package com.kobe.warehouse.service;

import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.service.dto.EtatProduit;
import java.util.Collection;
import java.util.Map;
import java.util.Set;

public interface EtatProduitService {
    EtatProduit getEtatProduit(Integer idProduit, int currentStock);

    EtatProduit getEtatProduit(Produit produit);

    /**
     * {@link #getEtatProduit(Integer, int)} pour une liste de produits, en une requête quel que soit leur nombre
     * au lieu de trois par produit.
     *
     * @param stockParProduit produitId -> stock courant
     * @return produitId -> état, pour chaque produit reçu
     */
    Map<Integer, EtatProduit> calculerEtatsProduits(Map<Integer, Integer> stockParProduit);

    boolean canSuggere(Integer idProduit);

    /**
     * Variante batch de {@link #canSuggere} : retourne, parmi les produits donnés, ceux qui
     * NE peuvent PAS être suggérés car ils ont déjà une commande REQUESTED ou RECEIVED dans la
     * période de rétention. Un seul appel SQL pour toute la liste.
     *
     * @param produitIds IDs des produits à évaluer
     * @return IDs des produits non suggérables
     */
    Set<Integer> produitsNonSuggerables(Collection<Integer> produitIds);
}
