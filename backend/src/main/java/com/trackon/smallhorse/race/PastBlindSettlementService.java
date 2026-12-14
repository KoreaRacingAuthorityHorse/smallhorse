package com.trackon.smallhorse.race;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.race.PastRaceDtos.Bet;
import com.trackon.smallhorse.race.PastRaceDtos.BetOutcome;
import com.trackon.smallhorse.race.PastRaceDtos.RaceReveal;

/**
 * 지난 경주(PAST_BLIND) 구매의 즉시 정산.
 * 구매 트랜잭션(BettingService.purchase) 안에서 호출되어 마권별 결과를 bet_ticket 에 기록한다.
 * 적중·환불 판정은 확정 배당표 기준(PastRaceService.settleBet), 돌려받는 금액은 모의베팅 규칙(원금 포함 1.5배)이다.
 */
@Service
public class PastBlindSettlementService {

    /** 지난 경주 적중 시 원금 포함 반환 배수. 프론트 lib/reward-policy.ts 의 pastBlind 값과 같다 */
    static final double RETURN_RATE = 1.5;

    private static final Map<BetType, String> POOL_NAME = Map.of(
            BetType.WIN, "단승",
            BetType.PLACE, "연승",
            BetType.QUINELLA, "복승",
            BetType.EXACTA, "쌍승",
            BetType.QUINELLA_PLACE, "복연승",
            BetType.TRIO, "삼복승",
            BetType.TRIFECTA, "삼쌍승");

    private final PastRaceService races;
    private final JdbcClient jdbc;

    public PastBlindSettlementService(PastRaceService races, JdbcClient jdbc) {
        this.races = races;
        this.jdbc = jdbc;
    }

    public static String poolName(BetType type) {
        return POOL_NAME.get(type);
    }

    /** 모의베팅 대상 경주가 아니면 거절한다(예정 경주, 결과·배당이 빠진 경주 등) */
    public void requirePlayable(long raceId) {
        if (!races.isPlayable(raceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "모의베팅할 수 없는 지난 경주예요.");
        }
    }

    public record TicketResult(long ticketId, String outcome, long returnAmount, Double odds) {
    }

    /** 구매의 모든 마권을 정산해 bet_ticket 에 기록하고 결과를 돌려준다. 같은 트랜잭션에서 호출해야 한다 */
    public List<TicketResult> settle(UUID purchaseId, long raceId) {
        RaceReveal reveal = races.revealByRaceId(raceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주 결과를 찾을 수 없어요."));

        record Row(long ticketId, String betType, long stake, int horseNo, Integer position) {
        }
        List<Row> rows = jdbc.sql("""
                select t.ticket_id, t.bet_type, t.unit_stake, s.chul_no, s.position
                from racing.bet_ticket t
                join racing.bet_ticket_selection s on s.ticket_id = t.ticket_id
                where t.purchase_id = :purchase
                order by t.ticket_id, coalesce(s.position, 0), s.chul_no
                """)
                .param("purchase", purchaseId)
                .query((rs, i) -> new Row(rs.getLong("ticket_id"), rs.getString("bet_type"), rs.getLong("unit_stake"),
                        rs.getInt("chul_no"), (Integer) rs.getObject("position")))
                .list();

        // 마권별로 모은다. 순서형 승식(쌍승·삼쌍승)은 position(예측 착순) 순서가 곧 고른 순서다
        Map<Long, List<Row>> byTicket = new LinkedHashMap<>();
        rows.forEach(r -> byTicket.computeIfAbsent(r.ticketId(), k -> new ArrayList<>()).add(r));

        List<TicketResult> results = new ArrayList<>();
        for (var e : byTicket.entrySet()) {
            Row first = e.getValue().get(0);
            String pool = poolName(BetType.valueOf(first.betType()));
            List<Integer> picks = e.getValue().stream().map(Row::horseNo).toList();
            BetOutcome outcome = PastRaceService.settleBet(new Bet(pool, picks, first.stake()), reveal);
            long returned = switch (outcome.kind()) {
                case "hit" -> (long) Math.floor(first.stake() * RETURN_RATE);
                case "refund" -> first.stake();
                default -> 0L;
            };
            String code = outcome.kind().toUpperCase();
            jdbc.sql("""
                    update racing.bet_ticket
                    set outcome = :outcome, return_amount = :returned, settled_odds = :odds, settled_at = now()
                    where ticket_id = :ticket and outcome is null
                    """)
                    .param("outcome", code).param("returned", returned)
                    .param("odds", outcome.odds(), java.sql.Types.NUMERIC).param("ticket", e.getKey())
                    .update();
            results.add(new TicketResult(e.getKey(), code, returned, outcome.odds()));
        }
        return results;
    }
}
