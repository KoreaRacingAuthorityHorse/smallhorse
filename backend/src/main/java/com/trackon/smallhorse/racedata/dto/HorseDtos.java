package com.trackon.smallhorse.racedata.dto;

import java.util.List;

/** 경주마 조회 API 응답 모양. */
public final class HorseDtos {

    private HorseDtos() {
    }

    /** 목록 카드 한 장. age 는 생년월일이 없으면 null. */
    public record HorseSummary(String no, String name, String meet, String sex, Integer age, String grade,
                               String trainer, int starts, int wins, int seconds, int thirds, int starts1y, long prize) {
    }

    /** 출주·1착·2착·3착. */
    public record Stat(int starts, int wins, int seconds, int thirds) {
    }

    /** 몸 상태. 가장 최근 출전 기록 기준이며 출전 기록이 없으면 HorseDetail.condition 이 null. */
    public record Condition(String date, String meet, int raceNo, List<String> equipment,
                            int bleedingCount, String lastBleedingDate, List<Treatment> treatments) {
    }

    public record Treatment(String date, String name) {
    }

    /** 최근 경기 한 줄. finishPos 가 null 이면 완주하지 못한 경기. meetCode 는 경주 결과 화면으로 이동할 때 쓴다. */
    public record HorseRun(String date, String meet, Integer meetCode, int raceNo, Integer distance, Integer finishPos,
                           String jockey, String time, Integer bodyWeightKg) {
    }

    public record HorseDetail(String no, String name, String nameEn, String meet, String sex, Integer age,
                              String birthDate, String grade, String origin, String trainer, String owner,
                              String sire, String dam, String purchase, long prize,
                              Stat total, Stat year, Stat sixMonths,
                              Condition condition, List<HorseRun> recent) {
    }
}
