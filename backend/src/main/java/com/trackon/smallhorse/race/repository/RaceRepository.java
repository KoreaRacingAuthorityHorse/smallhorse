package com.trackon.smallhorse.race.repository;

import java.util.Optional;
import java.util.List;
import java.time.LocalDate;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.Query;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.race.domain.Race;

public interface RaceRepository extends JpaRepository<Race, Long> {
    Optional<Race> findByRaceKey(String raceKey);
    @Query("select min(r.raceDate) from Race r")
    LocalDate findEarliestRaceDate();
    @Query("select max(r.raceDate) from Race r")
    LocalDate findLatestRaceDate();
    Page<Race> findAllByRaceDateBetweenAndRacecourse_MeetCodeAndStatusInOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(
        LocalDate fromDate, LocalDate toDate, Short meetCode, List<String> statuses, Pageable pageable);
    Page<Race> findAllByRaceDateBetweenAndRacecourse_MeetCodeOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(
        LocalDate fromDate, LocalDate toDate, Short meetCode, Pageable pageable);
    Page<Race> findAllByRaceDateBetweenAndStatusInOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(
        LocalDate fromDate, LocalDate toDate, List<String> statuses, Pageable pageable);
    Page<Race> findAllByRaceDateBetweenOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(
        LocalDate fromDate, LocalDate toDate, Pageable pageable);
}
