package com.kobe.warehouse.service.stat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * La règle de période de l'application, en un seul endroit : bornes d'une période calendaire « à date », période à
 * laquelle la comparer, heure limite de la journée en cours et libellé daté. Les widgets ({@code WidgetPeriods}), les
 * statistiques ({@link CommonStatService#buildPeriode}) et, côté écran, {@code features/dashboard/models/period.ts}
 * appliquent les mêmes règles.
 *
 * @param debut premier jour, inclus
 * @param fin dernier jour, inclus
 */
public record PeriodeCalendaire(LocalDate debut, LocalDate fin) {

    /** Comparaison automatique : la référence qui a du sens pour la période (voir {@link #reference(String)}). */
    public static final String COMPARAISON_AUTO = "AUTO";
    /** Comparaison à la même durée, juste avant. */
    public static final String COMPARAISON_PRECEDENTE = "PRECEDENTE";
    /** Comparaison aux mêmes dates, un an plus tôt. */
    public static final String COMPARAISON_N1 = "N1";

    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("EEE d MMM", Locale.FRANCE);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM", Locale.FRANCE);

    public PeriodeCalendaire {
        if (fin.isBefore(debut)) {
            LocalDate tmp = debut;
            debut = fin;
            fin = tmp;
        }
    }

    public long jours() {
        return ChronoUnit.DAYS.between(debut, fin) + 1;
    }

    /** Même durée, juste avant : ne chevauche jamais la période. */
    public PeriodeCalendaire precedente() {
        LocalDate finPrecedente = debut.minusDays(1);
        return new PeriodeCalendaire(finPrecedente.minusDays(jours() - 1), finPrecedente);
    }

    /**
     * Période à laquelle comparer celle-ci. {@link #COMPARAISON_PRECEDENTE} : la même durée juste avant ;
     * {@link #COMPARAISON_N1} : les mêmes dates un an plus tôt ; sinon (automatique) :
     *
     * <ul>
     *   <li>un jour : le même jour de la semaine précédente — l'activité d'une officine suit la semaine, et la veille
     *       d'un mardi est un lundi fermé ;
     *   <li>un mois commencé le 1er : le mois précédent, du 1er au même quantième (ou entier si celui-ci l'est) ;
     *   <li>une année commencée le 1er janvier : les mêmes dates de l'année précédente ;
     *   <li>un trimestre commencé le 1er (janvier, avril, juillet, octobre) : le trimestre précédent, à la même portion
     *       (jusqu'à la fin du mois si celui-ci est complet) ;
     *   <li>une semaine commencée le lundi : les mêmes jours de la semaine précédente ;
     *   <li>sinon : la même durée, juste avant.
     * </ul>
     */
    public PeriodeCalendaire reference(String comparaison) {
        if (COMPARAISON_PRECEDENTE.equals(comparaison)) {
            return precedente();
        }
        if (COMPARAISON_N1.equals(comparaison)) {
            return new PeriodeCalendaire(debut.minusYears(1), fin.minusYears(1));
        }
        if (jours() == 1) {
            return new PeriodeCalendaire(debut.minusWeeks(1), fin.minusWeeks(1));
        }
        if (debut.getDayOfMonth() == 1 && YearMonth.from(debut).equals(YearMonth.from(fin))) {
            YearMonth precedent = YearMonth.from(debut).minusMonths(1);
            boolean moisComplet = fin.equals(YearMonth.from(fin).atEndOfMonth());
            LocalDate finReference = moisComplet
                    ? precedent.atEndOfMonth()
                    : precedent.atDay(Math.min(fin.getDayOfMonth(), precedent.lengthOfMonth()));
            return new PeriodeCalendaire(precedent.atDay(1), finReference);
        }
        if (debut.getDayOfYear() == 1 && debut.getYear() == fin.getYear()) {
            return new PeriodeCalendaire(debut.minusYears(1), fin.minusYears(1));
        }
        if (debut.getDayOfMonth() == 1
                && (debut.getMonthValue() - 1) % 3 == 0
                && !fin.isAfter(debut.plusMonths(3).minusDays(1))) {
            YearMonth moisDeFin = YearMonth.from(fin);
            LocalDate finReference = fin.equals(moisDeFin.atEndOfMonth())
                    ? moisDeFin.minusMonths(3).atEndOfMonth()
                    : fin.minusMonths(3);
            return new PeriodeCalendaire(debut.minusMonths(3), finReference);
        }
        if (debut.getDayOfWeek() == DayOfWeek.MONDAY && !fin.isAfter(debut.plusDays(6))) {
            return new PeriodeCalendaire(debut.minusWeeks(1), fin.minusWeeks(1));
        }
        return precedente();
    }

    /**
     * Heure à laquelle arrêter la référence d'une période qui se termine aujourd'hui (la journée n'est pas finie) ;
     * nulle sinon : journées entières.
     */
    public LocalTime heureLimite(LocalDateTime maintenant) {
        return fin.equals(maintenant.toLocalDate())
                ? maintenant.toLocalTime().withSecond(0).withNano(0)
                : null;
    }

    /** « mar. 24 nov. », « 1 oct. – 30 oct. », suivi de l'année si {@code avecAnnee}. */
    public String libelle(boolean avecAnnee) {
        String dates = jours() == 1 ? debut.format(JOUR) : debut.format(DATE) + " – " + fin.format(DATE);
        return avecAnnee ? dates + " " + fin.getYear() : dates;
    }
}
