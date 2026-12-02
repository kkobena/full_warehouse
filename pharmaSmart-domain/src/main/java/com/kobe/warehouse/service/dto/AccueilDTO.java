package com.kobe.warehouse.service.dto;

/**
 * Un accueil que l'utilisateur peut choisir : un tableau de bord système proposé à l'un de ses rôles, ou l'un de ses
 * tableaux de bord personnels.
 *
 * @param layoutId     layout à passer à {@code PUT /api/dashboard-layouts/accueils/{id}}
 * @param libelle      nom affiché dans le sélecteur
 * @param description  précision affichée sous le nom
 * @param componentKey PHARMACIEN (accueil classique), CUSTOM (tuiles)…
 * @param personnel    tableau de bord de l'utilisateur (une copie de modèle, ou le sien)
 * @param actif        celui qui s'affiche aujourd'hui à l'accueil
 */
public record AccueilDTO(
        Integer layoutId, String libelle, String description, String componentKey, boolean personnel, boolean actif) {}
