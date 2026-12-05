package com.trackon.smallhorse.betting.controller;

import java.time.LocalDate;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.betting.dto.BettingDtos.*;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.domain.DateBasis;
import com.trackon.smallhorse.betting.service.BettingQueryService;
import com.trackon.smallhorse.betting.service.BettingService;
import com.trackon.smallhorse.betting.service.BettingService.DuplicateTicketException;

@RestController
@RequestMapping("/api/bet-purchases")
public class PurchaseController {
    private final BettingService bettingService;
    private final BettingQueryService queryService;

    public PurchaseController(BettingService bettingService, BettingQueryService queryService) {
        this.bettingService = bettingService;
        this.queryService = queryService;
    }

    @PostMapping
    public PurchaseResponse purchase(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PurchaseRequest request) {
        return bettingService.purchase(userId(jwt), request);
    }

    @org.springframework.web.bind.annotation.ExceptionHandler(DuplicateTicketException.class)
    public ResponseEntity<java.util.Map<String, Object>> duplicateTickets(DuplicateTicketException error) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(java.util.Map.of(
                "code", "DUPLICATE_TICKETS", "message", error.getReason(), "duplicates", error.getDuplicates()));
    }

    @GetMapping("/summary")
    public PurchaseSummary summary(@AuthenticationPrincipal Jwt jwt,
                                   @RequestParam(required = false) Long raceId,
                                   @RequestParam(required = false) LocalDate from,
                                   @RequestParam(required = false) LocalDate to,
                                   @RequestParam(defaultValue = "PURCHASE") DateBasis dateBasis,
                                   @RequestParam(required = false) Integer meetCode,
                                   @RequestParam(required = false) BetType betType,
                                   @RequestParam(defaultValue = "ALL") String resultStatus,
                                   @RequestParam(defaultValue = "ALL") String settlementStatus) {
        return queryService.summary(userId(jwt), raceId, from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus);
    }

    @GetMapping("/{purchaseId}")
    public PurchaseDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable String purchaseId) {
        return queryService.detail(userId(jwt), purchaseId);
    }

    @GetMapping
    public PurchasePage history(@AuthenticationPrincipal Jwt jwt,
                                @RequestParam(required = false) Long raceId,
                                @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "20") int size,
                                @RequestParam(required = false) LocalDate from,
                                @RequestParam(required = false) LocalDate to,
                                @RequestParam(defaultValue = "PURCHASE") DateBasis dateBasis,
                                @RequestParam(required = false) Integer meetCode,
                                @RequestParam(required = false) BetType betType,
                                @RequestParam(defaultValue = "ALL") String resultStatus,
                                @RequestParam(defaultValue = "ALL") String settlementStatus,
                                @RequestParam(defaultValue = "RECENT") String sort,
                                @RequestParam(defaultValue = "false") boolean includeCombinations,
                                @RequestParam(required = false) String cursor,
                                @RequestParam(required = false) Long slotId) {
        return queryService.history(userId(jwt), raceId, page, size, from, to, dateBasis, meetCode, betType,
                resultStatus, settlementStatus, sort, includeCombinations, cursor, slotId);
    }

    private static long userId(Jwt jwt) {
        try {
            return Long.parseLong(jwt.getSubject());
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }
}
