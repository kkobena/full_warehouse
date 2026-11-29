package com.kobe.warehouse.service.dashboard.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kobe.warehouse.domain.Commande;
import com.kobe.warehouse.domain.Fournisseur;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.repository.CommandeRepository;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Les achats du tableau pharmacien comptent à la date de réception du bon, et non à sa date de commande, qui est la
 * date de création du bon : un bon préparé un mois et reçu le suivant est un achat du mois de réception. Un bon sans
 * date de réception n'est pas un achat reçu.
 */
@DisplayName("Tableau pharmacien — achats à la date de réception")
class TableauPharmacienAchatsIntegrationTest extends AbstractDashboardIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private CommandeRepository commandes;
    private LocalDate reception;
    private LocalDate creation;

    @BeforeEach
    void preparer() {
        commandes = IntegrationPostgresDatabase.bean(CommandeRepository.class);
        reception = aujourdHui();
        // la veille du premier jour du mois de réception : le bon est créé le mois précédent
        creation = reception.withDayOfMonth(1).minusDays(1);
    }

    private Commande bon(Fournisseur fournisseur, LocalDate dateDeCommande, LocalDate dateDeReception) {
        Commande commande = commande(fournisseur, OrderStatut.CLOSED, 0);
        em.createNativeQuery("update commande set order_date = :commande, receipt_date = :reception"
                        + " where id = :id and order_date = :ancienne")
                .setParameter("commande", dateDeCommande)
                .setParameter("reception", dateDeReception)
                .setParameter("id", commande.getId().getId())
                .setParameter("ancienne", commande.getOrderDate())
                .executeUpdate();
        em.clear();
        return commande;
    }

    /** Les dates des lignes du tableau qui concernent ce fournisseur. */
    private List<String> datesDuFournisseur(String json, Fournisseur fournisseur) throws Exception {
        List<String> dates = new ArrayList<>();
        if (json == null) {
            return dates;
        }
        for (JsonNode ligne : JSON.readTree(json)) {
            if (ligne.path("groupeGrossisteId").asInt() == fournisseur.getId()) {
                dates.add(ligne.path("mvtDate").asText());
            }
        }
        return dates;
    }

    @Test
    @DisplayName("Par jour : un bon créé le mois précédent compte au jour de sa réception")
    void parJourALaDateDeReception() throws Exception {
        Fournisseur fournisseur = fournisseur(unique("GROSSISTE"));
        bon(fournisseur, creation, reception);

        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReport(reception, reception, "CLOSED"), fournisseur))
                .containsExactly(reception.toString());
        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReport(creation, creation, "CLOSED"), fournisseur))
                .isEmpty();
    }

    @Test
    @DisplayName("Par mois : un bon créé le mois précédent compte au mois de sa réception")
    void parMoisAuMoisDeReception() throws Exception {
        Fournisseur fournisseur = fournisseur(unique("GROSSISTE"));
        bon(fournisseur, creation, reception);

        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReportMensuel(creation.withDayOfMonth(1), reception, "CLOSED"),
                        fournisseur))
                .containsExactly(reception.withDayOfMonth(1).toString());
    }

    @Test
    @DisplayName("Un bon clôturé sans date de réception n'y figure pas")
    void sansDateDeReception() throws Exception {
        Fournisseur fournisseur = fournisseur(unique("GROSSISTE"));
        bon(fournisseur, reception, null);

        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReport(reception, reception, "CLOSED"), fournisseur))
                .isEmpty();
        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReportMensuel(reception, reception, "CLOSED"), fournisseur))
                .isEmpty();
    }

    @Test
    @DisplayName("Un bon reçu plus de douze mois après sa création sort du tableau : la date de commande est bornée")
    void receptionAuDelaDuDelai() throws Exception {
        Fournisseur fournisseur = fournisseur(unique("GROSSISTE"));
        bon(
                fournisseur,
                reception
                        .minusMonths(CommandeRepository.MOIS_ENTRE_CREATION_ET_RECEPTION)
                        .minusDays(1),
                reception);

        assertThat(datesDuFournisseur(
                        commandes.fetchTableauPharmacienReport(reception, reception, "CLOSED"), fournisseur))
                .isEmpty();
    }

    @Test
    @DisplayName("Le total des achats de la période compte aussi à la date de réception")
    void totalDesAchats() {
        Fournisseur fournisseur = fournisseur(unique("GROSSISTE"));
        bon(fournisseur, creation, reception);

        var duMoisDeCreation = commandes.fetchAchats(creation, creation, OrderStatut.CLOSED);
        var duJourDeReception = commandes.fetchAchats(reception, reception, OrderStatut.CLOSED);

        assertThat(duMoisDeCreation.getMontantTtc()).isNull();
        assertThat(duJourDeReception.getMontantTtc()).isNotNull();
        assertThat(duJourDeReception.getMontantTtc().intValue()).isEqualTo(150_000);
    }
}
