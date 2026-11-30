"use client";

import type { ReactNode } from "react";
import type { RaceEntry, RecentRace } from "@/types/racing";
import { saddleStyle } from "@/components/past-race/saddle";

const RUNNING_STYLE_LABELS = {
  FRONT_RUNNER: "초반 질주",
  STALKER: "중간 추격",
  MID_PACK: "막판 추격",
  CLOSER: "후방 대기형",
} as const;

function numberOrDash(value: number | null | undefined, suffix = "") {
  return value == null ? "-" : `${value}${suffix}`;
}

function carriedWeight(entry: RaceEntry) {
  if (entry.carriedKg == null) return "-";
  const base = Number.isInteger(entry.carriedKg) ? String(entry.carriedKg) : entry.carriedKg.toFixed(1);
  return `${base}kg`;
}

function recentRaceLabel(race: RecentRace) {
  if (race.status === "SCRATCHED" || race.status === "EXCLUDED" || race.status === "START_EXCLUDED") return "출전 제외";
  if (race.finishPosition == null) return "기록 없음";
  return `${race.finishPosition}착`;
}

function recentRaces(entry: RaceEntry): ReactNode {
  const races = entry.recentRaces ?? [];
  if (!races.length) return "첫 출전";
  return <span className="bet-recent-results" title={races.map((race) => `${race.raceDate} ${race.venue} ${race.raceNo}R ${recentRaceLabel(race)}`).join(" · ")}>
    {races.map((race, index) => <span key={`${race.raceDate}-${race.raceNo}-${index}`}>{recentRaceLabel(race)}</span>)}
  </span>;
}

export default function EntryTable({ entries, selected = [], onToggle, detailed = false, expandedDetails = false, showHorseNames = true, raceType }: {
  entries: RaceEntry[];
  selected?: number[];
  onToggle?: (horseNo: number) => void;
  detailed?: boolean;
  expandedDetails?: boolean;
  showHorseNames?: boolean;
  raceType: "upcoming" | "pastBlind";
}) {
  const showOdds = raceType === "pastBlind";
  const orderedEntries = detailed ? [...entries].sort((a, b) => a.horseNo - b.horseNo) : entries;
  return <div className={`bet-entry-table-wrap${detailed && expandedDetails ? " bet-entry-table-wrap-expanded" : ""}`}>
    <table className={`bet-entry-table${detailed && expandedDetails ? " bet-entry-table-expanded" : ""}`}>
      <caption className="bet-visually-hidden">출전마 정보{detailed ? " 상세" : ""}</caption>
      <thead><tr>
        <th scope="col">번호</th><th scope="col">마명</th><th scope="col">기수</th>
        {detailed && <>{expandedDetails && <><th scope="col" title="단승 배당이 낮은 순서예요. 1위가 가장 많은 사람이 이길 거라고 고른 말이에요.">인기</th>{raceType !== "upcoming" && <><th scope="col" title="이 말이 1위로 들어오면 받는 배수예요. 경주 후 확정된 값이에요.">단승</th><th scope="col" title="이 말이 3위 안에 들면 받는 배수예요. 단승보다 맞히기 쉬워서 배당이 낮아요.">연승</th></>}<th scope="col">성별·나이</th><th scope="col" title="말의 실력 점수(1~140)예요. 높을수록 강한 말이에요.">레이팅</th><th scope="col" title="말이 등에 지는 무게(기수+안장+납)예요. 잘하는 말일수록 무겁게 해서 실력 차를 줄여요.">부담중량</th><th scope="col" title="경주 직전 잰 말 몸무게예요. 괄호는 지난 경주보다 늘거나 준 양이에요.">마체중</th></>}<th scope="col" title="이 경주 전 마지막 5경주의 순위예요. 왼쪽이 가장 최근이에요.">최근 5전</th><th scope="col" title="최근 경주에서 출발 직후 어디에 있었는지로 붙인 별명이에요.">스타일</th>{expandedDetails && <th scope="col" title="이 경주 시점까지 최근 1년 동안 기수가 1위를 한 비율이에요.">기수 승률</th>}<th scope="col">통산</th></>}
        {showOdds && <th scope="col">단승 배당</th>}
      </tr></thead>
      <tbody>{orderedEntries.map((entry) => {
        const isSelected = selected.includes(entry.horseNo);
        const hasWeightChange = entry.bodyWeightDelta != null && entry.bodyWeightDelta !== 0;
        return <tr key={entry.horseNo} className={`${isSelected ? "is-selected" : ""} ${entry.scratched ? "is-scratched" : ""}`} aria-selected={onToggle ? isSelected : undefined}>
          <td>{onToggle ? <button type="button" className="bet-entry-number-button" disabled={entry.selectable === false || entry.scratched} aria-pressed={isSelected} aria-label={`${entry.horseNo}번${showHorseNames && entry.horseName ? ` ${entry.horseName}` : ""} ${isSelected ? "선택 해제" : "선택"}`} data-tooltip={showHorseNames && entry.horseName ? entry.horseName : undefined} onClick={() => onToggle(entry.horseNo)}><span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span></button> : <span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span>}<span className="bet-visually-hidden">{entry.horseNo}번</span>{entry.scratched && <span className="bet-scratched-label">{entry.entryStatusName ?? "출전취소"}</span>}</td>
          <td>{showHorseNames ? entry.horseName : "비공개"}</td><td>{entry.jockeyName}</td>
          {detailed && expandedDetails && <>
            <td>{entry.popularityRank == null ? "-" : `${entry.popularityRank}위`}</td>
            {raceType !== "upcoming" && <><td>{entry.odds == null ? "-" : `${entry.odds.toFixed(1)}배`}</td><td>{entry.placeOdds == null ? "-" : `${entry.placeOdds.toFixed(1)}배`}</td></>}
            <td>{entry.sex || entry.age != null ? `${({ M: "수", F: "암", G: "거" } as Record<string, string>)[entry.sex ?? ""] ?? entry.sex ?? "-"} ${entry.age == null ? "-" : `${entry.age}세`}${entry.birthCountry ? ` ${({ KOR: "한국", USA: "미국", JPN: "일본", AUS: "호주" } as Record<string, string>)[entry.birthCountry] ?? entry.birthCountry}` : ""}` : "-"}</td>
            <td>{numberOrDash(entry.rating === 0 ? null : entry.rating)}</td>
            <td>{carriedWeight(entry)}</td>
            <td>{entry.bodyWeightKg == null ? "-" : `${entry.bodyWeightKg}kg${hasWeightChange ? ` (${entry.bodyWeightDelta! > 0 ? "+" : ""}${entry.bodyWeightDelta})` : ""}`}</td>
            <td>{recentRaces(entry)}</td>
            <td title={entry.runningStyle ? `산출 표본 ${entry.runningStyleSampleCount ?? 0}전 · 초반 중앙 위치 ${((entry.runningStyleMedianEarlyPosition ?? 0) * 100).toFixed(0)}%` : `산출 표본 ${entry.runningStyleSampleCount ?? 0}전`}>{entry.runningStyle ? RUNNING_STYLE_LABELS[entry.runningStyle] : "기록 없음"}</td>
            <td>{entry.career?.jockey?.startsLastYear && entry.career.jockey.startsLastYear > 0 && entry.career.jockey.winsLastYear != null ? `${(entry.career.jockey.winsLastYear / entry.career.jockey.startsLastYear * 100).toFixed(1)}%` : "-"}</td>
            <td>{entry.career?.horse?.startsTotal != null && entry.career.horse.winsTotal != null ? `${entry.career.horse.startsTotal}전 ${entry.career.horse.winsTotal}승` : "-"}</td>
          </>}
          {detailed && !expandedDetails && <><td>{recentRaces(entry)}</td><td title={entry.runningStyle ? `산출 표본 ${entry.runningStyleSampleCount ?? 0}전 · 초반 중앙 위치 ${((entry.runningStyleMedianEarlyPosition ?? 0) * 100).toFixed(0)}%` : `산출 표본 ${entry.runningStyleSampleCount ?? 0}전`}>{entry.runningStyle ? RUNNING_STYLE_LABELS[entry.runningStyle] : "기록 없음"}</td><td title={`말 통산 ${entry.career?.horse?.startsTotal ?? "-"}전 ${entry.career?.horse?.winsTotal ?? "-"}승 · 기수 ${entry.career?.jockey?.startsTotal ?? "-"}전 ${entry.career?.jockey?.winsTotal ?? "-"}승 · 조교사 ${entry.career?.trainer?.startsTotal ?? "-"}전 ${entry.career?.trainer?.winsTotal ?? "-"}승`}>말 {numberOrDash(entry.career?.horse?.startsTotal, "전")}/{numberOrDash(entry.career?.horse?.winsTotal, "승")} · 기수 {numberOrDash(entry.career?.jockey?.startsTotal, "전")}/{numberOrDash(entry.career?.jockey?.winsTotal, "승")} · 조교사 {numberOrDash(entry.career?.trainer?.startsTotal, "전")}/{numberOrDash(entry.career?.trainer?.winsTotal, "승")}</td></>}
          {showOdds && <td>{entry.odds == null ? "미제공" : `${entry.odds.toFixed(1)}배`}</td>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
