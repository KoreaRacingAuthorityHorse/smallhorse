package com.trackon.smallhorse.race.repository;

import java.util.List;
import java.util.Collection;
import java.time.LocalDate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.trackon.smallhorse.race.domain.EntryCheckpoint;
import com.trackon.smallhorse.race.domain.EntryCheckpointId;

public interface EntryCheckpointRepository extends JpaRepository<EntryCheckpoint, EntryCheckpointId> {
    List<EntryCheckpoint> findAllByRaceIdInOrderBySequenceAsc(Collection<Long> raceIds);

    @Query(value = """
        with eligible as (
            select re.race_id, re.chul_no, re.hr_no, r.race_date, r.race_no,
                   row_number() over (partition by re.hr_no order by r.race_date desc, r.race_no desc) race_rank
            from racing.race_entry re
            join racing.race r on r.race_id = re.race_id
            where re.hr_no in (:horseIds)
              and (r.race_date < :raceDate or
                   (r.race_date = :raceDate and r.meet_code = :meetCode and r.race_no < :raceNo))
              and r.is_final = true and r.status = 'FINISHED'
              and re.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
        ), recent as (
            select * from eligible where race_rank <= 5
        ), starters as (
            select race_id, count(*) starter_count
            from racing.race_entry
            where status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
            group by race_id
        ), early_points as (
            select recent.hr_no, recent.race_id, recent.race_rank,
                   cp.pass_rank, starters.starter_count
            from recent
            join racing.entry_checkpoint cp
              on cp.race_id = recent.race_id and cp.chul_no = recent.chul_no
            join starters on starters.race_id = recent.race_id
            where cp.pass_rank is not null
              and (cp.seq = 1 or cp.seq = (
                  select min(cp2.seq) from racing.entry_checkpoint cp2
                  where cp2.race_id = cp.race_id and cp2.chul_no = cp.chul_no and cp2.seq > 1
              ))
              and starters.starter_count > 1
        ), per_race as (
            select hr_no, race_id, race_rank,
                   avg((pass_rank - 1)::numeric / (starter_count - 1)) early_position_percentile
            from early_points
            group by hr_no, race_id, race_rank
        )
        select hr_no as "horseId", early_position_percentile as "earlyPositionPercentile"
        from per_race
        order by hr_no, race_rank
        """, nativeQuery = true)
    List<RunningStyleProjection> findRecentEarlyPositionObservations(
            @Param("horseIds") Collection<String> horseIds,
            @Param("raceDate") LocalDate raceDate,
            @Param("meetCode") Short meetCode,
            @Param("raceNo") Short raceNo);
}
