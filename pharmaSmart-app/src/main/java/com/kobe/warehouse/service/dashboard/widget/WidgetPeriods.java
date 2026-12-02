package com.kobe.warehouse.service.dashboard.widget;

import com.kobe.warehouse.service.dto.VenteRecordParamDTO;
import com.kobe.warehouse.service.stat.PeriodeCalendaire;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;

/** Période d'un widget et paramètres numériques bornés. */
public final class WidgetPeriods {

    /** Paramètre {@code comparaison} : la règle de {@link Period#reference(LocalDateTime)}. */
    public static final String COMPARAISON_AUTO = PeriodeCalendaire.COMPARAISON_AUTO;
    /** Paramètre {@code comparaison} : la même durée, juste avant. */
    public static final String COMPARAISON_PRECEDENTE = PeriodeCalendaire.COMPARAISON_PRECEDENTE;
    /** Paramètre {@code comparaison} : les mêmes dates, un an plus tôt. */
    public static final String COMPARAISON_N1 = PeriodeCalendaire.COMPARAISON_N1;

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
            return of(calendaire().precedente());
        }

        /** Période de comparaison, selon la règle automatique de {@link PeriodeCalendaire#reference(String)}. */
        public Reference reference(LocalDateTime maintenant) {
            return reference(maintenant, COMPARAISON_AUTO);
        }

        /**
         * Référence selon le choix de la barre de contexte ({@code comparaison}) : la règle de
         * {@link PeriodeCalendaire#reference(String)}. Quand la période se termine aujourd'hui, la journée en cours
         * n'est pas finie : la référence s'arrête à la même heure de son dernier jour.
         */
        public Reference reference(LocalDateTime maintenant, String comparaison) {
            PeriodeCalendaire periode = calendaire();
            PeriodeCalendaire reference = periode.reference(comparaison);
            return new Reference(
                    of(reference),
                    periode.heureLimite(maintenant),
                    reference.fin().getYear() != end.getYear());
        }

        public PeriodeCalendaire calendaire() {
            return new PeriodeCalendaire(start, end);
        }

        private static Period of(PeriodeCalendaire periode) {
            return new Period(periode.debut(), periode.fin());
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
        public VenteRecordParamDTO toVenteParam() {
            return period.toVenteParam().setHeureMax(heureMax);
        }

        /** Les dates seules, sans l'heure limite : « mar. 24 nov. », « 1 oct. – 30 oct. 2025 ». */
        public String dates() {
            return period.calendaire().libelle(avecAnnee);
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
