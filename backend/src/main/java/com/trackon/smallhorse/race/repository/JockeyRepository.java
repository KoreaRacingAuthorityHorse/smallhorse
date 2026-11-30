package com.trackon.smallhorse.race.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.trackon.smallhorse.race.domain.Jockey;

public interface JockeyRepository extends JpaRepository<Jockey, String> {
    @Query("select j from Jockey j where (:query is null or lower(j.name) like lower(concat('%', :query, '%'))) and (:meet is null or j.homeMeet = :meet)")
    Page<Jockey> search(@Param("query") String query, @Param("meet") Short meet, Pageable pageable);
}
