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

/** racing.horse(경주마) 읽기 전용 매핑. 화면에 쓰는 컬럼만 둔다. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "horse", schema = "racing")
public class Horse {

    @Id
    @Column(name = "hr_no", columnDefinition = "text")
    private String hrNo;

    @Column(name = "name", columnDefinition = "text")
    private String name;

    @Column(name = "name_en", columnDefinition = "text")
    private String nameEn;

    @Column(name = "sex", columnDefinition = "text")
    private String sex;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "birth_country", columnDefinition = "text")
    private String birthCountry;

    @Column(name = "home_meet", columnDefinition = "int2")
    private Integer homeMeet;

    @Column(name = "sire_name", columnDefinition = "text")
    private String sireName;

    @Column(name = "dam_name", columnDefinition = "text")
    private String damName;

    @Column(name = "grade", columnDefinition = "text")
    private String grade;

    @Column(name = "trainer_no", columnDefinition = "text")
    private String trainerNo;

    @Column(name = "purchase_note", columnDefinition = "text")
    private String purchaseNote;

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

    @Column(name = "prize_total")
    private Long prizeTotal;
}
