package com.kobe.warehouse.service.scheduler;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.kobe.warehouse.domain.CashSale;
import com.kobe.warehouse.domain.SalePayment;
import com.kobe.warehouse.domain.Sales;
import com.kobe.warehouse.domain.SalesLine;
import com.kobe.warehouse.domain.ThirdPartySales;
import com.kobe.warehouse.repository.SalePaymentRepository;
import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.repository.SalesRepository;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

@ExtendWith(MockitoExtension.class)
class PurgeVentesEnAttenteJobTest {

    /** Le pipeline passe à 00:30. */
    private static final LocalDateTime MAINTENANT = LocalDateTime.of(2026, 12, 5, 0, 30);

    private static final LocalDate HIER = LocalDate.of(2026, 12, 4);

    @Mock
    private SalesRepository salesRepository;

    @Mock
    private SalesLineRepository salesLineRepository;

    @Mock
    private SalePaymentRepository salePaymentRepository;

    @Mock
    private PlatformTransactionManager transactionManager;

    private PurgeVentesEnAttenteJob job;

    @BeforeEach
    void setUp() {
        // Une transaction par vente : le premier test n'en ouvre aucune.
        lenient().when(transactionManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        job = new PurgeVentesEnAttenteJob(
                salesRepository, salesLineRepository, salePaymentRepository, transactionManager, Duration.ofHours(4));
    }

    private static <T extends Sales> T vente(T vente, long id, LocalDate date) {
        vente.setId(id);
        vente.setSaleDate(date);
        return vente;
    }

    private void retrouvable(Sales vente) {
        when(salesRepository.findOneWithEagerSalesLines(vente.getId().getId(), vente.getSaleDate()))
                .thenReturn(Optional.of(vente));
    }

    @Test
    void retientLesVentesDUnJourPasseInactivesDepuisQuatreHeures_EtLesDevisDePlusDeTroisMois() {
        when(salesRepository.findVentesEnAttenteAPurger(any(), any(), any())).thenReturn(List.of());
        when(salesRepository.findDevisAPurger(any())).thenReturn(List.of());

        job.purgerVentesEnAttente(MAINTENANT);

        // À 00:30, une vente commencée à 23 h et touchée après 20:30 n'est pas retenue.
        verify(salesRepository)
                .findVentesEnAttenteAPurger(
                        eq(PurgeVentesEnAttenteJob.STATUTS_EN_ATTENTE),
                        eq(LocalDate.of(2026, 12, 5)),
                        eq(LocalDateTime.of(2026, 12, 4, 20, 30)));
        verify(salesRepository).findDevisAPurger(LocalDate.of(2026, 9, 5));
    }

    @Test
    void supprimePaiementsLignesPuisVente_CommeLEcran() {
        CashSale enAttente = vente(new CashSale(), 1, HIER);
        enAttente.setSalesLines(Set.of(new SalesLine()));
        ThirdPartySales devis = vente(new ThirdPartySales(), 2, LocalDate.of(2026, 8, 1));
        when(salesRepository.findVentesEnAttenteAPurger(any(), any(), any())).thenReturn(List.of(enAttente));
        when(salesRepository.findDevisAPurger(any())).thenReturn(List.of(devis));
        retrouvable(enAttente);
        retrouvable(devis);
        List<SalePayment> paiements = List.of(new SalePayment());
        when(salePaymentRepository.findAllBySaleIdAndSaleSaleDate(1L, HIER)).thenReturn(paiements);

        PurgeVentesEnAttenteJob.BilanPurge bilan = job.purgerVentesEnAttente(MAINTENANT);

        verify(salePaymentRepository).deleteAll(paiements);
        verify(salesLineRepository).deleteAll(enAttente.getSalesLines());
        verify(salesRepository).delete(enAttente);
        verify(salesRepository).delete(devis);
        assertThat(bilan).isEqualTo(new PurgeVentesEnAttenteJob.BilanPurge(1, 1, 0));
    }

    @Test
    void unEchecNArretePasLaPurgeDesAutres() {
        CashSale refusee = vente(new CashSale(), 1, HIER);
        CashSale supprimee = vente(new CashSale(), 2, HIER);
        when(salesRepository.findVentesEnAttenteAPurger(any(), any(), any())).thenReturn(List.of(refusee, supprimee));
        when(salesRepository.findDevisAPurger(any())).thenReturn(List.of());
        retrouvable(refusee);
        retrouvable(supprimee);
        doThrow(new IllegalStateException("contrainte")).when(salesRepository).delete(refusee);

        PurgeVentesEnAttenteJob.BilanPurge bilan = job.purgerVentesEnAttente(MAINTENANT);

        verify(salesRepository).delete(supprimee);
        verify(transactionManager).rollback(any());
        assertThat(bilan).isEqualTo(new PurgeVentesEnAttenteJob.BilanPurge(1, 0, 1));
    }
}
