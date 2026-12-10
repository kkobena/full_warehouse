package com.kobe.warehouse.service.observability.journal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kobe.warehouse.service.dto.metriques.ReleveHistoriqueDTO;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Relit les relevés horaires écrits par {@code ReleveMetriquesHoraire}.
 *
 * <p>Le dossier est celui des journaux, résolu comme le fait {@code logback-spring.xml} :
 * {@code LOG_PATH}, sinon {@code PharmaSmart/logs} dans le dossier personnel. Le mois courant est
 * dans {@code metriques.jsonl} ; les mois précédents sont compressés à côté, et ne sont ouverts que
 * si la fenêtre demandée remonte avant la première ligne du fichier actif.
 *
 * <p>Une ligne illisible est ignorée plutôt que de faire échouer l'écran : le fichier est écrit en
 * continu, et sa dernière ligne peut être tronquée au moment où on la lit.
 */
@Component
public class JournalRelevesMetriques {

    private static final DateTimeFormatter HORODATAGE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final String FICHIER_ACTIF = "metriques.jsonl";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Logger log = LoggerFactory.getLogger(JournalRelevesMetriques.class);

    private final Path dossier;

    public JournalRelevesMetriques(@Value("${LOG_PATH:${user.home}/PharmaSmart/logs}") String dossierJournaux) {
        this.dossier = Path.of(dossierJournaux);
    }

    public List<ReleveHistoriqueDTO> lireDerniersJours(int jours) {
        LocalDateTime depuis = LocalDateTime.now().minusDays(jours);
        List<ReleveHistoriqueDTO> releves = new ArrayList<>(lireFichier(this.dossier.resolve(FICHIER_ACTIF), depuis));
        if (fautRemonterPlusLoin(releves, depuis)) {
            for (Path archive : listerArchives()) {
                releves.addAll(lireFichier(archive, depuis));
                if (!fautRemonterPlusLoin(releves, depuis)) {
                    break;
                }
            }
        }
        releves.sort(Comparator.comparing(ReleveHistoriqueDTO::horodatage));
        return releves;
    }

    /**
     * Vrai tant que la plus ancienne ligne lue reste franchement après le début de la fenêtre : le
     * fichier actif ne porte que le mois courant, et il peut rester des heures à prendre dans les
     * archives. Faux dès que la fenêtre est couverte — ou qu'elle l'est à une heure près.
     */
    private boolean fautRemonterPlusLoin(List<ReleveHistoriqueDTO> releves, LocalDateTime depuis) {
        if (releves.isEmpty()) {
            return true;
        }
        String plusAncien = null;
        for (ReleveHistoriqueDTO releve : releves) {
            if (plusAncien == null || releve.horodatage().compareTo(plusAncien) < 0) {
                plusAncien = releve.horodatage();
            }
        }
        return LocalDateTime.parse(plusAncien, HORODATAGE).isAfter(depuis.plusHours(1));
    }

    /** Archives du plus récent au plus ancien : le nom porte le mois, l'ordre alphabétique suffit. */
    private List<Path> listerArchives() {
        if (!Files.isDirectory(this.dossier)) {
            return List.of();
        }
        try (var fichiers = Files.list(this.dossier)) {
            return fichiers.filter(f -> f.getFileName().toString().startsWith(FICHIER_ACTIF + "."))
                    .sorted(Comparator.comparing((Path f) -> f.getFileName().toString())
                            .reversed())
                    .toList();
        } catch (Exception e) {
            log.warn("Archives des métriques illisibles dans {} : {}", this.dossier, e.getMessage());
            return List.of();
        }
    }

    private List<ReleveHistoriqueDTO> lireFichier(Path fichier, LocalDateTime depuis) {
        if (!Files.isReadable(fichier)) {
            return List.of();
        }
        List<ReleveHistoriqueDTO> releves = new ArrayList<>();
        try (BufferedReader lecteur = ouvrir(fichier)) {
            String ligne;
            while ((ligne = lecteur.readLine()) != null) {
                ReleveHistoriqueDTO releve = convertir(ligne, depuis);
                if (releve != null) {
                    releves.add(releve);
                }
            }
        } catch (Exception e) {
            log.warn("Relevés de métriques illisibles dans {} : {}", fichier, e.getMessage());
        }
        return releves;
    }

    private BufferedReader ouvrir(Path fichier) throws Exception {
        InputStream flux = Files.newInputStream(fichier);
        if (fichier.getFileName().toString().endsWith(".gz")) {
            flux = new GZIPInputStream(flux);
        }
        return new BufferedReader(new InputStreamReader(flux, StandardCharsets.UTF_8));
    }

    private ReleveHistoriqueDTO convertir(String ligne, LocalDateTime depuis) {
        if (ligne.isBlank()) {
            return null;
        }
        try {
            Map<String, Object> valeurs = JSON.readValue(ligne, Map.class);
            String horodatage = (String) valeurs.get("horodatage");
            if (horodatage == null
                    || LocalDateTime.parse(horodatage, HORODATAGE).isBefore(depuis)) {
                return null;
            }
            return new ReleveHistoriqueDTO(
                    horodatage,
                    lireNombre(valeurs, "requetes", 0L),
                    lireNombre(valeurs, "erreurs_client", 0L),
                    lireNombre(valeurs, "erreurs_serveur", 0L),
                    lireNombre(valeurs, "duree_moyenne_ms", 0L),
                    (String) valeurs.get("endpoint_plus_lent"),
                    lireNombre(valeurs, "duree_plus_lent_ms", null),
                    lireNombre(valeurs, "gc_pause_ms", 0L),
                    lireNombre(valeurs, "heap_max_mo", null),
                    lireNombre(valeurs, "heap_plafond_mo", null),
                    lireNombre(valeurs, "heap_taux_max_pct", null),
                    lireNombre(valeurs, "heap_apres_gc_pct_max", null),
                    lireNombre(valeurs, "connexions_max", null),
                    lireNombre(valeurs, "attente_max", null),
                    lireNombre(valeurs, "threads_plateforme_max", null));
        } catch (Exception e) {
            return null;
        }
    }

    private Long lireNombre(Map<String, Object> valeurs, String cle, Long absent) {
        Object valeur = valeurs.get(cle);
        return valeur instanceof Number nombre ? nombre.longValue() : absent;
    }
}
