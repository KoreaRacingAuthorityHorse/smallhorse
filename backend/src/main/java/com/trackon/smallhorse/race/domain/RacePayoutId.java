package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class RacePayoutId implements Serializable {
    private Long raceId;
    private String poolCode;
    private Short hitNo;
    public RacePayoutId() {}
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof RacePayoutId that)) return false;
        return Objects.equals(raceId, that.raceId) && Objects.equals(poolCode, that.poolCode)
            && Objects.equals(hitNo, that.hitNo);
    }
    @Override public int hashCode() { return Objects.hash(raceId, poolCode, hitNo); }
}
