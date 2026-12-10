package com.kobe.warehouse.service.observability.modele;

/** Clé de regroupement des traitements Spring Batch : le travail et, s'il y a lieu, son étape. */
public record ClefTraitement(String nom, String etape) {}
