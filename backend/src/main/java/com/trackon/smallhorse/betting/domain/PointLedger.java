package com.trackon.smallhorse.betting.domain;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(schema = "racing", name = "point_ledger")
public class PointLedger {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ledger_id", nullable = false)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "purchase_id")
    private UUID purchaseId;

    @Column(nullable = false)
    private long delta;

    @Column(name = "balance_after", nullable = false)
    private long balanceAfter;

    @Column(name = "transaction_type", nullable = false)
    private String transactionType;

    @Column(name = "reference_type", nullable = false)
    private String referenceType;

    @Column(name = "reference_id", nullable = false)
    private String referenceId;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    protected PointLedger() {}

    public PointLedger(long userId, long delta, long balanceAfter, String transactionType,
                       String referenceType, String referenceId) {
        this(userId, null, delta, balanceAfter, transactionType, referenceType, referenceId);
    }

    public PointLedger(long userId, UUID purchaseId, long delta, long balanceAfter, String transactionType,
                       String referenceType, String referenceId) {
        this.userId = userId;
        this.purchaseId = purchaseId;
        this.delta = delta;
        this.balanceAfter = balanceAfter;
        this.transactionType = transactionType;
        this.referenceType = referenceType;
        this.referenceId = referenceId;
    }

    public Long getId() { return id; }
    public long getUserId() { return userId; }
    public UUID getPurchaseId() { return purchaseId; }
    public long getDelta() { return delta; }
    public long getBalanceAfter() { return balanceAfter; }
    public String getTransactionType() { return transactionType; }
    public String getReferenceType() { return referenceType; }
    public String getReferenceId() { return referenceId; }
    public Instant getCreatedAt() { return createdAt; }
}
