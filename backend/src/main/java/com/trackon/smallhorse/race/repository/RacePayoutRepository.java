package com.trackon.smallhorse.race.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.trackon.smallhorse.race.domain.RacePayout;
import com.trackon.smallhorse.race.domain.RacePayoutId;

public interface RacePayoutRepository extends JpaRepository<RacePayout, RacePayoutId> {
    List<RacePayout> findAllByRaceIdOrderByPoolCodeAscHitNoAsc(Long raceId);
}
