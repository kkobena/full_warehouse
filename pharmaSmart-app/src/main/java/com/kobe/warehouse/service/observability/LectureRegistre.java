package com.kobe.warehouse.service.observability;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.search.Search;
import java.util.concurrent.TimeUnit;

/**
 * Lecture des mesures du registre Micrometer, partagée par le relevé horaire et l'écran.
 *
 * <p>Une mesure absente rend {@code NaN}, et non zéro : les compteurs de Hikari ne paraissent
 * qu'une fois le pool sollicité, et l'appelant doit pouvoir dire « pas mesuré ».
 */
public class LectureRegistre {

    private final MeterRegistry registre;

    public LectureRegistre(MeterRegistry registre) {
        this.registre = registre;
    }

    public Iterable<Timer> chronometres(String nom) {
        return this.registre.find(nom).timers();
    }

    public double additionnerJauges(String nom) {
        return additionner(this.registre.find(nom));
    }

    public double additionnerJauges(String nom, String etiquette, String valeur) {
        return additionner(this.registre.find(nom).tag(etiquette, valeur));
    }

    /**
     * G1 ne déclare un plafond que sur l'ancienne génération : l'Eden et les survivants rendent -1.
     * Les additionner tels quels donnerait un plafond faux.
     */
    public double additionnerPlafonds(String nom, String etiquette, String valeur) {
        double somme = Double.NaN;
        for (Gauge jauge : this.registre.find(nom).tag(etiquette, valeur).gauges()) {
            if (jauge.value() >= 0) {
                somme = Double.isNaN(somme) ? jauge.value() : somme + jauge.value();
            }
        }
        return somme;
    }

    public double additionnerChronometres(String nom) {
        double somme = 0;
        for (Timer timer : chronometres(nom)) {
            somme += timer.totalTime(TimeUnit.MILLISECONDS);
        }
        return somme;
    }

    private double additionner(Search recherche) {
        double somme = Double.NaN;
        for (Gauge jauge : recherche.gauges()) {
            somme = Double.isNaN(somme) ? jauge.value() : somme + jauge.value();
        }
        return somme;
    }
}
