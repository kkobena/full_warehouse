package com.kobe.warehouse.service.stat.impl;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.withSettings;

import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.service.dto.ProduitRecordParamDTO;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Answers;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/** Le filtre produit des statistiques réappliquait le filtre de période au lieu de filtrer sur le produit. */
class ProductStatServiceImplFiltreProduitTest {

    private SalesLineRepository repository;
    private ProductStatServiceImpl service;

    @BeforeEach
    void setUp() {
        // Les filtres (méthodes par défaut) sont les vrais ; seule la requête est simulée
        repository = mock(SalesLineRepository.class, withSettings().defaultAnswer(Answers.CALLS_REAL_METHODS));
        doReturn(Page.empty()).when(repository).fetchProductStat(any(), any(), any(), any());
        service = new ProductStatServiceImpl(null, null, repository, null, null, null, null, null);
    }

    @Test
    @DisplayName("un produit demandé filtre les lignes de vente sur ce produit")
    void filtreSurLeProduit() {
        service.fetchProductStat(parametres().setProduitId(42L), Pageable.unpaged());

        verify(repository).filterByProduitId(42);
    }

    @Test
    @DisplayName("sans produit, aucun filtre produit")
    void sansProduit() {
        service.fetchProductStat(parametres(), Pageable.unpaged());

        verify(repository, never()).filterByProduitId(anyInt());
    }

    private static ProduitRecordParamDTO parametres() {
        ProduitRecordParamDTO param = new ProduitRecordParamDTO();
        param.setFromDate(LocalDate.of(2026, 11, 1)).setToDate(LocalDate.of(2026, 11, 30));
        return param;
    }
}
