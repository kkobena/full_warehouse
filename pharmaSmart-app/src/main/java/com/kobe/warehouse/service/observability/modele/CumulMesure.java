package com.kobe.warehouse.service.observability.modele;

/**
 * Accumulateur d'un chronomètre Micrometer : plusieurs séries de tags retombent sur la même clé
 * d'affichage, et leurs mesures doivent s'additionner sans reparcourir le registre.
 */
public class CumulMesure {

    private long appels;
    private double totalMs;
    private double maxMs;

    public void ajouter(long appels, double totalMs, double maxMs) {
        this.appels += appels;
        this.totalMs += totalMs;
        this.maxMs = Math.max(this.maxMs, maxMs);
    }

    public long lireAppels() {
        return this.appels;
    }

    public long lireMoyenneMs() {
        return this.appels > 0 ? Math.round(this.totalMs / this.appels) : 0L;
    }

    public long lireMaxMs() {
        return Math.round(this.maxMs);
    }
}
