package com.kobe.warehouse.batch.semois;

import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.enumeration.Status;
import com.kobe.warehouse.domain.enumeration.TypeProduit;
import jakarta.persistence.EntityManagerFactory;
import java.util.Map;
import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.infrastructure.item.database.JpaPagingItemReader;
import org.springframework.batch.infrastructure.item.database.builder.JpaPagingItemReaderBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Recalcul SEMOIS par chunks — {@code recalculateSemoisChunkStep}, étape du pipeline quotidien, et
 * {@code semoisCalculationJob} pour une exécution isolée.
 *
 * <p>Ce que le chunk apporte sur un tasklet : reprise depuis le dernier chunk validé en cas
 * d'échec, et skip/retry déclaratifs par item.
 */
@Configuration
public class SemoisCalculationJobConfig {

    @Value("${pharma-smart.batch.chunk-size:100}")
    private int chunkSize;

    @Bean
    public Job semoisCalculationJob(JobRepository jobRepository, Step recalculateSemoisChunkStep) {
        return new JobBuilder("semoisCalculationJob", jobRepository)
                .preventRestart()
                .start(recalculateSemoisChunkStep)
                .build();
    }

    @Bean
    public Step recalculateSemoisChunkStep(
            JobRepository jobRepository,
            PlatformTransactionManager txManager,
            JpaPagingItemReader<Produit> semoisProduitReader,
            SemoisItemProcessor semoisItemProcessor,
            SemoisItemWriter semoisItemWriter) {
        return new StepBuilder("recalculateSemoisChunkStep", jobRepository)
                .<Produit, Produit>chunk(chunkSize)
                .transactionManager(txManager)
                .reader(semoisProduitReader)
                .processor(semoisItemProcessor)
                .writer(semoisItemWriter)
                .faultTolerant()
                .skip(Exception.class)
                .skipLimit(50)
                .listener(new SemoisSkipListener())
                .build();
    }

    @Bean
    @StepScope
    public JpaPagingItemReader<Produit> semoisProduitReader(EntityManagerFactory emf) {
        return new JpaPagingItemReaderBuilder<Produit>()
                .name("semoisProduitReader")
                .entityManagerFactory(emf)
                .transacted(false)
                .parameterValues(Map.of("status", Status.ENABLE, "typeProduit", TypeProduit.PACKAGE))
                .queryString("""
                SELECT p FROM Produit p
                JOIN FETCH p.fournisseurProduitPrincipal fp
                WHERE p.status = :status
                  AND p.typeProduit = :typeProduit
                ORDER BY p.id
                """)
                .pageSize(chunkSize)
                .build();
    }
}
