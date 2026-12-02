package com.kobe.warehouse.service.stat;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.service.dto.VenteRecordParamDTO;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import org.apache.commons.lang3.tuple.Pair;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class PeriodeCalendaireTest {

    private static PeriodeCalendaire periode(String debut, String fin) {
        return new PeriodeCalendaire(LocalDate.parse(debut), LocalDate.parse(fin));
    }

    @Test
    @DisplayName("la période précédente a la même durée et ne chevauche pas")
    void precedente() {
        PeriodeCalendaire septJours = periode("2026-11-29", "2026-12-05");
        assertThat(septJours.jours()).isEqualTo(7);
        assertThat(septJours.precedente()).isEqualTo(periode("2026-11-22", "2026-11-28"));
    }

    @Nested
    @DisplayName("Référence")
    class Reference {

        @Test
        @DisplayName("un jour se compare au même jour de la semaine précédente")
        void unJour() {
            assertThat(periode("2026-12-01", "2026-12-01").reference(PeriodeCalendaire.COMPARAISON_AUTO))
                    .isEqualTo(periode("2026-11-24", "2026-11-24"));
        }

        @Test
        @DisplayName("le mois à date se compare au mois précédent, borné à sa longueur")
        void moisADate() {
            assertThat(periode("2026-03-01", "2026-03-30").reference(PeriodeCalendaire.COMPARAISON_AUTO))
                    .isEqualTo(periode("2026-02-01", "2026-02-28"));
            assertThat(periode("2026-12-01", "2026-12-05").reference(PeriodeCalendaire.COMPARAISON_AUTO))
                    .isEqualTo(periode("2026-11-01", "2026-11-05"));
        }

        @Test
        @DisplayName("période précédente et N-1 sur demande")
        void surDemande() {
            PeriodeCalendaire mois = periode("2026-12-01", "2026-12-05");
            assertThat(mois.reference(PeriodeCalendaire.COMPARAISON_PRECEDENTE))
                    .isEqualTo(periode("2026-11-26", "2026-11-30"));
            assertThat(mois.reference(PeriodeCalendaire.COMPARAISON_N1)).isEqualTo(periode("2025-12-01", "2025-12-05"));
        }

        @Test
        @DisplayName("une période qui finit aujourd'hui s'arrête à l'heure courante ; libellé daté")
        void heureEtLibelle() {
            PeriodeCalendaire jour = periode("2026-12-05", "2026-12-05");
            assertThat(jour.heureLimite(LocalDateTime.of(2026, 12, 5, 10, 5, 42)))
                    .isEqualTo(LocalTime.of(10, 5));
            assertThat(jour.heureLimite(LocalDateTime.of(2026, 12, 6, 10, 5))).isNull();
            assertThat(periode("2026-11-24", "2026-11-24").libelle(false)).isEqualTo("mar. 24 nov.");
            assertThat(periode("2025-10-01", "2025-10-30").libelle(true)).isEqualTo("1 oct. – 30 oct. 2025");
        }
    }

    @Nested
    @DisplayName("CommonStatService.buildPeriode")
    class BuildPeriode {

        private final CommonStatService service = new CommonStatService() {};

        @Test
        @DisplayName("daily respecte les dates reçues")
        void daily() {
            VenteRecordParamDTO param = new VenteRecordParamDTO()
                    .setFromDate(LocalDate.of(2026, 11, 1))
                    .setToDate(LocalDate.of(2026, 11, 30));
            assertThat(service.buildPeriode(param))
                    .isEqualTo(Pair.of(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)));
        }

        @Test
        @DisplayName("sans date : la journée en cours")
        void sansDate() {
            LocalDate aujourdhui = LocalDate.now();
            assertThat(service.buildPeriode(new VenteRecordParamDTO())).isEqualTo(Pair.of(aujourdhui, aujourdhui));
        }
    }
}
