package com.trackon.smallhorse.race.repository;

import java.util.List;
import java.util.Collection;
import java.time.LocalDate;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.trackon.smallhorse.race.domain.RaceEntry;
import com.trackon.smallhorse.race.domain.RaceEntryId;

public interface RaceEntryRepository extends JpaRepository<RaceEntry, RaceEntryId> {
    List<RaceEntry> findAllByRace_RaceIdOrderByChulNoAsc(Long raceId);
    List<RaceEntry> findAllByRace_RaceIdIn(Collection<Long> raceIds);
    List<RaceEntry> findAllByRace_RaceIdInOrderByRace_RaceIdAscChulNoAsc(Collection<Long> raceIds);

    @Query(value = """
        select ranked.hr_no as "horseId", ranked.race_date as "raceDate",
               ranked.venue as "venue", ranked.race_no as "raceNo",
               ranked.distance_m as "distanceM", ranked.finish_pos as "finishPosition",
               ranked.finish_time as "finishTime", ranked.win_odds as "winOdds"
        from (
            select re.hr_no, r.race_date, rc.name as venue, r.race_no, r.distance_m,
                   re.finish_pos, re.finish_time, re.win_odds,
                   row_number() over (
                partition by re.hr_no
                order by r.race_date desc, r.race_no desc
            ) as recent_rank
            from racing.race_entry re
            join racing.race r on r.race_id = re.race_id
            join racing.racecourse rc on rc.meet_code = r.meet_code
            where re.hr_no in (:horseIds)
              and (r.race_date < :raceDate or
                   (r.race_date = :raceDate and r.meet_code = :meetCode and r.race_no < :raceNo))
              and r.is_final = true
              and r.status = 'FINISHED'
              and re.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
        ) ranked
        where ranked.recent_rank <= 5
        order by ranked.hr_no, ranked.recent_rank
        """, nativeQuery = true)
    List<RecentRaceProjection> findRecentFinalRacesForHorses(@Param("horseIds") Collection<String> horseIds,
            @Param("raceDate") LocalDate raceDate, @Param("meetCode") Short meetCode,
            @Param("raceNo") Short raceNo);
}
