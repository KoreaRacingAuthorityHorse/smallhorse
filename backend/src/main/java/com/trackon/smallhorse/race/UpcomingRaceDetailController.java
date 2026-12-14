package com.trackon.smallhorse.race;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceDetail;
import com.trackon.smallhorse.racedata.service.RaceService;

/** Upcoming betting detail extension. Keeps the shared race-data API response untouched. */
@RestController
@RequestMapping("/api/races")
public class UpcomingRaceDetailController {
    private final RaceService races;
    private final JdbcClient jdbc;

    public UpcomingRaceDetailController(RaceService races, JdbcClient jdbc) {
        this.races = races;
        this.jdbc = jdbc;
    }

    @GetMapping("/{raceId}/betting-detail")
    public UpcomingDetail detail(@PathVariable long raceId) {
        RaceDetail race = races.detail(raceId);
        if (!"SCHEDULED".equals(race.status())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "예정 경주를 찾을 수 없습니다.");
        }
        List<EntryTableData> entries = jdbc.sql("""
                select e.chul_no,
                       coalesce(s.hr_starts_total, nullif(history.starts, 0)) as starts,
                       coalesce(s.hr_wins_total, case when history.starts > 0 then history.wins end) as wins,
                       case when coalesce(s.jk_starts_1y, jockey_history.starts) > 0
                            then round(100.0 * coalesce(s.jk_wins_1y, jockey_history.wins)
                                       / coalesce(s.jk_starts_1y, jockey_history.starts), 1)
                            else null end as jockey_win_pct,
                       history.recent,
                       history.relative_s1f,
                       history.position_gain,
                       coalesce(history.previous_count, 0) as previous_count,
                       case when coalesce(history.previous_count, 0) = 0 or history.relative_s1f is null then '기록 없음'
                            when history.relative_s1f <= 0.3 then '초반 질주형'
                            when history.relative_s1f >= 0.6 and history.position_gain >= 1.5 then '막판 추격형'
                            when history.relative_s1f >= 0.6 then '후반 대기형'
                            else '중간 추격형' end as running_style
                from racing.race_entry e
                join racing.race r on r.race_id = e.race_id
                left join racing.entry_career_snapshot s
                  on s.race_id = e.race_id and s.chul_no = e.chul_no
                left join lateral (
                  select (select count(*)::integer from racing.race_entry pe
                          join racing.race pr on pr.race_id = pe.race_id
                          where pe.hr_no = e.hr_no and pr.race_date < r.race_date and pr.is_final
                            and pe.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')) as starts,
                         (select count(*)::integer from racing.race_entry pe
                          join racing.race pr on pr.race_id = pe.race_id
                          where pe.hr_no = e.hr_no and pr.race_date < r.race_date and pr.is_final
                            and pe.finish_pos = 1) as wins,
                         form.recent, form.relative_s1f, form.position_gain, form.previous_count
                  from lateral (
                    select string_agg(p.result, ',' order by p.race_date desc, p.race_no desc) as recent,
                           avg(p.s1f_rank::numeric / nullif(p.starters, 0)) as relative_s1f,
                           avg(p.s1f_rank - p.finish_pos) as position_gain,
                           count(*) filter (where p.s1f_rank is not null)::integer as previous_count
                    from (
                      select coalesce(pe.finish_pos::text, ps.name_ko) as result,
                             pr.race_date, pr.race_no, pe.s1f_rank, pe.finish_pos,
                             (select count(*) from racing.race_entry se
                              where se.race_id = pe.race_id and se.finish_pos is not null) as starters
                      from racing.race_entry pe
                      join racing.race pr on pr.race_id = pe.race_id
                      join racing.entry_status ps on ps.status_code = pe.status_code
                      where pe.hr_no = e.hr_no and pr.race_date < r.race_date and pr.is_final
                        and ps.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
                      order by pr.race_date desc, pr.race_no desc
                      limit 5
                    ) p
                  ) form
                ) history on true
                left join lateral (
                  select count(*)::integer as starts,
                         count(*) filter (where je.finish_pos = 1)::integer as wins
                  from racing.race_entry je
                  join racing.race jr on jr.race_id = je.race_id
                  where je.jk_no = e.jk_no and je.jk_no is not null
                    and jr.is_final and jr.race_date < r.race_date
                    and jr.race_date >= r.race_date - interval '1 year'
                    and je.status_code not in ('SCRATCHED', 'EXCLUDED', 'START_EXCLUDED', 'RACE_CANCELLED', 'RACE_VOID')
                ) jockey_history on true
                where e.race_id = :raceId
                order by e.chul_no
                """)
                .param("raceId", raceId)
                .query((rs, row) -> new EntryTableData(
                        rs.getInt("chul_no"), splitRecent(rs.getString("recent")),
                        rs.getString("running_style"), nullableInt(rs, "starts"), nullableInt(rs, "wins"),
                        rs.getBigDecimal("jockey_win_pct"), null, null, null))
                .list();
        return new UpcomingDetail(race, entries);
    }

    private static List<String> splitRecent(String value) {
        return value == null || value.isBlank() ? List.of() : List.of(value.split(","));
    }

    private static Integer nullableInt(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    public record UpcomingDetail(RaceDetail race, List<EntryTableData> tableEntries) {}
    public record EntryTableData(int chulNo, List<String> recent, String style, Integer starts, Integer wins,
                                BigDecimal jockeyWinPct, Integer popularityRank, BigDecimal winOdds,
                                BigDecimal placeOdds) {}
}
