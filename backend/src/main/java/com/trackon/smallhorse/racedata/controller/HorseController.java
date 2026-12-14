package com.trackon.smallhorse.racedata.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.trackon.smallhorse.racedata.dto.HorseDtos.HorseDetail;
import com.trackon.smallhorse.racedata.dto.HorseDtos.HorseSummary;
import com.trackon.smallhorse.racedata.service.HorseService;

/** 경주데이터 화면의 경주마 탭용 조회 API. */
@RestController
@RequestMapping("/api/horses")
public class HorseController {

    private final HorseService service;

    public HorseController(HorseService service) {
        this.service = service;
    }

    @GetMapping
    public List<HorseSummary> horses() {
        return service.horses();
    }

    @GetMapping("/{hrNo}")
    public HorseDetail horse(@PathVariable String hrNo) {
        return service.horse(hrNo);
    }
}
