package com.trackon.smallhorse.racedata.repository;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.trackon.smallhorse.racedata.entity.Race;

public interface RaceRepository extends JpaRepository<Race, Long> {

    /** 경마장의 경주일(중복 없이, 오름차순). */
    @Query("select distinct r.raceDate from Race r where r.meetCode = :meet order by r.raceDate")
    List<LocalDate> findRaceDates(@Param("meet") int meet);

    List<Race> findByMeetCodeAndRaceDateOrderByRaceNo(int meetCode, LocalDate raceDate);
}
