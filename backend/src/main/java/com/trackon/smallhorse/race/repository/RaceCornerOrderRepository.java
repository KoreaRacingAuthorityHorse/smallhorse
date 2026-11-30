package com.trackon.smallhorse.race.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.trackon.smallhorse.race.domain.RaceCornerOrder;
import com.trackon.smallhorse.race.domain.RaceCornerOrderId;

public interface RaceCornerOrderRepository extends JpaRepository<RaceCornerOrder, RaceCornerOrderId> {
    List<RaceCornerOrder> findAllByRaceIdOrderByCheckpointAsc(Long raceId);
}
