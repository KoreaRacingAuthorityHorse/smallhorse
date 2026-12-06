package com.trackon.smallhorse.racedata.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** racing.racecourse 읽기 전용 매핑. */
@Entity
@Immutable
@Table(name = "racecourse", schema = "racing")
public class Racecourse {

    @Id
    @Column(name = "meet_code", columnDefinition = "int2")
    private Integer meetCode;

    @Column(name = "name", columnDefinition = "text")
    private String name;

    protected Racecourse() {
    }

    public Integer getMeetCode() {
        return meetCode;
    }

    public String getName() {
        return name;
    }
}
