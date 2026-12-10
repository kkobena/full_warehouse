package com.kobe.warehouse.service.observability;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.kobe.warehouse.service.dto.metriques.MetriquesInstantDTO;
import com.kobe.warehouse.service.observability.impl.MetriquesServiceImpl;
import com.kobe.warehouse.service.observability.journal.JournalRelevesMetriques;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Lecture du registre pour l'écran : ce que l'écran affiche vient d'ici, pas d'Actuator. */
@DisplayName("Métriques de l'écran de supervision")
class MetriquesServiceImplTest {

    private static final long MEGA = 1024L * 1024L;

    private SimpleMeterRegistry registre;
    private MetriquesServiceImpl service;

    @BeforeEach
    void preparer() {
        this.registre = new SimpleMeterRegistry();
        this.service = new MetriquesServiceImpl(this.registre, mock(JournalRelevesMetriques.class));
    }

    @Test
    @DisplayName("les requêtes sont totalisées et les plus lentes classées d'abord")
    void classerLesPlusLentes() {
        enregistrerRequete("/api/sales", "POST", "SUCCESS", "200", 400);
        enregistrerRequete("/api/sales", "POST", "SUCCESS", "200", 600);
        enregistrerRequete("/api/produits", "GET", "SUCCESS", "200", 20);

        MetriquesInstantDTO mesures = this.service.lireInstant();

        assertThat(mesures.requetes()).isEqualTo(3);
        assertThat(mesures.dureeMoyenneMs()).isEqualTo(340);
        assertThat(mesures.endpointsLents()).hasSize(2);
        assertThat(mesures.endpointsLents().getFirst().uri()).isEqualTo("/api/sales");
        assertThat(mesures.endpointsLents().getFirst().appels()).isEqualTo(2);
        assertThat(mesures.endpointsLents().getFirst().moyenneMs()).isEqualTo(500);
    }

    @Test
    @DisplayName("les échecs sont ventilés entre client et serveur, et détaillés")
    void ventilerLesErreurs() {
        enregistrerRequete("/api/sales", "POST", "SERVER_ERROR", "500", 12);
        enregistrerRequete("/api/produits", "GET", "CLIENT_ERROR", "404", 3);
        enregistrerRequete("/api/produits", "GET", "CLIENT_ERROR", "404", 4);
        enregistrerRequete("/api/produits", "GET", "SUCCESS", "200", 5);

        MetriquesInstantDTO mesures = this.service.lireInstant();

        assertThat(mesures.erreursServeur()).isEqualTo(1);
        assertThat(mesures.erreursClient()).isEqualTo(2);
        assertThat(mesures.erreurs()).hasSize(2);
        assertThat(mesures.erreurs().getFirst().statut()).isEqualTo("404");
        assertThat(mesures.erreurs().getFirst().nombre()).isEqualTo(2);
    }

    @Test
    @DisplayName("le plafond du tas ignore les générations qui rendent -1")
    void lirePlafondDuTas() {
        this.registre.gauge(
                "jvm.memory.used", tagsTas("G1 Old Gen"), new AtomicLong(512 * MEGA), AtomicLong::doubleValue);
        this.registre.gauge(
                "jvm.memory.max", tagsTas("G1 Old Gen"), new AtomicLong(2048 * MEGA), AtomicLong::doubleValue);
        this.registre.gauge("jvm.memory.max", tagsTas("G1 Eden Space"), new AtomicLong(-1), AtomicLong::doubleValue);

        MetriquesInstantDTO mesures = this.service.lireInstant();

        assertThat(mesures.heapUtiliseMo()).isEqualTo(512);
        assertThat(mesures.heapPlafondMo()).isEqualTo(2048);
        assertThat(mesures.heapTauxPct()).isEqualTo(25);
    }

    @Test
    @DisplayName("une mesure absente du registre rend null, jamais zéro")
    void direQueCeNestPasMesure() {
        MetriquesInstantDTO mesures = this.service.lireInstant();

        assertThat(mesures.connexionsActives()).isNull();
        assertThat(mesures.connexionsPlafond()).isNull();
        assertThat(mesures.threadsPlateforme()).isNull();
        assertThat(mesures.heapPlafondMo()).isNull();
        assertThat(mesures.requetes()).isZero();
    }

    @Test
    @DisplayName("les traitements du pipeline viennent des chronomètres de Spring Batch")
    void lireLesTraitements() {
        Timer.builder("spring.batch.job")
                .tags("name", "nightlyPipelineJob", "status", "COMPLETED")
                .register(this.registre)
                .record(Duration.ofMinutes(2));
        Timer.builder("spring.batch.step")
                .tags("name", "stockSnapshotStep", "job.name", "nightlyPipelineJob", "status", "COMPLETED")
                .register(this.registre)
                .record(Duration.ofSeconds(30));

        MetriquesInstantDTO mesures = this.service.lireInstant();

        assertThat(mesures.traitements()).hasSize(2);
        assertThat(mesures.traitements().getFirst().nom()).isEqualTo("nightlyPipelineJob");
        assertThat(mesures.traitements().getFirst().etape()).isNull();
        assertThat(mesures.traitements().getFirst().moyenneMs()).isEqualTo(120_000);
        assertThat(mesures.traitements().getLast().etape()).isEqualTo("stockSnapshotStep");
    }

    private void enregistrerRequete(String uri, String methode, String issue, String statut, long millis) {
        Timer.builder("http.server.requests")
                .tags("uri", uri, "method", methode, "outcome", issue, "status", statut, "exception", "none")
                .register(this.registre)
                .record(Duration.ofMillis(millis));
    }

    private Iterable<io.micrometer.core.instrument.Tag> tagsTas(String generation) {
        return io.micrometer.core.instrument.Tags.of("area", "heap", "id", generation);
    }
}
