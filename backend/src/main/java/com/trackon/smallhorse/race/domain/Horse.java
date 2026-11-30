package com.trackon.smallhorse.race.domain;

import java.time.LocalDate;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Formula;

@Entity @Table(name = "horse", schema = "racing")
public class Horse {
    @Id @Column(name = "hr_no") private String id;
    private String name;
    @Column(name = "name_en") private String nameEn;
    private String sex;
    @Column(name = "birth_date") private LocalDate birthDate;
    @Column(name = "birth_country") private String birthCountry;
    @Column(name = "home_meet") private Short homeMeet;
    @Column(name = "sire_hr_no") private String sireId;
    @Column(name = "sire_name") private String sireName;
    @Column(name = "dam_hr_no") private String damId;
    @Column(name = "dam_name") private String damName;
    private String grade;
    private Integer rating;
    @Column(name = "trainer_no") private String trainerId;
    @Column(name = "owner_no") private String ownerId;
    @Column(name = "purchase_price") private Long purchasePrice;
    @Column(name = "purchase_note") private String purchaseNote;
    @Column(name = "is_active") private Boolean active;
    @Column(name = "starts_total") private Integer startsTotal;
    @Column(name = "wins_total") private Integer winsTotal;
    @Formula("case when starts_total > 0 then wins_total * 100.0 / starts_total end")
    private java.math.BigDecimal winRateTotal;
    @Column(name = "seconds_total") private Integer secondsTotal;
    @Column(name = "thirds_total") private Integer thirdsTotal;
    @Column(name = "starts_1y") private Integer startsLastYear;
    @Column(name = "wins_1y") private Integer winsLastYear;
    @Column(name = "seconds_1y") private Integer secondsLastYear;
    @Column(name = "thirds_1y") private Integer thirdsLastYear;
    @Column(name = "prize_total") private Long prizeTotal;
    @Column(name = "stats_at") private LocalDate statsAt;
    protected Horse() {}
    public String getId() { return id; } public String getName() { return name; }
    public String getNameEn() { return nameEn; } public String getSex() { return sex; }
    public LocalDate getBirthDate() { return birthDate; } public String getBirthCountry() { return birthCountry; }
    public Short getHomeMeet() { return homeMeet; } public String getSireId() { return sireId; }
    public String getSireName() { return sireName; } public String getDamId() { return damId; }
    public String getDamName() { return damName; } public String getGrade() { return grade; }
    public Integer getRating() { return rating; } public String getTrainerId() { return trainerId; }
    public String getOwnerId() { return ownerId; } public Long getPurchasePrice() { return purchasePrice; }
    public String getPurchaseNote() { return purchaseNote; } public Boolean getActive() { return active; }
    public Integer getStartsTotal() { return startsTotal; } public Integer getWinsTotal() { return winsTotal; }
    public java.math.BigDecimal getWinRateTotal() { return winRateTotal; }
    public Integer getSecondsTotal() { return secondsTotal; } public Integer getThirdsTotal() { return thirdsTotal; }
    public Integer getStartsLastYear() { return startsLastYear; } public Integer getWinsLastYear() { return winsLastYear; }
    public Integer getSecondsLastYear() { return secondsLastYear; } public Integer getThirdsLastYear() { return thirdsLastYear; }
    public Long getPrizeTotal() { return prizeTotal; } public LocalDate getStatsAt() { return statsAt; }
}
