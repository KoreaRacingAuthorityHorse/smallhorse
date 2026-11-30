package com.trackon.smallhorse.race.controller;

import com.trackon.smallhorse.race.domain.RaceDetailResponse;
import com.trackon.smallhorse.race.domain.RaceDataResponse;
import com.trackon.smallhorse.race.service.RaceService;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/races")
public class RaceController {
    private final RaceService races;

    public RaceController(RaceService races) {
        this.races = races;
    }

    @GetMapping("/{raceKey}")
    public RaceDetailResponse getRace(@PathVariable String raceKey) {
        return races.getRaceDetail(raceKey);
    }

    @GetMapping
    public RaceDetailResponse.RaceListResponse getRaces(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Short meet,
            @RequestParam(required = false) List<String> status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be non-negative and size must be between 1 and 100");
        }
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "fromDate must not be after toDate");
        }
        return races.getRaceList(fromDate, toDate, meet, status, page, size);
    }

    @GetMapping("/{raceKey}/data")
    public RaceDataResponse getRaceData(@PathVariable String raceKey) {
        return races.getRaceData(raceKey);
    }
}

@RestControllerAdvice
class RaceQueryExceptionHandler {
    @ExceptionHandler(IllegalArgumentException.class)
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.BAD_REQUEST)
    java.util.Map<String, String> invalidQuery(IllegalArgumentException exception) {
        return java.util.Map.of("error", "invalid_query", "message", exception.getMessage());
    }
}
