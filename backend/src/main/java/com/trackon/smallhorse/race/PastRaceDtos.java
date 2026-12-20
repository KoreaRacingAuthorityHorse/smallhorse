package com.trackon.smallhorse.race;

import java.util.List;
import java.util.Map;

/**
 * 지난 경주 모의베팅 API 응답·요청 모양.
 * 필드 이름은 프론트 타입(frontend/src/lib/past-race/types.ts)과 같다.
 * blind: 베팅 전에 보여줘도 되는 정보 / reveal: 베팅 후 공개하는 정보.
 */
public final class PastRaceDtos {

    private PastRaceDtos() {
    }

    public record BlindEntry(
            int no,
            boolean scratched,
            /** 출전취소·경주제외·출발제외 중 하나. 고를 수 있는 말이면 null */
            String withdrawnReason,
            String sex,
            Integer age,
            String origin,
            Integer rating,
            Double carriedKg,
            Double jockeyAllowanceKg,
            Integer bodyWeight,
            Integer bodyWeightDelta,
            /** 이 경주 이전 최근 5경주 순위(최근이 앞). 숫자가 아니면 출전취소 등 상태 */
            List<String> recent,
            String style,
            Integer starts,
            Integer wins,
            Double jockeyWinPct,
            Double winOdds,
            Double placeOdds,
            Integer favRank) {
    }

    public record BlindRace(
            String id,
            String meet,
            int distance,
            String grade,
            String weightRule,
            String ageCond,
            String weather,
            String track,
            Double waterPct,
            int starters,
            boolean bigRace,
            List<BlindEntry> entries) {
    }

    public record Checkpoint(Integer m, Double t, Integer rank, String label) {
    }

    public record RevealEntry(
            int no,
            String horse,
            String jockey,
            String trainer,
            String status,
            Integer pos,
            Double time,
            String margin,
            Double behind,
            Integer s1fRank,
            Double last3f,
            Double last1f,
            List<Checkpoint> checkpoints) {
    }

    public record Payout(String combo, double odds) {
    }

    public record RaceReveal(
            String date,
            int raceNo,
            String raceName,
            List<RevealEntry> entries,
            /** 승식 이름(단승, 연승 ...) → 적중 조합과 확정 배당 */
            Map<String, List<Payout>> payouts) {
    }

    public record Bet(String pool, List<Integer> picks, long stake) {
    }

    public record SettleRequest(List<Bet> bets) {
    }

    /** kind: hit | miss | refund. odds는 hit일 때만 값이 있다. */
    public record BetOutcome(String kind, long payout, Double odds) {
    }

    public record SettledBet(Bet bet, BetOutcome outcome) {
    }

    public record Settlement(RaceReveal reveal, List<SettledBet> bets, long totalStake, long totalPayout) {
    }

    public record FavoriteStat(double win, double top3) {
    }

    public record PoolOddsStat(double avg, double median) {
    }

    public record LearningStats(
            int nRaces,
            Map<String, FavoriteStat> favorite,
            double s1fLeaderWinPct,
            Map<String, PoolOddsStat> poolOdds) {
    }

    public record RaceCount(int count) {
    }
}
