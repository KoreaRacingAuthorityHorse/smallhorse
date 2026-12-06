package com.trackon.smallhorse.race;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** racing.bet_pool(승식) 읽기 전용 매핑. */
@Entity
@Immutable
@Table(name = "bet_pool", schema = "racing")
public class BetPool {

    @Id
    @Column(name = "pool_code")
    private String poolCode;

    @Column(name = "sort_order")
    private Integer sortOrder;

    protected BetPool() {
    }

    public String getPoolCode() {
        return poolCode;
    }

    public Integer getSortOrder() {
        return sortOrder;
    }
}
