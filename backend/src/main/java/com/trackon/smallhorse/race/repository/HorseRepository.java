package com.trackon.smallhorse.race.repository;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.trackon.smallhorse.race.domain.Horse;

public interface HorseRepository extends JpaRepository<Horse, String> {
    @Query("select h from Horse h where (:query is null or lower(h.name) like lower(concat('%', :query, '%'))) and (:meet is null or h.homeMeet = :meet)")
    Page<Horse> search(@Param("query") String query, @Param("meet") Short meet, Pageable pageable);
}
