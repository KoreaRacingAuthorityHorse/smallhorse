package com.trackon.smallhorse.betting;

import java.time.Instant;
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
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserRepository;

@RestController
@RequestMapping("/api/bet-purchases")
public class PurchaseController {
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
        if (request.lines().isEmpty() || request.lines().size() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "구매 조합 수를 확인해 주세요.");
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
        int debited = jdbc.sql("update racing.users set point_balance=point_balance-:amount where id=:user and point_balance>=:amount")
                .param("amount", total).param("user", userId).update();
        if (debited != 1) throw new ResponseStatusException(HttpStatus.CONFLICT, "포인트가 부족합니다.");
        String linesJson = writeJson(request.lines());
        String id;
        try { id = java.util.UUID.fromString(request.requestId()).toString(); }
        catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "구매 요청 ID가 올바르지 않습니다."); }
        jdbc.sql("insert into racing.bet_purchase(purchase_id,user_id,idempotency_key,request_hash,race_id,race_key,race_kind,bet_kind,total_stake,payload) values(cast(:id as uuid),:user,:key,:hash,:race,:raceKey,'upcoming','upcoming',:stake,cast(:payload as jsonb))")
                .param("id", id).param("user", userId).param("key", id).param("hash", hash(request)).param("race", request.raceId()).param("raceKey", race.raceKey()).param("stake", total).param("payload", linesJson).update();
        long balance = jdbc.sql("select point_balance from racing.users where id=:user").param("user", userId).query(Long.class).single();
        jdbc.sql("insert into racing.point_ledger(user_id,delta,balance_after,transaction_type,reference_type,reference_id) values(:user,:amount,:balance,'BET_PURCHASE','PURCHASE',:id)")
                .param("user", userId).param("amount", -total).param("balance", balance).param("id", id).update();
        return new PurchaseResponse(id, request.raceId(), total, Instant.now(), balance, request.lines(), "PENDING");
    }

    @GetMapping("/{purchaseId}")
    public PurchaseResponse detail(@AuthenticationPrincipal Jwt jwt, @PathVariable String purchaseId) {
        long userId = userId(jwt);
        Existing row = jdbc.sql("select x.purchase_id, x.race_id, x.total_stake, x.created_at as confirmed_at, cast(x.payload as text) as lines, x.request_hash, p.point_balance from racing.bet_purchase x join racing.users p on p.id=x.user_id where x.user_id=:user and x.purchase_id=cast(:id as uuid)")
                .param("user", userId).param("id", purchaseId)
                .query((rs, n) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("lines"), rs.getString("request_hash"), rs.getLong("point_balance")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return row.response(row.balance(), json);
    }

    @GetMapping
    public List<PurchaseResponse> history(@AuthenticationPrincipal Jwt jwt,
                                          @RequestParam(required = false) Long raceId,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "20") int size) {
        long userId = userId(jwt);
        if (page < 0 || size < 1 || size > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "페이지 범위를 확인해 주세요.");
        if (raceId != null && raceId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경주 ID를 확인해 주세요.");
        long balance = users.findById(userId).map(User::getPointBalance)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        String filter = raceId == null ? "" : " and race_id=:raceId";
        var query = jdbc.sql("select purchase_id, race_id, total_stake, created_at as confirmed_at, cast(payload as text) as lines, request_hash from racing.bet_purchase where user_id=:user" + filter + " order by created_at desc limit :limit offset :offset")
                .param("user", userId).param("limit", size).param("offset", (long) page * size);
        if (raceId != null) query.param("raceId", raceId);
        List<Existing> rows = query
                .query((rs, row) -> new Existing(rs.getObject("purchase_id", java.util.UUID.class).toString(), rs.getLong("race_id"), rs.getLong("total_stake"), rs.getTimestamp("confirmed_at").toInstant(), rs.getString("lines"), rs.getString("request_hash"), balance))
                .list();
        return rows.stream().map(row -> row.response(balance, json)).toList();
    }

    @GetMapping("/summary")
    public PurchaseSummary summary(@AuthenticationPrincipal Jwt jwt, @RequestParam long raceId) {
        long userId = userId(jwt);
        if (raceId < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "경주 ID를 확인해 주세요.");
        return jdbc.sql("select count(*) as purchase_count, coalesce(sum(jsonb_array_length(payload->'lines')), 0) as ticket_count from racing.bet_purchase where user_id=:user and race_id=:raceId")
                .param("user", userId).param("raceId", raceId)
                .query((rs, row) -> new PurchaseSummary(raceId, rs.getLong("purchase_count"), rs.getLong("ticket_count"))).single();
    }

    private void validateLines(List<Line> lines) {
        for (Line line : lines) {
            int expected = switch (line.betType()) { case "WIN", "PLACE" -> 1; case "QUINELLA", "EXACTA", "QUINELLA_PLACE" -> 2; case "TRIO", "TRIFECTA" -> 3; default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "승식이 올바르지 않습니다."); };
            if (line.selections().size() != expected || line.selections().stream().map(Selection::horseNo).distinct().count() != expected) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조합을 확인해 주세요.");
            if (line.betType().equals("EXACTA") || line.betType().equals("TRIFECTA")) {
                if (line.selections().stream().anyMatch(s -> s.position() == null) || line.selections().stream().map(Selection::position).distinct().count() != expected) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "순위식 조합을 확인해 주세요.");
            }
        }
    }

    private String writeJson(Object value) { try { return json.writeValueAsString(value); } catch (JacksonException e) { throw new IllegalStateException(e); } }
    private String hash(PurchaseRequest request) {
        try { return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(writeJson(request).getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static long userId(Jwt jwt) { try { return Long.parseLong(jwt.getSubject()); } catch (RuntimeException e) { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED); } }

    public record PurchaseRequest(@NotBlank String requestId, @Positive long raceId, @NotNull RaceKind raceKind, @NotEmpty List<@Valid Line> lines) {}
    public record Line(@NotBlank String lineId, @NotBlank String betType, @NotNull List<@Valid Selection> selections, @Positive long unitStake) {}
    public record Selection(@Positive int horseNo, Integer position) {}
    public enum RaceKind { UPCOMING }
    public record PurchaseResponse(String id, long raceId, long totalStake, Instant confirmedAt, long balance, List<Line> lines, String resultStatus) {}
    public record PurchaseSummary(long raceId, long purchaseCount, long ticketCount) {}
    private record RaceState(String status, Instant start, String raceKey) {}
    private record EntryState(int horseNo, String status) {}
    private record Existing(String id, long raceId, long totalStake, Instant confirmedAt, String lines, String requestHash, long balance) {
        Existing(String id, long raceId, long totalStake, Instant confirmedAt, String lines, String requestHash) { this(id, raceId, totalStake, confirmedAt, lines, requestHash, 0); }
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
    }
}
