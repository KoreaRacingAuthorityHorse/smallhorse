package com.trackon.smallhorse.racedata.entity;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.bet_pool(승식) 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "bet_pool", schema = "racing")
public class BetPool {

    @Id
    @Column(name = "pool_code", columnDefinition = "text")
    private String poolCode;

    @Column(name = "sort_order", columnDefinition = "int2")
    private Integer sortOrder;
}
