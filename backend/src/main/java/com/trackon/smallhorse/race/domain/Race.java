package com.trackon.smallhorse.race.domain;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.hibernate.annotations.Generated;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "race", schema = "racing")
public class Race {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "race_id")
    private Long raceId;

    @Generated
    @Column(name = "race_key", insertable = false, updatable = false, unique = true)
    private String raceKey;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "meet_code", nullable = false)
    private Racecourse racecourse;

    @Column(name = "race_date", nullable = false)
    private LocalDate raceDate;

    @Column(name = "race_no", nullable = false)
    private Short raceNo;

    @Column(nullable = false)
    private String status;

    @Column(name = "distance_m", nullable = false)
    private Integer distanceM;

    @Column(name = "grade_raw")
    private String gradeRaw;

    @Column(name = "race_name")
    private String raceName;

    @Column(name = "age_cond")
    private String ageCondition;

    @Column(name = "sex_cond")
    private String sexCondition;

    @Column(name = "origin_cond")
    private String originCondition;

    @Column(name = "weight_rule")
    private String weightRule;

    @Column(name = "weather")
    private String weather;

    @Column(name = "track_state")
    private String trackState;

    @Column(name = "water_pct")
    private java.math.BigDecimal waterPct;

    @Column(name = "is_final", nullable = false)
    private boolean finalResult;

    @Column(name = "prize_1st")
    private Long firstPrize;

    @Column(name = "scheduled_start")
    private OffsetDateTime scheduledStart;

    @Column(name = "n_entries")
    private Short nEntries;

    @Column(name = "n_starters")
    private Short nStarters;

    protected Race() {}

    public Long getRaceId() { return raceId; }
    public String getRaceKey() { return raceKey; }
    public Racecourse getRacecourse() { return racecourse; }
    public LocalDate getRaceDate() { return raceDate; }
    public Short getRaceNo() { return raceNo; }
    public String getStatus() { return status; }
    public Integer getDistanceM() { return distanceM; }
    public String getGradeRaw() { return gradeRaw; }
    public String getRaceName() { return raceName; }
    public String getAgeCondition() { return ageCondition; }
    public String getSexCondition() { return sexCondition; }
    public String getOriginCondition() { return originCondition; }
    public String getWeightRule() { return weightRule; }
    public String getWeather() { return weather; }
    public String getTrackState() { return trackState; }
    public java.math.BigDecimal getWaterPct() { return waterPct; }
    public boolean isFinalResult() { return finalResult; }
    public Long getFirstPrize() { return firstPrize; }
    public OffsetDateTime getScheduledStart() { return scheduledStart; }
    public Short getNEntries() { return nEntries; }
    public Short getNStarters() { return nStarters; }
}
