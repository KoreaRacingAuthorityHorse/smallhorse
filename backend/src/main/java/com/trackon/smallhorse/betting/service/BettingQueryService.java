package com.trackon.smallhorse.betting.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserRepository;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.domain.DateBasis;
import com.trackon.smallhorse.betting.dto.BettingDtos.*;

@Service
@Transactional(readOnly = true)
public class BettingQueryService {
    private final JdbcClient jdbc;
    private final UserRepository users;
    public BettingQueryService(JdbcClient jdbc, UserRepository users) {
        this.jdbc = jdbc;
        this.users = users;
    }
    public PurchaseSummary summary(long userId,
                                   Long raceId,
                                   LocalDate from,
                                   LocalDate to,
                                   DateBasis dateBasis,
                                   Integer meetCode,
                                   BetType betType,
                                   String resultStatus,
                                   String settlementStatus) {
        if (raceId != null && raceId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경주 ID를 확인해 주세요.");
        PurchaseFilters filters = validateFilters(from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
        String where = filters.sql();
        if (raceId != null) where += " and p.race_id=:raceId";
        var query = jdbc.sql("""
                select coalesce(sum(""" + (raceId == null ? "p.total_stake" : "(select coalesce(sum(t.unit_stake),0) from racing.bet_ticket t where t.purchase_id=p.purchase_id)") + """
                ), 0) as total_stake,
                       coalesce(sum(case when p.status <> 'SETTLED' then p.total_stake else 0 end), 0) as pending_stake,
                       coalesce(sum(case when p.status <> 'SETTLED' then (select count(*) from racing.bet_ticket t where t.purchase_id=p.purchase_id) else 0 end), 0) as pending_ticket_count,
                       count(*) filter (where r.is_final) as finalized_race_count,
                       count(*) filter (where p.status = 'SETTLED') as settled_purchase_count,
                       count(*) filter (where exists (select 1 from racing.bet_ticket t where t.purchase_id=p.purchase_id and t.outcome='HIT')) as hit_purchase_count,
                       coalesce(sum((select coalesce(sum(t.return_amount),0) from racing.bet_ticket t where t.purchase_id=p.purchase_id and t.outcome is not null)), 0) as completed_payout,
                       count(*) as purchase_count,
                       coalesce(sum((select count(*) from racing.bet_ticket t where t.purchase_id=p.purchase_id)), 0) as ticket_count,
                       coalesce(sum((select count(*) from racing.bet_purchase_slot s where s.purchase_id=p.purchase_id)), 0) as slot_count
                from racing.bet_purchase p join racing.race r on r.race_id = p.race_id
                join racing.racecourse c on c.meet_code=r.meet_code
                where p.user_id=:user
                """ + where)
                .param("user", userId);
        filters.bind(query);
        if (raceId != null) query.param("raceId", raceId);
        return query.query((rs, row) -> new PurchaseSummary(raceId, rs.getLong("purchase_count"), rs.getLong("slot_count"), rs.getLong("ticket_count"), rs.getLong("total_stake"), rs.getLong("pending_stake"),
                rs.getLong("pending_ticket_count"),
                // 마권별 정산 결과(bet_ticket.outcome)가 있는 구매만 집계한다. 정산된 구매가 없으면 비워 둔다
                rs.getLong("settled_purchase_count") == 0 ? null : rs.getLong("hit_purchase_count"),
                rs.getLong("settled_purchase_count") == 0 ? null : rs.getLong("completed_payout"),
                rs.getLong("finalized_race_count"))).single();
    }

    public PurchaseDetail detail(long userId, String purchaseId) {
        try {
            java.util.UUID parsedId = java.util.UUID.fromString(purchaseId);
            if (!parsedId.toString().equalsIgnoreCase(purchaseId)) throw new IllegalArgumentException();
            purchaseId = parsedId.toString();
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid purchase ID.");
        }
        Existing row = jdbc.sql("select x.purchase_id, x.race_id, x.total_stake, x.created_at as confirmed_at, p.point_balance, r.race_date, r.race_no, r.meet_code, c.name as meet_name, r.status as race_status, r.is_final, x.status as purchase_status from racing.bet_purchase x join racing.users p on p.id=x.user_id join racing.race r on r.race_id=x.race_id join racing.racecourse c on c.meet_code=r.meet_code where x.user_id=:user and x.purchase_id=cast(:id as uuid)")
                .param("user", userId).param("id", purchaseId)
                .query((rs, n) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getLong("point_balance"), rs.getString("race_date"), rs.getInt("race_no"), rs.getInt("meet_code"), rs.getString("meet_name"), rs.getString("race_status"), rs.getBoolean("is_final") ? "FINAL" : "PENDING", rs.getString("purchase_status")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<Line> lines = loadLines(row.id(), null);
        List<PurchaseLineView> combinations = listLines(row.id(), null);
        long slotCount = jdbc.sql("select count(*) from racing.bet_purchase_slot where purchase_id=cast(:purchase as uuid)").param("purchase", row.id()).query(Long.class).single();
        return row.detail(row.balance(), lines, combinations);
    }

    private List<Line> loadLines(String purchaseId, Long slotId) {
        String sql = "select t.ticket_id,t.bet_type,t.unit_stake,s.chul_no,s.position,e.horse_name,e.jockey_name,e.body_weight_kg,e.body_weight_delta from racing.bet_ticket t join racing.bet_purchase_slot ps on ps.slot_id=t.slot_id join racing.bet_ticket_selection s on s.ticket_id=t.ticket_id left join racing.race_entry e on e.race_id=s.race_id and e.chul_no=s.chul_no where t.purchase_id=cast(:purchase as uuid)" + (slotId == null ? "" : " and ps.slot_id=:slot") + " order by ps.slot_order,t.ticket_order,s.position nulls last,s.chul_no";
        var query = jdbc.sql(sql).param("purchase", purchaseId);
        if (slotId != null) query.param("slot", slotId);
        record SelectionRow(long ticketId, String betType, long stake, int horse, Integer position, String horseName, String jockeyName, Integer bodyWeight, Integer bodyWeightDelta) {}
        var rows = query.query((rs, n) -> new SelectionRow(rs.getLong("ticket_id"), rs.getString("bet_type"), rs.getLong("unit_stake"), rs.getInt("chul_no"), (Integer) rs.getObject("position"), rs.getString("horse_name"), rs.getString("jockey_name"), rs.getObject("body_weight_kg", Integer.class), rs.getObject("body_weight_delta", Integer.class))).list();
        java.util.LinkedHashMap<Long, List<Selection>> selections = new java.util.LinkedHashMap<>();
        java.util.Map<Long, List<PurchaseSelectionView>> details = new java.util.HashMap<>();
        java.util.Map<Long, String> types = new java.util.HashMap<>();
        java.util.Map<Long, Long> stakes = new java.util.HashMap<>();
        for (SelectionRow row : rows) { selections.computeIfAbsent(row.ticketId(), ignored -> new java.util.ArrayList<>()).add(new Selection(row.horse(), row.position())); details.computeIfAbsent(row.ticketId(), ignored -> new java.util.ArrayList<>()).add(new PurchaseSelectionView(row.horse(), row.position(), row.horseName(), row.jockeyName(), row.bodyWeight(), row.bodyWeightDelta())); types.put(row.ticketId(), row.betType()); stakes.put(row.ticketId(), row.stake()); }
        java.util.ArrayList<Line> lines = new java.util.ArrayList<>();
        selections.forEach((id, values) -> lines.add(new Line(Long.toString(id), BetType.valueOf(types.get(id)), values, stakes.get(id), Long.toString(id), details.get(id))));
        return List.copyOf(lines);
    }

    private List<PurchaseLineView> listLines(String purchaseId, Long slotId) {
        var query = jdbc.sql("select t.ticket_id,t.bet_type,t.unit_stake,t.slot_id,ps.slot_order,ps.mode,s.chul_no,s.position,e.horse_name,e.jockey_name,e.body_weight_kg,e.body_weight_delta from racing.bet_ticket t join racing.bet_purchase_slot ps on ps.slot_id=t.slot_id join racing.bet_ticket_selection s on s.ticket_id=t.ticket_id left join racing.race_entry e on e.race_id=s.race_id and e.chul_no=s.chul_no where t.purchase_id=cast(:purchase as uuid)" + (slotId == null ? "" : " and ps.slot_id=:slot") + " order by ps.slot_order,t.ticket_order,s.position nulls last,s.chul_no").param("purchase", purchaseId);
        if (slotId != null) query.param("slot", slotId);
        record Row(long ticket, String type, long stake, long slotId, int slotOrder, String mode, int horse, Integer position, String horseName, String jockeyName, Integer bodyWeight, Integer bodyWeightDelta) {}
        var rows = query.query((rs, n) -> new Row(rs.getLong("ticket_id"), rs.getString("bet_type"), rs.getLong("unit_stake"), rs.getLong("slot_id"), rs.getInt("slot_order"), rs.getString("mode"), rs.getInt("chul_no"), (Integer) rs.getObject("position"), rs.getString("horse_name"), rs.getString("jockey_name"), rs.getObject("body_weight_kg", Integer.class), rs.getObject("body_weight_delta", Integer.class))).list();
        java.util.LinkedHashMap<Long, List<PurchaseSelectionView>> grouped = new java.util.LinkedHashMap<>();
        java.util.Map<Long, Row> ticketRows = new java.util.LinkedHashMap<>();
        for (Row row : rows) { grouped.computeIfAbsent(row.ticket(), ignored -> new java.util.ArrayList<>()).add(new PurchaseSelectionView(row.horse(), row.position(), row.horseName(), row.jockeyName(), row.bodyWeight(), row.bodyWeightDelta())); ticketRows.putIfAbsent(row.ticket(), row); }
        java.util.ArrayList<PurchaseLineView> result = new java.util.ArrayList<>();
        grouped.forEach((id, selections) -> { Row row = ticketRows.get(id); result.add(new PurchaseLineView(Long.toString(id), Long.toString(id), row.slotId(), row.slotOrder(), row.mode(), row.type(), row.stake(), selections)); });
        return List.copyOf(result);
    }

    public PurchasePage history(long userId,
                                          Long raceId,
                                          int page,
                                          int size,
                                          LocalDate from,
                                          LocalDate to,
                                          DateBasis dateBasis,
                                          Integer meetCode,
                                          BetType betType,
                                          String resultStatus,
                                          String settlementStatus,
                                          String sort,
                                          boolean includeCombinations,
                                          String cursor,
                                          Long slotId) {
        if (page < 0 || size < 1 || size > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "페이지 범위를 확인해 주세요.");
        if (raceId != null && raceId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경주 ID를 확인해 주세요.");
        PurchaseFilters filters = validateFilters(from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
        Cursor boundary = parseCursor(cursor);
        if (boundary != null && (!"RECENT".equals(sort) || page != 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cursor pagination requires the first RECENT page.");
        }
        String order = switch (sort) {
            case "RECENT" -> "p.created_at desc, p.purchase_id desc";
            case "OLDEST" -> "p.created_at asc, p.purchase_id asc";
            case "AMOUNT" -> "p.total_stake desc, p.created_at desc, p.purchase_id desc";
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "정렬 조건을 확인해 주세요.");
        };
        long balance = users.findById(userId).map(User::getPointBalance)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (slotId != null && slotId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "슬롯 ID를 확인해 주세요.");
        String raceFilter = raceId == null ? "" : " and p.race_id=:raceId";
        if (slotId != null) raceFilter += " and exists (select 1 from racing.bet_purchase_slot slot where slot.purchase_id=p.purchase_id and slot.slot_id=:slotId)";
        String fromFilter = filters.sql();
        String fromSql = " from racing.bet_purchase p join racing.race r on r.race_id=p.race_id join racing.racecourse c on c.meet_code=r.meet_code where p.user_id=:user" + raceFilter + fromFilter;
        var countQuery = jdbc.sql("select count(*)" + fromSql).param("user", userId);
        filters.bind(countQuery);
        if (raceId != null) countQuery.param("raceId", raceId);
        if (slotId != null) countQuery.param("slotId", slotId);
        long total = countQuery.query(Long.class).single();
        String cursorFilter = boundary == null ? "" : " and (p.created_at, p.purchase_id) < (cast(:cursorTime as timestamptz), cast(:cursorId as uuid))";
        String slotTicketFilter = slotId == null ? "" : " and t.slot_id=:slotId";
        String filteredStakeSql = slotId == null
                ? "p.total_stake"
                : "(select coalesce(sum(t.unit_stake),0) from racing.bet_ticket t where t.purchase_id=p.purchase_id and t.slot_id=:slotId)";
        var query = jdbc.sql("""
                select p.purchase_id, p.race_id, p.total_stake, p.created_at as confirmed_at,
                       p.status as purchase_status, p.race_kind::text as bet_kind,
                       (select case when count(*) filter (where t.outcome is null) > 0 then 'PENDING'
                                    when count(*) filter (where t.outcome = 'HIT') > 0 then 'HIT' else 'MISS' end
                        from racing.bet_ticket t where t.purchase_id = p.purchase_id) as bet_result,
                       (select cast(sum(t.return_amount) as bigint) from racing.bet_ticket t
                        where t.purchase_id = p.purchase_id and t.outcome is not null) as payout_amount, r.race_date, r.race_no, r.meet_code,
                       (select count(*) from racing.bet_purchase_slot s where s.purchase_id=p.purchase_id) as purchase_slot_count,
                       """ + filteredStakeSql + " as filtered_stake," + """
                       c.name as meet_name, r.status as race_status, r.is_final,
                       (select count(*) from racing.bet_ticket t where t.purchase_id=p.purchase_id""" + slotTicketFilter + ") as line_count," + """
                       (select count(*) from racing.bet_purchase_slot s where s.purchase_id=p.purchase_id) as slot_count,
                       (select string_agg(x.bet_type, ', ' order by x.bet_type) from (select distinct t.bet_type from racing.bet_ticket t where t.purchase_id=p.purchase_id""" + slotTicketFilter + ") x) as bet_types," + """
                       (select left(string_agg(x.description, ' · ' order by x.ticket_order), 180) from (
                           select t.ticket_order, t.bet_type || ': ' || string_agg(coalesce(s.position || '착 ', '') || s.chul_no || '번' || coalesce(' ' || nullif(e.horse_name, ''), '') || coalesce(' (' || nullif(e.jockey_name, '') || ')', ''), ', ' order by s.position nulls last,s.chul_no) || ' / ' || t.unit_stake || 'P' as description
                           from racing.bet_ticket t join racing.bet_ticket_selection s on s.ticket_id=t.ticket_id left join racing.race_entry e on e.race_id=s.race_id and e.chul_no=s.chul_no
                           where t.purchase_id=p.purchase_id""" + slotTicketFilter + " group by t.ticket_id,t.ticket_order,t.bet_type,t.unit_stake order by t.ticket_order limit 3" + """
                       ) x) as combination_summary,
                       null::text as combination_details
                """ + fromSql + cursorFilter + " order by " + order + " limit :limit offset :offset")
                .param("user", userId).param("limit", size + 1).param("offset", (long) page * size);
        if (boundary != null) query.param("cursorTime", boundary.createdAt()).param("cursorId", boundary.purchaseId());
        if (raceId != null) query.param("raceId", raceId);
        if (slotId != null) query.param("slotId", slotId);
        filters.bind(query);
        List<PurchaseListItem> rows = query
                .query((rs, row) -> new PurchaseListItem(rs.getObject("purchase_id", java.util.UUID.class).toString(),
                        rs.getLong("race_id"), rs.getString("race_date"), rs.getInt("race_no"), rs.getInt("meet_code"),
                        rs.getString("meet_name"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("race_status"),
                        rs.getBoolean("is_final") ? "FINAL" : "PENDING", rs.getString("purchase_status"),
                        rs.getString("bet_kind"), rs.getString("bet_types"), rs.getString("combination_summary"),
                        rs.getLong("line_count"), rs.getLong("purchase_slot_count"), rs.getLong("filtered_stake"),
                        // 마권별 정산 결과(bet_ticket.outcome) 기준. 지난 경주는 구매 즉시 정산된다
                        rs.getString("bet_result"), "SETTLED".equals(rs.getString("purchase_status")) ? "COMPLETED" : "PENDING",
                        (Long) rs.getObject("payout_amount", Long.class),
                        includeCombinations ? listLines(rs.getObject("purchase_id", java.util.UUID.class).toString(), slotId) : List.of()))
                .list();
        int totalPages = (int) Math.ceil((double) total / size);
        String nextCursor = null;
        if (rows.size() > size) {
            PurchaseListItem last = rows.get(size - 1);
            nextCursor = last.confirmedAt() + "," + last.id();
            rows = rows.subList(0, size);
        }
        return new PurchasePage(rows, page, size, total, totalPages, nextCursor);
    }

    private record Cursor(OffsetDateTime createdAt, String purchaseId) {}

    private Cursor parseCursor(String value) {
        if (value == null || value.isBlank()) return null;
        int separator = value.indexOf(',');
        if (separator < 1 || separator == value.length() - 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid purchase cursor.");
        }
        try {
            OffsetDateTime createdAt = Instant.parse(value.substring(0, separator)).atOffset(ZoneOffset.UTC);
            String rawId = value.substring(separator + 1);
            java.util.UUID id = java.util.UUID.fromString(rawId);
            if (!id.toString().equalsIgnoreCase(rawId)) throw new IllegalArgumentException();
            return new Cursor(createdAt, id.toString());
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid purchase cursor.");
        }
    }

    private PurchaseFilters validateFilters(LocalDate from, LocalDate to, DateBasis dateBasis, Integer meetCode, BetType betType,
                                            String resultStatus, String settlementStatus) {
        if (from != null && to != null && from.isAfter(to)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조회 기간을 확인해 주세요.");
        if (meetCode != null && !List.of(1, 2, 3).contains(meetCode)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경마장을 확인해 주세요.");
        if (!List.of("ALL", "PENDING").contains(resultStatus) || !List.of("ALL", "PENDING", "COMPLETED").contains(settlementStatus)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "결과 필터를 확인해 주세요.");
        return new PurchaseFilters(from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
    }

    private record PurchaseFilters(LocalDate from, LocalDate to, DateBasis dateBasis, Integer meetCode, BetType betType, String resultStatus, String settlementStatus) {
        String sql() {
            StringBuilder sql = new StringBuilder();
            String dateColumn = dateBasis == DateBasis.RACE ? "r.race_date" : "p.created_at";
            if (from != null) sql.append(" and ").append(dateColumn).append(" >= :fromDate");
            if (to != null) sql.append(" and ").append(dateColumn).append(" < :toDate");
            if (meetCode != null) sql.append(" and r.meet_code = :meetCode");
            if (betType != null) sql.append(" and exists (select 1 from racing.bet_ticket t where t.purchase_id=p.purchase_id and t.bet_type=:betType)");
            if ("PENDING".equals(resultStatus)) sql.append(" and not r.is_final");
            // Bet outcomes are not stored yet; settlement completion is represented by the purchase status.
            if ("COMPLETED".equals(settlementStatus)) sql.append(" and p.status = 'SETTLED'");
            if ("PENDING".equals(settlementStatus)) sql.append(" and p.status <> 'SETTLED'");
            return sql.toString();
        }
        void bind(org.springframework.jdbc.core.simple.JdbcClient.StatementSpec query) {
            if (dateBasis == DateBasis.RACE) {
                if (from != null) query.param("fromDate", from);
                if (to != null) query.param("toDate", to.plusDays(1));
            } else {
                java.time.ZoneId korea = java.time.ZoneId.of("Asia/Seoul");
                if (from != null) query.param("fromDate", from.atStartOfDay(korea).toOffsetDateTime());
                if (to != null) query.param("toDate", to.plusDays(1).atStartOfDay(korea).toOffsetDateTime());
            }
            if (meetCode != null) query.param("meetCode", meetCode);
        if (betType != null) query.param("betType", betType.name());
        }
    }

    private record Existing(String id, long raceId, long totalStake, Instant confirmedAt, long balance,
                            String raceDate, int raceNo, int meetCode, String meetName, String raceStatus, String raceResultStatus, String purchaseStatus) {
        PurchaseDetail detail(long currentBalance, List<Line> lines, List<PurchaseLineView> combinations) {
            return new PurchaseDetail(id, raceId, raceDate, raceNo, meetCode, meetName, confirmedAt, totalStake,
                    lines.size(), combinations.stream().map(PurchaseLineView::slotId).distinct().count(), lines, combinations, raceStatus, raceResultStatus,
                    "PENDING", "SETTLED".equals(purchaseStatus) ? "COMPLETED" : "PENDING", null, currentBalance);
        }
    }

}
