package com.trackon.smallhorse.racedata.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.trackon.smallhorse.racedata.entity.EntryStatus;
import com.trackon.smallhorse.racedata.entity.RaceEntry;

public interface RaceEntryRepository extends JpaRepository<RaceEntry, RaceEntry.Pk> {

    /** 경주별 출전 두수 [raceId, count]. 취소·제외·무효 상태는 뺀다. */
    @Query("""
            select e.raceId, count(e) from RaceEntry e
            where e.raceId in :raceIds and e.statusCode not in :excluded
            group by e.raceId
            """)
    List<Object[]> countByRaceIdExcludingStatuses(@Param("raceIds") Collection<Long> raceIds,
                                                  @Param("excluded") Collection<String> excluded);

    /** 출전표 [RaceEntry, 상태 한글명], 마번 순. */
    @Query("""
            select e, s.nameKo from RaceEntry e
            join EntryStatus s on s.statusCode = e.statusCode
            where e.raceId = :raceId
            order by e.chulNo
            """)
    List<Object[]> findEntriesWithStatus(@Param("raceId") long raceId);

    /** 출전표의 단승 배당이 있는 말. 정렬·개수는 Pageable 로 정한다. */
    List<RaceEntry> findByRaceIdAndWinOddsIsNotNull(long raceId, Pageable pageable);

    /** 출전표의 연승 배당이 있는 말. 정렬·개수는 Pageable 로 정한다. */
    List<RaceEntry> findByRaceIdAndPlaceOddsIsNotNull(long raceId, Pageable pageable);
}
