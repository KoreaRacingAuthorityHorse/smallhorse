package com.trackon.smallhorse.race;

import java.time.Instant;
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
import com.trackon.smallhorse.race.PastRaceDtos.RaceReveal;

/**
 * 지난 경주 구매 결과 조회. 결과(마명·순위·배당)는 그 경주를 구매한 사람에게만 보여 준다.
 */
@Service
public class PastPurchaseQueryService {

    private final JdbcClient jdbc;
    private final PastRaceService races;

    public PastPurchaseQueryService(JdbcClient jdbc, PastRaceService races) {
        this.jdbc = jdbc;
        this.races = races;
    }

    public record TicketView(long ticketId, long slotId, int slotOrder, String mode, String betType, String pool,
                             /** 고른 출주번호. 순서형 승식은 예측 착순 순서 */
                             List<Integer> picks, long stake, String outcome, long returnAmount, Double odds) {
    }

    public record PastPurchaseView(String purchaseId, String raceId, Instant confirmedAt, long totalStake,
                                   long totalReturn, long netChange, long balance, List<TicketView> tickets,
                                   RaceReveal reveal) {
    }

    /** 이 사용자가 그 경주(내부 race_id)를 지난 경주로 구매했는지 */
    public boolean hasPurchased(long userId, long raceId) {
        return jdbc.sql("""
                select exists(select 1 from racing.bet_purchase
                              where user_id = :user and race_id = :race and race_kind = 'PAST_BLIND')
                """)
                .param("user", userId).param("race", raceId).query(Boolean.class).single();
    }

    public PastPurchaseView purchase(long userId, String purchaseIdText) {
        UUID purchaseId;
        try {
            purchaseId = UUID.fromString(purchaseIdText);
        } catch (IllegalArgumentException e) {
            throw notFound();
        }
        record Head(long raceId, Instant createdAt, long total) {
        }
        Head head = jdbc.sql("""
                select race_id, created_at, total_stake from racing.bet_purchase
                where purchase_id = :id and user_id = :user and race_kind = 'PAST_BLIND'
                """)
                .param("id", purchaseId).param("user", userId)
                .query((rs, i) -> new Head(rs.getLong("race_id"), rs.getTimestamp("created_at").toInstant(), rs.getLong("total_stake")))
                .optional().orElseThrow(PastPurchaseQueryService::notFound);

        record Row(long ticketId, long slotId, int slotOrder, String mode, String betType, long stake, String outcome,
                   Long returned, Double odds, int horseNo) {
        }
        List<Row> rows = jdbc.sql("""
                select t.ticket_id, t.slot_id, ps.slot_order, ps.mode, t.bet_type, t.unit_stake,
                       t.outcome, t.return_amount, t.settled_odds, s.chul_no
                from racing.bet_ticket t
                join racing.bet_purchase_slot ps on ps.slot_id = t.slot_id
                join racing.bet_ticket_selection s on s.ticket_id = t.ticket_id
                where t.purchase_id = :id
                order by ps.slot_order, t.ticket_order, coalesce(s.position, 0), s.chul_no
                """)
                .param("id", purchaseId)
                .query((rs, i) -> new Row(rs.getLong("ticket_id"), rs.getLong("slot_id"), rs.getInt("slot_order"),
                        rs.getString("mode"), rs.getString("bet_type"), rs.getLong("unit_stake"), rs.getString("outcome"),
                        (Long) rs.getObject("return_amount"),
                        rs.getBigDecimal("settled_odds") == null ? null : rs.getBigDecimal("settled_odds").doubleValue(),
                        rs.getInt("chul_no")))
                .list();
        Map<Long, List<Row>> byTicket = new LinkedHashMap<>();
        rows.forEach(r -> byTicket.computeIfAbsent(r.ticketId(), k -> new ArrayList<>()).add(r));
        List<TicketView> tickets = byTicket.values().stream().map(list -> {
            Row r = list.get(0);
            return new TicketView(r.ticketId(), r.slotId(), r.slotOrder(), r.mode(), r.betType(),
                    PastBlindSettlementService.poolName(BetType.valueOf(r.betType())),
                    list.stream().map(Row::horseNo).toList(), r.stake(),
                    r.outcome(), r.returned() == null ? 0 : r.returned(), r.odds());
        }).toList();

        long totalReturn = tickets.stream().mapToLong(TicketView::returnAmount).sum();
        long balance = jdbc.sql("select point_balance from racing.users where id = :user")
                .param("user", userId).query(Long.class).single();
        RaceReveal reveal = races.revealByRaceId(head.raceId()).orElseThrow(PastPurchaseQueryService::notFound);
        return new PastPurchaseView(purchaseId.toString(), PastRaceService.externalId(head.raceId()), head.createdAt(),
                head.total(), totalReturn, totalReturn - head.total(), balance, tickets, reveal);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "구매 기록을 찾을 수 없어요.");
    }
}
