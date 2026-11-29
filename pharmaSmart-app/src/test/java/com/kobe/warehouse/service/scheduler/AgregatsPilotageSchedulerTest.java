package com.kobe.warehouse.service.scheduler;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.service.pilotage.AgregatsPilotageService;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("AgregatsPilotageScheduler — agrégats toutes les 15 min, stock toutes les heures")
class AgregatsPilotageSchedulerTest {

    @Mock
    private AgregatsPilotageService agregatsPilotageService;

    @InjectMocks
    private AgregatsPilotageScheduler scheduler;

    @Test
    @DisplayName("Le passage des 15 minutes recalcule les jours modifiés sans photographier le stock")
    void actualiserNePhotographiePas() {
        scheduler.actualiser();

        verify(agregatsPilotageService).actualiserJoursModifiesDepuis(any(LocalDateTime.class));
        verify(agregatsPilotageService, never()).photographierStock(any());
    }

    @Test
    @DisplayName("Le passage horaire photographie le stock du jour, sans recalculer les agrégats")
    void photographierNeRecalculePas() {
        scheduler.photographierLeStock();

        verify(agregatsPilotageService).photographierStock(LocalDate.now());
        verify(agregatsPilotageService, never()).actualiserJoursModifiesDepuis(any());
    }

    @Test
    @DisplayName("Au démarrage, un rattrapage en échec n'empêche pas la photographie")
    void demarrageFaitLesDeux() {
        when(agregatsPilotageService.actualiserJoursModifiesDepuis(any()))
                .thenThrow(new IllegalStateException("base indisponible"));

        scheduler.rattraperAuDemarrage();

        verify(agregatsPilotageService).photographierStock(LocalDate.now());
    }

    @Test
    @DisplayName("Une photographie en échec est journalisée, pas propagée")
    void photographieEnEchecNeRemontePas() {
        doThrow(new IllegalStateException("verrou"))
                .when(agregatsPilotageService)
                .photographierStock(any());

        scheduler.photographierLeStock();

        verify(agregatsPilotageService).photographierStock(LocalDate.now());
    }
}
