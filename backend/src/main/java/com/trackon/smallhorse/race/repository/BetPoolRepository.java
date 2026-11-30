package com.trackon.smallhorse.race.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.trackon.smallhorse.race.domain.BetPool;

public interface BetPoolRepository extends JpaRepository<BetPool, String> {}
