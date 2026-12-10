package com.kobe.warehouse.service.observability.impl;

import com.kobe.warehouse.service.dto.metriques.EndpointMetriqueDTO;
import com.kobe.warehouse.service.dto.metriques.ErreurMetriqueDTO;
import com.kobe.warehouse.service.dto.metriques.MetriquesInstantDTO;
import com.kobe.warehouse.service.dto.metriques.ReleveHistoriqueDTO;
import com.kobe.warehouse.service.dto.metriques.TraitementMetriqueDTO;
import com.kobe.warehouse.service.observability.LectureRegistre;
import com.kobe.warehouse.service.observability.MetriquesService;
import com.kobe.warehouse.service.observability.journal.JournalRelevesMetriques;
import com.kobe.warehouse.service.observability.modele.ClefEndpoint;
import com.kobe.warehouse.service.observability.modele.ClefErreur;
import com.kobe.warehouse.service.observability.modele.ClefTraitement;
import com.kobe.warehouse.service.observability.modele.CumulMesure;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Service;

/**
 * Lecture du registre Micrometer pour l'écran de supervision.
 *
 * <p>Les totaux portent sur toute la vie du processus, là où le relevé horaire écrit des
 * variations : l'écran répond à « comment va le poste depuis ce matin », le fichier à « comment
 * allait-il le mois dernier ».
 *
 * <p>Le maximum d'un chronomètre Micrometer ne porte que sur une fenêtre glissante de quelques
 * minutes : c'est un pic récent, pas le pic du jour. Celui du jour se lit dans le relevé horaire.
 */
@Service
public class MetriquesServiceImpl implements MetriquesService {

    private static final String REQUETES = "http.server.requests";
    private static final int PLUS_LENTS = 12;
    private static final long MEGA = 1024L * 1024L;

    private final LectureRegistre lecture;
    private final JournalRelevesMetriques journal;

    public MetriquesServiceImpl(MeterRegistry registre, JournalRelevesMetriques journal) {
        this.lecture = new LectureRegistre(registre);
        this.journal = journal;
    }

    @Override
    public MetriquesInstantDTO lireInstant() {
        Map<ClefEndpoint, CumulMesure> parEndpoint = new HashMap<>();
        Map<ClefErreur, Long> parErreur = new HashMap<>();
        long requetes = 0;
        long erreursClient = 0;
        long erreursServeur = 0;
        double temps = 0;

        for (Timer timer : this.lecture.chronometres(REQUETES)) {
            long appels = timer.count();
            double millis = timer.totalTime(TimeUnit.MILLISECONDS);
            requetes += appels;
            temps += millis;
            String issue = timer.getId().getTag("outcome");
            String uri = timer.getId().getTag("uri");
            String methode = timer.getId().getTag("method");
            parEndpoint
                    .computeIfAbsent(new ClefEndpoint(uri, methode), clef -> new CumulMesure())
                    .ajouter(appels, millis, timer.max(TimeUnit.MILLISECONDS));
            if ("CLIENT_ERROR".equals(issue) || "SERVER_ERROR".equals(issue)) {
                if ("CLIENT_ERROR".equals(issue)) {
                    erreursClient += appels;
                } else {
                    erreursServeur += appels;
                }
                ClefErreur clef = new ClefErreur(
                        uri,
                        methode,
                        timer.getId().getTag("status"),
                        timer.getId().getTag("exception"));
                parErreur.merge(clef, appels, Long::sum);
            }
        }

        double utilise = this.lecture.additionnerJauges("jvm.memory.used", "area", "heap");
        double plafond = this.lecture.additionnerPlafonds("jvm.memory.max", "area", "heap");
        double demarrage = this.lecture.additionnerJauges("process.uptime");

        return new MetriquesInstantDTO(
                LocalDateTime.now(),
                Double.isNaN(demarrage) ? 0L : Math.round(demarrage / 60d),
                requetes,
                erreursClient,
                erreursServeur,
                requetes > 0 ? Math.round(temps / requetes) : 0L,
                arrondir(utilise / MEGA),
                arrondir(plafond / MEGA),
                plafond > 0 ? arrondir(100d * utilise / plafond) : null,
                arrondir(100d * this.lecture.additionnerJauges("jvm.memory.usage.after.gc")),
                Math.round(this.lecture.additionnerChronometres("jvm.gc.pause")),
                arrondir(this.lecture.additionnerJauges("hikaricp.connections.active")),
                arrondir(this.lecture.additionnerJauges("hikaricp.connections.pending")),
                arrondir(this.lecture.additionnerJauges("hikaricp.connections.max")),
                arrondir(this.lecture.additionnerJauges("jvm.threads.live")),
                classerEndpoints(parEndpoint),
                classerErreurs(parErreur),
                lireTraitements());
    }

    @Override
    public List<ReleveHistoriqueDTO> lireHistorique(int jours) {
        return this.journal.lireDerniersJours(jours);
    }

    /** Les plus lents d'abord : un endpoint rare mais lent intéresse plus qu'un endpoint bavard. */
    private List<EndpointMetriqueDTO> classerEndpoints(Map<ClefEndpoint, CumulMesure> parEndpoint) {
        List<EndpointMetriqueDTO> endpoints = new ArrayList<>(parEndpoint.size());
        for (Map.Entry<ClefEndpoint, CumulMesure> mesure : parEndpoint.entrySet()) {
            CumulMesure cumul = mesure.getValue();
            endpoints.add(new EndpointMetriqueDTO(
                    mesure.getKey().uri(),
                    mesure.getKey().methode(),
                    cumul.lireAppels(),
                    cumul.lireMoyenneMs(),
                    cumul.lireMaxMs()));
        }
        endpoints.sort(Comparator.comparingLong(EndpointMetriqueDTO::moyenneMs).reversed());
        return endpoints.size() > PLUS_LENTS ? endpoints.subList(0, PLUS_LENTS) : endpoints;
    }

    private List<ErreurMetriqueDTO> classerErreurs(Map<ClefErreur, Long> parErreur) {
        List<ErreurMetriqueDTO> erreurs = new ArrayList<>(parErreur.size());
        for (Map.Entry<ClefErreur, Long> mesure : parErreur.entrySet()) {
            ClefErreur clef = mesure.getKey();
            erreurs.add(new ErreurMetriqueDTO(
                    clef.uri(), clef.methode(), clef.statut(), clef.exception(), mesure.getValue()));
        }
        erreurs.sort(Comparator.comparingLong(ErreurMetriqueDTO::nombre).reversed());
        return erreurs;
    }

    /** Spring Batch publie ses propres chronomètres : la durée du pipeline ne se mesure pas à la main. */
    private List<TraitementMetriqueDTO> lireTraitements() {
        Map<ClefTraitement, CumulMesure> parTraitement = new HashMap<>();
        cumulerTraitements("spring.batch.job", null, parTraitement);
        cumulerTraitements("spring.batch.step", "name", parTraitement);
        List<TraitementMetriqueDTO> traitements = new ArrayList<>(parTraitement.size());
        for (Map.Entry<ClefTraitement, CumulMesure> mesure : parTraitement.entrySet()) {
            CumulMesure cumul = mesure.getValue();
            traitements.add(new TraitementMetriqueDTO(
                    mesure.getKey().nom(),
                    mesure.getKey().etape(),
                    cumul.lireAppels(),
                    cumul.lireMoyenneMs(),
                    cumul.lireMaxMs()));
        }
        traitements.sort(
                Comparator.comparingLong(TraitementMetriqueDTO::moyenneMs).reversed());
        return traitements;
    }

    private void cumulerTraitements(
            String mesure, String etiquetteEtape, Map<ClefTraitement, CumulMesure> parTraitement) {
        for (Timer timer : this.lecture.chronometres(mesure)) {
            String nom = etiquetteEtape == null
                    ? timer.getId().getTag("name")
                    : timer.getId().getTag("job.name");
            String etape = etiquetteEtape == null ? null : timer.getId().getTag(etiquetteEtape);
            parTraitement
                    .computeIfAbsent(new ClefTraitement(nom, etape), clef -> new CumulMesure())
                    .ajouter(timer.count(), timer.totalTime(TimeUnit.MILLISECONDS), timer.max(TimeUnit.MILLISECONDS));
        }
    }

    private Long arrondir(double valeur) {
        return Double.isNaN(valeur) ? null : Math.round(valeur);
    }
}
