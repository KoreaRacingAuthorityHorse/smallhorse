package com.trackon.smallhorse.racedata.entity;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.racecourse 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "racecourse", schema = "racing")
public class Racecourse {

    @Id
    @Column(name = "meet_code", columnDefinition = "int2")
    private Integer meetCode;

    @Column(name = "name", columnDefinition = "text")
    private String name;
}
