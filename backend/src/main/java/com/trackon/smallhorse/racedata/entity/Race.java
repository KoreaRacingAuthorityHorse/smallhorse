package com.trackon.smallhorse.racedata.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/**
 * racing.race 읽기 전용 매핑. 화면에 쓰는 컬럼만 둔다.
 * 연관관계 없이 meetCode 만 들고 있어, ddl-auto 가 racing 스키마에 제약조건 등을 만들지 않는다.
 */
@Entity
@Immutable
@Table(name = "race", schema = "racing")
public class Race {

    @Id
    @Column(name = "race_id")
    private Long raceId;

    @Column(name = "meet_code", columnDefinition = "int2")
    private Integer meetCode;

    @Column(name = "race_date")
    private LocalDate raceDate;

    @Column(name = "race_no", columnDefinition = "int2")
    private Integer raceNo;

    @Column(name = "status", columnDefinition = "text")
    private String status;

    @Column(name = "race_name", columnDefinition = "text")
    private String raceName;

    @Column(name = "distance_m")
    private Integer distanceM;

    @Column(name = "grade_raw", columnDefinition = "text")
    private String gradeRaw;

    @Column(name = "scheduled_start")
    private OffsetDateTime scheduledStart;

    @Column(name = "age_cond", columnDefinition = "text")
    private String ageCond;

    @Column(name = "weight_rule", columnDefinition = "text")
    private String weightRule;

    @Column(name = "origin_cond", columnDefinition = "text")
    private String originCond;

    @Column(name = "prize_1st")
    private Long prize1st;

    @Column(name = "track_state", columnDefinition = "text")
    private String trackState;

    @Column(name = "water_pct", precision = 4, scale = 1)
    private BigDecimal waterPct;

    @Column(name = "weather", columnDefinition = "text")
    private String weather;

    protected Race() {
    }

    public Long getRaceId() {
        return raceId;
    }

    public Integer getMeetCode() {
        return meetCode;
    }

    public LocalDate getRaceDate() {
        return raceDate;
    }

    public Integer getRaceNo() {
        return raceNo;
    }

    public String getStatus() {
        return status;
    }

    public String getRaceName() {
        return raceName;
    }

    public Integer getDistanceM() {
        return distanceM;
    }

    public String getGradeRaw() {
        return gradeRaw;
    }

    public OffsetDateTime getScheduledStart() {
        return scheduledStart;
    }

    public String getAgeCond() {
        return ageCond;
    }

    public String getWeightRule() {
        return weightRule;
    }

    public String getOriginCond() {
        return originCond;
    }

    public Long getPrize1st() {
        return prize1st;
    }

    public String getTrackState() {
        return trackState;
    }

    public BigDecimal getWaterPct() {
        return waterPct;
    }

    public String getWeather() {
        return weather;
    }
}
