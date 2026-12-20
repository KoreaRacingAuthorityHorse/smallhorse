package com.trackon.smallhorse.racedata.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.racedata.entity.RaceCornerOrder;

public interface RaceCornerOrderRepository extends JpaRepository<RaceCornerOrder, RaceCornerOrder.Pk> {

    List<RaceCornerOrder> findByRaceId(long raceId);
}
