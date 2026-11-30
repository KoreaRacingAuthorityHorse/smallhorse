package com.trackon.smallhorse.race.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.trackon.smallhorse.race.domain.Owner;

public interface OwnerRepository extends JpaRepository<Owner, String> {
    @Query("select o from Owner o where (:query is null or lower(o.name) like lower(concat('%', :query, '%'))) and (:meet is null or o.homeMeet = :meet)")
    Page<Owner> search(@Param("query") String query, @Param("meet") Short meet, Pageable pageable);
}
