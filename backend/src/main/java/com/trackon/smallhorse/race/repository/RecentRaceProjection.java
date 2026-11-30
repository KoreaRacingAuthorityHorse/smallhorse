package com.trackon.smallhorse.race.repository;

import java.math.BigDecimal;
import java.time.LocalDate;

public interface RecentRaceProjection {
    String getHorseId();
    LocalDate getRaceDate();
    String getVenue();
    Short getRaceNo();
    Integer getDistanceM();
    Short getFinishPosition();
    BigDecimal getFinishTime();
    BigDecimal getWinOdds();
}
