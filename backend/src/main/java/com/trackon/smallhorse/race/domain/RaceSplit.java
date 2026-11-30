package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "race_split", schema = "racing")
@IdClass(RaceSplitId.class)
public class RaceSplit {
    @Id @Column(name = "race_id") private Long raceId;
    @Id @Column(name = "furlong") private Short furlong;
    @Column(name = "meters") private Integer meters;
    @Column(name = "split_time", precision = 5, scale = 1) private BigDecimal splitTime;
    @Column(name = "cum_time", precision = 6, scale = 1) private BigDecimal cumulativeTime;
    protected RaceSplit() {}
    public Long getRaceId() { return raceId; }
    public Short getFurlong() { return furlong; }
    public Integer getMeters() { return meters; }
    public BigDecimal getSplitTime() { return splitTime; }
    public BigDecimal getCumulativeTime() { return cumulativeTime; }
}
