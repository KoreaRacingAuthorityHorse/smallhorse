package com.trackon.smallhorse.racedata.entity;

import java.io.Serializable;
import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** racing.race_entry(출전마 1두) 읽기 전용 매핑. 화면에 쓰는 컬럼만 둔다. */
@Entity
@Immutable
@Table(name = "race_entry", schema = "racing")
@IdClass(RaceEntry.Pk.class)
public class RaceEntry {

    public record Pk(Long raceId, Integer chulNo) implements Serializable {
    }

    @Id
    @Column(name = "race_id")
    private Long raceId;

    @Id
    @Column(name = "chul_no", columnDefinition = "int2")
    private Integer chulNo;

    @Column(name = "hr_no", columnDefinition = "text")
    private String hrNo;

    @Column(name = "horse_name", columnDefinition = "text")
    private String horseName;

    @Column(name = "jockey_name", columnDefinition = "text")
    private String jockeyName;

    @Column(name = "trainer_name", columnDefinition = "text")
    private String trainerName;

    @Column(name = "owner_name", columnDefinition = "text")
    private String ownerName;

    @Column(name = "sex", columnDefinition = "text")
    private String sex;

    @Column(name = "age", columnDefinition = "int2")
    private Integer age;

    @Column(name = "birth_country", columnDefinition = "text")
    private String birthCountry;

    @Column(name = "rating")
    private Integer rating;

    @Column(name = "carried_kg", precision = 4, scale = 1)
    private BigDecimal carriedKg;

    @Column(name = "body_weight_kg", columnDefinition = "int2")
    private Integer bodyWeightKg;

    @Column(name = "body_weight_delta", columnDefinition = "int2")
    private Integer bodyWeightDelta;

    @Column(name = "equipment", columnDefinition = "text")
    private String equipment;

    @Column(name = "status_code", columnDefinition = "text")
    private String statusCode;

    @Column(name = "finish_pos", columnDefinition = "int2")
    private Integer finishPos;

    @Column(name = "finish_time", precision = 6, scale = 1)
    private BigDecimal finishTime;

    @Column(name = "margin_raw", columnDefinition = "text")
    private String marginRaw;

    @Column(name = "win_odds", precision = 7, scale = 1)
    private BigDecimal winOdds;

    @Column(name = "place_odds", precision = 7, scale = 1)
    private BigDecimal placeOdds;

    protected RaceEntry() {
    }

    public Long getRaceId() {
        return raceId;
    }

    public Integer getChulNo() {
        return chulNo;
    }

    public String getHrNo() {
        return hrNo;
    }

    public String getHorseName() {
        return horseName;
    }

    public String getJockeyName() {
        return jockeyName;
    }

    public String getTrainerName() {
        return trainerName;
    }

    public String getOwnerName() {
        return ownerName;
    }

    public String getSex() {
        return sex;
    }

    public Integer getAge() {
        return age;
    }

    public String getBirthCountry() {
        return birthCountry;
    }

    public Integer getRating() {
        return rating;
    }

    public BigDecimal getCarriedKg() {
        return carriedKg;
    }

    public Integer getBodyWeightKg() {
        return bodyWeightKg;
    }

    public Integer getBodyWeightDelta() {
        return bodyWeightDelta;
    }

    public String getEquipment() {
        return equipment;
    }

    public String getStatusCode() {
        return statusCode;
    }

    public Integer getFinishPos() {
        return finishPos;
    }

    public BigDecimal getFinishTime() {
        return finishTime;
    }

    public String getMarginRaw() {
        return marginRaw;
    }

    public BigDecimal getWinOdds() {
        return winOdds;
    }

    public BigDecimal getPlaceOdds() {
        return placeOdds;
    }
}
