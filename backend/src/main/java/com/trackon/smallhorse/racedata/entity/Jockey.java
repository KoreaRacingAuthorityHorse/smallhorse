package com.trackon.smallhorse.racedata.entity;

import java.time.LocalDate;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.jockey(기수) 읽기 전용 매핑. 목록 화면에 쓰는 컬럼만 둔다. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "jockey", schema = "racing")
public class Jockey {

    @Id
    @Column(name = "jk_no", columnDefinition = "text")
    private String jkNo;

    @Column(name = "name", columnDefinition = "text")
    private String name;

    @Column(name = "home_meet", columnDefinition = "int2")
    private Integer homeMeet;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "debut_date")
    private LocalDate debutDate;

    @Column(name = "part", columnDefinition = "text")
    private String part;

    @Column(name = "starts_total")
    private Integer startsTotal;

    @Column(name = "wins_total")
    private Integer winsTotal;

    @Column(name = "seconds_total")
    private Integer secondsTotal;

    @Column(name = "thirds_total")
    private Integer thirdsTotal;

    @Column(name = "starts_1y")
    private Integer starts1y;

    @Column(name = "wins_1y")
    private Integer wins1y;

    @Column(name = "seconds_1y")
    private Integer seconds1y;

    @Column(name = "thirds_1y")
    private Integer thirds1y;

    @Column(name = "carry_kg_min", precision = 4, scale = 1)
    private java.math.BigDecimal carryKgMin;
}
