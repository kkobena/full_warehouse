package com.kobe.warehouse.batch.config;

import org.springframework.batch.core.launch.JobOperator;
import org.springframework.batch.core.launch.support.JobOperatorFactoryBean;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.SimpleAsyncTaskExecutor;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Lancement asynchrone des jobs du pipeline.
 *
 * <p>Les beans {@code passwordEncoder}, {@code javaTimeModule} et {@code objectMapper} ont été
 * retirés : ils dupliquaient à l'identique ceux de {@code SecurityConfiguration} et
 * {@code JacksonConfiguration}. Le module n'étant plus une application autonome mais une
 * bibliothèque de {@code pharmaSmart-app}, ces doublons portaient les mêmes noms de bean et
 * empêchaient le démarrage.
 */
@Configuration
public class BatchConfiguration {

    @Bean
    public JobOperator asyncJobOperator(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ApplicationContext applicationContext)
            throws Exception {

        JobOperatorFactoryBean factory = new JobOperatorFactoryBean();
        factory.setJobRepository(jobRepository);
        factory.setTransactionManager(transactionManager);
        factory.setTaskExecutor(new SimpleAsyncTaskExecutor("batch-"));
        factory.setApplicationContext(applicationContext);
        factory.afterPropertiesSet();
        return factory.getObject();
    }
}
