package com.trackon.smallhorse.race;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.trackon.smallhorse.race.PastRaceDtos.Checkpoint;
import com.trackon.smallhorse.race.PastRaceDtos.FavoriteStat;
import com.trackon.smallhorse.race.PastRaceDtos.Payout;
import com.trackon.smallhorse.race.PastRaceDtos.PoolOddsStat;
import com.trackon.smallhorse.race.PastRaceDtos.RevealEntry;

/**
 * racing 스키마(마사회 경주 데이터, db/init) 읽기 전용 조회.
 * JPA 엔티티로 매핑하지 않는다: ddl-auto 가 경주 테이블을 건드리지 않게 하기 위해서다.
 */
@Repository
public class PastRaceRepository {

    private final JdbcClient jdbc;

    public PastRaceRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 모의베팅에 낼 수 있는 경주. 정산에 필요한 결과·배당이 다 있고 동착이 없는 확정 경주만. */
    public record PlayableRace(long raceId, String meet) {
    }

    public List<PlayableRace> findPlayableRaces() {
        return jdbc.sql("""
                select r.race_id, c.name meet
                from racing.race r
                join racing.racecourse c on c.meet_code = r.meet_code
                where r.is_final and r.status = 'FINISHED' and r.n_starters between 7 and 14
                  and exists (select 1 from racing.race_payout p where p.race_id = r.race_id)
                  -- 연승은 7두 이하면 2위까지, 8두 이상이면 3위까지. 두수는 마사회가 발매 두수(출전취소만 뺌)나
                  -- 실제 출주 두수(경주제외·출발제외도 뺌) 중 하나로 정하므로 둘 중 하나와 맞으면 낸다.
                  and (select count(*) from racing.race_payout p where p.race_id = r.race_id and p.pool_code = 'PLACE')
                      in (case when (select count(*) from racing.race_entry e
                                     where e.race_id = r.race_id
                                       and e.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED')) <= 7
                               then 2 else 3 end,
                          case when (select count(*) from racing.race_entry e
                                     where e.race_id = r.race_id and e.status_code <> 'SCRATCHED') <= 7
                               then 2 else 3 end)
                  and not exists (
                    select 1 from racing.race_entry e
                    where e.race_id = r.race_id
                      and (e.status_code in ('RACE_CANCELLED', 'RACE_VOID')
                           -- 동착은 배당표에 조합이 하나만 나와 정산할 수 없다
                           or e.margin_raw like '%동순위%'
                           or (e.finish_pos is not null
                               and (e.finish_time is null or e.s1f_time is null or e.win_odds is null))))
                order by r.race_id
                """)
                .query((rs, i) -> new PlayableRace(rs.getLong("race_id"), rs.getString("meet")))
                .list();
    }

    public record RaceRow(long raceId, String meet, int distance, String grade, String weightRule,
                          String ageCond, String weather, String track, Double waterPct, int starters,
                          String raceName, String date, int raceNo) {
    }

    public Optional<RaceRow> findRace(long raceId) {
        return jdbc.sql("""
                select r.race_id, c.name meet, r.distance_m, r.grade_raw, r.weight_rule, r.age_cond,
                       r.weather, r.track_state, r.water_pct, r.n_starters, r.race_name,
                       to_char(r.race_date, 'YYYY-MM-DD') race_date, r.race_no
                from racing.race r join racing.racecourse c on c.meet_code = r.meet_code
                where r.race_id = :id
                """)
                .param("id", raceId)
                .query((rs, i) -> new RaceRow(rs.getLong("race_id"), rs.getString("meet"), rs.getInt("distance_m"),
                        rs.getString("grade_raw"), rs.getString("weight_rule"), rs.getString("age_cond"),
                        rs.getString("weather"), rs.getString("track_state"), dbl(rs, "water_pct"),
                        rs.getInt("n_starters"), rs.getString("race_name"), rs.getString("race_date"),
                        rs.getInt("race_no")))
                .optional();
    }

    /** 경주 전 정보. 최근 성적·스타일은 이 경주 날짜 이전 기록만 쓴다(결과 유출 방지). */
    public record BlindEntryRow(int no, String statusCode, String sex, Integer age, String origin, Integer rating,
                                Double carriedKg, Double jockeyAllowanceKg, Integer bodyWeight,
                                Integer bodyWeightDelta, Double winOdds, Double placeOdds,
                                Integer starts, Integer wins, Integer jkStarts1y, Integer jkWins1y,
                                List<String> recent, Double relS1f, Double gain, int nPrev) {
    }

    public List<BlindEntryRow> findBlindEntries(long raceId) {
        return jdbc.sql("""
                select e.chul_no, e.status_code, e.sex, e.age, e.birth_country, e.rating, e.carried_kg,
                       e.jockey_allowance_kg, e.body_weight_kg, e.body_weight_delta, e.win_odds, e.place_odds,
                       s.hr_starts_total, s.hr_wins_total, s.jk_starts_1y, s.jk_wins_1y,
                       form.recent, form.rel_s1f, form.gain, coalesce(form.n_prev, 0) n_prev
                from racing.race_entry e
                join racing.race r on r.race_id = e.race_id
                left join racing.entry_career_snapshot s on s.race_id = e.race_id and s.chul_no = e.chul_no
                left join lateral (
                  select string_agg(p.res, ',' order by p.race_date desc) recent,
                         avg(p.s1f_rank::numeric / nullif(p.n_fin, 0)) rel_s1f,
                         avg(p.s1f_rank - p.finish_pos) gain,
                         count(*) n_prev
                  from (
                    select coalesce(pe.finish_pos::text, st.name_ko) res, pr.race_date, pe.s1f_rank, pe.finish_pos,
                           (select count(*) from racing.race_entry x
                            where x.race_id = pe.race_id and x.finish_pos is not null) n_fin
                    from racing.race_entry pe
                    join racing.race pr on pr.race_id = pe.race_id
                    join racing.entry_status st on st.status_code = pe.status_code
                    where pe.hr_no = e.hr_no and pr.race_date < r.race_date and pr.is_final
                    order by pr.race_date desc
                    limit 5) p
                ) form on true
                where e.race_id = :id
                order by e.chul_no
                """)
                .param("id", raceId)
                .query((rs, i) -> new BlindEntryRow(rs.getInt("chul_no"), rs.getString("status_code"),
                        rs.getString("sex"), integer(rs, "age"), rs.getString("birth_country"), integer(rs, "rating"),
                        dbl(rs, "carried_kg"), dbl(rs, "jockey_allowance_kg"), integer(rs, "body_weight_kg"),
                        integer(rs, "body_weight_delta"), dbl(rs, "win_odds"), dbl(rs, "place_odds"),
                        integer(rs, "hr_starts_total"), integer(rs, "hr_wins_total"),
                        integer(rs, "jk_starts_1y"), integer(rs, "jk_wins_1y"),
                        split(rs.getString("recent")), dbl(rs, "rel_s1f"), dbl(rs, "gain"), rs.getInt("n_prev")))
                .list();
    }

    public List<RevealEntry> findRevealEntries(long raceId) {
        Map<Integer, List<Checkpoint>> checkpoints = new LinkedHashMap<>();
        jdbc.sql("""
                select chul_no, meters_from_start, cum_time, pass_rank, checkpoint
                from racing.entry_checkpoint where race_id = :id order by chul_no, seq
                """)
                .param("id", raceId)
                .query(rs -> {
                    checkpoints.computeIfAbsent(rs.getInt("chul_no"), k -> new ArrayList<>())
                            .add(new Checkpoint(integer(rs, "meters_from_start"), dbl(rs, "cum_time"),
                                    integer(rs, "pass_rank"), rs.getString("checkpoint")));
                });
        return jdbc.sql("""
                select e.chul_no, e.horse_name, e.jockey_name, e.trainer_name, st.name_ko status,
                       e.finish_pos, e.finish_time, e.margin_raw, e.margin_to_winner, e.s1f_rank,
                       e.last3f_time, e.last1f_time
                from racing.race_entry e join racing.entry_status st on st.status_code = e.status_code
                where e.race_id = :id
                order by e.chul_no
                """)
                .param("id", raceId)
                .query((rs, i) -> {
                    int no = rs.getInt("chul_no");
                    return new RevealEntry(no, rs.getString("horse_name"), rs.getString("jockey_name"),
                            rs.getString("trainer_name"), rs.getString("status"), integer(rs, "finish_pos"),
                            dbl(rs, "finish_time"), rs.getString("margin_raw"), dbl(rs, "margin_to_winner"),
                            integer(rs, "s1f_rank"), dbl(rs, "last3f_time"), dbl(rs, "last1f_time"),
                            checkpoints.getOrDefault(no, List.of()));
                })
                .list();
    }

    /** 승식 이름 → 적중 조합. 승식 순서는 bet_pool.sort_order. */
    public Map<String, List<Payout>> findPayouts(long raceId) {
        Map<String, List<Payout>> payouts = new LinkedHashMap<>();
        jdbc.sql("""
                select b.name_ko, p.combination, p.odds
                from racing.race_payout p join racing.bet_pool b on b.pool_code = p.pool_code
                where p.race_id = :id
                order by b.sort_order, p.hit_no
                """)
                .param("id", raceId)
                .query(rs -> {
                    payouts.computeIfAbsent(rs.getString("name_ko"), k -> new ArrayList<>())
                            .add(new Payout(rs.getString("combination"), rs.getDouble("odds")));
                });
        return payouts;
    }

    // ---- 학습 팁 통계 (전체 확정 경주 기준) ----

    public int countFinalRaces() {
        return jdbc.sql("select count(*) from racing.race where is_final").query(Integer.class).single();
    }

    /** 인기 1~3위 말의 우승·3위 내 비율(%). */
    public Map<String, FavoriteStat> favoriteStats() {
        Map<String, FavoriteStat> out = new LinkedHashMap<>();
        jdbc.sql("""
                select popularity_rank fav,
                       round(100.0 * avg((finish_pos = 1)::int), 1) win,
                       round(100.0 * avg((finish_pos <= 3)::int), 1) top3
                from racing.race_entry e join racing.race r on r.race_id = e.race_id
                where r.is_final and e.finish_pos is not null and e.popularity_rank <= 3
                group by 1 order by 1
                """)
                .query(rs -> {
                    out.put(String.valueOf(rs.getInt("fav")), new FavoriteStat(rs.getDouble("win"), rs.getDouble("top3")));
                });
        return out;
    }

    /** 출발 200m 지점 1위 말이 우승한 비율(%). */
    public double s1fLeaderWinPct() {
        return jdbc.sql("""
                select coalesce(round(100.0 * avg((finish_pos = 1)::int), 1), 0)
                from racing.race_entry e join racing.race r on r.race_id = e.race_id
                where r.is_final and e.finish_pos is not null and e.s1f_rank = 1
                """).query(Double.class).single();
    }

    public Map<String, PoolOddsStat> poolOddsStats() {
        Map<String, PoolOddsStat> out = new LinkedHashMap<>();
        jdbc.sql("""
                select b.name_ko, round(avg(p.odds), 1) avg,
                       percentile_cont(0.5) within group (order by p.odds) median
                from racing.race_payout p
                join racing.race r on r.race_id = p.race_id
                join racing.bet_pool b on b.pool_code = p.pool_code
                where r.is_final
                group by b.name_ko, b.sort_order order by b.sort_order
                """)
                .query(rs -> {
                    out.put(rs.getString("name_ko"), new PoolOddsStat(rs.getDouble("avg"), rs.getDouble("median")));
                });
        return out;
    }

    // ---- ResultSet helpers: SQL null 은 null 로 유지 ----

    private static Integer integer(ResultSet rs, String col) throws SQLException {
        int v = rs.getInt(col);
        return rs.wasNull() ? null : v;
    }

    private static Double dbl(ResultSet rs, String col) throws SQLException {
        BigDecimal v = rs.getBigDecimal(col);
        return v == null ? null : v.doubleValue();
    }

    private static List<String> split(String csv) {
        return csv == null || csv.isEmpty() ? List.of() : Arrays.asList(csv.split(","));
    }
}
