package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class RaceSplitId implements Serializable {
    private Long raceId;
    private Short furlong;
    public RaceSplitId() {}
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof RaceSplitId that)) return false;
        return Objects.equals(raceId, that.raceId) && Objects.equals(furlong, that.furlong);
    }
    @Override public int hashCode() { return Objects.hash(raceId, furlong); }
}
