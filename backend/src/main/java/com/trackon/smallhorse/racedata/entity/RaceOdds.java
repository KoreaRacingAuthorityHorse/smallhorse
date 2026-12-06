package com.trackon.smallhorse.racedata.entity;

import java.io.Serializable;
import java.math.BigDecimal;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.race_odds(승식별 모든 조합의 확정 배당) 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "race_odds", schema = "racing")
@IdClass(RaceOdds.Pk.class)
public class RaceOdds {

    public record Pk(Long raceId, String poolCode, String combination) implements Serializable {
    }

    @Id
    @Column(name = "race_id")
    private Long raceId;

    @Id
    @Column(name = "pool_code", columnDefinition = "text")
    private String poolCode;

    @Id
    @Column(name = "combination", columnDefinition = "text")
    private String combination;

    @Column(name = "odds", precision = 9, scale = 1)
    private BigDecimal odds;
}
