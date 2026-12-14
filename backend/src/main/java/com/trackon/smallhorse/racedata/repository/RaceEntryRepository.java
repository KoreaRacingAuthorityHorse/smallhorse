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

    /** 결과가 나온 경주에 출주한 적 있는 기수번호. */
    @Query("""
            select distinct e.jkNo from RaceEntry e join Race r on r.raceId = e.raceId
            where e.jkNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded
            """)
    List<String> findJockeyNosWithRuns(@Param("excluded") Collection<String> excluded);

    /** 결과가 나온 경주에 출주한 적 있는 조교사번호. */
    @Query("""
            select distinct e.trNo from RaceEntry e join Race r on r.raceId = e.raceId
            where e.trNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded
            """)
    List<String> findTrainerNosWithRuns(@Param("excluded") Collection<String> excluded);

    /** 기수의 최근 경기 [경주일, 경마장코드, 경주번호, 마명, 도착순위]. 결과가 나온 경주만, 최신순. */
    @Query("""
            select r.raceDate, r.meetCode, r.raceNo, e.horseName, e.finishPos
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.jkNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findRecentByJockey(@Param("no") String no, @Param("excluded") Collection<String> excluded,
                                      Pageable pageable);

    /** 조교사의 최근 출주 [경주일, 경마장코드, 경주번호, 마명, 도착순위]. 결과가 나온 경주만, 최신순. */
    @Query("""
            select r.raceDate, r.meetCode, r.raceNo, e.horseName, e.finishPos
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.trNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findRecentByTrainer(@Param("no") String no, @Param("excluded") Collection<String> excluded,
                                       Pageable pageable);

    /** 기수의 출주 이력 [경주일, 거리, 도착순위, 인기순위, 단승배당, 마번, 마명]. 결과가 나온 경주만, 최신순. */
    @Query("""
            select r.raceDate, r.distanceM, e.finishPos, e.popularityRank, e.winOdds, e.hrNo, e.horseName
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.jkNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findRunsByJockey(@Param("no") String no, @Param("excluded") Collection<String> excluded);

    /** 조교사의 출주 이력. 컬럼은 findRunsByJockey 와 같다. */
    @Query("""
            select r.raceDate, r.distanceM, e.finishPos, e.popularityRank, e.winOdds, e.hrNo, e.horseName
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.trNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findRunsByTrainer(@Param("no") String no, @Param("excluded") Collection<String> excluded);

    /** 기수별·인기순위별 [기수번호, 인기순위, 출주, 1착]. 결과가 나온 출주만. 기수 상세의 비교군 평균용. */
    @Query("""
            select e.jkNo, e.popularityRank, count(e), coalesce(sum(case when e.finishPos = 1 then 1 else 0 end), 0)
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.jkNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded
              and e.popularityRank is not null and e.finishPos is not null
            group by e.jkNo, e.popularityRank
            """)
    List<Object[]> countByJockeyPopularity(@Param("excluded") Collection<String> excluded);

    /** 기수별·경주거리별 [기수번호, 거리, 출주, 1착]. */
    @Query("""
            select e.jkNo, r.distanceM, count(e), coalesce(sum(case when e.finishPos = 1 then 1 else 0 end), 0)
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.jkNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded and e.finishPos is not null
            group by e.jkNo, r.distanceM
            """)
    List<Object[]> countByJockeyDistance(@Param("excluded") Collection<String> excluded);

    /** 조교사별·인기순위별 [조교사번호, 인기순위, 출주, 1착]. */
    @Query("""
            select e.trNo, e.popularityRank, count(e), coalesce(sum(case when e.finishPos = 1 then 1 else 0 end), 0)
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.trNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded
              and e.popularityRank is not null and e.finishPos is not null
            group by e.trNo, e.popularityRank
            """)
    List<Object[]> countByTrainerPopularity(@Param("excluded") Collection<String> excluded);

    /** 조교사별·경주거리별 [조교사번호, 거리, 출주, 1착]. */
    @Query("""
            select e.trNo, r.distanceM, count(e), coalesce(sum(case when e.finishPos = 1 then 1 else 0 end), 0)
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.trNo is not null and r.status = 'FINISHED' and e.statusCode not in :excluded and e.finishPos is not null
            group by e.trNo, r.distanceM
            """)
    List<Object[]> countByTrainerDistance(@Param("excluded") Collection<String> excluded);

    /** 말의 최근 경기 [경주일, 경마장코드, 경주번호, 거리, 도착순위, 기수명, 기록(초), 마체중]. 결과가 나온 경주만, 최신순. */
    @Query("""
            select r.raceDate, r.meetCode, r.raceNo, r.distanceM, e.finishPos, e.jockeyName, e.finishTime, e.bodyWeightKg
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.hrNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findRecentByHorse(@Param("no") String no, @Param("excluded") Collection<String> excluded,
                                     Pageable pageable);

    /** 말의 가장 최근 출전 [RaceEntry, 경주일, 경마장코드, 경주번호]. 예정 경주 포함, 최신순. */
    @Query("""
            select e, r.raceDate, r.meetCode, r.raceNo
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.hrNo = :no and e.statusCode not in :excluded
            order by r.raceDate desc, r.raceNo desc
            """)
    List<Object[]> findLatestByHorse(@Param("no") String no, @Param("excluded") Collection<String> excluded,
                                     Pageable pageable);

    /** 기준일 이후 결과가 나온 경주의 [출주, 1착, 2착, 3착]. 한 줄이 나온다. */
    @Query("""
            select count(e),
                   coalesce(sum(case when e.finishPos = 1 then 1 else 0 end), 0),
                   coalesce(sum(case when e.finishPos = 2 then 1 else 0 end), 0),
                   coalesce(sum(case when e.finishPos = 3 then 1 else 0 end), 0)
            from RaceEntry e join Race r on r.raceId = e.raceId
            where e.hrNo = :no and r.status = 'FINISHED' and e.statusCode not in :excluded and r.raceDate >= :since
            """)
    List<Object[]> countHorseSince(@Param("no") String no, @Param("excluded") Collection<String> excluded,
                                   @Param("since") java.time.LocalDate since);
}
