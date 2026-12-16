package com.trackon.smallhorse.racedata.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.racedata.dto.RaceDtos.Conditions;
import com.trackon.smallhorse.racedata.dto.RaceDtos.Entry;
import com.trackon.smallhorse.racedata.dto.RaceDtos.OddsRow;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceDates;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceDetail;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceSummary;
import com.trackon.smallhorse.racedata.entity.Race;
import com.trackon.smallhorse.racedata.entity.RaceEntry;
import com.trackon.smallhorse.racedata.entity.Racecourse;
import com.trackon.smallhorse.racedata.repository.RaceCornerOrderRepository;
import com.trackon.smallhorse.racedata.repository.RaceEntryRepository;
import com.trackon.smallhorse.racedata.repository.RaceOddsRepository;
import com.trackon.smallhorse.racedata.repository.RaceRepository;
import com.trackon.smallhorse.racedata.repository.RacecourseRepository;
import com.trackon.smallhorse.racedata.util.CheckpointOrderParser;

/** racing 스키마(경주 데이터)를 읽기 전용으로 조회한다. 스키마 이름을 명시해 search_path 설정과 무관하게 동작한다. */
@Service
@Transactional(readOnly = true)
public class RaceService {

    /** 구간 통과 순위를 달리는 순서대로 나열한 것. 코너형(1C~4C)과 도착 전 거리형(G*F)은 한 경주에 섞여 나오지 않는다. */
    private static final List<String> CHECKPOINT_ORDER =
            List.of("S1F", "G8F", "G6F", "1C", "2C", "G4F", "3C", "G3F", "4C", "G2F", "G1F");

    private static final Set<String> POOLS = java.util.Arrays.stream(BetType.values())
            .map(BetType::name)
            .collect(java.util.stream.Collectors.toUnmodifiableSet());

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    /** 출전 두수에서 빼는 상태(취소·제외·무효). */
    private static final List<String> NOT_RUNNING =
            List.of("SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID");

    private final RaceRepository raceRepository;
    private final RacecourseRepository racecourseRepository;
    private final RaceEntryRepository entryRepository;
    private final RaceCornerOrderRepository cornerOrderRepository;
    private final RaceOddsRepository oddsRepository;

    public RaceService(RaceRepository raceRepository, RacecourseRepository racecourseRepository,
                       RaceEntryRepository entryRepository, RaceCornerOrderRepository cornerOrderRepository,
                       RaceOddsRepository oddsRepository) {
        this.raceRepository = raceRepository;
        this.racecourseRepository = racecourseRepository;
        this.entryRepository = entryRepository;
        this.cornerOrderRepository = cornerOrderRepository;
        this.oddsRepository = oddsRepository;
    }

    public RaceDates dates(int meetCode) {
        List<String> dates = raceRepository.findRaceDates(meetCode).stream().map(LocalDate::toString).toList();
        return new RaceDates(
                dates.isEmpty() ? null : dates.get(0),
                dates.isEmpty() ? null : dates.get(dates.size() - 1),
                dates);
    }

    public List<RaceSummary> races(int meetCode, LocalDate date) {
        List<Race> races = raceRepository.findByMeetCodeAndRaceDateOrderByRaceNo(meetCode, date);
        if (races.isEmpty()) {
            return List.of();
        }
        Map<Long, Integer> entryCounts = new HashMap<>();
        for (Object[] row : entryRepository.countByRaceIdExcludingStatuses(
                races.stream().map(Race::getRaceId).toList(), NOT_RUNNING)) {
            entryCounts.put((Long) row[0], ((Number) row[1]).intValue());
        }
        return races.stream()
                .map(r -> new RaceSummary(
                        r.getRaceId(), r.getRaceNo(), startTime(r), r.getStatus(), r.getRaceName(),
                        r.getDistanceM(), r.getGradeRaw(), entryCounts.getOrDefault(r.getRaceId(), 0)))
                .toList();
    }

    public RaceDetail detail(long raceId) {
        Race race = raceRepository.findById(raceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없습니다: " + raceId));
        Racecourse course = racecourseRepository.findById(race.getMeetCode())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없습니다: " + raceId));
        Conditions conditions = new Conditions(
                race.getRaceName(), race.getDistanceM(), race.getGradeRaw(), startTime(race),
                blankToNull(race.getAgeCond()), blankToNull(race.getWeightRule()), blankToNull(race.getOriginCond()),
                race.getPrize1st(), blankToNull(race.getTrackState()), race.getWaterPct(),
                blankToNull(race.getWeather()));

        // 구간 통과 순위: 체크포인트 → (마번 → 순위)
        Map<String, Map<Integer, Integer>> passByCheckpoint = new LinkedHashMap<>();
        Map<String, Map<Integer, Integer>> parsed = new LinkedHashMap<>();
        cornerOrderRepository.findByRaceId(raceId)
                .forEach(c -> parsed.put(c.getCheckpoint(), CheckpointOrderParser.parse(c.getOrderRaw())));
        orderedCheckpoints(parsed.keySet()).forEach(cp -> passByCheckpoint.put(cp, parsed.get(cp)));

        List<Entry> entries = entryRepository.findEntriesWithStatus(raceId).stream()
                .map(row -> {
                    RaceEntry e = (RaceEntry) row[0];
                    String statusName = (String) row[1];
                    int chulNo = e.getChulNo();
                    Map<String, Integer> pass = new LinkedHashMap<>();
                    passByCheckpoint.forEach((cp, ranks) -> pass.put(cp, ranks.get(chulNo)));
                    return new Entry(
                            chulNo, e.getHrNo(), e.getHorseName(),
                            blankToNull(e.getJockeyName()), blankToNull(e.getTrainerName()),
                            blankToNull(e.getOwnerName()), blankToNull(e.getSex()),
                            e.getAge(), blankToNull(e.getBirthCountry()),
                            e.getRating(), e.getCarriedKg(),
                            e.getBodyWeightKg(), e.getBodyWeightDelta(),
                            blankToNull(e.getEquipment()), e.getStatusCode(),
                            statusName, e.getFinishPos(),
                            formatTime(e.getFinishTime()), blankToNull(e.getMarginRaw()),
                            e.getWinOdds(), e.getPlaceOdds(), pass,
                            blankToNull(e.getJkNo()), blankToNull(e.getTrNo()));
                })
                .toList();

        return new RaceDetail(raceId, race.getMeetCode(), course.getName(), race.getRaceDate().toString(),
                race.getRaceNo(), race.getStatus(), conditions, entries,
                List.copyOf(passByCheckpoint.keySet()), oddsPools(raceId, entries));
    }

    /** 승식별 배당(낮은 순). 모든 조합 배당(race_odds)이 없는 옛 경주는 출전표의 단승·연승으로 대신한다. */
    public List<OddsRow> odds(long raceId, String pool, int limit) {
        if (!POOLS.contains(pool)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "알 수 없는 승식입니다: " + pool);
        }
        int max = Math.min(Math.max(limit, 1), 200);
        List<OddsRow> rows = oddsRepository
                .findByRaceIdAndPoolCode(raceId, pool, PageRequest.of(0, max, Sort.by("odds", "combination")))
                .stream()
                .map(o -> new OddsRow(o.getCombination(), o.getOdds()))
                .toList();
        if (!rows.isEmpty() || !(pool.equals("WIN") || pool.equals("PLACE"))) {
            return rows;
        }
        if (pool.equals("WIN")) {
            return entryRepository
                    .findByRaceIdAndWinOddsIsNotNull(raceId, PageRequest.of(0, max, Sort.by("winOdds", "chulNo")))
                    .stream()
                    .map(e -> new OddsRow(String.valueOf(e.getChulNo()), e.getWinOdds()))
                    .toList();
        }
        return entryRepository
                .findByRaceIdAndPlaceOddsIsNotNull(raceId, PageRequest.of(0, max, Sort.by("placeOdds", "chulNo")))
                .stream()
                .map(e -> new OddsRow(String.valueOf(e.getChulNo()), e.getPlaceOdds()))
                .toList();
    }

    private List<String> oddsPools(long raceId, List<Entry> entries) {
        Set<String> pools = new LinkedHashSet<>();
        if (entries.stream().anyMatch(e -> e.winOdds() != null)) {
            pools.add("WIN");
        }
        if (entries.stream().anyMatch(e -> e.placeOdds() != null)) {
            pools.add("PLACE");
        }
        pools.addAll(oddsRepository.findPoolCodes(raceId));
        return List.copyOf(pools);
    }

    /** 예정 시각을 서울 시간 "HH:mm" 으로. 시각이 없으면 null. */
    private static String startTime(Race race) {
        return race.getScheduledStart() == null
                ? null
                : race.getScheduledStart().atZoneSameInstant(SEOUL).format(HH_MM);
    }

    private static List<String> orderedCheckpoints(Set<String> present) {
        List<String> ordered = new ArrayList<>(CHECKPOINT_ORDER.stream().filter(present::contains).toList());
        present.stream().filter(cp -> !CHECKPOINT_ORDER.contains(cp)).sorted().forEach(ordered::add);
        return ordered;
    }

    /** 62.3 → "1:02.3". 기록이 없으면 null. */
    static String formatTime(BigDecimal seconds) {
        if (seconds == null) {
            return null;
        }
        int minutes = seconds.intValue() / 60;
        BigDecimal rest = seconds.subtract(BigDecimal.valueOf(minutes * 60L));
        return "%d:%04.1f".formatted(minutes, rest);
    }

    private static String blankToNull(String s) {
        return Optional.ofNullable(s).map(String::strip).filter(v -> !v.isEmpty()).orElse(null);
    }
}
