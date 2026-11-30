package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "race_payout", schema = "racing")
@IdClass(RacePayoutId.class)
public class RacePayout {
    @Id @Column(name = "race_id") private Long raceId;
    @Id @Column(name = "pool_code") private String poolCode;
    @Id @Column(name = "hit_no") private Short hitNo;
    @Column(name = "combination") private String combination;
    @Column(name = "odds", precision = 9, scale = 1) private BigDecimal odds;
    protected RacePayout() {}
    public Long getRaceId() { return raceId; }
    public String getPoolCode() { return poolCode; }
    public Short getHitNo() { return hitNo; }
    public String getCombination() { return combination; }
    public BigDecimal getOdds() { return odds; }
}
