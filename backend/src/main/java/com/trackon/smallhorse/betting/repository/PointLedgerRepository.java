package com.trackon.smallhorse.betting.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.betting.domain.PointLedger;

public interface PointLedgerRepository extends JpaRepository<PointLedger, Long> {}
