package com.trackon.smallhorse.betting;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserRepository;

@RestController
@RequestMapping("/api/bet-purchases")
public class PurchaseController {
    private static final int MAX_PURCHASE_LINES = 1_000;

    private final JdbcClient jdbc;
    private final UserRepository users;
    private final ObjectMapper json;
    private final boolean bettingEnabled;

    public PurchaseController(JdbcClient jdbc, UserRepository users, ObjectMapper json,
                              @Value("${app.betting.enabled:false}") boolean bettingEnabled) {
        this.jdbc = jdbc;
        this.users = users;
        this.json = json;
        this.bettingEnabled = bettingEnabled;
    }

    @PostMapping
    @Transactional
    public PurchaseResponse purchase(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PurchaseRequest request) {
        long userId = userId(jwt);
        User user = users.findById(userId).filter(User::isSignupCompleted)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        // Serialize retries before checking the idempotency row or touching the balance.
        // The lock is transaction-scoped, so a waiter observes the first request after commit.
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", userId + ":" + request.requestId()).query(Long.class).single();
        Existing existing = jdbc.sql("select purchase_id, race_id, total_stake, created_at as confirmed_at, cast(payload as text) as lines, request_hash from racing.bet_purchase where user_id=:user and idempotency_key=:key")
                .param("user", userId).param("key", request.requestId())
                .query((rs, row) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("lines"), rs.getString("request_hash")))
                .optional().orElse(null);
        if (existing != null) {
            if (!existing.requestHash().equals(hash(request))) throw new ResponseStatusException(HttpStatus.CONFLICT, "요청 ID가 다른 구매에 이미 사용되었습니다.");
            return existing.response(user.getPointBalance(), json);
        }
        if (!bettingEnabled) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "베팅 접수가 비활성화되어 있습니다.");
        }
        if (request.raceKind() != RaceKind.UPCOMING) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "예정 경주 구매만 지원합니다.");
        if (request.lines().isEmpty() || request.lines().size() > MAX_PURCHASE_LINES) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "구매 조합 수를 확인해 주세요.");
        long total = 0;
        for (Line line : request.lines()) {
            if (line.unitStake() < 100 || line.unitStake() % 100 != 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조합당 금액은 100P 단위여야 합니다.");
            total = Math.addExact(total, line.unitStake());
        }
        if (total > 100_000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "한 번에 최대 100,000P까지 구매할 수 있습니다.");
        var race = jdbc.sql("select status, scheduled_start, race_key from racing.race where race_id=:raceId for share")
                .param("raceId", request.raceId()).query((rs, row) -> new RaceState(rs.getString("status"), rs.getTimestamp("scheduled_start") == null ? null : rs.getTimestamp("scheduled_start").toInstant(), rs.getString("race_key")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없습니다."));
        if (!"SCHEDULED".equals(race.status()) || race.start() == null || !race.start().isAfter(Instant.now())) throw new ResponseStatusException(HttpStatus.CONFLICT, "구매 가능한 예정 경주가 아닙니다.");
        List<Integer> horses = request.lines().stream().flatMap(l -> l.selections().stream()).map(Selection::horseNo).distinct().toList();
        var entries = jdbc.sql("select chul_no, status_code from racing.race_entry where race_id=:raceId and chul_no in (:horses)")
                .param("raceId", request.raceId()).param("horses", horses)
                .query((rs, row) -> new EntryState(rs.getInt("chul_no"), rs.getString("status_code"))).list();
        var eligible = entries.stream().filter(e -> !List.of("SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID").contains(e.status())).map(EntryState::horseNo).collect(java.util.stream.Collectors.toSet());
        if (eligible.size() != horses.size()) throw new ResponseStatusException(HttpStatus.CONFLICT, "선택한 출전마 중 구매할 수 없는 말이 있습니다.");
        validateLines(request.lines());
        Long balance = jdbc.sql("update racing.users set point_balance=point_balance-:amount where id=:user and point_balance>=:amount returning point_balance")
                .param("amount", total).param("user", userId).query(Long.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "포인트가 부족합니다."));
        String linesJson = writeJson(request.lines());
        String id;
        try { id = java.util.UUID.fromString(request.requestId()).toString(); }
        catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "구매 요청 ID가 올바르지 않습니다."); }
        jdbc.sql("insert into racing.bet_purchase(purchase_id,user_id,idempotency_key,request_hash,race_id,race_key,race_kind,bet_kind,total_stake,payload) values(cast(:id as uuid),:user,:key,:hash,:race,:raceKey,'upcoming','upcoming',:stake,cast(:payload as jsonb))")
                .param("id", id).param("user", userId).param("key", id).param("hash", hash(request)).param("race", request.raceId()).param("raceKey", race.raceKey()).param("stake", total).param("payload", linesJson).update();
        jdbc.sql("insert into racing.point_ledger(user_id,delta,balance_after,transaction_type,reference_type,reference_id) values(:user,:amount,:balance,'BET_PURCHASE','PURCHASE',:id)")
                .param("user", userId).param("amount", -total).param("balance", balance).param("id", id).update();
        return new PurchaseResponse(id, request.raceId(), total, Instant.now(), balance, request.lines(), "PENDING");
    }

    @GetMapping("/summary")
    public PurchaseSummary summary(@AuthenticationPrincipal Jwt jwt,
                                   @RequestParam(required = false) Long raceId,
                                   @RequestParam(required = false) LocalDate from,
                                   @RequestParam(required = false) LocalDate to,
                                   @RequestParam(defaultValue = "PURCHASE") String dateBasis,
                                   @RequestParam(required = false) Integer meetCode,
                                   @RequestParam(required = false) String betType,
                                   @RequestParam(defaultValue = "ALL") String resultStatus,
                                   @RequestParam(defaultValue = "ALL") String settlementStatus) {
        long userId = userId(jwt);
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
                       coalesce(sum(jsonb_array_length(coalesce(p.payload->'lines', p.payload))), 0) as ticket_count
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

    @GetMapping("/{purchaseId}")
    public PurchaseDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable String purchaseId) {
        long userId = userId(jwt);
        Existing row = jdbc.sql("select x.purchase_id, x.race_id, x.total_stake, x.created_at as confirmed_at, cast(x.payload as text) as lines, x.request_hash, p.point_balance, r.race_date, r.race_no, r.meet_code, c.name as meet_name, r.status as race_status, r.is_final, x.status as purchase_status from racing.bet_purchase x join racing.users p on p.id=x.user_id join racing.race r on r.race_id=x.race_id join racing.racecourse c on c.meet_code=r.meet_code where x.user_id=:user and x.purchase_id=cast(:id as uuid)")
                .param("user", userId).param("id", purchaseId)
                .query((rs, n) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("lines"), rs.getString("request_hash"), rs.getLong("point_balance"), rs.getString("race_date"), rs.getInt("race_no"), rs.getInt("meet_code"), rs.getString("meet_name"), rs.getString("race_status"), rs.getBoolean("is_final") ? "FINAL" : "PENDING", rs.getString("purchase_status")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return row.detail(row.balance(), json);
    }

    @GetMapping
    public PurchasePage history(@AuthenticationPrincipal Jwt jwt,
                                          @RequestParam(required = false) Long raceId,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "20") int size,
                                          @RequestParam(required = false) LocalDate from,
                                          @RequestParam(required = false) LocalDate to,
                                          @RequestParam(defaultValue = "PURCHASE") String dateBasis,
                                          @RequestParam(required = false) Integer meetCode,
                                          @RequestParam(required = false) String betType,
                                          @RequestParam(defaultValue = "ALL") String resultStatus,
                                          @RequestParam(defaultValue = "ALL") String settlementStatus,
                                          @RequestParam(defaultValue = "RECENT") String sort,
                                          @RequestParam(defaultValue = "false") boolean includeCombinations) {
        long userId = userId(jwt);
        if (page < 0 || size < 1 || size > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "페이지 범위를 확인해 주세요.");
        if (raceId != null && raceId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경주 ID를 확인해 주세요.");
        PurchaseFilters filters = validateFilters(from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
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
                """ + fromSql + " order by " + order + " limit :limit offset :offset")
                .param("user", userId).param("limit", size).param("offset", (long) page * size).param("includeCombinations", includeCombinations);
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
        return new PurchasePage(rows, page, size, total, (int) Math.ceil((double) total / size));
    }

    private PurchaseFilters validateFilters(LocalDate from, LocalDate to, String dateBasis, Integer meetCode, String betType,
                                            String resultStatus, String settlementStatus) {
        if (from != null && to != null && from.isAfter(to)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조회 기간을 확인해 주세요.");
        if (meetCode != null && !List.of(1, 2, 3).contains(meetCode)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경마장을 확인해 주세요.");
        if (betType != null && !List.of("WIN", "PLACE", "QUINELLA", "EXACTA", "QUINELLA_PLACE", "TRIO", "TRIFECTA").contains(betType)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "승식을 확인해 주세요.");
        if (!List.of("ALL", "PENDING", "HIT", "MISS").contains(resultStatus) || !List.of("ALL", "PENDING", "COMPLETED").contains(settlementStatus)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "결과 필터를 확인해 주세요.");
        if (!List.of("PURCHASE", "RACE").contains(dateBasis)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid date basis.");
        return new PurchaseFilters(from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
    }

    private record PurchaseFilters(LocalDate from, LocalDate to, String dateBasis, Integer meetCode, String betType, String resultStatus, String settlementStatus) {
        String sql() {
            StringBuilder sql = new StringBuilder();
            String dateColumn = "RACE".equals(dateBasis) ? "r.race_date" : "p.created_at";
            if (from != null) sql.append(" and ").append(dateColumn).append(" >= :fromDate");
            if (to != null) sql.append(" and ").append(dateColumn).append(" < :toDate");
            if (meetCode != null) sql.append(" and r.meet_code = :meetCode");
            if (betType != null) sql.append(" and exists (select 1 from jsonb_array_elements(coalesce(p.payload->'lines', p.payload)) elem where elem->>'betType' = :betType)");
            if ("PENDING".equals(resultStatus)) sql.append(" and not r.is_final");
            // 결과 판정·정산 내역이 구매 테이블에 없으므로 근거 없는 hit/miss/completed 판정은 노출하지 않는다.
            if ("HIT".equals(resultStatus) || "MISS".equals(resultStatus) || "COMPLETED".equals(settlementStatus)) sql.append(" and false");
            if ("PENDING".equals(settlementStatus)) sql.append(" and p.status <> 'SETTLED'");
            return sql.toString();
        }
        void bind(org.springframework.jdbc.core.simple.JdbcClient.StatementSpec query) {
            if ("RACE".equals(dateBasis)) {
                if (from != null) query.param("fromDate", from);
                if (to != null) query.param("toDate", to.plusDays(1));
            } else {
                if (from != null) query.param("fromDate", from.atStartOfDay(java.time.ZoneId.of("Asia/Seoul")).toOffsetDateTime());
                if (to != null) query.param("toDate", to.plusDays(1).atStartOfDay(java.time.ZoneId.of("Asia/Seoul")).toOffsetDateTime());
            }
            if (meetCode != null) query.param("meetCode", meetCode);
            if (betType != null) query.param("betType", betType);
        }
    }

    private void validateLines(List<Line> lines) {
        for (Line line : lines) {
            int expected = switch (line.betType()) { case "WIN", "PLACE" -> 1; case "QUINELLA", "EXACTA", "QUINELLA_PLACE" -> 2; case "TRIO", "TRIFECTA" -> 3; default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "승식이 올바르지 않습니다."); };
            if (line.selections().size() != expected || line.selections().stream().map(Selection::horseNo).distinct().count() != expected) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조합을 확인해 주세요.");
            if (line.betType().equals("EXACTA") || line.betType().equals("TRIFECTA")) {
                if (line.selections().stream().anyMatch(s -> s.position() == null || s.position() < 1 || s.position() > expected)
                        || line.selections().stream().map(Selection::position).distinct().count() != expected) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "순위식 조합을 확인해 주세요.");
                }
            }
        }
    }

    private String writeJson(Object value) { try { return json.writeValueAsString(value); } catch (JacksonException e) { throw new IllegalStateException(e); } }
    private List<PurchaseLineView> parsePurchaseLines(String value) {
        if (value == null) return List.of();
        try {
            return json.readValue(value, json.getTypeFactory().constructCollectionType(List.class, PurchaseLineView.class));
        } catch (JacksonException e) {
            throw new IllegalStateException("구매 조합 요약을 읽을 수 없습니다.", e);
        }
    }
    private String hash(PurchaseRequest request) {
        try { return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(writeJson(request).getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static long userId(Jwt jwt) { try { return Long.parseLong(jwt.getSubject()); } catch (RuntimeException e) { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED); } }

    public record PurchaseRequest(@NotBlank String requestId, @Positive long raceId, @NotNull RaceKind raceKind, @NotEmpty List<@NotNull @Valid Line> lines) {}
    public record Line(@NotBlank String lineId, @NotBlank String betType, @NotNull List<@NotNull @Valid Selection> selections, @Positive long unitStake) {}
    public record Selection(@Positive int horseNo, Integer position) {}
    public enum RaceKind { UPCOMING }
    public record PurchaseResponse(String id, long raceId, long totalStake, Instant confirmedAt, long balance, List<Line> lines, String resultStatus) {}
    public record PurchaseDetail(String id, long raceId, String raceDate, int raceNo, int meetCode, String meetName,
                                 Instant confirmedAt, long totalStake, long combinationCount, List<Line> lines,
                                 String raceStatus, String raceResultStatus, String betResultStatus,
                                 String settlementStatus, Long payoutAmount, long balance) {}
    public record PurchaseListItem(String id, long raceId, String raceDate, int raceNo, int meetCode, String meetName,
                                   Instant confirmedAt, String raceStatus, String raceResultStatus, String purchaseStatus,
                                   String betKind, String betTypes, String combinationSummary, long combinationCount,
                                   long totalStake, String betResultStatus, String settlementStatus, Long payoutAmount,
                                   List<PurchaseLineView> combinations) {}
    public record PurchaseLineView(String lineId, String betType, long unitStake, List<PurchaseSelectionView> selections) {}
    public record PurchaseSelectionView(int horseNo, Integer position, String horseName, String jockeyName) {}
    public record PurchasePage(List<PurchaseListItem> items, int page, int size, long totalElements, int totalPages) {}
    public record PurchaseSummary(Long raceId, long purchaseCount, long ticketCount, long totalStake, long pendingStake, long pendingSettlementCount, Long hitPurchaseCount,
                                  Long completedPayoutAmount, long finalizedRaceCount) {}
    private record RaceState(String status, Instant start, String raceKey) {}
    private record EntryState(int horseNo, String status) {}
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
