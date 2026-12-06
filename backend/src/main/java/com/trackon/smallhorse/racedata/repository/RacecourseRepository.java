package com.trackon.smallhorse.racedata.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.racedata.entity.Racecourse;

public interface RacecourseRepository extends JpaRepository<Racecourse, Integer> {
}
