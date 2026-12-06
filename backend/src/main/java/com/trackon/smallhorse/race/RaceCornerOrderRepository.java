package com.trackon.smallhorse.race;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RaceCornerOrderRepository extends JpaRepository<RaceCornerOrder, RaceCornerOrder.Pk> {

    List<RaceCornerOrder> findByRaceId(long raceId);
}
