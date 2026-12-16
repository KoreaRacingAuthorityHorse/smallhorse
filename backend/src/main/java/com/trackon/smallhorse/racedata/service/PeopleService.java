package com.trackon.smallhorse.racedata.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.racedata.dto.PeopleDtos.Bucket;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.Month;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.Roi;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.Stat;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.TopHorse;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.PersonDetail;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.Person;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.RecentRun;
import com.trackon.smallhorse.racedata.entity.Jockey;
import com.trackon.smallhorse.racedata.entity.Racecourse;
import com.trackon.smallhorse.racedata.entity.Trainer;
import com.trackon.smallhorse.racedata.repository.JockeyRepository;
import com.trackon.smallhorse.racedata.repository.RaceEntryRepository;
import com.trackon.smallhorse.racedata.repository.RacecourseRepository;
import com.trackon.smallhorse.racedata.repository.TrainerRepository;

/** 기수·조교사 성적 조회. 읽기 전용. */
@Service
@Transactional(readOnly = true)
public class PeopleService {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final List<String> NON_STARTER =
            List.of("SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID");
    private static final int RECENT_LIMIT = 10;

    private final JockeyRepository jockeyRepository;
    private final TrainerRepository trainerRepository;
    private final RaceEntryRepository entryRepository;
    private final RacecourseRepository racecourseRepository;

    public PeopleService(JockeyRepository jockeyRepository, TrainerRepository trainerRepository,
                         RaceEntryRepository entryRepository, RacecourseRepository racecourseRepository) {
        this.jockeyRepository = jockeyRepository;
        this.trainerRepository = trainerRepository;
        this.entryRepository = entryRepository;
        this.racecourseRepository = racecourseRepository;
    }

    public List<Person> jockeys() {
        Map<Integer, String> meets = meetNames();
        LocalDate today = LocalDate.now(SEOUL);
        Set<String> withRuns = new HashSet<>(entryRepository.findJockeyNosWithRuns(NON_STARTER));
        return jockeyRepository.findByStartsTotalGreaterThan(0).stream()
                .map(j -> person(j.getJkNo(), j.getName(), meets.get(j.getHomeMeet()), j.getBirthDate(), today,
                        j.getStartsTotal(), j.getWinsTotal(), j.getSecondsTotal(), j.getThirdsTotal(),
                        j.getStarts1y(), j.getWins1y(), withRuns.contains(j.getJkNo())))
                .toList();
    }

    public List<Person> trainers() {
        Map<Integer, String> meets = meetNames();
        LocalDate today = LocalDate.now(SEOUL);
        Set<String> withRuns = new HashSet<>(entryRepository.findTrainerNosWithRuns(NON_STARTER));
        return trainerRepository.findByStartsTotalGreaterThan(0).stream()
                .map(t -> person(t.getTrNo(), t.getName(), meets.get(t.getHomeMeet()), t.getBirthDate(), today,
                        t.getStartsTotal(), t.getWinsTotal(), t.getSecondsTotal(), t.getThirdsTotal(),
                        t.getStarts1y(), t.getWins1y(), withRuns.contains(t.getTrNo())))
                .toList();
    }

    /** 최근 경기(결과가 나온 경주만, 최신순). */
    public List<RecentRun> recentJockey(String jkNo) {
        if (!jockeyRepository.existsById(jkNo)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "기수를 찾을 수 없습니다: " + jkNo);
        }
        return toRuns(entryRepository.findRecentByJockey(jkNo, NON_STARTER, PageRequest.of(0, RECENT_LIMIT)));
    }

    public List<RecentRun> recentTrainer(String trNo) {
        if (!trainerRepository.existsById(trNo)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "조교사를 찾을 수 없습니다: " + trNo);
        }
        return toRuns(entryRepository.findRecentByTrainer(trNo, NON_STARTER, PageRequest.of(0, RECENT_LIMIT)));
    }

    /** 기수 상세. 통산·1년 성적은 기수 테이블 값, 나머지는 출주 이력을 집계한다. */
    public PersonDetail jockeyDetail(String jkNo) {
        Jockey j = jockeyRepository.findById(jkNo)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "기수를 찾을 수 없습니다: " + jkNo));
        return detail(j.getJkNo(), j.getName(), j.getHomeMeet(), j.getBirthDate(), j.getPart(), j.getDebutDate(),
                j.getCarryKgMin() == null ? null : j.getCarryKgMin().doubleValue(),
                stat(j.getStartsTotal(), j.getWinsTotal(), j.getSecondsTotal(), j.getThirdsTotal()),
                stat(j.getStarts1y(), j.getWins1y(), j.getSeconds1y(), j.getThirds1y()),
                entryRepository.findRunsByJockey(jkNo, NON_STARTER), peerAverages(true, jkNo));
    }

    public PersonDetail trainerDetail(String trNo) {
        Trainer t = trainerRepository.findById(trNo)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "조교사를 찾을 수 없습니다: " + trNo));
        return detail(t.getTrNo(), t.getName(), t.getHomeMeet(), t.getBirthDate(), t.getPart(), t.getDebutDate(), null,
                stat(t.getStartsTotal(), t.getWinsTotal(), t.getSecondsTotal(), t.getThirdsTotal()),
                stat(t.getStarts1y(), t.getWins1y(), t.getSeconds1y(), t.getThirds1y()),
                entryRepository.findRunsByTrainer(trNo, NON_STARTER), peerAverages(false, trNo));
    }

    /** runs: [경주일, 거리, 도착순위, 인기순위, 단승배당, 마번, 마명] 최신순. */
    private PersonDetail detail(String no, String name, Integer homeMeet, LocalDate birth, String part, LocalDate debut,
                                Double carryKgMin, Stat total, Stat year, List<Object[]> runs, Averages avgs) {
        LocalDate today = LocalDate.now(SEOUL);

        // 첫 출주 달부터 마지막 출주 달까지 모든 달(쉰 달은 0). runs 는 최신순이라 양 끝이 마지막·첫 출주다.
        Map<YearMonth, int[]> months = new LinkedHashMap<>();
        if (!runs.isEmpty()) {
            YearMonth last = YearMonth.from((LocalDate) runs.get(0)[0]);
            for (YearMonth ym = YearMonth.from((LocalDate) runs.get(runs.size() - 1)[0]); !ym.isAfter(last); ym = ym.plusMonths(1)) {
                months.put(ym, new int[2]);
            }
        }

        Map<YearMonth, Set<LocalDate>> raceDays = new HashMap<>();
        String[] distLabels = {"단거리 (~1200m)", "중거리 (1300~1600m)", "장거리 (1700m~)"};
        String[] popLabels = {"인기마 (1~3번 인기)", "중간 (4~6번 인기)", "비인기 (7번 인기~)"};
        int[][] dist = new int[3][3], pop = new int[3][3]; // [구간][출주, 1착, 3착 이내]
        int bets = 0;
        double returned = 0;
        Map<String, int[]> horses = new LinkedHashMap<>();
        Map<String, String> horseNames = new HashMap<>();

        for (Object[] r : runs) {
            YearMonth ym = YearMonth.from((LocalDate) r[0]);
            Integer distance = (Integer) r[1], pos = (Integer) r[2], rank = (Integer) r[3];
            BigDecimal odds = (BigDecimal) r[4];
            String hrNo = (String) r[5];
            boolean win = pos != null && pos == 1, top3 = pos != null && pos <= 3;

            int[] m = months.get(ym);
            if (m != null) { m[0]++; if (win) m[1]++; }
            raceDays.computeIfAbsent(ym, k -> new HashSet<>()).add((LocalDate) r[0]);
            if (distance != null) tally(dist[distance <= 1200 ? 0 : distance <= 1600 ? 1 : 2], win, top3);
            if (rank != null) tally(pop[rank <= 3 ? 0 : rank <= 6 ? 1 : 2], win, top3);
            if (odds != null && pos != null) { bets++; if (win) returned += odds.doubleValue(); }
            if (hrNo != null) {
                tally(horses.computeIfAbsent(hrNo, k -> new int[3]), win, top3);
                horseNames.putIfAbsent(hrNo, (String) r[6]); // 최신순이라 처음 값이 가장 최근 마명
            }
        }

        List<Month> monthly = months.entrySet().stream()
                .map(e -> new Month(e.getKey().toString(), e.getValue()[0], e.getValue()[1], raceDays.getOrDefault(e.getKey(), Set.of()).size())).toList();
        List<TopHorse> topHorses = horses.entrySet().stream()
                .sorted((a, b) -> b.getValue()[0] - a.getValue()[0])
                .limit(5)
                .map(e -> new TopHorse(e.getKey(), horseNames.get(e.getKey()), e.getValue()[0], e.getValue()[1], e.getValue()[2]))
                .toList();
        Integer age = birth == null ? null : Period.between(birth, today).getYears();
        Integer career = debut == null ? null : Period.between(debut, today).getYears();
        return new PersonDetail(no, name, meetNames().get(homeMeet), age, part, debut == null ? null : debut.toString(), career,
                carryKgMin, total, year, monthly, buckets(distLabels, dist, avgs == null ? null : avgs.distance()),
                buckets(popLabels, pop, avgs == null ? null : avgs.popularity()),
                new Roi(bets, bets == 0 ? null : Math.round(returned / bets * 1000) / 10.0), topHorses);
    }

    /** 구간별 비교군 평균 승률(%). 구간 순서는 detail 의 distLabels·popLabels 와 같다. */
    private record Averages(double[] distance, double[] popularity) {
    }

    /** 한 사람의 구간별 [출주, 1착]. */
    private record Agg(String no, long[][] dist, long[][] pop) {
        long starts() {
            return dist[0][0] + dist[1][0] + dist[2][0];
        }
    }

    private static final int PEERS = 30;
    private static final long TABLE_TTL_MS = 10 * 60 * 1000L;

    private static final class Table {
        volatile Map<String, Agg> byNo;
        volatile long at;
    }

    private final Table jockeyTable = new Table();
    private final Table trainerTable = new Table();

    /**
     * 비교군 평균: 이 사람과 출주 수(수집된 경주 기준)가 가장 비슷한 사람 PEERS 명의 구간별 승률.
     * 출주가 아주 적은 사람이나 아주 많은 사람과 섞이지 않게 하려는 것이다. 비교할 사람이 없으면 null.
     */
    private Averages peerAverages(boolean jockey, String no) {
        Map<String, Agg> all = table(jockey);
        Agg self = all.get(no);
        if (self == null) return null;
        long mine = self.starts();
        List<Agg> peers = all.values().stream()
                .filter((a) -> !a.no().equals(no))
                .sorted(Comparator.comparingLong((Agg a) -> Math.abs(a.starts() - mine)))
                .limit(PEERS)
                .toList();
        if (peers.isEmpty()) return null;
        long[][] dist = new long[3][2], pop = new long[3][2];
        for (Agg a : peers) {
            for (int i = 0; i < 3; i++) {
                add(dist[i], a.dist()[i][0], a.dist()[i][1]);
                add(pop[i], a.pop()[i][0], a.pop()[i][1]);
            }
        }
        return new Averages(rates(dist), rates(pop));
    }

    /** 사람별 구간 집계. 전체를 훑는 쿼리라 잠시 기억해 둔다. */
    private Map<String, Agg> table(boolean jockey) {
        Table t = jockey ? jockeyTable : trainerTable;
        long now = System.currentTimeMillis();
        Map<String, Agg> cur = t.byNo;
        if (cur != null && now - t.at < TABLE_TTL_MS) return cur;
        Map<String, Agg> m = new HashMap<>();
        for (Object[] r : jockey ? entryRepository.countByJockeyDistance(NON_STARTER) : entryRepository.countByTrainerDistance(NON_STARTER)) {
            int d = (Integer) r[1];
            add(m.computeIfAbsent((String) r[0], k -> new Agg(k, new long[3][2], new long[3][2])).dist()[d <= 1200 ? 0 : d <= 1600 ? 1 : 2],
                    ((Number) r[2]).longValue(), ((Number) r[3]).longValue());
        }
        for (Object[] r : jockey ? entryRepository.countByJockeyPopularity(NON_STARTER) : entryRepository.countByTrainerPopularity(NON_STARTER)) {
            int rank = (Integer) r[1];
            Agg a = m.get((String) r[0]);
            if (a != null) add(a.pop()[rank <= 3 ? 0 : rank <= 6 ? 1 : 2], ((Number) r[2]).longValue(), ((Number) r[3]).longValue());
        }
        t.byNo = m;
        t.at = now;
        return m;
    }

    private static void add(long[] c, long starts, long wins) {
        c[0] += starts;
        c[1] += wins;
    }

    private static double[] rates(long[][] c) {
        double[] out = new double[c.length];
        for (int i = 0; i < c.length; i++) out[i] = c[i][0] == 0 ? 0 : Math.round(c[i][1] * 1000.0 / c[i][0]) / 10.0;
        return out;
    }

    private static void tally(int[] c, boolean win, boolean top3) {
        c[0]++;
        if (win) c[1]++;
        if (top3) c[2]++;
    }

    private static List<Bucket> buckets(String[] labels, int[][] c, double[] avg) {
        List<Bucket> out = new ArrayList<>();
        for (int i = 0; i < labels.length; i++) out.add(new Bucket(labels[i], c[i][0], c[i][1], c[i][2], avg == null ? null : avg[i]));
        return out;
    }

    private static Stat stat(Integer starts, Integer wins, Integer seconds, Integer thirds) {
        return new Stat(nz(starts), nz(wins), nz(seconds), nz(thirds));
    }

    private List<RecentRun> toRuns(List<Object[]> rows) {
        Map<Integer, String> meets = meetNames();
        return rows.stream()
                .map(r -> new RecentRun(((LocalDate) r[0]).toString(), meets.get((Integer) r[1]), (Integer) r[1],
                        (Integer) r[2], (String) r[3], (Integer) r[4]))
                .toList();
    }

    private Map<Integer, String> meetNames() {
        return racecourseRepository.findAll().stream()
                .collect(Collectors.toMap(Racecourse::getMeetCode, Racecourse::getName, (a, b) -> a));
    }

    private static Person person(String no, String name, String meet, LocalDate birth, LocalDate today,
                                 Integer starts, Integer wins, Integer seconds, Integer thirds,
                                 Integer starts1y, Integer wins1y, boolean hasRecent) {
        Integer age = birth == null ? null : Period.between(birth, today).getYears();
        return new Person(no, name, meet, age, nz(starts), nz(wins), nz(seconds), nz(thirds), nz(starts1y), nz(wins1y), hasRecent);
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
