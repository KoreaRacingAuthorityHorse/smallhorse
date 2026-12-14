package com.trackon.smallhorse.racedata.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.trackon.smallhorse.racedata.dto.PeopleDtos.Person;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.PersonDetail;
import com.trackon.smallhorse.racedata.dto.PeopleDtos.RecentRun;
import com.trackon.smallhorse.racedata.service.PeopleService;

/** 경주데이터 화면의 기수·조교사 탭용 조회 API. */
@RestController
@RequestMapping("/api")
public class PeopleController {

    private final PeopleService service;

    public PeopleController(PeopleService service) {
        this.service = service;
    }

    @GetMapping("/jockeys")
    public List<Person> jockeys() {
        return service.jockeys();
    }

    @GetMapping("/jockeys/{jkNo}")
    public PersonDetail jockey(@PathVariable String jkNo) {
        return service.jockeyDetail(jkNo);
    }

    @GetMapping("/trainers/{trNo}")
    public PersonDetail trainer(@PathVariable String trNo) {
        return service.trainerDetail(trNo);
    }

    @GetMapping("/jockeys/{jkNo}/recent")
    public List<RecentRun> recentJockey(@PathVariable String jkNo) {
        return service.recentJockey(jkNo);
    }

    @GetMapping("/trainers")
    public List<Person> trainers() {
        return service.trainers();
    }

    @GetMapping("/trainers/{trNo}/recent")
    public List<RecentRun> recentTrainer(@PathVariable String trNo) {
        return service.recentTrainer(trNo);
    }
}
