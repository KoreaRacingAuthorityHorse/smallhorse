package com.trackon.smallhorse.racedata.dto;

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
    public record RecentRun(String date, String meet, int raceNo, String horseName, Integer finishPos) {
    }
}
