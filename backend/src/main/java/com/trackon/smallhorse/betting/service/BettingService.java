package com.trackon.smallhorse.betting.service;

import java.time.Instant;
import java.util.*;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.trackon.smallhorse.betting.domain.BetPurchaseMode;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.domain.PointLedger;
import com.trackon.smallhorse.betting.dto.BettingDtos.*;
import com.trackon.smallhorse.betting.repository.PointLedgerRepository;
import com.trackon.smallhorse.race.EntryStatus;
import com.trackon.smallhorse.race.PastBlindSettlementService;
import com.trackon.smallhorse.race.PastRaceService;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserRepository;

@Service
public class BettingService {
    private static final int MAX_SLOTS = 100;
    private static final int MAX_TICKETS = 1_000;
    private static final long MAX_TOTAL = 100_000;
    private final JdbcClient jdbc;
    private final UserRepository users;
    private final PointLedgerRepository ledger;
    private final ObjectMapper json;
    private final boolean bettingEnabled;
    private final PastBlindSettlementService pastBlindSettlement;

    public BettingService(JdbcClient jdbc, UserRepository users, PointLedgerRepository ledger,
                          ObjectMapper json, @Value("${app.betting.enabled:false}") boolean bettingEnabled,
                          PastBlindSettlementService pastBlindSettlement) {
        this.jdbc = jdbc;
        this.users = users;
        this.ledger = ledger;
        this.json = json;
        this.bettingEnabled = bettingEnabled;
        this.pastBlindSettlement = pastBlindSettlement;
    }

    @Transactional
    public PurchaseResponse purchase(long userId, PurchaseRequest request) {
        UUID purchaseId;
        try {
            purchaseId = UUID.fromString(request.purchaseId());
            if (!purchaseId.toString().equalsIgnoreCase(request.purchaseId())) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) {
            throw bad("purchaseId must be a UUID.");
        }
        Validated validated = validate(request);
        User user = users.findById(userId).filter(User::isSignupCompleted)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", userId + ":" + purchaseId).query((rs, row) -> rs.getObject(1)).optional();
        Existing existing = jdbc.sql("select request_hash, race_id, total_stake, created_at, status from racing.bet_purchase where purchase_id=:id and user_id=:user")
                .param("id", purchaseId).param("user", userId)
                .query((rs, row) -> new Existing(rs.getString("request_hash"), rs.getLong("race_id"), rs.getLong("total_stake"),
                        rs.getTimestamp("created_at").toInstant(), rs.getString("status"))).optional().orElse(null);
        if (existing != null) {
            if (!existing.hash().equals(validated.hash())) throw conflict("purchaseId already exists with different request content.");
            long balance = balance(userId);
            return response(purchaseId, request, validated, existing.createdAt(), balance, existing.status());
        }
        if (!bettingEnabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Betting is currently disabled.");
        // 지난 경주(블라인드)는 이미 끝난 경주라 구매 즉시 정산한다. 출전취소(경주 전에 알려진 취소)만 막고,
        // 경주제외·출발제외는 베팅 시점에 알 수 없으므로 받아서 환불 처리한다.
        boolean pastBlind = request.raceKind() == RaceKind.PAST_BLIND;
        if (pastBlind) {
            pastBlindSettlement.requirePlayable(request.raceId());
        } else {
            RaceState race = jdbc.sql("select status, scheduled_start from racing.race where race_id=:id for share")
                    .param("id", request.raceId()).query((rs, row) -> new RaceState(rs.getString("status"),
                            rs.getTimestamp("scheduled_start") == null ? null : rs.getTimestamp("scheduled_start").toInstant()))
                    .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Race not found."));
            if (!"SCHEDULED".equals(race.status()) || race.start() == null || !race.start().isAfter(Instant.now()))
                throw conflict("This race is no longer open for betting.");
        }

        Map<Integer, EntryState> entries = loadEntries(request.raceId(), validated.horseNos());
        if (entries.size() != validated.horseNos().size() || entries.values().stream().anyMatch(e -> pastBlind
                ? PastRaceService.withdrawnReason(e.status()) != null
                : !EntryStatus.isEligibleForBetting(e.status())))
            throw conflict("A selected runner is unavailable for betting.");
        if (!pastBlind) {
            jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))")
                    .param("key", "duplicate-check:" + userId + ":" + request.raceId())
                    .query((rs, row) -> 1).single();
            List<DuplicateTicket> duplicates = findDuplicates(userId, request.raceId(), validated.tickets());
            if (!duplicates.isEmpty() && !request.allowDuplicateTickets())
                throw new DuplicateTicketException(duplicates);
        }

        long balance = jdbc.sql("update racing.users set point_balance=point_balance-:amount where id=:user and point_balance>=:amount returning point_balance")
                .param("amount", validated.total()).param("user", userId).query(Long.class).optional()
                .orElseThrow(() -> conflict("Insufficient points."));
        Instant createdAt = jdbc.sql("insert into racing.bet_purchase(purchase_id,user_id,race_id,race_kind,total_stake,status,request_hash) values (:id,:user,:race,cast(:kind as racing.race_kind),:total,'PENDING',:hash) returning created_at")
                .param("id", purchaseId).param("user", userId).param("race", request.raceId()).param("kind", request.raceKind().name())
                .param("total", validated.total()).param("hash", validated.hash()).query(Instant.class).single();
        for (Slot slot : validated.slots()) {
            long slotId = jdbc.sql("insert into racing.bet_purchase_slot(purchase_id,slot_order,mode) values (:purchase,:order,:mode) returning slot_id")
                    .param("purchase", purchaseId).param("order", slot.slotOrder()).param("mode", slot.mode().name()).query(Long.class).single();
            for (Ticket ticket : slot.tickets()) {
                long ticketId = jdbc.sql("insert into racing.bet_ticket(slot_id,purchase_id,race_id,ticket_order,bet_type,unit_stake) values (:slot,:purchase,:race,:order,:type,:stake) returning ticket_id")
                        .param("slot", slotId).param("purchase", purchaseId).param("race", request.raceId()).param("order", ticket.ticketOrder())
                        .param("type", ticket.betType().name()).param("stake", ticket.unitStake()).query(Long.class).single();
                for (Selection selection : ticket.selections()) {
                    EntryState entry = entries.get(selection.horseNo());
                    jdbc.sql("insert into racing.bet_ticket_selection(ticket_id,race_id,chul_no,hr_no,jk_no,position) values (:ticket,:race,:horse,:hr,:jk,:position)")
                            .param("ticket", ticketId).param("race", request.raceId()).param("horse", selection.horseNo())
                            .param("hr", entry.hrNo(), java.sql.Types.VARCHAR)
                            .param("jk", entry.jkNo(), java.sql.Types.VARCHAR)
                            .param("position", selection.position(), java.sql.Types.SMALLINT).update();
                }
            }
        }
        ledger.save(new PointLedger(userId, purchaseId, -validated.total(), balance, "BET_PURCHASE", "PURCHASE", purchaseId.toString()));
        if (!pastBlind) return response(purchaseId, request, validated, createdAt, balance, "PENDING");

        // 지난 경주: 같은 트랜잭션에서 정산하고 돌려받는 포인트를 지급한다
        long returned = pastBlindSettlement.settle(purchaseId, request.raceId()).stream()
                .mapToLong(PastBlindSettlementService.TicketResult::returnAmount).sum();
        if (returned > 0) {
            balance = jdbc.sql("update racing.users set point_balance=point_balance+:amount where id=:user returning point_balance")
                    .param("amount", returned).param("user", userId).query(Long.class).single();
            ledger.save(new PointLedger(userId, purchaseId, returned, balance, "BET_PAYOUT", "PURCHASE", purchaseId.toString()));
        }
        jdbc.sql("update racing.bet_purchase set status='SETTLED' where purchase_id=:id")
                .param("id", purchaseId).update();
        return response(purchaseId, request, validated, createdAt, balance, "SETTLED");
    }

    private Validated validate(PurchaseRequest request) {
        if (request.slots() == null || request.slots().isEmpty() || request.slots().size() > MAX_SLOTS) throw bad("Invalid slot count.");
        long total = 0;
        int ticketCount = 0;
        Set<Integer> horses = new HashSet<>();
        List<Slot> slots = new ArrayList<>();
        List<Ticket> tickets = new ArrayList<>();
        for (int si = 0; si < request.slots().size(); si++) {
            Slot slot = request.slots().get(si);
            if (slot == null || slot.slotOrder() != si + 1 || slot.mode() == null || slot.tickets() == null || slot.tickets().isEmpty()) throw bad("Slots and tickets must use contiguous one-based order.");
            List<Ticket> slotTickets = new ArrayList<>();
            for (int ti = 0; ti < slot.tickets().size(); ti++) {
                Ticket ticket = slot.tickets().get(ti);
                if (ticket == null || ticket.ticketOrder() != ti + 1 || ticket.betType() == null || ticket.selections() == null) throw bad("Tickets must use contiguous one-based order.");
                if (++ticketCount > MAX_TICKETS) throw bad("Too many tickets.");
                validateSelections(ticket);
                if (ticket.unitStake() < 100 || ticket.unitStake() % 100 != 0 || ticket.unitStake() > MAX_TOTAL - total) throw bad("Stake must be a 100-point multiple and purchase total cannot exceed 100,000 points.");
                total += ticket.unitStake();
                ticket.selections().forEach(s -> horses.add(s.horseNo()));
                slotTickets.add(ticket); tickets.add(ticket);
            }
            slots.add(new Slot(slot.slotOrder(), slot.mode(), slotTickets));
        }
        String hash = hash(request.purchaseId(), request.raceId(), request.raceKind(), slots);
        return new Validated(slots, tickets, total, horses, hash);
    }

    private void validateSelections(Ticket ticket) {
        int count = ticket.betType().selectionCount();
        if (ticket.selections().size() != count || ticket.selections().stream().map(Selection::horseNo).distinct().count() != count) throw bad("Invalid selection count or duplicate runner.");
        if (ticket.betType().requiresPositions()) {
            if (ticket.selections().stream().anyMatch(s -> s.position() == null || s.position() < 1 || s.position() > count)
                    || ticket.selections().stream().map(Selection::position).distinct().count() != count) throw bad("Invalid ordered bet positions.");
        } else if (ticket.selections().stream().anyMatch(s -> s.position() != null)) throw bad("This bet type does not accept positions.");
    }

    private Map<Integer, EntryState> loadEntries(long raceId, Set<Integer> horses) {
        if (horses.isEmpty()) throw bad("A purchase must contain selections.");
        List<EntryState> rows = jdbc.sql("select chul_no,status_code,hr_no,jk_no from racing.race_entry where race_id=:race and chul_no in (:horses)")
                .param("race", raceId).param("horses", horses)
                .query((rs, row) -> new EntryState(rs.getInt("chul_no"), rs.getString("status_code"), rs.getString("hr_no"), rs.getString("jk_no"))).list();
        Map<Integer, EntryState> out = new HashMap<>(); rows.forEach(e -> out.put(e.horseNo(), e)); return out;
    }

    private List<DuplicateTicket> findDuplicates(long userId, long raceId, List<Ticket> submitted) {
        List<ExistingTicket> existing = jdbc.sql("select t.ticket_id,t.bet_type,t.unit_stake,s.chul_no,s.position from racing.bet_ticket t join racing.bet_ticket_selection s on s.ticket_id=t.ticket_id where t.purchase_id in (select purchase_id from racing.bet_purchase where user_id=:user and race_id=:race and status <> 'CANCELLED') order by t.ticket_id,s.chul_no")
                .param("user", userId).param("race", raceId)
                .query((rs, row) -> new ExistingTicket(rs.getLong("ticket_id"), rs.getString("bet_type"), rs.getLong("unit_stake"), rs.getInt("chul_no"), (Integer) rs.getObject("position"))).list();
        Map<Long, ExistingKey> groups = new LinkedHashMap<>();
        for (ExistingTicket row : existing) groups.computeIfAbsent(row.id(), ignored -> new ExistingKey(row.type(), row.stake(), new ArrayList<>())).selections().add(new Selection(row.horseNo(), row.position()));
        List<DuplicateTicket> matches = new ArrayList<>();
        for (Ticket ticket : submitted) for (var e : groups.entrySet()) {
            ExistingKey key=e.getValue();
            if (key.type().equals(ticket.betType().name()) && canonicalSelections(ticket.betType(), key.selections()).equals(canonicalSelections(ticket.betType(), ticket.selections()))) {
                matches.add(new DuplicateTicket(e.getKey(), key.stake(), ticket.betType().name())); break;
            }
        }
        return matches;
    }

    private List<Selection> canonicalSelections(BetType type, List<Selection> selections) {
        var comparator = type.requiresPositions() ? Comparator.comparing(Selection::position).thenComparing(Selection::horseNo) : Comparator.comparing(Selection::horseNo);
        return selections.stream().sorted(comparator).toList();
    }
    private long balance(long userId) { return jdbc.sql("select point_balance from racing.users where id=:user").param("user",userId).query(Long.class).single(); }
    private PurchaseResponse response(UUID id, PurchaseRequest req, Validated v, Instant created, long balance, String status) {
        List<SlotReceipt> receipts = new ArrayList<>();
        for (Slot slot : v.slots()) {
            long slotId = jdbc.sql("select slot_id from racing.bet_purchase_slot where purchase_id=:purchase and slot_order=:order")
                    .param("purchase", id).param("order", slot.slotOrder()).query(Long.class).single();
            List<TicketReceipt> tickets = new ArrayList<>();
            for (Ticket ticket : slot.tickets()) {
                long ticketId = jdbc.sql("select ticket_id from racing.bet_ticket where slot_id=:slot and ticket_order=:order")
                        .param("slot", slotId).param("order", ticket.ticketOrder()).query(Long.class).single();
                tickets.add(new TicketReceipt(ticket.ticketOrder(), ticketId, ticket.betType().name(), ticket.unitStake(), ticket.selections()));
            }
            receipts.add(new SlotReceipt(slot.slotOrder(), slotId, slot.mode().name(), tickets));
        }
        return new PurchaseResponse(id.toString(), req.raceId(), v.total(), created, balance, v.hash(), status, receipts, List.of());
    }
    private String hash(String id, long race, RaceKind kind, List<Slot> slots) {
        try {
            List<Slot> canonical = slots.stream().map(s -> new Slot(s.slotOrder(), s.mode(), s.tickets().stream().map(t -> new Ticket(t.ticketOrder(), t.betType(), canonicalSelections(t.betType(), t.selections()), t.unitStake())).toList())).toList();
            byte[] bytes = json.writeValueAsBytes(new CanonicalRequest(id, race, kind, canonical));
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (JacksonException | java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }

    public record DuplicateTicket(long existingTicketId, long existingStake, String betType) {}
    public static class DuplicateTicketException extends ResponseStatusException {
        private final List<DuplicateTicket> duplicates;
        public DuplicateTicketException(List<DuplicateTicket> duplicates) { super(HttpStatus.CONFLICT, "The purchase contains tickets matching previous purchases."); this.duplicates=duplicates; }
        public List<DuplicateTicket> getDuplicates() { return duplicates; }
    }
    private record RaceState(String status, Instant start) {}
    private record EntryState(int horseNo, String status, String hrNo, String jkNo) {}
    private record Existing(String hash,long raceId,long total,Instant createdAt,String status) {}
    private record ExistingTicket(long id,String type,long stake,int horseNo,Integer position) {}
    private record ExistingKey(String type,long stake,List<Selection> selections) {}
    private record Validated(List<Slot> slots,List<Ticket> tickets,long total,Set<Integer> horseNos,String hash) {}
    private record CanonicalRequest(String purchaseId,long raceId,RaceKind raceKind,List<Slot> slots) {}
}
