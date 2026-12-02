package com.kobe.warehouse.service.dashboard.widget;

import com.kobe.warehouse.service.dto.VenteRecordParamDTO;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;

/** Période d'un widget et paramètres numériques bornés. */
public final class WidgetPeriods {

    /** Paramètre {@code comparaison} : la règle de {@link Period#reference(LocalDateTime)}. */
    public static final String COMPARAISON_AUTO = "AUTO";
    /** Paramètre {@code comparaison} : la même durée, juste avant. */
    public static final String COMPARAISON_PRECEDENTE = "PRECEDENTE";
    /** Paramètre {@code comparaison} : les mêmes dates, un an plus tôt. */
    public static final String COMPARAISON_N1 = "N1";

    /** Choix de comparaison de la barre de contexte ; la règle automatique s'il est absent ou inconnu. */
    public static String comparaison(Map<String, String> params) {
        String valeur = params == null ? null : params.get("comparaison");
        return COMPARAISON_PRECEDENTE.equals(valeur) || COMPARAISON_N1.equals(valeur) ? valeur : COMPARAISON_AUTO;
    }

    private WidgetPeriods() {}

    /** Bornes de la période ; sans dates, la journée en cours. */
    public record Period(LocalDate start, LocalDate end) {
        public long days() {
            return ChronoUnit.DAYS.between(start, end) + 1;
        }

        /** Fenêtre de même durée, juste avant. */
        public Period previous() {
            LocalDate previousEnd = start.minusDays(1);
            return new Period(previousEnd.minusDays(days() - 1), previousEnd);
        }

        /**
         * Période à laquelle comparer celle-ci pour calculer une évolution.
         *
         * <ul>
         *   <li>un jour : le même jour de la semaine précédente — l'activité d'une officine suit la
         *       semaine, et la veille d'un mardi est un lundi fermé ;
         *   <li>un mois commencé le 1er : le mois précédent, du 1er au même quantième (ou entier si
         *       celui-ci l'est) ;
         *   <li>une année commencée le 1er janvier : les mêmes dates de l'année précédente ;
         *   <li>une semaine commencée le lundi : les mêmes jours de la semaine précédente ;
         *   <li>un trimestre commencé le 1er (janvier, avril, juillet, octobre) : le trimestre précédent, à la même
         *       portion (jusqu'à la fin du mois si celui-ci est complet) ;
         *   <li>sinon : la même durée, juste avant.
         * </ul>
         *
         * Quand la période se termine aujourd'hui, la journée en cours n'est pas finie : la
         * référence s'arrête à la même heure de son dernier jour.
         */
        public Reference reference(LocalDateTime maintenant) {
            return reference(maintenant, COMPARAISON_AUTO);
        }

        /**
         * Référence selon le choix de la barre de contexte ({@code comparaison}) : {@value #COMPARAISON_PRECEDENTE} =
         * la même durée juste avant, {@value #COMPARAISON_N1} = les mêmes dates un an plus tôt ; sinon la règle
         * ci-dessus.
         */
        public Reference reference(LocalDateTime maintenant, String comparaison) {
            Period periode;
            if (COMPARAISON_PRECEDENTE.equals(comparaison)) {
                periode = previous();
            } else if (COMPARAISON_N1.equals(comparaison)) {
                periode = new Period(start.minusYears(1), end.minusYears(1));
            } else if (days() == 1) {
                periode = new Period(start.minusWeeks(1), end.minusWeeks(1));
            } else if (start.getDayOfMonth() == 1 && YearMonth.from(start).equals(YearMonth.from(end))) {
                YearMonth precedent = YearMonth.from(start).minusMonths(1);
                boolean moisComplet = end.equals(YearMonth.from(end).atEndOfMonth());
                LocalDate fin = moisComplet
                        ? precedent.atEndOfMonth()
                        : precedent.atDay(Math.min(end.getDayOfMonth(), precedent.lengthOfMonth()));
                periode = new Period(precedent.atDay(1), fin);
            } else if (start.getDayOfYear() == 1 && start.getYear() == end.getYear()) {
                periode = new Period(start.minusYears(1), end.minusYears(1));
            } else if (start.getDayOfMonth() == 1
                    && (start.getMonthValue() - 1) % 3 == 0
                    && !end.isAfter(start.plusMonths(3).minusDays(1))) {
                YearMonth moisDeFin = YearMonth.from(end);
                LocalDate fin = end.equals(moisDeFin.atEndOfMonth())
                        ? moisDeFin.minusMonths(3).atEndOfMonth()
                        : end.minusMonths(3);
                periode = new Period(start.minusMonths(3), fin);
            } else if (start.getDayOfWeek() == DayOfWeek.MONDAY && !end.isAfter(start.plusDays(6))) {
                periode = new Period(start.minusWeeks(1), end.minusWeeks(1));
            } else {
                periode = previous();
            }
            LocalTime heureMax = end.equals(maintenant.toLocalDate())
                    ? maintenant.toLocalTime().withSecond(0).withNano(0)
                    : null;
            return new Reference(periode, heureMax, periode.end().getYear() != end.getYear());
        }

        /**
         * Paramètre des services de statistiques de ventes. La période {@code daily} (valeur par
         * défaut) est celle qui respecte les dates reçues ; les autres les recalculent.
         */
        public VenteRecordParamDTO toVenteParam() {
            return new VenteRecordParamDTO().setFromDate(start).setToDate(end);
        }

        /** Granularité d'une courbe lisible : jour sur un mois, semaine sur un semestre, mois au-delà. */
        public String evolutionGranularity() {
            long days = days();
            return days <= 31 ? "daily" : days <= 183 ? "weekly" : "monthly";
        }
    }

    /** Période de comparaison, et heure limite de son dernier jour (nulle : journée entière). */
    public record Reference(Period period, LocalTime heureMax, boolean avecAnnee) {
        private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("EEE d MMM", Locale.FRANCE);
        private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM", Locale.FRANCE);

        public VenteRecordParamDTO toVenteParam() {
            return period.toVenteParam().setHeureMax(heureMax);
        }

        /** Les dates seules, sans l'heure limite : « mar. 24 nov. », « 1 oct. – 30 oct. 2025 ». */
        public String dates() {
            String dates = period.days() == 1
                    ? period.start().format(JOUR)
                    : period.start().format(DATE) + " – " + period.end().format(DATE);
            return avecAnnee ? dates + " " + period.end().getYear() : dates;
        }

        /** Ce que désigne la référence, en clair : « mar. 24 nov. à 10 h 05 », « 1 oct. – 30 oct. ». */
        public String designation() {
            String dates = dates();
            return heureMax == null
                    ? dates
                    : "%s à %d h %02d".formatted(dates, heureMax.getHour(), heureMax.getMinute());
        }

        /** Libellé de l'évolution ; si la référence n'a aucune vente (officine fermée), il le dit. */
        public String libelle(boolean sansVente) {
            if (!sansVente) {
                return "vs " + designation();
            }
            return (period.days() == 1 ? "aucune vente le " : "aucune vente du ") + designation();
        }
    }

    public static Period of(WidgetContext context) {
        LocalDate today = LocalDate.now();
        LocalDate start = context.startDate() != null ? context.startDate() : today;
        LocalDate end = context.endDate() != null ? context.endDate() : start;
        return end.isBefore(start) ? new Period(end, start) : new Period(start, end);
    }

    /** Paramètre entier du widget, ramené dans [min, max] ; la valeur par défaut si absent ou invalide. */
    public static int intParam(Map<String, String> params, String name, int defaultValue, int min, int max) {
        String raw = params == null ? null : params.get(name);
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        try {
            return Math.clamp(Integer.parseInt(raw.trim()), min, max);
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }
}
