package com.kobe.warehouse.service;

import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.StockProduit;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.repository.OrderLineRepository;
import com.kobe.warehouse.repository.SuggestionLineRepository;
import com.kobe.warehouse.service.dto.EtatProduit;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class EtatProduitServiceImpl implements EtatProduitService {

    private final SuggestionLineRepository suggestionLineRepository;
    private final OrderLineRepository orderLineRepository;
    private final AppConfigurationService appConfigurationService;

    public EtatProduitServiceImpl(
            SuggestionLineRepository suggestionLineRepository,
            OrderLineRepository orderLineRepository,
            AppConfigurationService appConfigurationService) {
        this.suggestionLineRepository = suggestionLineRepository;
        this.orderLineRepository = orderLineRepository;
        this.appConfigurationService = appConfigurationService;
    }

    @Override
    public EtatProduit getEtatProduit(Integer idProduit, int currentStock) {
        return buildEtatProduit(idProduit, currentStock);
    }

    @Override
    public EtatProduit getEtatProduit(Produit produit) {
        int currentStock = produit.getStockProduits().stream()
                .map(StockProduit::getTotalStockQuantity)
                .reduce(0, Integer::sum);
        return buildEtatProduit(produit.getId(), currentStock);
    }

    @Override
    public Map<Integer, EtatProduit> calculerEtatsProduits(Map<Integer, Integer> stockParProduit) {
        if (stockParProduit == null || stockParProduit.isEmpty()) {
            return Map.of();
        }
        Map<Integer, EtatProduit> etats = new HashMap<>();
        for (Object[] ligne :
                orderLineRepository.calculerIndicateursEtat(stockParProduit.keySet(), getDateRetentionCommande())) {
            Integer id = ((Number) ligne[0]).intValue();
            etats.put(
                    id,
                    construireEtat(
                            stockParProduit.get(id),
                            ((Number) ligne[1]).intValue(),
                            ((Number) ligne[2]).intValue(),
                            Boolean.TRUE.equals(ligne[3])));
        }
        return etats;
    }

    @Override
    public boolean canSuggere(Integer idProduit) {
        // Seule une commande transmise éteint la suggestion. Sinon un brouillon oublié
        // empêcherait indéfiniment le produit de remonter, sans que rien ne soit commandé.
        return getCommandeEnvoyeeCount(idProduit) == 0 && getCommandeCount(idProduit, OrderStatut.RECEIVED) == 0;
    }

    @Override
    public Set<Integer> produitsNonSuggerables(Collection<Integer> produitIds) {
        if (produitIds == null || produitIds.isEmpty()) {
            return Set.of();
        }
        return orderLineRepository.findProduitIdsWithCommandes(
                produitIds, List.of(OrderStatut.REQUESTED, OrderStatut.RECEIVED), getDateRetentionCommande());
    }

    private EtatProduit buildEtatProduit(Integer idProduit, int currentStock) {
        int suggestionCount = suggestionLineRepository.countByFournisseurProduitProduitId(idProduit);
        int commandeCount = getCommandeEnvoyeeCount(idProduit);
        boolean entree =
                orderLineRepository
                        .existsByFournisseurProduitProduitIdAndCommandeOrderStatusAndCommandeOrderDateGreaterThan(
                                idProduit, OrderStatut.RECEIVED, getDateRetentionCommande());
        return construireEtat(currentStock, suggestionCount, commandeCount, entree);
    }

    private static EtatProduit construireEtat(
            int currentStock, int suggestionCount, int commandeCount, boolean entree) {
        boolean stockPositif = currentStock > 0;
        boolean stockNegatif = currentStock < 0;
        boolean stockZero = currentStock == 0;
        return new EtatProduit(
                stockPositif,
                stockZero,
                stockNegatif,
                suggestionCount > 0,
                commandeCount > 0,
                entree,
                suggestionCount > 1,
                commandeCount > 1);
    }

    private LocalDate getDateRetentionCommande() {
        return LocalDate.now().minusDays(appConfigurationService.getNombreJourRetentionCommande());
    }

    /** Commandes en attente de livraison et réellement transmises. */
    private int getCommandeEnvoyeeCount(Integer idProduit) {
        return orderLineRepository.countCommandesEnvoyeesEnAttente(idProduit, getDateRetentionCommande());
    }

    private int getCommandeCount(Integer idProduit, OrderStatut orderStatut) {
        LocalDate dateRetentionCommande = getDateRetentionCommande();
        return orderLineRepository
                .countByFournisseurProduitProduitIdAndCommandeOrderStatusAndCommandeOrderDateGreaterThan(
                        idProduit, orderStatut, dateRetentionCommande);
    }
}
