package com.trackon.smallhorse.race;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.race.PastPurchaseQueryService.PastPurchaseView;
import com.trackon.smallhorse.race.PastRaceDtos.BlindRace;
import com.trackon.smallhorse.race.PastRaceDtos.LearningStats;
import com.trackon.smallhorse.race.PastRaceDtos.RaceCount;
import com.trackon.smallhorse.race.PastRaceDtos.RaceReveal;

/**
 * 지난 경주 블라인드 모의베팅 API.
 * 경주 뽑기·경주 전 정보·통계는 로그인 없이 볼 수 있고, 결과(마명·순위·배당)는 그 경주를 구매한 사람만 볼 수 있다.
 * 구매·정산은 POST /api/bet-purchases (raceKind=PAST_BLIND)로 하고 즉시 정산된다.
 */
@RestController
@RequestMapping("/api/past-races")
public class PastRaceController {

    private static final Set<String> VENUES = Set.of("서울", "부산경남", "제주", "영천");

    private final PastRaceService service;
    private final PastPurchaseQueryService purchases;

    public PastRaceController(PastRaceService service, PastPurchaseQueryService purchases) {
        this.service = service;
        this.purchases = purchases;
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

    /** 결과 공개 정보 (getRevealById). 이 경주를 구매한 로그인 사용자만 */
    @GetMapping("/{id}/reveal")
    public RaceReveal reveal(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        long raceId = service.playableRaceId(id).orElseThrow(PastRaceController::notFound);
        if (!purchases.hasPurchased(userId(jwt), raceId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "베팅한 경주의 결과만 볼 수 있어요.");
        }
        return service.revealById(id).orElseThrow(PastRaceController::notFound);
    }

    /** 내 지난 경주 구매 1건: 마권별 정산 결과 + 경주 결과 */
    @GetMapping("/purchases/{purchaseId}")
    public PastPurchaseView purchase(@AuthenticationPrincipal Jwt jwt, @PathVariable String purchaseId) {
        return purchases.purchase(userId(jwt), purchaseId);
    }

    private static long userId(Jwt jwt) {
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        try {
            return Long.parseLong(jwt.getSubject());
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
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
