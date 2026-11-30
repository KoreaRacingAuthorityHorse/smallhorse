package com.trackon.smallhorse.race.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "entry_career_snapshot", schema = "racing")
@IdClass(EntryCareerSnapshotId.class)
public class EntryCareerSnapshot {
    @Id @Column(name = "race_id") private Long raceId;
    @Id @Column(name = "chul_no") private Short chulNo;
    @Column(name = "hr_starts_total") private Integer horseStartsTotal;
    @Column(name = "hr_wins_total") private Integer horseWinsTotal;
    @Column(name = "hr_seconds_total") private Integer horseSecondsTotal;
    @Column(name = "hr_starts_1y") private Integer horseStartsLastYear;
    @Column(name = "hr_wins_1y") private Integer horseWinsLastYear;
    @Column(name = "hr_seconds_1y") private Integer horseSecondsLastYear;
    @Column(name = "jk_starts_total") private Integer jockeyStartsTotal;
    @Column(name = "jk_wins_total") private Integer jockeyWinsTotal;
    @Column(name = "jk_starts_1y") private Integer jockeyStartsLastYear;
    @Column(name = "jk_wins_1y") private Integer jockeyWinsLastYear;
    @Column(name = "tr_starts_total") private Integer trainerStartsTotal;
    @Column(name = "tr_wins_total") private Integer trainerWinsTotal;
    @Column(name = "tr_starts_1y") private Integer trainerStartsLastYear;
    @Column(name = "tr_wins_1y") private Integer trainerWinsLastYear;

    protected EntryCareerSnapshot() {}
    public Short getChulNo() { return chulNo; }
    public Integer getHorseStartsTotal() { return horseStartsTotal; }
    public Integer getHorseWinsTotal() { return horseWinsTotal; }
    public Integer getHorseSecondsTotal() { return horseSecondsTotal; }
    public Integer getHorseStartsLastYear() { return horseStartsLastYear; }
    public Integer getHorseWinsLastYear() { return horseWinsLastYear; }
    public Integer getHorseSecondsLastYear() { return horseSecondsLastYear; }
    public Integer getJockeyStartsTotal() { return jockeyStartsTotal; }
    public Integer getJockeyWinsTotal() { return jockeyWinsTotal; }
    public Integer getJockeyStartsLastYear() { return jockeyStartsLastYear; }
    public Integer getJockeyWinsLastYear() { return jockeyWinsLastYear; }
    public Integer getTrainerStartsTotal() { return trainerStartsTotal; }
    public Integer getTrainerWinsTotal() { return trainerWinsTotal; }
    public Integer getTrainerStartsLastYear() { return trainerStartsLastYear; }
    public Integer getTrainerWinsLastYear() { return trainerWinsLastYear; }
}
