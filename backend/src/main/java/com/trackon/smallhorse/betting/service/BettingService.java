package com.trackon.smallhorse.betting.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.trackon.smallhorse.betting.domain.BetPurchase;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.domain.PointLedger;
import com.trackon.smallhorse.betting.dto.BettingDtos.Line;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchaseRequest;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchaseResponse;
import com.trackon.smallhorse.betting.dto.BettingDtos.RaceKind;
import com.trackon.smallhorse.betting.dto.BettingDtos.Selection;
import com.trackon.smallhorse.betting.repository.BetPurchaseRepository;
import com.trackon.smallhorse.betting.repository.PointLedgerRepository;
import com.trackon.smallhorse.race.EntryStatus;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserRepository;

@Service
public class BettingService {
    private static final int MAX_PURCHASE_LINES = 1_000;
    private final JdbcClient jdbc;
    private final UserRepository users;
    private final BetPurchaseRepository purchases;
    private final PointLedgerRepository ledger;
    private final ObjectMapper json;
    private final boolean bettingEnabled;

    public BettingService(JdbcClient jdbc, UserRepository users, BetPurchaseRepository purchases,
                          PointLedgerRepository ledger, ObjectMapper json,
                          @Value("${app.betting.enabled:false}") boolean bettingEnabled) {
        this.jdbc = jdbc;
        this.users = users;
        this.purchases = purchases;
        this.ledger = ledger;
        this.json = json;
        this.bettingEnabled = bettingEnabled;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse purchase(long userId, PurchaseRequest request) {
        validateLines(request.lines());
        String idempotencyKey;
        try {
            UUID parsedId = UUID.fromString(request.requestId());
            if (!parsedId.toString().equalsIgnoreCase(request.requestId())) throw new IllegalArgumentException();
            idempotencyKey = parsedId.toString();
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid purchase request ID.");
        }

        User user = users.findById(userId).filter(User::isSignupCompleted)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        // Serialize retries before checking the idempotency row or touching the balance.
        // READ COMMITTED lets the lookup see the purchase committed by the previous lock holder.
        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", userId + ":" + idempotencyKey)
                .query(ignored -> {
                    // pg_advisory_xact_lock returns void, so there is no value to map.
                });
        BetPurchase existing = purchases.findByUserIdAndIdempotencyKey(userId, idempotencyKey).orElse(null);
        if (existing != null) {
            if (!existing.getRequestHash().equals(hash(request))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "요청 ID가 다른 구매에 이미 사용되었습니다.");
            }
            long currentBalance = jdbc.sql("select point_balance from racing.users where id=:user")
                    .param("user", userId).query(Long.class).optional()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
            return response(existing, currentBalance);
        }
        if (!bettingEnabled) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "베팅 접수가 비활성화되어 있습니다.");
        }
        if (request.raceKind() != RaceKind.UPCOMING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "예정 경주 구매만 지원합니다.");
        }
        if (request.lines().isEmpty() || request.lines().size() > MAX_PURCHASE_LINES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "구매 조합 수를 확인해 주세요.");
        }
        long total = 0;
        java.util.Set<String> lineIds = new java.util.HashSet<>();
        for (Line line : request.lines()) {
            if (!lineIds.add(line.lineId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Line IDs must be unique within a purchase.");
            }
            if (line.unitStake() < 100 || line.unitStake() % 100 != 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조합당 금액은 100P 단위여야 합니다.");
            }
            if (line.unitStake() > 100_000 - total) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Purchase total exceeds the 100,000P limit.");
            }
            total += line.unitStake();
        }
        if (total > 100_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "한 번에 최대 100,000P까지 구매할 수 있습니다.");
        }

        RaceState race = jdbc.sql("select status, scheduled_start, race_key from racing.race where race_id=:raceId for share")
                .param("raceId", request.raceId())
                .query((rs, row) -> new RaceState(rs.getString("status"),
                        rs.getTimestamp("scheduled_start") == null ? null : rs.getTimestamp("scheduled_start").toInstant(),
                        rs.getString("race_key")))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "경주를 찾을 수 없습니다."));
        if (!"SCHEDULED".equals(race.status()) || race.start() == null
                || !race.start().isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "구매 가능한 예정 경주가 아닙니다.");
        }
        List<Integer> horses = request.lines().stream().flatMap(line -> line.selections().stream())
                .map(Selection::horseNo).distinct().toList();
        var entries = jdbc.sql("select chul_no, status_code from racing.race_entry where race_id=:raceId and chul_no in (:horses)")
                .param("raceId", request.raceId()).param("horses", horses)
                .query((rs, row) -> new EntryState(rs.getInt("chul_no"), rs.getString("status_code"))).list();
        var eligible = entries.stream().filter(entry -> EntryStatus.isEligibleForBetting(entry.status()))
                .map(EntryState::horseNo).collect(java.util.stream.Collectors.toSet());
        if (eligible.size() != horses.size()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "선택한 출전마 중 구매할 수 없는 말이 있습니다.");
        }
        Long balance = jdbc.sql("update racing.users set point_balance=point_balance-:amount where id=:user and point_balance>=:amount returning point_balance")
                .param("amount", total).param("user", userId).query(Long.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "포인트가 부족합니다."));
        BetPurchase purchase = purchases.save(new BetPurchase(userId, idempotencyKey, hash(request), request.raceId(),
                race.raceKey(), "upcoming", "upcoming", total, request.lines()));
        String purchaseId = purchase.getId().toString();
        Instant createdAt = jdbc.sql("select created_at from racing.bet_purchase where purchase_id=:purchaseId")
                .param("purchaseId", purchaseId).query(Instant.class).single();
        ledger.save(new PointLedger(userId, -total, balance, "BET_PURCHASE", "PURCHASE", purchaseId));
        return new PurchaseResponse(purchaseId, request.raceId(), total, createdAt, balance, request.lines(), "PENDING");
    }

    private record RaceState(String status, Instant start, String raceKey) {}
    private record EntryState(int horseNo, String status) {}

    private PurchaseResponse response(BetPurchase purchase, long currentBalance) {
        return new PurchaseResponse(purchase.getId().toString(), purchase.getRaceId(), purchase.getTotalStake(),
                purchase.getCreatedAt(), currentBalance, purchase.getPayload(), "PENDING");
    }

    private void validateLines(List<Line> lines) {
        for (Line line : lines) {
            BetType betType = line.betType();
            int expected = betType.selectionCount();
            if (line.selections().size() != expected
                    || line.selections().stream().map(Selection::horseNo).distinct().count() != expected) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조합을 확인해 주세요.");
            }
            if (!betType.requiresPositions() && line.selections().stream().anyMatch(selection -> selection.position() != null)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This bet type does not accept selection positions.");
            }
            if (betType.requiresPositions()
                    && (line.selections().stream().anyMatch(selection -> selection.position() == null
                    || selection.position() < 1 || selection.position() > expected)
                    || line.selections().stream().map(Selection::position).distinct().count() != expected)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "순위 조합을 확인해 주세요.");
            }
        }
    }

    private String writeJson(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JacksonException e) {
            throw new IllegalStateException(e);
        }
    }

    private String hash(PurchaseRequest request) {
        try {
            // Hash the semantic purchase, not the JSON array ordering. Line order and
            // the selection order of unordered pools do not change the purchased bets.
            List<Line> canonicalLines = request.lines().stream()
                    .map(line -> new Line(line.lineId(), line.betType(), canonicalSelections(line), line.unitStake()))
                    .sorted(java.util.Comparator.comparing(Line::lineId))
                    .toList();
            PurchaseRequest canonicalRequest = new PurchaseRequest(
                    request.requestId(), request.raceId(), request.raceKind(), canonicalLines);
            return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(writeJson(canonicalRequest).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<Selection> canonicalSelections(Line line) {
        java.util.Comparator<Selection> comparator = line.betType().requiresPositions()
                ? java.util.Comparator.comparing(Selection::position).thenComparing(Selection::horseNo)
                : java.util.Comparator.comparing(Selection::horseNo);
        return line.selections().stream().sorted(comparator).toList();
    }

}
