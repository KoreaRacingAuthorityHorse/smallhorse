package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity @Table(name = "trainer", schema = "racing")
public class Trainer {
    @Id @Column(name = "tr_no") private String id;
    private String name;
    @Column(name = "name_en") private String nameEn;
    @Column(name = "home_meet") private Short homeMeet;
    private String part;
    @Column(name = "birth_date") private LocalDate birthDate;
    @Column(name = "debut_date") private LocalDate debutDate;
    @Column(name = "starts_total") private Integer startsTotal;
    @Column(name = "wins_total") private Integer winsTotal;
    @Column(name = "seconds_total") private Integer secondsTotal;
    @Column(name = "thirds_total") private Integer thirdsTotal;
    @Column(name = "starts_1y") private Integer startsLastYear;
    @Column(name = "wins_1y") private Integer winsLastYear;
    @Column(name = "seconds_1y") private Integer secondsLastYear;
    @Column(name = "thirds_1y") private Integer thirdsLastYear;
    @Column(name = "win_rate_total") private BigDecimal winRateTotal;
    @Column(name = "qnl_rate_total") private BigDecimal qnlRateTotal;
    @Column(name = "win_rate_1y") private BigDecimal winRateLastYear;
    @Column(name = "qnl_rate_1y") private BigDecimal qnlRateLastYear;
    @Column(name = "stats_at") private LocalDate statsAt;
    @Column(name = "plc_rate_total") private BigDecimal placeRateTotal;
    @Column(name = "plc_rate_1y") private BigDecimal placeRateLastYear;
    protected Trainer() {}
    public String getId() { return id; } public String getName() { return name; }
    public String getNameEn() { return nameEn; } public Short getHomeMeet() { return homeMeet; }
    public String getPart() { return part; } public LocalDate getBirthDate() { return birthDate; }
    public LocalDate getDebutDate() { return debutDate; } public Integer getStartsTotal() { return startsTotal; }
    public Integer getWinsTotal() { return winsTotal; } public Integer getSecondsTotal() { return secondsTotal; }
    public Integer getThirdsTotal() { return thirdsTotal; } public Integer getStartsLastYear() { return startsLastYear; }
    public Integer getWinsLastYear() { return winsLastYear; } public Integer getSecondsLastYear() { return secondsLastYear; }
    public Integer getThirdsLastYear() { return thirdsLastYear; } public BigDecimal getWinRateTotal() { return winRateTotal; }
    public BigDecimal getQnlRateTotal() { return qnlRateTotal; } public BigDecimal getWinRateLastYear() { return winRateLastYear; }
    public BigDecimal getQnlRateLastYear() { return qnlRateLastYear; } public LocalDate getStatsAt() { return statsAt; }
    public BigDecimal getPlaceRateTotal() { return placeRateTotal; } public BigDecimal getPlaceRateLastYear() { return placeRateLastYear; }
}
