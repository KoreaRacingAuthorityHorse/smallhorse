package com.trackon.smallhorse.race;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.race.PastRaceDtos.BlindRace;
import com.trackon.smallhorse.race.PastRaceDtos.LearningStats;
import com.trackon.smallhorse.race.PastRaceDtos.RaceCount;
import com.trackon.smallhorse.race.PastRaceDtos.RaceReveal;
import com.trackon.smallhorse.race.PastRaceDtos.SettleRequest;
import com.trackon.smallhorse.race.PastRaceDtos.Settlement;

/**
 * 지난 경주 블라인드 모의베팅 API. 로그인 없이 쓸 수 있다.
 * 프론트 frontend/src/lib/past-race/service.ts 의 함수와 1:1로 대응한다.
 */
@RestController
@RequestMapping("/api/past-races")
public class PastRaceController {

    private static final Set<String> VENUES = Set.of("서울", "부산경남", "제주", "영천");

    private final PastRaceService service;

    public PastRaceController(PastRaceService service) {
        this.service = service;
    }

    /** 학습 팁 통계 (getLearningStats) */
    @GetMapping("/stats")
    public LearningStats stats() {
        return service.learningStats();
    }

    /** 경마장별 모의베팅 가능 경주 수 (countRaces) */
    @GetMapping("/count")
    public RaceCount count(@RequestParam(required = false) String venue) {
        return new RaceCount(service.countRaces(venue(venue)));
    }

    /** 무작위 블라인드 경주 (getBlindRace). exclude: 이미 푼 경주 ID, 쉼표로 구분 */
    @GetMapping("/random")
    public BlindRace random(@RequestParam(required = false) String venue,
                            @RequestParam(required = false) String exclude) {
        Set<String> excluded = exclude == null ? Set.of()
                : Arrays.stream(exclude.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                        .collect(Collectors.toSet());
        return service.randomBlindRace(venue(venue), excluded).orElseThrow(PastRaceController::notFound);
    }

    /** 블라인드 경주 1건 (getBlindRaceById) */
    @GetMapping("/{id}")
    public BlindRace blind(@PathVariable String id) {
        return service.blindRaceById(id).orElseThrow(PastRaceController::notFound);
    }

    /** 결과 공개 정보 (getRevealById). 결과 화면 새로고침용 */
    @GetMapping("/{id}/reveal")
    public RaceReveal reveal(@PathVariable String id) {
        return service.revealById(id).orElseThrow(PastRaceController::notFound);
    }

    /** 베팅 정산 (settleRace) */
    @PostMapping("/{id}/settle")
    public Settlement settle(@PathVariable String id, @RequestBody SettleRequest request) {
        return service.settle(id, request == null ? null : request.bets());
    }

    private static String venue(String venue) {
        if (venue == null || venue.isBlank()) {
            return null;
        }
        if (!VENUES.contains(venue)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "알 수 없는 경마장이에요: " + venue);
        }
        return venue;
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없어요.");
    }
}
