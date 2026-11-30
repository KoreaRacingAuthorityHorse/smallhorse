package com.trackon.smallhorse.race.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "racecourse", schema = "racing")
public class Racecourse {
    @Id
    @Column(name = "meet_code")
    private Short meetCode;

    @Column(nullable = false)
    private String name;

    protected Racecourse() {}

    public Short getMeetCode() { return meetCode; }
    public String getName() { return name; }
}
