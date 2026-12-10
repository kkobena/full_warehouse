package com.kobe.warehouse.config.batch;

import com.kobe.warehouse.service.scheduler.CertificationFneSchedulerJob;
import com.kobe.warehouse.service.scheduler.FacturationSchedulerJob;
import com.kobe.warehouse.service.scheduler.TournantSchedulerService;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Assemblage du pipeline quotidien — orchestrateur unique depuis le chantier B de
 * {@code docs/PLAN-FUSION-BATCH-DANS-APP.md}. Il remplace {@code JobOrchestrationService} et
 * {@code HeavyJobsOrchestrationService}, supprimés.
 *
 * <p>Le job vit ici et non dans {@code pharmaSmart-batch} parce que trois de ses étapes appellent
 * des services du module application (facturation, certification FNE, inventaire tournant), que le
 * module batch ne peut pas voir : il est sa dépendance, pas l'inverse.
 *
 * <p>Déclenchement : {@code PipelineQuotidienScheduler}. En officine le poste est éteint la nuit,
 * c'est donc le rattrapage au démarrage qui exécute le pipeline en pratique ; le cron ne sert que
 * pour les postes restés allumés.
 */
@Configuration
public class PipelineQuotidienJobConfig {

    /**
     * Le nom du job reste {@code nightlyPipelineJob} : c'est la clé d'identité des instances dans
     * {@code BATCH_JOB_INSTANCE}. Le renommer repartirait d'un historique vide et provoquerait une
     * exécution de plus le jour de la mise à jour.
     */
    @Bean
    public Job pipelineQuotidienJob(
            JobRepository jobRepository,
            Step stockSnapshotStep,
            Step reintegrateExclusionsStep,
            Step aggregateSalesStep,
            Step refreshViewsStep,
            Step classifyChunkStep,
            Step recalculateSemoisChunkStep,
            Step creerSuggestionsStep,
            Step nettoyerSuggestionsStep,
            Step inventaireTournantStep,
            Step rapprocherReferentielStep,
            Step facturationPlanificationsStep,
            Step certificationFneStep,
            Step avoirExpirationStep,
            Step purgeVentesEnAttenteStep) {
        return new JobBuilder("nightlyPipelineJob", jobRepository)
                .start(stockSnapshotStep)
                .next(reintegrateExclusionsStep)
                .next(aggregateSalesStep)
                // Vues matérialisées fraîches avant le recalcul, qui les lit.
                .next(refreshViewsStep)
                .next(classifyChunkStep)
                .next(recalculateSemoisChunkStep)
                .next(creerSuggestionsStep)
                .next(nettoyerSuggestionsStep)
                .next(inventaireTournantStep)
                .next(rapprocherReferentielStep)
                .next(facturationPlanificationsStep)
                // La certification suit la facturation : elle certifie les factures que celle-ci vient de générer.
                .next(certificationFneStep)
                .next(avoirExpirationStep)
                .next(purgeVentesEnAttenteStep)
                .build();
    }

    @Bean
    public Step inventaireTournantStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, TournantSchedulerService service) {
        return new StepBuilder("inventaireTournantStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.executerTournantsEchus();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step facturationPlanificationsStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, FacturationSchedulerJob service) {
        return new StepBuilder("facturationPlanificationsStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.executerPlanificationsEnAttente();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step certificationFneStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, CertificationFneSchedulerJob service) {
        return new StepBuilder("certificationFneStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.executerCertificationsPendantes();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }
}
