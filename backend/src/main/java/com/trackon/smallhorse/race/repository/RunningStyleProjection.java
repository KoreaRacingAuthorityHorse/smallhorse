package com.trackon.smallhorse.race.repository;

import java.math.BigDecimal;

public interface RunningStyleProjection {
    String getHorseId();
    BigDecimal getEarlyPositionPercentile();
}
