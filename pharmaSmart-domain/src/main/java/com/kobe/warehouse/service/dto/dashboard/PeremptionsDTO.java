package com.kobe.warehouse.service.dto.dashboard;

/**
 * Péremptions des lots disponibles : nombre de <b>produits</b> par tranche d'échéance, et valeur des lots au prix
 * d'achat HT ({@code lot.prixachat}), comme le bandeau d'alertes. {@code valeurTotale} couvre les six mois ;
 * {@code perimes} et {@code valeurPerimes} les lots déjà périmés encore en stock.
 */
public record PeremptionsDTO(
        Integer unMois,
        Integer unATroisMois,
        Integer troisASixMois,
        Long valeurTotale,
        Long valeurUnMois,
        Long valeurUnATroisMois,
        Long valeurTroisASixMois,
        Integer perimes,
        Long valeurPerimes) {}
