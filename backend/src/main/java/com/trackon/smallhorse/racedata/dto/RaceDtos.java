package com.trackon.smallhorse.racedata.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** 경주 조회 API 응답 모양. racing 스키마(마사회 공공데이터)를 화면에 맞게 가공한 값이다. */
public final class RaceDtos {

    private RaceDtos() {
    }

    /** 경마장별 경주일 목록. 날짜는 ISO(yyyy-MM-dd), 오름차순. */
    public record RaceDates(String min, String max, List<String> dates) {
    }

    /** 하루 경주 목록의 한 줄. 경주 번호 탭에 쓴다. */
    public record RaceSummary(long raceId, int raceNo, String startTime, String status, String raceName,
                              int distance, String grade, int entryCount) {
    }

    public record RaceDetail(long raceId, int meetCode, String meetName, String date, int raceNo,
                             String status, Conditions conditions, List<Entry> entries,
                             List<String> checkpoints, List<String> oddsPools) {
    }

    /** 경주 조건·주로 상태. 값이 없으면 null. */
    public record Conditions(String raceName, int distance, String grade, String startTime,
                             String ageCond, String weightRule, String originCond, Long prize1st,
                             String trackState, BigDecimal waterPct, String weather) {
    }

    /**
     * 출전마 한 마리. 결과 필드(finishPos 등)는 경주가 끝난 뒤에만 채워진다.
     * passOrder 는 구간(checkpoint) 통과 순위이며, 순위를 알 수 없으면 null.
     */
    public record Entry(int chulNo, String horseNo, String horseName, String jockey, String trainer,
                        String owner, String sex, Integer age, String birthCountry, Integer rating,
                        BigDecimal carriedKg, Integer bodyWeightKg, Integer bodyWeightDelta,
                        String equipment, String status, String statusName, Integer finishPos,
                        String finishTime, String margin, BigDecimal winOdds, BigDecimal placeOdds,
                        Map<String, Integer> passOrder, String jockeyNo, String trainerNo) {
    }

    /** combination 은 마번을 '-'로 이은 값. 예) 단승 "4", 삼쌍승 "4-5-11". */
    public record OddsRow(String combination, BigDecimal odds) {
    }
}
