package com.trackon.smallhorse.racedata.dto;

import java.util.List;

/** 기수·조교사 조회 API 응답 모양. */
public final class PeopleDtos {

    private PeopleDtos() {
    }

    /** 기수·조교사 한 명의 통산·최근 1년 성적. age 는 생년월일이 없으면 null, hasRecent 는 최근 경기 기록이 있는지. */
    public record Person(String no, String name, String meet, Integer age,
                         int starts, int wins, int seconds, int thirds, int starts1y, int wins1y,
                         boolean hasRecent) {
    }

    /** 최근 경기 한 줄. date 는 ISO(yyyy-MM-dd), finishPos 가 null 이면 완주하지 못한 경기. */
    public record RecentRun(String date, String meet, Integer meetCode, int raceNo, String horseName, Integer finishPos) {
    }

    /** 통산·최근 1년 등 한 구간의 성적. */
    public record Stat(int starts, int wins, int seconds, int thirds) {
    }

    /** 월별 출주·1착·경마일 수(출주한 날짜 수). month 는 yyyy-MM. */
    public record Month(String month, int starts, int wins, int days) {
    }

    /** 조건별(거리·인기) 성적. top3 는 3착 이내 횟수. avgRate 는 같은 조건에서 전체 출주의 평균 승률(%), 집계할 수 없으면 null. */
    public record Bucket(String label, int starts, int wins, int top3, Double avgRate) {
    }

    /** 단승 100원씩 걸었을 때 회수율(%). 배당이 있는 출주(bets)가 없으면 rate 는 null. */
    public record Roi(int bets, Double rate) {
    }

    /** 가장 자주 함께한 말. */
    public record TopHorse(String no, String name, int starts, int wins, int top3) {
    }

    /** 기수·조교사 상세. carryKgMin 은 기수만 값이 있다. */
    public record PersonDetail(String no, String name, String meet, Integer age, String part, String debutDate,
                               Integer careerYears, Double carryKgMin, Stat total, Stat year,
                               List<Month> monthly, List<Bucket> byDistance, List<Bucket> byPopularity,
                               Roi roi, List<TopHorse> topHorses) {
    }
}
