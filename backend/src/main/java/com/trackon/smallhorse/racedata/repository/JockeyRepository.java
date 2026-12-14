package com.trackon.smallhorse.racedata.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.racedata.entity.Jockey;

public interface JockeyRepository extends JpaRepository<Jockey, String> {

    /** 통산 출주 기록이 있는 사람. 경마장 필터와 정렬은 화면에서 한다. */
    List<Jockey> findByStartsTotalGreaterThan(int starts);
}
