package com.trackon.smallhorse.racedata.entity;

import java.io.Serializable;
import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** racing.race_odds(승식별 모든 조합의 확정 배당) 읽기 전용 매핑. */
@Entity
@Immutable
@Table(name = "race_odds", schema = "racing")
@IdClass(RaceOdds.Pk.class)
public class RaceOdds {

    public record Pk(Long raceId, String poolCode, String combination) implements Serializable {
    }

    @Id
    @Column(name = "race_id")
    private Long raceId;

    @Id
    @Column(name = "pool_code", columnDefinition = "text")
    private String poolCode;

    @Id
    @Column(name = "combination", columnDefinition = "text")
    private String combination;

    @Column(name = "odds", precision = 9, scale = 1)
    private BigDecimal odds;

    protected RaceOdds() {
    }

    public Long getRaceId() {
        return raceId;
    }

    public String getPoolCode() {
        return poolCode;
    }

    public String getCombination() {
        return combination;
    }

    public BigDecimal getOdds() {
        return odds;
    }
}
