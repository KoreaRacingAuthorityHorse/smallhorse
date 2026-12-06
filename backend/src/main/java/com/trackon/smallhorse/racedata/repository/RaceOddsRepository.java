package com.trackon.smallhorse.racedata.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.trackon.smallhorse.racedata.entity.BetPool;
import com.trackon.smallhorse.racedata.entity.RaceOdds;

public interface RaceOddsRepository extends JpaRepository<RaceOdds, RaceOdds.Pk> {

    List<RaceOdds> findByRaceIdAndPoolCode(long raceId, String poolCode, Pageable pageable);

    /** 이 경주에 배당이 있는 승식 코드. 승식 정렬 순서대로. */
    @Query("""
            select o.poolCode from RaceOdds o
            join BetPool b on b.poolCode = o.poolCode
            where o.raceId = :raceId
            group by o.poolCode, b.sortOrder
            order by b.sortOrder
            """)
    List<String> findPoolCodes(@Param("raceId") long raceId);
}
