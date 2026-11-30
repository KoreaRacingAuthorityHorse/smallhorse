package com.trackon.smallhorse.race.service;

import com.trackon.smallhorse.race.domain.EntryStatus;
import com.trackon.smallhorse.race.domain.Race;
import com.trackon.smallhorse.race.domain.RaceDetailResponse;
import com.trackon.smallhorse.race.domain.RaceEntry;
import com.trackon.smallhorse.race.domain.RaceDataResponse;
import com.trackon.smallhorse.race.domain.RaceDetailResponse.DataAvailability;
import com.trackon.smallhorse.race.domain.RaceDetailResponse.RaceListResponse;
import com.trackon.smallhorse.race.domain.EntryCheckpoint;
import com.trackon.smallhorse.race.domain.RaceSplit;
import com.trackon.smallhorse.race.domain.RacePayout;
import com.trackon.smallhorse.race.domain.RaceCornerOrder;
import com.trackon.smallhorse.race.domain.EntryCareerSnapshot;
import com.trackon.smallhorse.race.controller.RaceNotFoundException;
import com.trackon.smallhorse.race.repository.EntryCheckpointRepository;
import com.trackon.smallhorse.race.repository.RaceEntryRepository;
import com.trackon.smallhorse.race.repository.RaceRepository;
import com.trackon.smallhorse.race.repository.RaceSplitRepository;
import com.trackon.smallhorse.race.repository.RaceCornerOrderRepository;
import com.trackon.smallhorse.race.repository.RacePayoutRepository;
import com.trackon.smallhorse.race.repository.BetPoolRepository;
import com.trackon.smallhorse.race.repository.EntryCareerSnapshotRepository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RaceService {
    private static final Set<String> NON_STARTER_STATUSES = Set.of("SCRATCHED", "EXCLUDED", "START_EXCLUDED");

    private final RaceRepository races;
    private final RaceEntryRepository entries;
    private final EntryCheckpointRepository checkpoints;
    private final RaceSplitRepository splits;
    private final RaceCornerOrderRepository cornerOrders;
    private final RacePayoutRepository payouts;
    private final BetPoolRepository pools;
    private final EntryCareerSnapshotRepository careerSnapshots;

    public RaceService(RaceRepository races, RaceEntryRepository entries,
                       EntryCheckpointRepository checkpoints, RaceSplitRepository splits,
                       RaceCornerOrderRepository cornerOrders, RacePayoutRepository payouts,
                       BetPoolRepository pools, EntryCareerSnapshotRepository careerSnapshots) {
        this.races = races;
        this.entries = entries;
        this.checkpoints = checkpoints;
        this.splits = splits;
        this.cornerOrders = cornerOrders;
        this.payouts = payouts;
        this.pools = pools;
        this.careerSnapshots = careerSnapshots;
    }

    @Transactional(readOnly = true)
    public RaceDetailResponse getRaceDetail(String raceKey) {
        Race race = races.findByRaceKey(raceKey)
            .orElseThrow(() -> new RaceNotFoundException(raceKey));
        List<RaceEntry> raceEntries = entries.findAllByRace_RaceIdOrderByChulNoAsc(race.getRaceId());
        List<String> horseIds = raceEntries.stream().map(RaceEntry::getHorseId)
            .filter(java.util.Objects::nonNull).distinct().toList();
        Map<String, List<com.trackon.smallhorse.race.repository.RecentRaceProjection>> recentEntries = horseIds.isEmpty() ? Map.of()
            : entries.findRecentFinalRacesForHorses(horseIds, race.getRaceDate(),
                race.getRacecourse().getMeetCode(), race.getRaceNo()).stream()
                .collect(Collectors.groupingBy(com.trackon.smallhorse.race.repository.RecentRaceProjection::getHorseId));
        Map<String, List<BigDecimal>> styleObservations = horseIds.isEmpty() ? Map.of()
            : checkpoints.findRecentEarlyPositionObservations(horseIds, race.getRaceDate(),
                race.getRacecourse().getMeetCode(), race.getRaceNo()).stream()
                .collect(Collectors.groupingBy(
                    com.trackon.smallhorse.race.repository.RunningStyleProjection::getHorseId,
                    Collectors.mapping(
                        com.trackon.smallhorse.race.repository.RunningStyleProjection::getEarlyPositionPercentile,
                        Collectors.toList())));
        Map<Short, EntryCareerSnapshot> careerByEntry = raceEntries.isEmpty() ? Map.of()
            : careerSnapshots.findAllByRaceIdAndChulNoIn(race.getRaceId(),
                raceEntries.stream().map(RaceEntry::getChulNo).toList()).stream()
                .collect(Collectors.toMap(EntryCareerSnapshot::getChulNo, snapshot -> snapshot));
        int starterCount = (int) raceEntries.stream()
            .filter(entry -> !NON_STARTER_STATUSES.contains(entry.getEntryStatus().getStatusCode()))
            .count();

        var raceInfo = new RaceDetailResponse.RaceInfo(
            race.getRaceKey(), race.getRacecourse().getName(), race.getRaceDate(),
            race.getRaceNo(), race.getScheduledStart(), race.getDistanceM(), race.getGradeRaw(),
            race.getStatus(), raceEntries.size(), starterCount);
        List<RaceDetailResponse.EntryInfo> entryInfo = raceEntries.stream().map(entry -> {
            EntryStatus status = entry.getEntryStatus();
            boolean selectable = !NON_STARTER_STATUSES.contains(status.getStatusCode());
            List<BigDecimal> observations = styleObservations.getOrDefault(entry.getHorseId(), List.of());
            BigDecimal medianPosition = median(observations);
            String runningStyle = classifyRunningStyle(medianPosition, observations.size());
            String unavailableReason = runningStyle != null ? null
                : observations.isEmpty() ? "NO_CHECKPOINT_DATA" : "INSUFFICIENT_HISTORY";
            return new RaceDetailResponse.EntryInfo(entry.getChulNo(), entry.getHorseName(),
                entry.getJockeyName(), status.getStatusCode(), status.getNameKo(), selectable,
                entry.getWinOdds(), entry.getCarriedKg(), recentEntries.getOrDefault(entry.getHorseId(), List.of())
                    .stream().map(previous -> new RaceDetailResponse.RecentRace(
                        previous.getRaceDate(), previous.getVenue(), previous.getRaceNo(), previous.getDistanceM(),
                        previous.getFinishPosition(), previous.getFinishTime(), previous.getWinOdds())).toList(),
                runningStyle, observations.size(), medianPosition, unavailableReason,
                career(careerByEntry.get(entry.getChulNo())));
        }).toList();
        return new RaceDetailResponse(raceInfo, entryInfo);
    }

    private RaceDetailResponse.Career career(EntryCareerSnapshot snapshot) {
        if (snapshot == null) return new RaceDetailResponse.Career(null, null, null);
        return new RaceDetailResponse.Career(
            new RaceDetailResponse.CareerStats(snapshot.getHorseStartsTotal(), snapshot.getHorseWinsTotal(),
                snapshot.getHorseSecondsTotal(), snapshot.getHorseStartsLastYear(), snapshot.getHorseWinsLastYear(),
                snapshot.getHorseSecondsLastYear()),
            new RaceDetailResponse.CareerStats(snapshot.getJockeyStartsTotal(), snapshot.getJockeyWinsTotal(),
                null, snapshot.getJockeyStartsLastYear(), snapshot.getJockeyWinsLastYear(), null),
            new RaceDetailResponse.CareerStats(snapshot.getTrainerStartsTotal(), snapshot.getTrainerWinsTotal(),
                null, snapshot.getTrainerStartsLastYear(), snapshot.getTrainerWinsLastYear(), null));
    }

    private BigDecimal median(List<BigDecimal> values) {
        if (values.isEmpty()) return null;
        List<BigDecimal> sorted = values.stream().sorted().toList();
        int middle = sorted.size() / 2;
        if (sorted.size() % 2 == 1) return sorted.get(middle).setScale(3, RoundingMode.HALF_UP);
        return sorted.get(middle - 1).add(sorted.get(middle))
            .divide(BigDecimal.valueOf(2), 3, RoundingMode.HALF_UP);
    }

    private String classifyRunningStyle(BigDecimal medianPosition, int sampleCount) {
        if (medianPosition == null || sampleCount < 3) return null;
        if (medianPosition.compareTo(new BigDecimal("0.25")) <= 0) return "FRONT_RUNNER";
        if (medianPosition.compareTo(new BigDecimal("0.50")) <= 0) return "STALKER";
        if (medianPosition.compareTo(new BigDecimal("0.75")) <= 0) return "MID_PACK";
        return "CLOSER";
    }

    @Transactional(readOnly = true)
    public Page<RaceDetailResponse.RaceSummary> getRaces(LocalDate fromDate, LocalDate toDate,
            Short meet, List<String> statuses, int page, int size) {
        LocalDate end = toDate == null ? LocalDate.now() : toDate;
        LocalDate start = fromDate == null ? end.minusDays(30) : fromDate;
        if (start.isAfter(end)) throw new IllegalArgumentException("fromDate must not be after toDate");
        List<String> normalizedStatuses = statuses == null || statuses.isEmpty()
            ? List.of("SCHEDULED", "FINISHED", "CANCELLED")
            : statuses.stream().map(String::trim).map(String::toUpperCase).distinct().toList();
        if (normalizedStatuses.stream().anyMatch(s -> !Set.of("SCHEDULED", "FINISHED", "CANCELLED").contains(s))) {
            throw new IllegalArgumentException("status must be SCHEDULED, FINISHED, or CANCELLED");
        }
        PageRequest pageable = PageRequest.of(page, size);
        Page<Race> result;
        if (meet != null && !List.of((short) 1, (short) 2, (short) 3, (short) 4).contains(meet)) {
            throw new IllegalArgumentException("meet must be between 1 and 4");
        }
        if (meet != null && statuses != null && !statuses.isEmpty()) {
            result = races.findAllByRaceDateBetweenAndRacecourse_MeetCodeAndStatusInOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(start, end, meet, normalizedStatuses, pageable);
        } else if (meet != null) {
            result = races.findAllByRaceDateBetweenAndRacecourse_MeetCodeOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(start, end, meet, pageable);
        } else if (statuses != null && !statuses.isEmpty()) {
            result = races.findAllByRaceDateBetweenAndStatusInOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(start, end, normalizedStatuses, pageable);
        } else {
            result = races.findAllByRaceDateBetweenOrderByRaceDateDescRacecourse_MeetCodeAscRaceNoAsc(start, end, pageable);
        }
        List<Race> matchingRaces = result.getContent();
        if (matchingRaces.isEmpty()) return result.map(race -> summary(race, List.of()));
        var counts = entries.findAllByRace_RaceIdInOrderByRace_RaceIdAscChulNoAsc(
            matchingRaces.stream().map(Race::getRaceId).toList()).stream()
            .collect(Collectors.groupingBy(entry -> entry.getRace().getRaceId()));
        Map<Long, List<RaceEntry>> raceEntries = counts;
        return result.map(race -> {
            List<RaceEntry> raceEntryList = raceEntries.getOrDefault(race.getRaceId(), List.of());
            int starters = (int) raceEntryList.stream()
                .filter(entry -> !NON_STARTER_STATUSES.contains(entry.getEntryStatus().getStatusCode())).count();
            return new RaceDetailResponse.RaceSummary(race.getRaceKey(), race.getRacecourse().getName(),
                race.getRaceDate(), race.getRaceNo(), race.getScheduledStart(), race.getDistanceM(),
                race.getGradeRaw(), race.getStatus(), raceEntryList.size(), starters, race.isFinalResult());
        });
    }

    @Transactional(readOnly = true)
    public RaceListResponse getRaceList(LocalDate fromDate, LocalDate toDate, Short meet,
            List<String> statuses, int page, int size) {
        Page<RaceDetailResponse.RaceSummary> result = getRaces(fromDate, toDate, meet, statuses, page, size);
        DataAvailability availability = new DataAvailability(
            races.findEarliestRaceDate(),
            races.findLatestRaceDate());
        return new RaceListResponse(availability, result);
    }

    private RaceDetailResponse.RaceSummary summary(Race race, List<RaceEntry> raceEntries) {
        int starters = (int) raceEntries.stream()
            .filter(entry -> !NON_STARTER_STATUSES.contains(entry.getEntryStatus().getStatusCode())).count();
        return new RaceDetailResponse.RaceSummary(race.getRaceKey(), race.getRacecourse().getName(),
            race.getRaceDate(), race.getRaceNo(), race.getScheduledStart(), race.getDistanceM(),
            race.getGradeRaw(), race.getStatus(), raceEntries.size(), starters, race.isFinalResult());
    }

    @Transactional(readOnly = true)
    public RaceDataResponse getRaceData(String raceKey) {
        Race race = races.findByRaceKey(raceKey).orElseThrow(() -> new RaceNotFoundException(raceKey));
        Long id = race.getRaceId();
        List<RaceEntry> raceEntries = entries.findAllByRace_RaceIdOrderByChulNoAsc(id);
        Map<Short, List<EntryCheckpoint>> checkpointByEntry = checkpoints.findAllByRaceIdInOrderBySequenceAsc(List.of(id))
            .stream().collect(Collectors.groupingBy(EntryCheckpoint::getChulNo));
        Map<String, String> poolNames = pools.findAll().stream()
            .collect(Collectors.toMap(pool -> pool.getPoolCode(), pool -> pool.getNameKo()));
        int starters = (int) raceEntries.stream()
            .filter(entry -> !NON_STARTER_STATUSES.contains(entry.getEntryStatus().getStatusCode())).count();
        RaceDataResponse.RaceInfo raceInfo = new RaceDataResponse.RaceInfo(race.getRaceKey(),
            race.getRacecourse().getName(), race.getRaceDate(), race.getRaceNo(), race.getRaceName(),
            race.getScheduledStart(), race.getDistanceM(), race.getGradeRaw(), race.getAgeCondition(),
            race.getSexCondition(), race.getOriginCondition(), race.getWeightRule(), race.getStatus(),
            race.getWeather(), race.getTrackState(), race.getWaterPct(), race.getFirstPrize(), raceEntries.size(), starters,
            race.isFinalResult());
        List<RaceDataResponse.Entry> entryResponses = raceEntries.stream().map(entry -> {
            var status = entry.getEntryStatus();
            var history = checkpointByEntry.getOrDefault(entry.getChulNo(), List.of()).stream()
                .map(point -> new RaceDataResponse.Checkpoint(point.getCheckpoint(), point.getSequence(),
                    point.getMetersFromStart(), point.getPassRank(), point.getCumulativeTime())).toList();
            return new RaceDataResponse.Entry(entry.getChulNo(), entry.getHorseId(), entry.getHorseName(),
                entry.getSex(), entry.getAge(), entry.getBirthCountry(), entry.getRating(), entry.getJockeyName(),
                entry.getTrainerName(), entry.getOwnerName(), status.getStatusCode(), status.getNameKo(),
                !NON_STARTER_STATUSES.contains(status.getStatusCode()), entry.getCarriedKg(), entry.getBodyWeightKg(),
                entry.getBodyWeightDelta(), entry.getEquipment(), entry.getFinishPosition(), entry.getFinishTime(),
                entry.getMargin(), entry.getPopularityRank(), race.isFinalResult() ? entry.getWinOdds() : null,
                race.isFinalResult() ? entry.getPlaceOdds() : null,
                entry.getS1fTime(), entry.getLast3fTime(), entry.getLast1fTime(), history);
        }).toList();
        List<RaceDataResponse.Split> splitResponses = splits.findAllByRaceIdOrderByFurlongAsc(id).stream()
            .map(split -> new RaceDataResponse.Split(split.getFurlong(), split.getMeters(), split.getSplitTime(), split.getCumulativeTime())).toList();
        List<RaceDataResponse.CornerOrder> cornerResponses = cornerOrders.findAllByRaceIdOrderByCheckpointAsc(id).stream()
            .map(order -> new RaceDataResponse.CornerOrder(order.getCheckpoint(), order.getOrderRaw())).toList();
        List<RaceDataResponse.Payout> payoutResponses = (race.isFinalResult()
            ? payouts.findAllByRaceIdOrderByPoolCodeAscHitNoAsc(id) : List.<RacePayout>of()).stream()
            .map(payout -> new RaceDataResponse.Payout(payout.getPoolCode(), poolNames.get(payout.getPoolCode()),
                payout.getHitNo(), payout.getCombination(), payout.getOdds())).toList();
        return new RaceDataResponse(raceInfo, entryResponses, splitResponses, cornerResponses, payoutResponses);
    }
}
