package com.trackon.smallhorse.betting.domain;

/** Supported betting pools and the number of selections each pool requires. */
public enum BetType {
    WIN(1),
    PLACE(1),
    QUINELLA(2),
    EXACTA(2),
    QUINELLA_PLACE(2),
    TRIO(3),
    TRIFECTA(3);

    private final int selectionCount;

    BetType(int selectionCount) {
        this.selectionCount = selectionCount;
    }

    public int selectionCount() {
        return selectionCount;
    }

    public boolean requiresPositions() {
        return this == EXACTA || this == TRIFECTA;
    }
}
