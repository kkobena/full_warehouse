package com.kobe.warehouse.service.observability;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.service.dto.metriques.ReleveHistoriqueDTO;
import com.kobe.warehouse.service.observability.journal.JournalRelevesMetriques;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.zip.GZIPOutputStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Relecture du relevé horaire : c'est la seule mémoire des métriques entre deux démarrages. */
@DisplayName("Relevés horaires")
class JournalRelevesMetriquesTest {

    private static final DateTimeFormatter HORODATAGE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    @TempDir
    Path dossier;

    @Test
    @DisplayName("ne rend que la fenêtre demandée, dans l'ordre")
    void lireLaFenetre() throws Exception {
        ecrire(
                "metriques.jsonl",
                ligne(LocalDateTime.now().minusDays(9), 10),
                ligne(LocalDateTime.now().minusHours(2), 30),
                ligne(LocalDateTime.now().minusHours(5), 20));

        List<ReleveHistoriqueDTO> releves = journal().lireDerniersJours(7);

        assertThat(releves).hasSize(2);
        assertThat(releves).extracting(ReleveHistoriqueDTO::requetes).containsExactly(20L, 30L);
    }

    @Test
    @DisplayName("une clé absente reste nulle, et une ligne illisible est ignorée")
    void tolererLesLignesIncompletes() throws Exception {
        String horodatage = LocalDateTime.now().minusHours(1).format(HORODATAGE);
        ecrire(
                "metriques.jsonl",
                "{\"horodatage\":\"" + horodatage + "\",\"requetes\":5,\"erreurs_client\":0,\"erreurs_serveur\":0,"
                        + "\"duree_moyenne_ms\":2,\"gc_pause_ms\":7}",
                "{\"horodatage\":\"" + horodatage + "\",\"requ",
                "");

        List<ReleveHistoriqueDTO> releves = journal().lireDerniersJours(7);

        assertThat(releves).hasSize(1);
        assertThat(releves.getFirst().requetes()).isEqualTo(5);
        assertThat(releves.getFirst().gcPauseMs()).isEqualTo(7);
        assertThat(releves.getFirst().heapMaxMo()).isNull();
        assertThat(releves.getFirst().connexionsMax()).isNull();
        assertThat(releves.getFirst().endpointPlusLent()).isNull();
    }

    @Test
    @DisplayName("les mois archivés sont ouverts quand la fenêtre remonte avant le fichier actif")
    void ouvrirLesArchives() throws Exception {
        ecrire("metriques.jsonl", ligne(LocalDateTime.now().minusHours(1), 50));
        ecrireCompresse("metriques.jsonl.2026-01.gz", ligne(LocalDateTime.now().minusDays(20), 40));

        assertThat(journal().lireDerniersJours(60)).hasSize(2);
        assertThat(journal().lireDerniersJours(1)).hasSize(1);
    }

    @Test
    @DisplayName("un dossier sans relevé ne fait pas échouer l'écran")
    void tolererLAbsenceDeFichier() {
        assertThat(journal().lireDerniersJours(30)).isEmpty();
    }

    private JournalRelevesMetriques journal() {
        return new JournalRelevesMetriques(this.dossier.toString());
    }

    private String ligne(LocalDateTime horodatage, long requetes) {
        return "{\"horodatage\":\"" + horodatage.format(HORODATAGE) + "\",\"requetes\":" + requetes
                + ",\"erreurs_client\":1,\"erreurs_serveur\":0,\"duree_moyenne_ms\":3,\"endpoint_plus_lent\":\"/api/sales\","
                + "\"duree_plus_lent_ms\":65,\"gc_pause_ms\":12,\"heap_max_mo\":510,\"heap_plafond_mo\":11744,"
                + "\"heap_taux_max_pct\":4,\"heap_apres_gc_pct_max\":2,\"connexions_max\":3,\"attente_max\":0,"
                + "\"threads_plateforme_max\":30}";
    }

    private void ecrire(String nom, String... lignes) throws Exception {
        Files.write(this.dossier.resolve(nom), List.of(lignes), StandardCharsets.UTF_8);
    }

    private void ecrireCompresse(String nom, String... lignes) throws Exception {
        try (OutputStream flux = new GZIPOutputStream(Files.newOutputStream(this.dossier.resolve(nom)))) {
            flux.write(String.join("\n", lignes).getBytes(StandardCharsets.UTF_8));
        }
    }
}
