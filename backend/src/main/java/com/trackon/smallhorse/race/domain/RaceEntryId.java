package com.trackon.smallhorse.race.domain;

import java.io.Serializable;
import java.util.Objects;

public class RaceEntryId implements Serializable {
    private Long race;
    private Short chulNo;

    public RaceEntryId() {}

    public RaceEntryId(Long race, Short chulNo) {
        this.race = race;
        this.chulNo = chulNo;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof RaceEntryId that)) return false;
        return Objects.equals(race, that.race) && Objects.equals(chulNo, that.chulNo);
    }

    @Override
    public int hashCode() { return Objects.hash(race, chulNo); }
}
