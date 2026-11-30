package com.trackon.smallhorse.race.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.trackon.smallhorse.race.domain.RaceSplit;
import com.trackon.smallhorse.race.domain.RaceSplitId;

public interface RaceSplitRepository extends JpaRepository<RaceSplit, RaceSplitId> {
    List<RaceSplit> findAllByRaceIdOrderByFurlongAsc(Long raceId);
}
