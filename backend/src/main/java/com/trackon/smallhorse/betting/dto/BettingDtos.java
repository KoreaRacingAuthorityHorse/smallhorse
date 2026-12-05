package com.trackon.smallhorse.betting.dto;

import java.time.Instant;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.domain.BetPurchaseMode;

public final class BettingDtos {
    private BettingDtos() {}

    public record PurchaseRequest(@NotBlank String purchaseId, @Positive long raceId, @NotNull RaceKind raceKind,
                                  @NotEmpty List<@NotNull @Valid Slot> slots,
                                  boolean allowDuplicateTickets) {}
    public record Slot(@Positive int slotOrder, @NotNull BetPurchaseMode mode,
                       @NotEmpty List<@NotNull @Valid Ticket> tickets) {}
    public record Ticket(@Positive int ticketOrder, @NotNull BetType betType,
                         @NotEmpty List<@NotNull @Valid Selection> selections, @Positive long unitStake) {}
    public record Line(@NotBlank String lineId, @NotNull BetType betType,
                       @NotNull List<@NotNull @Valid Selection> selections, @Positive long unitStake,
                       @Size(max = 100) String ticketId, List<PurchaseSelectionView> selectionDetails) {
        public Line(String lineId, BetType betType, List<Selection> selections, long unitStake) {
            this(lineId, betType, selections, unitStake, null, List.of());
        }
        public Line(String lineId, BetType betType, List<Selection> selections, long unitStake, String ticketId) {
            this(lineId, betType, selections, unitStake, ticketId, List.of());
        }
    }
    public record Selection(@Positive int horseNo, Integer position) {}
    public enum RaceKind { UPCOMING, PAST_BLIND }
    public record PurchaseResponse(String purchaseId, long raceId, long totalStake, Instant confirmedAt, long balance,
                                   String requestHash, String resultStatus, List<SlotReceipt> slots, List<Line> lines) {
        public PurchaseResponse(String id, long raceId, long totalStake, Instant confirmedAt, long balance,
                                List<Line> lines, String resultStatus) {
            this(id, raceId, totalStake, confirmedAt, balance, null, resultStatus, List.of(), lines);
        }
        public String id() { return purchaseId; }
    }
    public record SlotReceipt(int slotOrder, long slotId, String mode, List<TicketReceipt> tickets) {}
    public record TicketReceipt(int ticketOrder, long ticketId, String betType, long unitStake, List<Selection> selections) {}
    public record PurchaseDetail(String id, long raceId, String raceDate, int raceNo, int meetCode, String meetName,
                                 Instant confirmedAt, long totalStake, long combinationCount, long slotCount, List<Line> lines, List<PurchaseLineView> combinations,
                                 String raceStatus, String raceResultStatus, String betResultStatus,
                                 String settlementStatus, Long payoutAmount, long balance) {}
    public record PurchaseListItem(String id, long raceId, String raceDate, int raceNo, int meetCode, String meetName,
                                   Instant confirmedAt, String raceStatus, String raceResultStatus, String purchaseStatus,
                                   String betKind, String betTypes, String combinationSummary, long combinationCount,
                                   long slotCount, long totalStake, String betResultStatus, String settlementStatus, Long payoutAmount,
                                   List<PurchaseLineView> combinations) {}
    public record PurchaseLineView(String lineId, String ticketId, long slotId, int slotOrder, String mode, String betType, long unitStake, List<PurchaseSelectionView> selections) {}
    public record PurchaseSelectionView(int horseNo, Integer position, String horseName, String jockeyName, Integer bodyWeightKg, Integer bodyWeightDelta) {}
    public record PurchasePage(List<PurchaseListItem> items, int page, int size, long totalElements, int totalPages,
                               String nextCursor) {}
    public record PurchaseSummary(Long raceId, long purchaseCount, long slotCount, long ticketCount, long totalStake, long pendingStake,
                                  long pendingSettlementCount, Long hitPurchaseCount, Long completedPayoutAmount,
                                  long finalizedRaceCount) {}
}
