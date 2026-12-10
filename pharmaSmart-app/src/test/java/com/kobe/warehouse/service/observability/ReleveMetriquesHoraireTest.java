package com.kobe.warehouse.service.observability;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.Tag;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Le relevé horaire, éprouvé sur un registre en mémoire.
 *
 * <p>Ce qui mérite un test ici n'est pas la lecture de Micrometer mais l'arithmétique : les
 * compteurs d'Actuator sont cumulatifs depuis le démarrage, alors que la ligne doit porter la
 * variation de l'heure écoulée. Une soustraction oubliée donnerait une courbe toujours croissante,
 * d'apparence plausible, et le défaut ne se verrait qu'au bout d'un mois.
 */
@DisplayName("Relevé horaire des métriques")
class ReleveMetriquesHoraireTest {

    private static final LocalDateTime HEURE = LocalDateTime.of(2026, 12, 7, 18, 0);

    private SimpleMeterRegistry registre;
    private ReleveMetriquesHoraire releve;

    @BeforeEach
    void preparer() {
        this.registre = new SimpleMeterRegistry();
        this.releve = new ReleveMetriquesHoraire(this.registre);
    }

    @Test
    @DisplayName("le premier relevé compte les requêtes vues depuis le démarrage")
    void premierReleve() {
        enregistrerRequete("/api/sales", "SUCCESS", 200);
        enregistrerRequete("/api/sales", "SUCCESS", 400);
        enregistrerRequete("/api/produits", "SUCCESS", 20);

        Map<String, Object> ligne = this.releve.construireReleve(HEURE);

        assertThat(ligne)
                .containsEntry("horodatage", "2026-12-07T18:00")
                .containsEntry("requetes", 3L)
                .as("durée moyenne : (200 + 400 + 20) / 3")
                .containsEntry("duree_moyenne_ms", 207L)
                .as("l'endpoint le plus lent en moyenne")
                .containsEntry("endpoint_plus_lent", "/api/sales")
                .containsEntry("duree_plus_lent_ms", 300L);
    }

    @Test
    @DisplayName("le relevé suivant ne porte que l'écart, pas le cumul depuis le démarrage")
    void seulLEcartEstEcrit() {
        enregistrerRequete("/api/sales", "SUCCESS", 200);
        this.releve.construireReleve(HEURE);

        enregistrerRequete("/api/sales", "SUCCESS", 60);
        Map<String, Object> ligne = this.releve.construireReleve(HEURE.plusHours(1));

        assertThat(ligne)
                .as("une seule requête sur l'heure écoulée")
                .containsEntry("requetes", 1L)
                .as("et sa durée, pas la moyenne des deux")
                .containsEntry("duree_moyenne_ms", 60L);
    }

    @Test
    @DisplayName("les erreurs sont ventilées entre le client et le serveur")
    void erreursVentilees() {
        enregistrerRequete("/api/sales", "SUCCESS", 10);
        enregistrerRequete("/api/sales", "CLIENT_ERROR", 10);
        enregistrerRequete("/api/facturation", "SERVER_ERROR", 10);
        enregistrerRequete("/api/facturation", "SERVER_ERROR", 10);

        Map<String, Object> ligne = this.releve.construireReleve(HEURE);

        assertThat(ligne).containsEntry("erreurs_client", 1L).containsEntry("erreurs_serveur", 2L);
    }

    @Test
    @DisplayName("une mesure absente du registre voit sa clé omise, et non mise à zéro")
    void mesureAbsente() {
        Map<String, Object> ligne = this.releve.construireReleve(HEURE);

        assertThat(ligne)
                .as("mémoire jamais échantillonnée, pool jamais vu, aucun endpoint appelé")
                .doesNotContainKeys("heap_max_mo", "connexions_max", "threads_plateforme_max", "endpoint_plus_lent");
    }

    @Test
    @DisplayName("un pic de mémoire relevé entre deux lignes est conservé")
    void picConserve() {
        this.registre.gauge("jvm.memory.used", List.of(Tag.of("area", "heap")), this, r -> 600d * 1024 * 1024);
        this.releve.echantillonnerLesPics();

        assertThat(this.releve.construireReleve(HEURE)).containsEntry("heap_max_mo", 600L);
    }

    @Test
    @DisplayName("la ligne écrite est un objet JSON unique, sans retour à la ligne")
    void ligneJsonUnique() throws Exception {
        enregistrerRequete("/api/sales/{id}", "SUCCESS", 30);

        String ligne = new ObjectMapper().writeValueAsString(this.releve.construireReleve(HEURE));

        assertThat(ligne).startsWith("{").endsWith("}").doesNotContain("\n").contains("\"requetes\":1");
        assertThat(new ObjectMapper().readTree(ligne).get("endpoint_plus_lent").asText())
                .as("une URI à gabarit ne casse pas le JSON")
                .isEqualTo("/api/sales/{id}");
    }

    @Test
    @DisplayName("le taux d'occupation du tas se rapporte au plafond configuré")
    void tauxDOccupation() {
        // G1 ne déclare un plafond que sur l'ancienne génération : l'Eden rend -1.
        jauge("jvm.memory.max", "G1 Old Gen", 2048d * 1024 * 1024);
        jauge("jvm.memory.max", "G1 Eden Space", -1d);
        jauge("jvm.memory.used", "G1 Old Gen", 512d * 1024 * 1024);
        this.releve.echantillonnerLesPics();

        assertThat(this.releve.construireReleve(HEURE))
                .as("le plafond est celui de l'ancienne génération, le -1 écarté")
                .containsEntry("heap_plafond_mo", 2048L)
                .containsEntry("heap_max_mo", 512L)
                .as("512 sur 2048")
                .containsEntry("heap_taux_max_pct", 25L);
    }

    private void jauge(String nom, String pool, double valeur) {
        this.registre.gauge(nom, List.of(Tag.of("area", "heap"), Tag.of("id", pool)), this, r -> valeur);
    }

    private void enregistrerRequete(String uri, String issue, long millis) {
        Timer.builder("http.server.requests")
                .tag("uri", uri)
                .tag("outcome", issue)
                .register(this.registre)
                .record(Duration.ofMillis(millis));
    }
}
