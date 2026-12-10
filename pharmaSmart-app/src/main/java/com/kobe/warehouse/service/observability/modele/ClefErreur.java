package com.kobe.warehouse.service.observability.modele;

/** Clé de regroupement des échecs : l'endpoint, son code HTTP et l'exception rencontrée. */
public record ClefErreur(String uri, String methode, String statut, String exception) {}
