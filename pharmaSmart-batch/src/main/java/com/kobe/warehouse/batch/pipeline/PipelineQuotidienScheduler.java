package com.kobe.warehouse.batch.pipeline;

import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.parameters.JobParameters;
import org.springframework.batch.core.job.parameters.JobParametersBuilder;
import org.springframework.batch.core.launch.JobInstanceAlreadyCompleteException;
import org.springframework.batch.core.launch.JobOperator;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Déclenche le pipeline quotidien par deux mécanismes.
 *
 * <ol>
 *   <li><strong>Démarrage</strong> ({@code ApplicationReadyEvent}) : <strong>c'est le mécanisme
 *       principal</strong>. En officine le poste est allumé vers 8 h et éteint le soir : le pipeline
 *       s'exécute donc à l'allumage, avant l'ouverture du comptoir.</li>
 *   <li><strong>Cron</strong> ({@code pharma-smart.batch.cron-schedule}, défaut 05h30) : filet pour
 *       les postes qui restent allumés, les jours de garde. Sur un poste éteint il ne se déclenche
 *       jamais.</li>
 * </ol>
 *
 * <p>Les deux peuvent coexister : la date est le seul paramètre identifiant du job, Spring Batch
 * ignore une instance déjà {@code COMPLETED} et reprend une instance {@code FAILED} à son étape en
 * échec. Cela suppose le dépôt de jobs JDBC ({@code spring-boot-starter-batch-jdbc}, tables
 * {@code BATCH_*} créées par la migration Flyway V2.1.91).
 *
 * <p><strong>Interrupteur maître</strong> : ce bean n'est instancié que si
 * {@code pharma-smart.batch.active=true}. Le laisser à {@code false} permet de démarrer
 * l'application sans déclencher aucun traitement, pendant une phase de tests.
 */
@ConditionalOnProperty(name = "pharma-smart.batch.active", havingValue = "true")
@Service
public class PipelineQuotidienScheduler {

    private static final Logger LOG = LoggerFactory.getLogger(PipelineQuotidienScheduler.class);

    private final JobOperator asyncJobOperator;
    private final Job pipelineQuotidienJob;

    public PipelineQuotidienScheduler(JobOperator asyncJobOperator, Job pipelineQuotidienJob) {
        this.asyncJobOperator = asyncJobOperator;
        this.pipelineQuotidienJob = pipelineQuotidienJob;
    }

    @Scheduled(cron = "${pharma-smart.batch.cron-schedule:0 30 5 * * *}")
    public void lancerParCron() {
        lancer("CRON");
    }

    @Async
    @EventListener(ApplicationReadyEvent.class)
    public void lancerAuDemarrage() {
        lancer("STARTUP");
    }

    private void lancer(String declencheur) {
        try {
            JobParameters params = new JobParametersBuilder()
                    .addString("date", LocalDate.now().toString())
                    .addString("trigger", declencheur, false)
                    .toJobParameters();
            asyncJobOperator.start(pipelineQuotidienJob, params);
            LOG.info("[PIPELINE-{}] Job lancé avec date={}", declencheur, LocalDate.now());
        } catch (JobInstanceAlreadyCompleteException e) {
            LOG.info("[PIPELINE-{}] Job déjà terminé avec succès aujourd'hui — skip", declencheur);
        } catch (Exception e) {
            LOG.error("[PIPELINE-{}] Erreur au lancement du job", declencheur, e);
        }
    }
}
