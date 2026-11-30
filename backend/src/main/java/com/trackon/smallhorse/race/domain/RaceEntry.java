package com.trackon.smallhorse.race.domain;

import com.trackon.smallhorse.race.domain.EntryStatus;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "race_entry", schema = "racing")
@IdClass(RaceEntryId.class)
public class RaceEntry {
    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "race_id", nullable = false)
    private Race race;

    @Id
    @Column(name = "chul_no", nullable = false)
    private Short chulNo;


    @Column(name = "horse_name", nullable = false)
    private String horseName;

    @Column(name = "hr_no")
    private String horseId;

    @Column(name = "jockey_name")
    private String jockeyName;

    @Column(name = "tr_no")
    private String trainerId;

    @Column(name = "trainer_name")
    private String trainerName;

    @Column(name = "owner_name")
    private String ownerName;

    @Column(name = "sex")
    private String sex;

    @Column(name = "age")
    private Short age;

    @Column(name = "birth_country")
    private String birthCountry;

    @Column(name = "rating")
    private Integer rating;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "status_code", nullable = false)
    private EntryStatus entryStatus;

    @Column(name = "win_odds", precision = 7, scale = 1)
    private BigDecimal winOdds;

    @Column(name = "carried_kg", precision = 4, scale = 1)
    private BigDecimal carriedKg;

    @Column(name = "body_weight_kg")
    private Short bodyWeightKg;

    @Column(name = "body_weight_delta")
    private Short bodyWeightDelta;

    @Column(name = "equipment")
    private String equipment;

    @Column(name = "finish_pos")
    private Short finishPosition;

    @Column(name = "finish_time", precision = 6, scale = 1)
    private BigDecimal finishTime;

    @Column(name = "margin_raw")
    private String margin;

    @Column(name = "place_odds", precision = 7, scale = 1)
    private BigDecimal placeOdds;

    @Column(name = "popularity_rank")
    private Short popularityRank;

    @Column(name = "s1f_time", precision = 5, scale = 1)
    private BigDecimal s1fTime;

    @Column(name = "last3f_time", precision = 5, scale = 1)
    private BigDecimal last3fTime;

    @Column(name = "last1f_time", precision = 5, scale = 1)
    private BigDecimal last1fTime;

    protected RaceEntry() {}

    public Race getRace() { return race; }
    public Short getChulNo() { return chulNo; }
    public String getHorseName() { return horseName; }
    public String getHorseId() { return horseId; }
    public String getJockeyName() { return jockeyName; }
    public String getTrainerId() { return trainerId; }
    public String getTrainerName() { return trainerName; }
    public String getOwnerName() { return ownerName; }
    public String getSex() { return sex; }
    public Short getAge() { return age; }
    public String getBirthCountry() { return birthCountry; }
    public Integer getRating() { return rating; }
    public EntryStatus getEntryStatus() { return entryStatus; }
    public BigDecimal getWinOdds() { return winOdds; }
    public BigDecimal getCarriedKg() { return carriedKg; }
    public Short getBodyWeightKg() { return bodyWeightKg; }
    public Short getBodyWeightDelta() { return bodyWeightDelta; }
    public String getEquipment() { return equipment; }
    public Short getFinishPosition() { return finishPosition; }
    public BigDecimal getFinishTime() { return finishTime; }
    public String getMargin() { return margin; }
    public BigDecimal getPlaceOdds() { return placeOdds; }
    public Short getPopularityRank() { return popularityRank; }
    public BigDecimal getS1fTime() { return s1fTime; }
    public BigDecimal getLast3fTime() { return last3fTime; }
    public BigDecimal getLast1fTime() { return last1fTime; }
}
