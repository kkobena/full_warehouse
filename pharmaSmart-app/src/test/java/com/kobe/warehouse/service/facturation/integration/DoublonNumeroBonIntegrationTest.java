package com.kobe.warehouse.service.facturation.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.ClientTiersPayant;
import com.kobe.warehouse.domain.ThirdPartySaleLine;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.domain.enumeration.ThirdPartySaleStatut;
import com.kobe.warehouse.repository.ThirdPartySaleLineRepository;
import com.kobe.warehouse.service.sale.impl.ThirdPartySaleLineService;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Le contrôle de doublon d'un numéro de bon tiers payant, sur un vrai PostgreSQL.
 *
 * <p>Deux requêtes : à la création d'une vente (tous les dossiers du compte), et à sa modification (la vente en
 * cours exclue, sans quoi elle se trouverait elle-même en doublon). La seconde avait ses paramètres liés à
 * l'envers — l'identifiant de la vente comparé à celui du compte — et ne détectait donc rien ; des mocks ne
 * pouvaient pas le voir.
 *
 * <p>Fenêtre anti-fraude : six mois, sur la date du dossier comme sur celle de sa vente.
 */
@DisplayName("Doublon de numéro de bon — contrôle sur PostgreSQL")
class DoublonNumeroBonIntegrationTest extends AbstractFacturationIntegrationTest {

    private ThirdPartySaleLineService service;
    private ClientTiersPayant compte;

    @BeforeEach
    void monterLeService() {
        service = new ThirdPartySaleLineService(
                services.assuranceItemIdGeneratorService,
                IntegrationPostgresDatabase.bean(ThirdPartySaleLineRepository.class));
        compte = compte(tiersPayant("CNAM DOUBLON"));
    }

    @Test
    @DisplayName("À la création, un numéro de bon déjà porté par un dossier du compte est un doublon")
    void creation() {
        ThirdPartySaleLine existant = dossier(compte, 10_000);

        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                        existant.getNumBon(), compte.getId(), SalesStatut.CLOSED))
                .isEqualTo(1);
        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                        unique("BON"), compte.getId(), SalesStatut.CLOSED))
                .isZero();
    }

    @Test
    @DisplayName("À la modification, le bon d'une autre vente est un doublon, celui de la vente en cours non")
    void modification() {
        ThirdPartySaleLine existant = dossier(compte, 10_000);
        Long venteDuDossier = existant.getSale().getId().getId();
        Long autreVente = dossier(compte, 5_000).getSale().getId().getId();

        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantIdAndSaleId(
                        existant.getNumBon(), autreVente, compte.getId(), SalesStatut.CLOSED))
                .as("le bon est porté par une autre vente que celle qu'on modifie")
                .isEqualTo(1);
        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantIdAndSaleId(
                        existant.getNumBon(), venteDuDossier, compte.getId(), SalesStatut.CLOSED))
                .as("la vente en cours ne se compte pas elle-même")
                .isZero();
    }

    @Test
    @DisplayName("Un bon présenté il y a quatre mois est encore un doublon")
    void bonDeQuatreMois() {
        ThirdPartySaleLine existant = dossier(compte, 10_000, LocalDate.now().minusMonths(4));

        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                        existant.getNumBon(), compte.getId(), SalesStatut.CLOSED))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("Un bon présenté il y a plus de six mois n'est plus un doublon")
    void bonDeSeptMois() {
        ThirdPartySaleLine existant = dossier(compte, 10_000, LocalDate.now().minusMonths(7));

        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                        existant.getNumBon(), compte.getId(), SalesStatut.CLOSED))
                .isZero();
    }

    @Test
    @DisplayName("Un dossier dont la vente a plus de six mois n'est plus compté")
    void venteTropAncienne() {
        // Dossier saisi aujourd'hui sur une vente reprise de sept mois : hors de la fenêtre des ventes.
        ThirdPartySaleLine ancien = new ThirdPartySaleLine();
        ancien.setId(services.assuranceItemIdGeneratorService.nextId());
        ancien.setSaleDate(LocalDate.now());
        ancien.setSale(venteAssurance(10_000, LocalDate.now().minusMonths(7), compte.getAssuredCustomer()));
        ancien.setClientTiersPayant(compte);
        ancien.setNumBon(unique("BON"));
        ancien.setMontant(10_000);
        ancien.setMontantRegle(0);
        ancien.setTaux((short) compte.getTaux());
        ancien.setTauxVente((short) 100);
        ancien.setStatut(ThirdPartySaleStatut.ACTIF);
        ancien.setRepartitions(List.of(repartition(10_000, 0)));
        ancien.setCreated(LocalDateTime.now());
        ancien.setUpdated(LocalDateTime.now());
        ancien.setEffectiveUpdateDate(LocalDateTime.now());
        em.persist(ancien);
        em.flush();
        viderLeCache();

        assertThat(service.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                        ancien.getNumBon(), compte.getId(), SalesStatut.CLOSED))
                .isZero();
    }
}
