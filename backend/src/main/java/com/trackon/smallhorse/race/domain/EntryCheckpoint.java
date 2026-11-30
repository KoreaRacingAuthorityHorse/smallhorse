package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "entry_checkpoint", schema = "racing")
@IdClass(EntryCheckpointId.class)
public class EntryCheckpoint {
    @Id @Column(name = "race_id") private Long raceId;
    @Id @Column(name = "chul_no") private Short chulNo;
    @Id @Column(name = "checkpoint") private String checkpoint;
    @Column(name = "seq") private Short sequence;
    @Column(name = "meters_from_start") private Integer metersFromStart;
    @Column(name = "pass_rank") private Short passRank;
    @Column(name = "cum_time", precision = 6, scale = 1) private BigDecimal cumulativeTime;
    protected EntryCheckpoint() {}
    public Long getRaceId() { return raceId; }
    public Short getChulNo() { return chulNo; }
    public String getCheckpoint() { return checkpoint; }
    public Short getSequence() { return sequence; }
    public Integer getMetersFromStart() { return metersFromStart; }
    public Short getPassRank() { return passRank; }
    public BigDecimal getCumulativeTime() { return cumulativeTime; }
}
