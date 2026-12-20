package com.trackon.smallhorse.racedata.entity;

import java.io.Serializable;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.race_corner_order(지점별 통과 순서 원문) 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "race_corner_order", schema = "racing")
@IdClass(RaceCornerOrder.Pk.class)
public class RaceCornerOrder {

    public record Pk(Long raceId, String checkpoint) implements Serializable {
    }

    @Id
    @Column(name = "race_id")
    private Long raceId;

    @Id
    @Column(name = "checkpoint", columnDefinition = "text")
    private String checkpoint;

    @Column(name = "order_raw", columnDefinition = "text")
    private String orderRaw;
}
