package com.kobe.warehouse.batch.pipeline;

import com.kobe.warehouse.service.scheduler.AvoirExpirationJob;
import com.kobe.warehouse.service.scheduler.MaterializedViewRefreshService;
import com.kobe.warehouse.service.scheduler.PurgeVentesEnAttenteJob;
import com.kobe.warehouse.service.scheduler.SemoisBatchJobService;
import com.kobe.warehouse.service.scheduler.StockSnapshotSchedulerService;
import com.kobe.warehouse.service.scheduler.VentesAgregeesService;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Étapes du pipeline quotidien qui ne dépendent que de {@code pharmaSmart-domain}.
 *
 * <p>L'assemblage du job vit dans {@code pharmaSmart-app}
 * ({@code com.kobe.warehouse.config.batch.PipelineQuotidienJobConfig}) : lui seul voit à la fois ces
 * étapes et les services de facturation, FNE et inventaire tournant, qui sont dans le module
 * application.
 *
 * <p>Les étapes en chunk sont déclarées ailleurs : {@code ClassificationJobConfig},
 * {@code SemoisCalculationJobConfig}, {@code RapprochementReferentielJobConfig}.
 */
@Configuration
public class PipelineQuotidienStepsConfig {

    @Bean
    public Step stockSnapshotStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, StockSnapshotSchedulerService service) {
        return new StepBuilder("stockSnapshotStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.createDailySnapshot();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step reintegrateExclusionsStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, SemoisBatchJobService service) {
        return new StepBuilder("reintegrateExclusionsStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.reintegrerExclusionsExpirees();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step aggregateSalesStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, VentesAgregeesService service) {
        return new StepBuilder("aggregateSalesStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.aggregateMonthlySalesDaily();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step refreshViewsStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, MaterializedViewRefreshService service) {
        return new StepBuilder("refreshViewsStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.refreshAllViews();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step creerSuggestionsStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, SemoisBatchJobService service) {
        return new StepBuilder("creerSuggestionsStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.creerSuggestionBatch();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step nettoyerSuggestionsStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, SemoisBatchJobService service) {
        return new StepBuilder("nettoyerSuggestionsStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.nettoyerSuggestionsObsoletes();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    @Bean
    public Step avoirExpirationStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, AvoirExpirationJob service) {
        return new StepBuilder("avoirExpirationStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.expireAvoirsEchus();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }

    /**
     * Ventes en attente d'un jour passé et devis de plus de 3 mois. Le job ouvre une transaction par
     * vente (REQUIRES_NEW) : un échec est compté et journalisé, il n'annule pas l'étape.
     */
    @Bean
    public Step purgeVentesEnAttenteStep(
            JobRepository jobRepository, PlatformTransactionManager txManager, PurgeVentesEnAttenteJob service) {
        return new StepBuilder("purgeVentesEnAttenteStep", jobRepository)
                .tasklet(
                        (c, ctx) -> {
                            service.purgerVentesEnAttente();
                            return RepeatStatus.FINISHED;
                        },
                        txManager)
                .build();
    }
}
