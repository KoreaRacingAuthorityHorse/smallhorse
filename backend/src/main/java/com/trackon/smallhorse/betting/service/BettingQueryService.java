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

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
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
    private final ObjectMapper json;

    public BettingQueryService(JdbcClient jdbc, UserRepository users, ObjectMapper json) {
        this.jdbc = jdbc;
        this.users = users;
        this.json = json;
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
                select coalesce(sum(p.total_stake), 0) as total_stake,
                       coalesce(sum(case when p.status <> 'SETTLED' then p.total_stake else 0 end), 0) as pending_stake,
                       count(*) filter (where p.status <> 'SETTLED') as pending_settlement_count,
                       count(*) filter (where r.is_final) as finalized_race_count,
                       count(*) as purchase_count,
                       coalesce(sum((select count(distinct coalesce(line_json->>'ticketId', line_json->>'lineId'))
                                     from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) as ticket_lines(line_json))), 0) as ticket_count
                from racing.bet_purchase p join racing.race r on r.race_id = p.race_id
                join racing.racecourse c on c.meet_code=r.meet_code
                where p.user_id=:user
                """ + where)
                .param("user", userId);
        filters.bind(query);
        if (raceId != null) query.param("raceId", raceId);
        return query.query((rs, row) -> new PurchaseSummary(raceId, rs.getLong("purchase_count"), rs.getLong("ticket_count"), rs.getLong("total_stake"), rs.getLong("pending_stake"),
                rs.getLong("pending_settlement_count"), null, null,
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
        Existing row = jdbc.sql("select x.purchase_id, x.race_id, x.total_stake, x.created_at as confirmed_at, cast(x.payload as text) as lines, x.request_hash, p.point_balance, r.race_date, r.race_no, r.meet_code, c.name as meet_name, r.status as race_status, r.is_final, x.status as purchase_status from racing.bet_purchase x join racing.users p on p.id=x.user_id join racing.race r on r.race_id=x.race_id join racing.racecourse c on c.meet_code=r.meet_code where x.user_id=:user and x.purchase_id=cast(:id as uuid)")
                .param("user", userId).param("id", purchaseId)
                .query((rs, n) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("lines"), rs.getString("request_hash"), rs.getLong("point_balance"), rs.getString("race_date"), rs.getInt("race_no"), rs.getInt("meet_code"), rs.getString("meet_name"), rs.getString("race_status"), rs.getBoolean("is_final") ? "FINAL" : "PENDING", rs.getString("purchase_status")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return row.detail(row.balance(), json);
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
                                          String cursor) {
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
        String raceFilter = raceId == null ? "" : " and p.race_id=:raceId";
        String fromFilter = filters.sql();
        String fromSql = " from racing.bet_purchase p join racing.race r on r.race_id=p.race_id join racing.racecourse c on c.meet_code=r.meet_code where p.user_id=:user" + raceFilter + fromFilter;
        var countQuery = jdbc.sql("select count(*)" + fromSql).param("user", userId);
        filters.bind(countQuery);
        if (raceId != null) countQuery.param("raceId", raceId);
        long total = countQuery.query(Long.class).single();
        String cursorFilter = boundary == null ? "" : " and (p.created_at, p.purchase_id) < (cast(:cursorTime as timestamptz), cast(:cursorId as uuid))";
        var query = jdbc.sql("""
                select p.purchase_id, p.race_id, p.total_stake, p.created_at as confirmed_at,
                       p.status as purchase_status, p.bet_kind, r.race_date, r.race_no, r.meet_code,
                       c.name as meet_name, r.status as race_status, r.is_final,
                       (select count(*) from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) as line_items(line_json)) as line_count,
                       (select string_agg(x.bet_type, ', ' order by x.bet_type) from (
                           select distinct cast(line_json as jsonb)->>'betType' as bet_type
                           from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) as line_items(line_json)
                       ) x) as bet_types,
                       (select left(string_agg(x.description, ' · ' order by x.line_no), 180) from (
                           select (cast(item.line_json as jsonb)->>'betType') || ': ' || (
                               select string_agg(
                                   coalesce((cast(selection.sel as jsonb)->>'position') || '착 ', '')
                                   || (cast(selection.sel as jsonb)->>'horseNo') || '번'
                                   || coalesce(' ' || nullif(entry.horse_name, ''), '')
                                   || coalesce(' (' || nullif(entry.jockey_name, '') || ')', ''),
                                   ', ' order by selection.ord)
                               from jsonb_array_elements(cast(item.line_json as jsonb)->'selections') with ordinality as selection(sel, ord)
                               left join racing.race_entry entry
                                 on entry.race_id = p.race_id
                                and entry.chul_no = (cast(selection.sel as jsonb)->>'horseNo')::integer
                           ) || ' / ' || coalesce(cast(item.line_json as jsonb)->>'unitStake', '0') || 'P' as description, item.line_no
                           from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) with ordinality as item(line_json, line_no)
                           order by item.line_no limit 3
                       ) x) as combination_summary,
                       case when :includeCombinations then (
                           select coalesce(jsonb_agg(jsonb_build_object(
                               'lineId', combo.line_json->>'lineId',
                                'ticketId', combo.line_json->>'ticketId',
                               'betType', combo.line_json->>'betType',
                               'unitStake', (combo.line_json->>'unitStake')::bigint,
                               'selections', (
                                   select coalesce(jsonb_agg(jsonb_build_object(
                                       'horseNo', (selection.sel->>'horseNo')::integer,
                                       'position', nullif(selection.sel->>'position', '')::integer,
                                       'horseName', entry.horse_name,
                                       'jockeyName', entry.jockey_name
                                   ) order by selection.ord), '[]'::jsonb)
                                   from jsonb_array_elements(combo.line_json->'selections') with ordinality as selection(sel, ord)
                                   left join racing.race_entry entry
                                     on entry.race_id = p.race_id
                                    and entry.chul_no = (selection.sel->>'horseNo')::integer
                               )
                           ) order by combo.line_no), '[]'::jsonb)
                           from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) with ordinality as combo(line_json, line_no)
                       ) else null end as combination_details
                """ + fromSql + cursorFilter + " order by " + order + " limit :limit offset :offset")
                .param("user", userId).param("limit", size + 1).param("offset", (long) page * size).param("includeCombinations", includeCombinations);
        if (boundary != null) query.param("cursorTime", boundary.createdAt()).param("cursorId", boundary.purchaseId());
        if (raceId != null) query.param("raceId", raceId);
        filters.bind(query);
        List<PurchaseListItem> rows = query
                .query((rs, row) -> new PurchaseListItem(rs.getObject("purchase_id", java.util.UUID.class).toString(),
                        rs.getLong("race_id"), rs.getString("race_date"), rs.getInt("race_no"), rs.getInt("meet_code"),
                        rs.getString("meet_name"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("race_status"),
                        rs.getBoolean("is_final") ? "FINAL" : "PENDING", rs.getString("purchase_status"),
                        rs.getString("bet_kind"), rs.getString("bet_types"), rs.getString("combination_summary"),
                        rs.getLong("line_count"), rs.getLong("total_stake"),
                        "PENDING", "SETTLED".equals(rs.getString("purchase_status")) ? "COMPLETED" : "PENDING", null,
                        parsePurchaseLines(rs.getString("combination_details"))))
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
            if (betType != null) sql.append(" and exists (select 1 from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) elem where elem->>'betType' = :betType)");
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

    private List<PurchaseLineView> parsePurchaseLines(String value) {
        if (value == null) return List.of();
        try {
            return json.readValue(value, json.getTypeFactory().constructCollectionType(List.class, PurchaseLineView.class));
        } catch (JacksonException e) {
            throw new IllegalStateException("구매 조합 요약을 읽을 수 없습니다.", e);
        }
    }
    private record Existing(String id, long raceId, long totalStake, Instant confirmedAt, String lines, String requestHash, long balance,
                            String raceDate, int raceNo, int meetCode, String meetName, String raceStatus, String raceResultStatus, String purchaseStatus) {
        Existing(String id, long raceId, long totalStake, Instant confirmedAt, String lines, String requestHash) { this(id, raceId, totalStake, confirmedAt, lines, requestHash, 0, null, 0, 0, null, null, null, null); }
        Existing(String id, long raceId, long totalStake, Instant confirmedAt, String lines, String requestHash, long balance) { this(id, raceId, totalStake, confirmedAt, lines, requestHash, balance, null, 0, 0, null, null, null, null); }
        PurchaseResponse response(long currentBalance, ObjectMapper mapper) {
            try {
                JsonNode payload = mapper.readTree(lines);
                JsonNode savedLines = payload.isArray() ? payload : payload.path("lines");
                if (!savedLines.isArray()) throw new IllegalStateException("구매 payload에 lines 배열이 없습니다.");
                List<Line> parsedLines = mapper.readValue(savedLines.toString(), mapper.getTypeFactory().constructCollectionType(List.class, Line.class));
                return new PurchaseResponse(id, raceId, totalStake, confirmedAt, currentBalance, parsedLines, "PENDING");
            }
            catch (Exception e) { throw new IllegalStateException("구매 라인을 읽을 수 없습니다.", e); }
        }
        PurchaseDetail detail(long currentBalance, ObjectMapper mapper) {
            PurchaseResponse base = response(currentBalance, mapper);
            return new PurchaseDetail(id, raceId, raceDate, raceNo, meetCode, meetName, confirmedAt, totalStake,
                    base.lines().size(), base.lines(), raceStatus, raceResultStatus,
                    "PENDING", "SETTLED".equals(purchaseStatus) ? "COMPLETED" : "PENDING", null, currentBalance);
        }
    }

}
