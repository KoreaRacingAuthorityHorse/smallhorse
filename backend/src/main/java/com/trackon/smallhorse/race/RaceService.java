package com.trackon.smallhorse.race;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.race.RaceDtos.Conditions;
import com.trackon.smallhorse.race.RaceDtos.Entry;
import com.trackon.smallhorse.race.RaceDtos.OddsRow;
import com.trackon.smallhorse.race.RaceDtos.RaceDates;
import com.trackon.smallhorse.race.RaceDtos.RaceDetail;
import com.trackon.smallhorse.race.RaceDtos.RaceSummary;
import com.trackon.smallhorse.betting.domain.BetType;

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

    private final JdbcClient jdbc;

    public RaceService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public RaceDates dates(int meetCode) {
        List<String> dates = jdbc.sql("""
                select to_char(race_date, 'YYYY-MM-DD')
                from racing.race
                where meet_code = :meet
                group by race_date
                order by race_date
                """)
                .param("meet", meetCode)
                .query(String.class)
                .list();
        return new RaceDates(
                dates.isEmpty() ? null : dates.get(0),
                dates.isEmpty() ? null : dates.get(dates.size() - 1),
                dates);
    }

    public List<RaceSummary> races(int meetCode, LocalDate date) {
        return jdbc.sql("""
                select r.race_id, r.race_no,
                       to_char(r.scheduled_start at time zone 'Asia/Seoul', 'HH24:MI') as start_time,
                       r.status, r.race_name, r.distance_m, r.grade_raw,
                       (select count(*) from racing.race_entry e
                         where e.race_id = r.race_id
                           and e.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
                       ) as entry_count
                from racing.race r
                where r.meet_code = :meet and r.race_date = :date
                order by r.race_no
                """)
                .param("meet", meetCode)
                .param("date", date)
                .query((rs, i) -> new RaceSummary(
                        rs.getLong("race_id"), rs.getInt("race_no"), rs.getString("start_time"),
                        rs.getString("status"), rs.getString("race_name"), rs.getInt("distance_m"),
                        rs.getString("grade_raw"), rs.getInt("entry_count")))
                .list();
    }

    public RaceDetail detail(long raceId) {
        record Head(int meetCode, String meetName, String date, int raceNo, String status, Conditions conditions) {
        }

        Head head = jdbc.sql("""
                select r.meet_code, c.name as meet_name, to_char(r.race_date, 'YYYY-MM-DD') as race_date,
                       r.race_no, r.status, r.race_name, r.distance_m, r.grade_raw,
                       to_char(r.scheduled_start at time zone 'Asia/Seoul', 'HH24:MI') as start_time,
                       r.age_cond, r.weight_rule, r.origin_cond, r.prize_1st,
                       r.track_state, r.water_pct, r.weather
                from racing.race r
                join racing.racecourse c on c.meet_code = r.meet_code
                where r.race_id = :id
                """)
                .param("id", raceId)
                .query((rs, i) -> new Head(
                        rs.getInt("meet_code"), rs.getString("meet_name"), rs.getString("race_date"),
                        rs.getInt("race_no"), rs.getString("status"),
                        new Conditions(
                                rs.getString("race_name"), rs.getInt("distance_m"), rs.getString("grade_raw"),
                                rs.getString("start_time"), blankToNull(rs.getString("age_cond")),
                                blankToNull(rs.getString("weight_rule")), blankToNull(rs.getString("origin_cond")),
                                rs.getObject("prize_1st", Long.class), blankToNull(rs.getString("track_state")),
                                rs.getBigDecimal("water_pct"), blankToNull(rs.getString("weather")))))
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없습니다: " + raceId));

        // 구간 통과 순위: 체크포인트 → (마번 → 순위)
        Map<String, Map<Integer, Integer>> passByCheckpoint = new LinkedHashMap<>();
        Map<String, Map<Integer, Integer>> parsed = new LinkedHashMap<>();
        jdbc.sql("select checkpoint, order_raw from racing.race_corner_order where race_id = :id")
                .param("id", raceId)
                .query((rs, i) -> Map.entry(rs.getString("checkpoint"), rs.getString("order_raw")))
                .list()
                .forEach(e -> parsed.put(e.getKey(), CheckpointOrderParser.parse(e.getValue())));
        orderedCheckpoints(parsed.keySet()).forEach(cp -> passByCheckpoint.put(cp, parsed.get(cp)));

        List<Entry> entries = jdbc.sql("""
                select e.chul_no, e.hr_no, e.horse_name, e.jockey_name, e.trainer_name, e.owner_name,
                       e.sex, e.age, e.birth_country, e.rating, e.carried_kg, e.body_weight_kg,
                       e.body_weight_delta, e.equipment, e.status_code, s.name_ko as status_name,
                       e.finish_pos, e.finish_time, e.margin_raw, e.win_odds, e.place_odds
                from racing.race_entry e
                join racing.entry_status s on s.status_code = e.status_code
                where e.race_id = :id
                order by e.chul_no
                """)
                .param("id", raceId)
                .query((rs, i) -> {
                    int chulNo = rs.getInt("chul_no");
                    Map<String, Integer> pass = new LinkedHashMap<>();
                    passByCheckpoint.forEach((cp, ranks) -> pass.put(cp, ranks.get(chulNo)));
                    return new Entry(
                            chulNo, rs.getString("hr_no"), rs.getString("horse_name"),
                            blankToNull(rs.getString("jockey_name")), blankToNull(rs.getString("trainer_name")),
                            blankToNull(rs.getString("owner_name")), blankToNull(rs.getString("sex")),
                            rs.getObject("age", Integer.class), blankToNull(rs.getString("birth_country")),
                            rs.getObject("rating", Integer.class), rs.getBigDecimal("carried_kg"),
                            rs.getObject("body_weight_kg", Integer.class), rs.getObject("body_weight_delta", Integer.class),
                            blankToNull(rs.getString("equipment")), rs.getString("status_code"),
                            rs.getString("status_name"), rs.getObject("finish_pos", Integer.class),
                            formatTime(rs.getBigDecimal("finish_time")), blankToNull(rs.getString("margin_raw")),
                            rs.getBigDecimal("win_odds"), rs.getBigDecimal("place_odds"), pass);
                })
                .list();

        return new RaceDetail(raceId, head.meetCode(), head.meetName(), head.date(), head.raceNo(), head.status(),
                head.conditions(), entries, List.copyOf(passByCheckpoint.keySet()), oddsPools(raceId, entries));
    }

    /** 승식별 배당(낮은 순). 모든 조합 배당(race_odds)이 없는 옛 경주는 출전표의 단승·연승으로 대신한다. */
    public List<OddsRow> odds(long raceId, String pool, int limit) {
        if (!POOLS.contains(pool)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "알 수 없는 승식입니다: " + pool);
        }
        int max = Math.min(Math.max(limit, 1), 200);
        List<OddsRow> rows = jdbc.sql("""
                select combination, odds from racing.race_odds
                where race_id = :id and pool_code = :pool
                order by odds, combination
                limit :max
                """)
                .param("id", raceId)
                .param("pool", pool)
                .param("max", max)
                .query((rs, i) -> new OddsRow(rs.getString("combination"), rs.getBigDecimal("odds")))
                .list();
        if (!rows.isEmpty() || !(pool.equals("WIN") || pool.equals("PLACE"))) {
            return rows;
        }
        String column = pool.equals("WIN") ? "win_odds" : "place_odds"; // 상수 두 개 중 하나라 SQL 주입 여지 없음
        return jdbc.sql("select chul_no::text as combination, " + column + " as odds from racing.race_entry"
                        + " where race_id = :id and " + column + " is not null order by " + column + ", chul_no limit :max")
                .param("id", raceId)
                .param("max", max)
                .query((rs, i) -> new OddsRow(rs.getString("combination"), rs.getBigDecimal("odds")))
                .list();
    }

    private List<String> oddsPools(long raceId, List<Entry> entries) {
        Set<String> pools = new LinkedHashSet<>();
        if (entries.stream().anyMatch(e -> e.winOdds() != null)) {
            pools.add("WIN");
        }
        if (entries.stream().anyMatch(e -> e.placeOdds() != null)) {
            pools.add("PLACE");
        }
        pools.addAll(jdbc.sql("""
                select o.pool_code
                from racing.race_odds o
                join racing.bet_pool b on b.pool_code = o.pool_code
                where o.race_id = :id
                group by o.pool_code, b.sort_order
                order by b.sort_order
                """)
                .param("id", raceId)
                .query(String.class)
                .list());
        return List.copyOf(pools);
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
