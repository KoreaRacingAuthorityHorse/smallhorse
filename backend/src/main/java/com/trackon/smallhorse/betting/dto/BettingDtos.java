package com.trackon.smallhorse.betting.dto;

import java.time.Instant;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import com.trackon.smallhorse.betting.domain.BetType;

public final class BettingDtos {
    private BettingDtos() {}

    public record PurchaseRequest(@NotBlank String requestId, @Positive long raceId, @NotNull RaceKind raceKind,
                                  @NotEmpty List<@NotNull @Valid Line> lines) {}
    public record Line(@NotBlank String lineId, @NotNull BetType betType,
                       @NotNull List<@NotNull @Valid Selection> selections, @Positive long unitStake) {}
    public record Selection(@Positive int horseNo, Integer position) {}
    public enum RaceKind { UPCOMING }
    public record PurchaseResponse(String id, long raceId, long totalStake, Instant confirmedAt, long balance,
                                   List<Line> lines, String resultStatus) {}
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
    public record PurchasePage(List<PurchaseListItem> items, int page, int size, long totalElements, int totalPages,
                               String nextCursor) {}
    public record PurchaseSummary(Long raceId, long purchaseCount, long ticketCount, long totalStake, long pendingStake,
                                  long pendingSettlementCount, Long hitPurchaseCount, Long completedPayoutAmount,
                                  long finalizedRaceCount) {}
}
