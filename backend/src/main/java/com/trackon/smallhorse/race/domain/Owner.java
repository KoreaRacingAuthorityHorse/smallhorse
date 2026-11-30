package com.trackon.smallhorse.race.domain;

import java.time.LocalDate;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Formula;

@Entity @Table(name = "owner", schema = "racing")
public class Owner {
    @Id @Column(name = "ow_no") private String id;
    private String name;
    @Column(name = "name_en") private String nameEn;
    @Column(name = "home_meet") private Short homeMeet;
    @Column(name = "horses_owned") private Integer horsesOwned;
    @Column(name = "horses_total") private Integer horsesTotal;
    @Column(name = "first_reg_date") private LocalDate firstRegDate;
    @Column(name = "starts_total") private Integer startsTotal;
    @Column(name = "wins_total") private Integer winsTotal;
    @Formula("case when starts_total > 0 then wins_total * 100.0 / starts_total end")
    private java.math.BigDecimal winRateTotal;
    @Column(name = "starts_1y") private Integer startsLastYear;
    @Column(name = "wins_1y") private Integer winsLastYear;
    @Column(name = "prize_total") private Long prizeTotal;
    @Column(name = "prize_1y") private Long prizeLastYear;
    @Column(name = "stats_at") private LocalDate statsAt;
    protected Owner() {}
    public String getId() { return id; } public String getName() { return name; }
    public String getNameEn() { return nameEn; } public Short getHomeMeet() { return homeMeet; }
    public Integer getHorsesOwned() { return horsesOwned; } public Integer getHorsesTotal() { return horsesTotal; }
    public LocalDate getFirstRegDate() { return firstRegDate; } public Integer getStartsTotal() { return startsTotal; }
    public Integer getWinsTotal() { return winsTotal; } public Integer getStartsLastYear() { return startsLastYear; }
    public java.math.BigDecimal getWinRateTotal() { return winRateTotal; }
    public Integer getWinsLastYear() { return winsLastYear; } public Long getPrizeTotal() { return prizeTotal; }
    public Long getPrizeLastYear() { return prizeLastYear; } public LocalDate getStatsAt() { return statsAt; }
}
