package com.kobe.warehouse.service.stat;

import com.kobe.warehouse.service.dto.VenteRecordParamDTO;
import java.time.LocalDate;
import java.util.Objects;
import org.apache.commons.lang3.tuple.Pair;

public interface CommonStatService {
    /**
     * Bornes des statistiques : les dates reçues ({@code fromDate} / {@code toDate}), seule source de vérité ;
     * absentes, la journée en cours. Les périodes nommées (« semaine », « mois »…) se calculent chez l'appelant, par la
     * règle commune ({@link PeriodeCalendaire} côté serveur, {@code period.ts} côté écran). L'ancien paramètre
     * {@code dashboardPeriode}, qui recalculait ici une fenêtre glissante, a été retiré ; un client qui l'enverrait
     * encore le voit ignoré.
     */
    default Pair<LocalDate, LocalDate> buildPeriode(VenteRecordParamDTO venteRecordParam) {
        LocalDate aujourdhui = LocalDate.now();
        return Pair.of(
                Objects.requireNonNullElse(venteRecordParam.getFromDate(), aujourdhui),
                Objects.requireNonNullElse(venteRecordParam.getToDate(), aujourdhui));
    }
}
