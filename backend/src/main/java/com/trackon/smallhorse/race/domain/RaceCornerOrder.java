package com.trackon.smallhorse.race.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "race_corner_order", schema = "racing")
@IdClass(RaceCornerOrderId.class)
public class RaceCornerOrder {
    @Id @Column(name = "race_id") private Long raceId;
    @Id @Column(name = "checkpoint") private String checkpoint;
    @Column(name = "order_raw") private String orderRaw;
    protected RaceCornerOrder() {}
    public Long getRaceId() { return raceId; }
    public String getCheckpoint() { return checkpoint; }
    public String getOrderRaw() { return orderRaw; }
}
