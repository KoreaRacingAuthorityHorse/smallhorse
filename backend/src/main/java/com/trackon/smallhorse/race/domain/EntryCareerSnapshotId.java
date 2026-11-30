package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class EntryCareerSnapshotId implements Serializable {
    private Long raceId;
    private Short chulNo;
    public EntryCareerSnapshotId() {}
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof EntryCareerSnapshotId that)) return false;
        return Objects.equals(raceId, that.raceId) && Objects.equals(chulNo, that.chulNo);
    }
    @Override public int hashCode() { return Objects.hash(raceId, chulNo); }
}
