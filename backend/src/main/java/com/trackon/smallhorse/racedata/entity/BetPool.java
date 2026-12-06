package com.trackon.smallhorse.racedata.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** racing.bet_pool(승식) 읽기 전용 매핑. */
@Entity
@Immutable
@Table(name = "bet_pool", schema = "racing")
public class BetPool {

    @Id
    @Column(name = "pool_code", columnDefinition = "text")
    private String poolCode;

    @Column(name = "sort_order", columnDefinition = "int2")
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
