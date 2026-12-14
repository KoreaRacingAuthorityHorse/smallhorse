package com.trackon.smallhorse.racedata.service;

import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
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

    private List<RecentRun> toRuns(List<Object[]> rows) {
        Map<Integer, String> meets = meetNames();
        return rows.stream()
                .map(r -> new RecentRun(((LocalDate) r[0]).toString(), meets.get((Integer) r[1]),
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
