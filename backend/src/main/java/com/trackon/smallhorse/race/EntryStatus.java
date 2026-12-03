package com.trackon.smallhorse.race;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/** Status codes stored in racing.race_entry.status_code. */
public enum EntryStatus {
    ENTERED,
    SCRATCHED,
    EXCLUDED,
    START_EXCLUDED,
    RACE_CANCELLED,
    RACE_VOID;

    private static final Set<EntryStatus> INELIGIBLE_FOR_BETTING = Set.of(
            SCRATCHED, EXCLUDED, START_EXCLUDED, RACE_CANCELLED, RACE_VOID);

    public static EntryStatus fromCode(String code) {
        return Arrays.stream(values())
                .filter(status -> status.name().equals(code))
                .findFirst()
                .orElse(null);
    }

    public static boolean isEligibleForBetting(String code) {
        EntryStatus status = fromCode(code);
        return status != null && !INELIGIBLE_FOR_BETTING.contains(status);
    }
}
