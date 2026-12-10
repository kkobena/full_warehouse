package com.kobe.warehouse.service.observability;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Relevé horaire des métriques, écrit en JSON Lines à côté des journaux.
 *
 * <p>Micrometer ne conserve rien : son registre vit en mémoire, repart de zéro à chaque démarrage —
 * et le poste d'une officine s'éteint chaque soir — et ses percentiles ne portent que sur une
 * fenêtre de quelques minutes. Un serveur de métriques étant exclu sur le poste du pharmacien
 * (docs/PLAN-OBSERVABILITE-LOGS-ET-TRACES.md, §3.2), la seule façon d'obtenir une tendance sur un
 * mois est de relever soi-même : une ligne par heure, un fichier par mois, douze mois gardés.
 *
 * <p>Un objet JSON par ligne, et non un tableau : le fichier s'écrit par ajout en fin et tourne
 * tout seul, ce qu'un tableau interdirait — il faudrait rouvrir le fichier pour y refermer le
 * crochet. {@code jq -s} le relit comme un tableau, un tableur par l'import JSON.
 *
 * <p>Deux natures de mesures, traitées différemment. Les compteurs sont cumulatifs : la ligne porte
 * leur <b>variation</b> sur l'heure. Les jauges sont instantanées : elles sont échantillonnées
 * chaque minute et c'est leur <b>maximum</b> qui est écrit, une lecture horaire manquant justement
 * les pics de charge que l'on cherche.
 *
 * <p>Une mesure absente du registre — ceux de Hikari n'existent qu'une fois le pool sollicité —
 * voit sa clé omise. Clé absente signifie « pas mesuré », jamais « zéro ».
 *
 * <p>Deux lectures de la mémoire, et la seconde est la plus sûre. {@code heap_taux_max_pct} est
 * l'occupation du tas rapportée au plafond configuré : facile à lire, mais bruyante, un tas plein
 * de déchets que le ramasse-miettes va reprendre s'y affiche comme un tas saturé.
 * {@code heap_apres_gc_pct_max} ne retient que ce qui subsiste après un ramassage : c'est lui qui
 * signale une vraie pression. Le plafond est écrit à chaque ligne, car il change d'un déploiement
 * à l'autre — {@code -XX:MaxRAMPercentage} dans le conteneur, {@code jvm.app.heap_max} sur un poste.
 *
 * <p>La charge se lit au nombre de requêtes et à la pression sur le pool de connexions, non aux
 * threads occupés de Tomcat : l'application tourne en threads virtuels
 * ({@code spring.threads.virtual.enabled}), et {@code tomcat.threads.busy} vaut alors -1. Le
 * nombre de threads de plate-forme vivants reste indicatif, les threads virtuels n'y figurant
 * pas.
 */
@Component
@ConditionalOnProperty(name = "pharma-smart.metriques.releve-horaire", matchIfMissing = true)
public class ReleveMetriquesHoraire {

    private static final DateTimeFormatter HORODATAGE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final String REQUETES = "http.server.requests";
    private static final long MEGA = 1024L * 1024L;

    // Propre à la classe : la douzaine de valeurs d'une ligne horaire ne dépend d'aucun réglage
    // de sérialisation de l'application, et ne doit pas suivre ses évolutions.
    private static final ObjectMapper JSON = new ObjectMapper();

    private static final Logger journal = LoggerFactory.getLogger("metriques.horaires");
    private static final Logger log = LoggerFactory.getLogger(ReleveMetriquesHoraire.class);

    private final LectureRegistre lecture;

    private final Map<String, Long> requetesParUri = new HashMap<>();
    private final Map<String, Double> tempsParUri = new HashMap<>();
    private long requetesVues;
    private long erreursClientVues;
    private long erreursServeurVues;
    private double tempsVu;
    private double pauseGcVue;

    private double heapMax = Double.NaN;
    private double heapPlafond = Double.NaN;
    private double tauxHeapMax = Double.NaN;
    private double apresGcMax = Double.NaN;
    private double connexionsMax = Double.NaN;
    private double attenteMax = Double.NaN;
    private double threadsMax = Double.NaN;

    public ReleveMetriquesHoraire(MeterRegistry registre) {
        this.lecture = new LectureRegistre(registre);
    }

    @Scheduled(fixedRate = 60_000L, initialDelay = 60_000L)
    public synchronized void echantillonnerLesPics() {
        double utilise = this.lecture.additionnerJauges("jvm.memory.used", "area", "heap");
        double plafond = this.lecture.additionnerPlafonds("jvm.memory.max", "area", "heap");
        this.heapMax = retenirLeMax(this.heapMax, utilise);
        this.heapPlafond = plafond;
        if (!Double.isNaN(utilise) && plafond > 0) {
            this.tauxHeapMax = retenirLeMax(this.tauxHeapMax, 100d * utilise / plafond);
        }
        this.apresGcMax =
                retenirLeMax(this.apresGcMax, 100d * this.lecture.additionnerJauges("jvm.memory.usage.after.gc"));
        this.connexionsMax =
                retenirLeMax(this.connexionsMax, this.lecture.additionnerJauges("hikaricp.connections.active"));
        this.attenteMax = retenirLeMax(this.attenteMax, this.lecture.additionnerJauges("hikaricp.connections.pending"));
        this.threadsMax = retenirLeMax(this.threadsMax, this.lecture.additionnerJauges("jvm.threads.live"));
    }

    @Scheduled(cron = "${pharma-smart.metriques.cron:0 0 * * * *}")
    public synchronized void ecrireReleve() {
        try {
            journal.info(JSON.writeValueAsString(construireReleve(LocalDateTime.now())));
        } catch (JsonProcessingException e) {
            log.warn("Relevé horaire des métriques non écrit : {}", e.getMessage());
        }
        this.heapMax = Double.NaN;
        this.tauxHeapMax = Double.NaN;
        this.apresGcMax = Double.NaN;
        this.connexionsMax = Double.NaN;
        this.attenteMax = Double.NaN;
        this.threadsMax = Double.NaN;
    }

    synchronized Map<String, Object> construireReleve(LocalDateTime horodatage) {
        long requetes = 0;
        long erreursClient = 0;
        long erreursServeur = 0;
        double temps = 0;
        Map<String, Long> requetesUri = new HashMap<>();
        Map<String, Double> tempsUri = new HashMap<>();

        for (Timer timer : this.lecture.chronometres(REQUETES)) {
            long compte = timer.count();
            double millis = timer.totalTime(TimeUnit.MILLISECONDS);
            requetes += compte;
            temps += millis;
            String issue = timer.getId().getTag("outcome");
            if ("CLIENT_ERROR".equals(issue)) {
                erreursClient += compte;
            } else if ("SERVER_ERROR".equals(issue)) {
                erreursServeur += compte;
            }
            String uri = timer.getId().getTag("uri");
            if (uri != null) {
                requetesUri.merge(uri, compte, Long::sum);
                tempsUri.merge(uri, millis, Double::sum);
            }
        }

        String plusLent = null;
        long dureePlusLent = 0;
        for (Map.Entry<String, Long> mesure : requetesUri.entrySet()) {
            String uri = mesure.getKey();
            long compte = mesure.getValue() - this.requetesParUri.getOrDefault(uri, 0L);
            if (compte <= 0) {
                continue;
            }
            long moyenne = Math.round((tempsUri.get(uri) - this.tempsParUri.getOrDefault(uri, 0d)) / compte);
            if (moyenne > dureePlusLent) {
                dureePlusLent = moyenne;
                plusLent = uri;
            }
        }

        double pauseGc = this.lecture.additionnerChronometres("jvm.gc.pause");
        long dRequetes = requetes - this.requetesVues;

        Map<String, Object> releve = new LinkedHashMap<>();
        releve.put("horodatage", horodatage.format(HORODATAGE));
        releve.put("requetes", dRequetes);
        releve.put("erreurs_client", erreursClient - this.erreursClientVues);
        releve.put("erreurs_serveur", erreursServeur - this.erreursServeurVues);
        releve.put("duree_moyenne_ms", dRequetes > 0 ? Math.round((temps - this.tempsVu) / dRequetes) : 0L);
        if (plusLent != null) {
            releve.put("endpoint_plus_lent", plusLent);
            releve.put("duree_plus_lent_ms", dureePlusLent);
        }
        releve.put("gc_pause_ms", Math.round(pauseGc - this.pauseGcVue));
        ajouterJauge(releve, "heap_max_mo", this.heapMax / MEGA);
        ajouterJauge(releve, "heap_plafond_mo", this.heapPlafond / MEGA);
        ajouterJauge(releve, "heap_taux_max_pct", this.tauxHeapMax);
        ajouterJauge(releve, "heap_apres_gc_pct_max", this.apresGcMax);
        ajouterJauge(releve, "connexions_max", this.connexionsMax);
        ajouterJauge(releve, "attente_max", this.attenteMax);
        ajouterJauge(releve, "threads_plateforme_max", this.threadsMax);

        this.requetesVues = requetes;
        this.erreursClientVues = erreursClient;
        this.erreursServeurVues = erreursServeur;
        this.tempsVu = temps;
        this.pauseGcVue = pauseGc;
        this.requetesParUri.putAll(requetesUri);
        this.tempsParUri.putAll(tempsUri);
        return releve;
    }

    private static void ajouterJauge(Map<String, Object> releve, String cle, double valeur) {
        if (!Double.isNaN(valeur)) {
            releve.put(cle, Math.round(valeur));
        }
    }

    /** Un pool Hikari paraît au premier accès : une absence ne doit pas vider la clé à jamais. */
    private static double retenirLeMax(double courant, double mesure) {
        if (Double.isNaN(mesure)) {
            return courant;
        }
        return Double.isNaN(courant) ? mesure : Math.max(courant, mesure);
    }
}
