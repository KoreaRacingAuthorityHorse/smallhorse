package com.trackon.smallhorse.race.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.trackon.smallhorse.race.domain.Trainer;

public interface TrainerRepository extends JpaRepository<Trainer, String> {
    @Query("select t from Trainer t where (:query is null or lower(t.name) like lower(concat('%', :query, '%'))) and (:meet is null or t.homeMeet = :meet)")
    Page<Trainer> search(@Param("query") String query, @Param("meet") Short meet, Pageable pageable);
}
