package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;

public record RaceDetailResponse(RaceInfo race, List<EntryInfo> entries) {
    public record RaceListResponse(DataAvailability availability, Page<RaceSummary> races) {}

    public record DataAvailability(LocalDate earliestDate, LocalDate latestDate) {}

    public record RaceInfo(
        String raceKey, String venue, LocalDate raceDate, int raceNo,
        OffsetDateTime scheduledStart, int distanceM, String grade,
        String status, int entryCount, int starterCount
    ) {}

    public record RaceSummary(
        String raceKey, String venue, LocalDate raceDate, int raceNo,
        OffsetDateTime scheduledStart, int distanceM, String grade,
        String status, int entryCount, int starterCount, boolean finalResult
    ) {}

    public record EntryInfo(
        int horseNo, String horseName, String jockeyName,
        String entryStatus, String entryStatusName, boolean selectable,
        BigDecimal winOdds, BigDecimal carriedKg, List<RecentRace> recentRaces,
        String runningStyle, int runningStyleSampleCount,
        BigDecimal runningStyleMedianEarlyPosition, String runningStyleUnavailableReason,
        Career career
    ) {}

    public record RecentRace(LocalDate raceDate, String venue, int raceNo, int distanceM,
                             Short finishPosition, BigDecimal finishTime, BigDecimal winOdds) {}

    public record Career(CareerStats horse, CareerStats jockey, CareerStats trainer) {}

    public record CareerStats(Integer startsTotal, Integer winsTotal, Integer secondsTotal,
                              Integer startsLastYear, Integer winsLastYear, Integer secondsLastYear) {}
}
