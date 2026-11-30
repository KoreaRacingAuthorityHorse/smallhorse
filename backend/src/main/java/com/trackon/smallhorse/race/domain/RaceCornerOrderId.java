package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class RaceCornerOrderId implements Serializable {
    private Long raceId;
    private String checkpoint;
    public RaceCornerOrderId() {}
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof RaceCornerOrderId that)) return false;
        return Objects.equals(raceId, that.raceId) && Objects.equals(checkpoint, that.checkpoint);
    }
    @Override public int hashCode() { return Objects.hash(raceId, checkpoint); }
}
