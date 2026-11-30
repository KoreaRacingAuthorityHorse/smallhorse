package com.trackon.smallhorse.race;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.race.PastRaceDtos.Bet;
import com.trackon.smallhorse.race.PastRaceDtos.BetOutcome;
import com.trackon.smallhorse.race.PastRaceDtos.BlindEntry;
import com.trackon.smallhorse.race.PastRaceDtos.BlindRace;
import com.trackon.smallhorse.race.PastRaceDtos.LearningStats;
import com.trackon.smallhorse.race.PastRaceDtos.Payout;
import com.trackon.smallhorse.race.PastRaceDtos.RaceReveal;
import com.trackon.smallhorse.race.PastRaceDtos.RevealEntry;
import com.trackon.smallhorse.race.PastRaceDtos.SettledBet;
import com.trackon.smallhorse.race.PastRaceDtos.Settlement;
import com.trackon.smallhorse.race.PastRaceRepository.BlindEntryRow;
import com.trackon.smallhorse.race.PastRaceRepository.PlayableRace;
import com.trackon.smallhorse.race.PastRaceRepository.RaceRow;

/**
 * 지난 경주 블라인드 모의베팅.
 * 프론트 lib/past-race/service.ts, settle.ts 와 같은 규칙으로 동작한다.
 */
@Service
public class PastRaceService {

    /** 외부에 노출하는 경주 ID. 날짜·경주번호를 숨기려고 내부 race_id 에 접두사만 붙인다. 더미 데이터 ID(pr-001)와 겹치지 않게 race- 를 쓴다. */
    private static final String ID_PREFIX = "race-";

    /** 출전취소·경주제외·출발제외된 말이 들어간 베팅은 환불한다. */
    static final Set<String> REFUND_STATUSES = Set.of("출전취소", "경주제외", "출발제외");

    private record PoolDef(int picks, boolean ordered) {
    }

    private static final Map<String, PoolDef> POOLS = Map.of(
            "단승", new PoolDef(1, false),
            "연승", new PoolDef(1, false),
            "복승", new PoolDef(2, false),
            "쌍승", new PoolDef(2, true),
            "복연승", new PoolDef(2, false),
            "삼복승", new PoolDef(3, false),
            "삼쌍승", new PoolDef(3, true));

    static final int MAX_BETS = 100;
    static final long MAX_STAKE = 100_000;

    private final PastRaceRepository repo;

    // 경주 데이터는 시드로만 바뀌므로 처음 한 번 읽어 둔다
    private volatile List<PlayableRace> playable;
    private volatile Set<Long> playableIds;
    private volatile LearningStats stats;

    public PastRaceService(PastRaceRepository repo) {
        this.repo = repo;
    }

    private List<PlayableRace> playable() {
        List<PlayableRace> list = playable;
        if (list == null) {
            synchronized (this) {
                if (playable == null) {
                    List<PlayableRace> loaded = List.copyOf(repo.findPlayableRaces());
                    playableIds = loaded.stream().map(PlayableRace::raceId).collect(Collectors.toUnmodifiableSet());
                    playable = loaded;
                }
                list = playable;
            }
        }
        return list;
    }

    public LearningStats learningStats() {
        LearningStats s = stats;
        if (s == null) {
            s = new LearningStats(repo.countFinalRaces(), repo.favoriteStats(), repo.s1fLeaderWinPct(),
                    repo.poolOddsStats());
            stats = s;
        }
        return s;
    }

    public int countRaces(String venue) {
        return (int) playable().stream().filter(r -> venue == null || venue.equals(r.meet())).count();
    }

    /** 아직 안 해본 경주 중 하나를 무작위로 고른다. 모두 해봤으면 처음부터 다시. */
    public Optional<BlindRace> randomBlindRace(String venue, Set<String> exclude) {
        List<PlayableRace> pool = playable().stream()
                .filter(r -> venue == null || venue.equals(r.meet()))
                .toList();
        if (pool.isEmpty()) {
            return Optional.empty();
        }
        List<PlayableRace> fresh = pool.stream().filter(r -> !exclude.contains(toId(r.raceId()))).toList();
        List<PlayableRace> list = fresh.isEmpty() ? pool : fresh;
        PlayableRace pick = list.get(ThreadLocalRandom.current().nextInt(list.size()));
        return blindRace(pick.raceId());
    }

    public Optional<BlindRace> blindRaceById(String id) {
        return parsePlayable(id).flatMap(this::blindRace);
    }

    public Optional<RaceReveal> revealById(String id) {
        return parsePlayable(id).flatMap(this::reveal);
    }

    public Settlement settle(String id, List<Bet> bets) {
        RaceReveal reveal = revealById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없어요: " + id));
        validate(bets, reveal);
        List<SettledBet> settled = bets.stream().map(b -> new SettledBet(b, settleBet(b, reveal))).toList();
        return new Settlement(reveal, settled,
                bets.stream().mapToLong(Bet::stake).sum(),
                settled.stream().mapToLong(s -> s.outcome().payout()).sum());
    }

    // ---- 조립 ----

    private Optional<BlindRace> blindRace(long raceId) {
        return repo.findRace(raceId).map(race -> {
            List<BlindEntryRow> rows = repo.findBlindEntries(raceId);
            // 출전취소는 실제로도 베팅 전에 빠지므로 인기 순위에서 제외
            List<BlindEntryRow> live = rows.stream()
                    .filter(e -> !"SCRATCHED".equals(e.statusCode()) && e.winOdds() != null)
                    .sorted(Comparator.comparingDouble(BlindEntryRow::winOdds))
                    .toList();
            Map<Integer, Integer> favRank = new HashMap<>();
            for (int i = 0; i < live.size(); i++) {
                favRank.put(live.get(i).no(), i + 1);
            }
            List<BlindEntry> entries = rows.stream().map(e -> {
                boolean scratched = "SCRATCHED".equals(e.statusCode());
                Double jk = e.jkStarts1y() != null && e.jkStarts1y() > 0 && e.jkWins1y() != null
                        ? round1(e.jkWins1y() * 100.0 / e.jkStarts1y()) : null;
                return new BlindEntry(e.no(), scratched, e.sex(), e.age(), e.origin(), e.rating(), e.carriedKg(),
                        e.jockeyAllowanceKg(), e.bodyWeight(), e.bodyWeightDelta(), e.recent(),
                        style(e.relS1f(), e.gain(), e.nPrev()), e.starts(), e.wins(), jk,
                        scratched ? null : e.winOdds(), scratched ? null : e.placeOdds(), favRank.get(e.no()));
            }).toList();
            return new BlindRace(toId(raceId), race.meet(), race.distance(), race.grade(), race.weightRule(),
                    race.ageCond(), race.weather(), race.track(), race.waterPct(), race.starters(),
                    race.raceName() != null && !"일반".equals(race.raceName()), entries);
        });
    }

    private Optional<RaceReveal> reveal(long raceId) {
        return repo.findRace(raceId).map((RaceRow race) -> new RaceReveal(race.date(), race.raceNo(),
                race.raceName(), repo.findRevealEntries(raceId), repo.findPayouts(raceId)));
    }

    /** 최근 경주의 출발 200m 상대 위치로 주행 스타일 배지를 붙인다. */
    static String style(Double relS1f, Double gain, int nPrev) {
        if (nPrev == 0 || relS1f == null) {
            return "기록 적음";
        }
        if (relS1f <= 0.3) {
            return "초반 질주형";
        }
        if (relS1f >= 0.6 && gain != null && gain >= 1.5) {
            return "막판 추격형";
        }
        if (relS1f >= 0.6) {
            return "후방 대기형";
        }
        return "중간 추격형";
    }

    // ---- 정산 ----

    private static void validate(List<Bet> bets, RaceReveal reveal) {
        if (bets == null || bets.isEmpty()) {
            throw bad("베팅이 비어 있어요.");
        }
        if (bets.size() > MAX_BETS) {
            throw bad("한 번에 " + MAX_BETS + "건까지 정산할 수 있어요.");
        }
        Set<Integer> numbers = reveal.entries().stream().map(RevealEntry::no).collect(Collectors.toSet());
        long total = 0;
        for (Bet bet : bets) {
            PoolDef def = bet == null ? null : POOLS.get(bet.pool());
            if (def == null) {
                throw bad("알 수 없는 승식이에요.");
            }
            List<Integer> picks = bet.picks();
            if (picks == null || picks.size() != def.picks() || new HashSet<>(picks).size() != picks.size()
                    || !numbers.containsAll(picks)) {
                throw bad(bet.pool() + ": 출주번호가 올바르지 않아요.");
            }
            if (bet.stake() <= 0 || bet.stake() % 100 != 0) {
                throw bad("베팅 금액은 100P 단위의 양수여야 해요.");
            }
            total += bet.stake();
        }
        if (total > MAX_STAKE) {
            throw bad("한 번에 최대 " + MAX_STAKE + "P까지 베팅할 수 있어요.");
        }
    }

    /**
     * 확정 배당표의 적중 조합과 비교해 베팅 1건을 정산한다.
     * 연승 2착/3착 기준, 복연승 적중 조합 수 같은 규칙은 배당표에 이미 반영되어 있다.
     */
    static BetOutcome settleBet(Bet bet, RaceReveal reveal) {
        Map<Integer, String> status = new HashMap<>();
        reveal.entries().forEach(e -> status.put(e.no(), e.status()));
        if (bet.picks().stream().anyMatch(no -> REFUND_STATUSES.contains(status.getOrDefault(no, "")))) {
            return new BetOutcome("refund", bet.stake(), null);
        }
        boolean ordered = POOLS.get(bet.pool()).ordered();
        String key = normalize(bet.picks(), ordered);
        for (Payout p : reveal.payouts().getOrDefault(bet.pool(), List.of())) {
            List<Integer> combo = new ArrayList<>();
            for (String s : p.combo().split("-")) {
                combo.add(Integer.parseInt(s.trim()));
            }
            if (normalize(combo, ordered).equals(key)) {
                return new BetOutcome("hit", (long) Math.floor(bet.stake() * p.odds()), p.odds());
            }
        }
        return new BetOutcome("miss", 0, null);
    }

    private static String normalize(List<Integer> nums, boolean ordered) {
        List<Integer> list = ordered ? nums : nums.stream().sorted().toList();
        return list.stream().map(String::valueOf).collect(Collectors.joining("-"));
    }

    // ---- ID ----

    private static String toId(long raceId) {
        return ID_PREFIX + raceId;
    }

    /** 모의베팅 대상 경주만 열어 준다(예정 경주·정산 불가 경주의 결과는 이 API로 볼 수 없다). */
    private Optional<Long> parsePlayable(String id) {
        if (id == null || !id.startsWith(ID_PREFIX)) {
            return Optional.empty();
        }
        try {
            long raceId = Long.parseLong(id.substring(ID_PREFIX.length()));
            playable();
            return playableIds.contains(raceId) ? Optional.of(raceId) : Optional.empty();
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static Double round1(double v) {
        return Math.round(v * 10) / 10.0;
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
