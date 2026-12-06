package com.trackon.smallhorse.racedata.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.trackon.smallhorse.racedata.dto.RaceDtos.OddsRow;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceDates;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceDetail;
import com.trackon.smallhorse.racedata.dto.RaceDtos.RaceSummary;
import com.trackon.smallhorse.racedata.service.RaceService;

/** 경주데이터 화면용 조회 API. meet 은 경마장 코드(1 서울, 2 제주, 3 부산경남, 4 영천). */
@RestController
@RequestMapping("/api/races")
public class RaceController {

    private final RaceService service;

    public RaceController(RaceService service) {
        this.service = service;
    }

    /** 경주가 열린 날짜 전체. 달력과 이전/다음 경주일 이동에 쓴다. */
    @GetMapping("/dates")
    public RaceDates dates(@RequestParam int meet) {
        return service.dates(meet);
    }

    /** 하루 경주 목록. date 는 yyyy-MM-dd. */
    @GetMapping
    public List<RaceSummary> races(@RequestParam int meet,
                                   @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.races(meet, date);
    }

    /** 경주 조건, 출전표·결과, 구간별 순위. */
    @GetMapping("/{raceId}")
    public RaceDetail detail(@PathVariable long raceId) {
        return service.detail(raceId);
    }

    /** 승식별 확정 배당(배당이 낮은 조합부터). pool: WIN PLACE QUINELLA EXACTA QUINELLA_PLACE TRIO TRIFECTA */
    @GetMapping("/{raceId}/odds")
    public List<OddsRow> odds(@PathVariable long raceId, @RequestParam String pool,
                              @RequestParam(defaultValue = "10") int limit) {
        return service.odds(raceId, pool, limit);
    }
}
