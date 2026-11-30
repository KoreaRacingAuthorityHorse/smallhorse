package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class EntryCheckpointId implements Serializable {
    private Long raceId;
    private Short chulNo;
    private String checkpoint;
    public EntryCheckpointId() {}
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof EntryCheckpointId that)) return false;
        return Objects.equals(raceId, that.raceId) && Objects.equals(chulNo, that.chulNo)
            && Objects.equals(checkpoint, that.checkpoint);
    }
    @Override public int hashCode() { return Objects.hash(raceId, chulNo, checkpoint); }
}
