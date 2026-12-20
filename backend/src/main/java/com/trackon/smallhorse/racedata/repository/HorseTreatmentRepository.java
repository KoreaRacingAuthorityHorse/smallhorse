package com.trackon.smallhorse.racedata.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.racedata.entity.HorseTreatment;

public interface HorseTreatmentRepository extends JpaRepository<HorseTreatment, Long> {

    /** 최근 진료 3건, 최신순. */
    List<HorseTreatment> findTop3ByHrNoOrderByTreatedOnDesc(String hrNo);
}
