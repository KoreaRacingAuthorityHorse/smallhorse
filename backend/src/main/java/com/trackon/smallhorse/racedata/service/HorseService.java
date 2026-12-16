package com.trackon.smallhorse.racedata.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.racedata.dto.HorseDtos.Condition;
import com.trackon.smallhorse.racedata.dto.HorseDtos.HorseDetail;
import com.trackon.smallhorse.racedata.dto.HorseDtos.HorseRun;
import com.trackon.smallhorse.racedata.dto.HorseDtos.HorseSummary;
import com.trackon.smallhorse.racedata.dto.HorseDtos.Stat;
import com.trackon.smallhorse.racedata.dto.HorseDtos.Treatment;
import com.trackon.smallhorse.racedata.entity.Horse;
import com.trackon.smallhorse.racedata.entity.RaceEntry;
import com.trackon.smallhorse.racedata.entity.Racecourse;
import com.trackon.smallhorse.racedata.entity.Trainer;
import com.trackon.smallhorse.racedata.repository.HorseRepository;
import com.trackon.smallhorse.racedata.repository.HorseTreatmentRepository;
import com.trackon.smallhorse.racedata.repository.RaceEntryRepository;
import com.trackon.smallhorse.racedata.repository.RacecourseRepository;
import com.trackon.smallhorse.racedata.repository.TrainerRepository;

/** 경주마 성적·몸 상태 조회. 읽기 전용. */
@Service
@Transactional(readOnly = true)
public class HorseService {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final List<String> NON_STARTER =
            List.of("SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID");
    private static final int RECENT_LIMIT = 10;

    private final HorseRepository horseRepository;
    private final TrainerRepository trainerRepository;
    private final HorseTreatmentRepository treatmentRepository;
    private final RaceEntryRepository entryRepository;
    private final RacecourseRepository racecourseRepository;

    public HorseService(HorseRepository horseRepository, TrainerRepository trainerRepository,
                        HorseTreatmentRepository treatmentRepository, RaceEntryRepository entryRepository,
                        RacecourseRepository racecourseRepository) {
        this.horseRepository = horseRepository;
        this.trainerRepository = trainerRepository;
        this.treatmentRepository = treatmentRepository;
        this.entryRepository = entryRepository;
        this.racecourseRepository = racecourseRepository;
    }

    public List<HorseSummary> horses() {
        Map<Integer, String> meets = meetNames();
        Map<String, String> trainers = trainerRepository.findAll().stream()
                .collect(Collectors.toMap(Trainer::getTrNo, Trainer::getName, (a, b) -> a));
        int year = LocalDate.now(SEOUL).getYear();
        return horseRepository.findByStartsTotalGreaterThan(0).stream()
                .map(h -> new HorseSummary(h.getHrNo(), h.getName(), meets.get(h.getHomeMeet()), h.getSex(),
                        age(h, year), h.getGrade(), trainers.get(h.getTrainerNo()),
                        nz(h.getStartsTotal()), nz(h.getWinsTotal()), nz(h.getSecondsTotal()), nz(h.getThirdsTotal()),
                        nz(h.getStarts1y()),
                        h.getPrizeTotal() == null ? 0 : h.getPrizeTotal()))
                .toList();
    }

    public HorseDetail horse(String hrNo) {
        Horse h = horseRepository.findById(hrNo)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주마를 찾을 수 없습니다: " + hrNo));
        Map<Integer, String> meets = meetNames();
        LocalDate today = LocalDate.now(SEOUL);

        String trainer = h.getTrainerNo() == null ? null
                : trainerRepository.findById(h.getTrainerNo()).map(Trainer::getName).orElse(null);
        Object[] latest = entryRepository.findLatestByHorse(hrNo, NON_STARTER, PageRequest.of(0, 1)).stream()
                .findFirst().orElse(null);
        RaceEntry latestEntry = latest == null ? null : (RaceEntry) latest[0];

        List<HorseRun> recent = entryRepository.findRecentByHorse(hrNo, NON_STARTER, PageRequest.of(0, RECENT_LIMIT))
                .stream()
                .map(r -> new HorseRun(((LocalDate) r[0]).toString(), meets.get((Integer) r[1]), (Integer) r[1], (Integer) r[2],
                        (Integer) r[3], (Integer) r[4], (String) r[5], RaceService.formatTime((BigDecimal) r[6]),
                        (Integer) r[7]))
                .toList();

        return new HorseDetail(h.getHrNo(), h.getName(), h.getNameEn(), meets.get(h.getHomeMeet()), h.getSex(),
                age(h, today.getYear()), h.getBirthDate() == null ? null : h.getBirthDate().toString(),
                h.getGrade(), h.getBirthCountry(), trainer,
                latestEntry == null ? null : blankToNull(latestEntry.getOwnerName()),
                h.getSireName(), h.getDamName(), blankToNull(h.getPurchaseNote()),
                h.getPrizeTotal() == null ? 0 : h.getPrizeTotal(),
                new Stat(nz(h.getStartsTotal()), nz(h.getWinsTotal()), nz(h.getSecondsTotal()), nz(h.getThirdsTotal())),
                new Stat(nz(h.getStarts1y()), nz(h.getWins1y()), nz(h.getSeconds1y()), nz(h.getThirds1y())),
                sixMonths(hrNo, today),
                condition(hrNo, latest, latestEntry, meets), recent);
    }

    private Stat sixMonths(String hrNo, LocalDate today) {
        Object[] row = entryRepository.countHorseSince(hrNo, NON_STARTER, today.minusMonths(6)).get(0);
        return new Stat(((Number) row[0]).intValue(), ((Number) row[1]).intValue(),
                ((Number) row[2]).intValue(), ((Number) row[3]).intValue());
    }

    private Condition condition(String hrNo, Object[] latest, RaceEntry e, Map<Integer, String> meets) {
        if (e == null) {
            return null;
        }
        List<String> equipment = Optional.ofNullable(blankToNull(e.getEquipment()))
                .map(s -> Arrays.stream(s.split(",")).map(String::strip).filter(v -> !v.isEmpty()).toList())
                .orElse(List.of());
        List<Treatment> treatments = treatmentRepository.findTop3ByHrNoOrderByTreatedOnDesc(hrNo).stream()
                .map(t -> new Treatment(t.getTreatedOn().toString(), t.getIllName()))
                .toList();
        return new Condition(((LocalDate) latest[1]).toString(), meets.get((Integer) latest[2]), (Integer) latest[3],
                equipment, nz(e.getBleedingCount()),
                e.getLastBleedingDate() == null ? null : e.getLastBleedingDate().toString(), treatments);
    }

    private Map<Integer, String> meetNames() {
        return racecourseRepository.findAll().stream()
                .collect(Collectors.toMap(Racecourse::getMeetCode, Racecourse::getName, (a, b) -> a));
    }

    /** 경마에서는 태어난 해를 0세로 보고 해가 바뀔 때마다 한 살씩 센다. */
    private static Integer age(Horse h, int thisYear) {
        return h.getBirthDate() == null ? null : thisYear - h.getBirthDate().getYear();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
