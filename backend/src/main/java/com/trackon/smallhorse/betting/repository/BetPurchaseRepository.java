package com.trackon.smallhorse.betting.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.trackon.smallhorse.betting.domain.BetPurchase;

public interface BetPurchaseRepository extends JpaRepository<BetPurchase, UUID> {
    Optional<BetPurchase> findByUserIdAndIdempotencyKey(long userId, String idempotencyKey);
}
