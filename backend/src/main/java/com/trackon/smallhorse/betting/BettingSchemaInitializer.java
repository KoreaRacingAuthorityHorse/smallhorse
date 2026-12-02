package com.trackon.smallhorse.betting;

import javax.sql.DataSource;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;

/** Applies the idempotent betting schema scripts after Hibernate has initialized application-owned tables. */
@Component
public class BettingSchemaInitializer implements ApplicationRunner {
    private final DataSource dataSource;

    public BettingSchemaInitializer(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void run(ApplicationArguments args) {
        ResourceDatabasePopulator scripts = new ResourceDatabasePopulator(
                new ClassPathResource("db/migration/V1__purchase_and_points.sql"));
        scripts.execute(dataSource);
    }
}
