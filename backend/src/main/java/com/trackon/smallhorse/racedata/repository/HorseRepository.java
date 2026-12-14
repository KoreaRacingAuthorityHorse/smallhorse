package com.trackon.smallhorse.racedata.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.racedata.entity.Horse;

public interface HorseRepository extends JpaRepository<Horse, String> {

    /** 통산 출주 기록이 있는 말. 경마장 필터와 정렬은 화면에서 한다. */
    List<Horse> findByStartsTotalGreaterThan(int starts);
}
