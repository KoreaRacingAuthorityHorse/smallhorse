package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record RaceDataResponse(RaceInfo race, List<Entry> entries, List<Split> splits,
                               List<CornerOrder> cornerOrders, List<Payout> payouts) {
    public record RaceInfo(String raceKey, String venue, LocalDate raceDate, int raceNo,
                           String name, OffsetDateTime scheduledStart, int distanceM,
                           String grade, String ageCondition, String sexCondition,
                           String originCondition, String weightRule, String status,
                           String weather, String trackState, BigDecimal waterPct, Long firstPrize,
                           int entryCount, int starterCount, boolean finalResult) {}

    public record Entry(int horseNo, String horseId, String horseName, String sex, Short age,
                        String birthCountry, Integer rating, String jockeyName,
                        String trainerName, String ownerName, String entryStatus,
                        String entryStatusName, boolean selectable, BigDecimal carriedKg,
                        Short bodyWeightKg, Short bodyWeightDelta, String equipment,
                        Short finishPosition, BigDecimal finishTime, String margin,
                        Short popularityRank, BigDecimal winOdds, BigDecimal placeOdds,
                        BigDecimal s1fTime, BigDecimal last3fTime, BigDecimal last1fTime,
                        List<Checkpoint> checkpoints) {}

    public record Checkpoint(String code, Short sequence, Integer metersFromStart,
                             Short passRank, BigDecimal cumulativeTime) {}
    public record Split(Short furlong, Integer meters, BigDecimal splitTime, BigDecimal cumulativeTime) {}
    public record CornerOrder(String checkpoint, String order) {}
    public record Payout(String poolCode, String poolName, Short hitNo,
                         String combination, BigDecimal odds) {}
}
