package com.trackon.smallhorse.betting.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import com.trackon.smallhorse.betting.dto.BettingDtos.Line;

@Entity
@Table(schema = "racing", name = "bet_purchase")
public class BetPurchase {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "purchase_id", nullable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "idempotency_key", nullable = false, length = 100)
    private String idempotencyKey;

    @Column(name = "request_hash", nullable = false, length = 64)
    private String requestHash;

    @Column(name = "race_id", nullable = false)
    private long raceId;

    @Column(name = "race_key", nullable = false)
    private String raceKey;

    @Column(name = "race_kind", nullable = false)
    private String raceKind;

    @Column(name = "bet_kind")
    private String betKind;

    @Column(name = "total_stake", nullable = false)
    private long totalStake;

    @Column(nullable = false)
    private String status;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private List<Line> payload;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    protected BetPurchase() {}

    public BetPurchase(long userId, String idempotencyKey, String requestHash, long raceId,
                       String raceKey, String raceKind, String betKind, long totalStake,
                       List<Line> payload) {
        this.userId = userId;
        this.idempotencyKey = idempotencyKey;
        this.requestHash = requestHash;
        this.raceId = raceId;
        this.raceKey = raceKey;
        this.raceKind = raceKind;
        this.betKind = betKind;
        this.totalStake = totalStake;
        this.status = "PENDING";
        this.payload = payload;
    }

    public UUID getId() { return id; }
    public long getUserId() { return userId; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public String getRequestHash() { return requestHash; }
    public long getRaceId() { return raceId; }
    public String getRaceKey() { return raceKey; }
    public String getRaceKind() { return raceKind; }
    public String getBetKind() { return betKind; }
    public long getTotalStake() { return totalStake; }
    public String getStatus() { return status; }
    public List<Line> getPayload() { return payload; }
    public Instant getCreatedAt() { return createdAt; }
}
