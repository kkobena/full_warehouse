package com.kobe.warehouse.service.dto;

/**
 * DTO for dashboard alert counts
 * Contains counts of various alerts that the pharmacy manager needs to monitor
 */
public record DashboardAlertCountDTO(
        Long peremptionCount, // Produits en alerte de péremption : périmés et proches (< 3 mois)
        Long ruptureCount, // Produits en rupture de stock (StockAlertType.RUPTURE)
        Long entreeCount, // Nouvelles entrées en stock (dernières 24h)
        Long ajustementCount, // Ajustements récents (dernières 24h)
        Long prixModifCount, // Modifications de prix récentes (dernières 24h)
        Long urgentCount, // Produits SEMOIS urgents (rupture + sous seuil — à commander)
        Long facturationOverdueCount, // Factures tiers-payant dont l'échéance de règlement est dépassée
        Long comptesFournisseursOverdueCount, // Commandes fournisseurs dont l'échéance de paiement est dépassée
        Long perimeCount, // Parmi peremptionCount : produits dont un lot en stock est déjà périmé
        Long valeurPerimes, // Lots périmés encore en stock, au prix d'achat du lot
        Long perimesClasseA, // Produits périmés de classe A ou A+ (classe_criticite)
        Long valeurPeremptionsProches, // Lots qui périment dans moins de 3 mois, au prix d'achat du lot
        Long peremptionsProchesClasseA // Produits proches de la péremption de classe A ou A+
        ) {
    public DashboardAlertCountDTO() {
        this(0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L);
    }
}
