package com.kobe.warehouse.service.observability.modele;

/** Clé de regroupement des durées : un endpoint et son verbe. */
public record ClefEndpoint(String uri, String methode) {}
