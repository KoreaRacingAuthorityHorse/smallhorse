"use client";

import type { RaceEntry } from "@/types/racing";
import { saddleStyle } from "@/components/past-race/saddle";

const RUNNING_STYLE_LABELS = {
  FRONT_RUNNER: "선행",
  STALKER: "선입",
  MID_PACK: "중단",
  CLOSER: "추입",
} as const;

function careerText(stats: { startsTotal: number | null; winsTotal: number | null; startsLastYear: number | null; winsLastYear: number | null } | null | undefined) {
  if (!stats || stats.startsTotal == null) return "미제공";
  return `${stats.startsTotal}전 ${stats.winsTotal ?? "-"}승`;
}

export default function EntryTable({ entries, selected = [], onToggle, detailed = false, showHorseNames = true, raceType }: {
  entries: RaceEntry[];
  selected?: number[];
  onToggle?: (horseNo: number) => void;
  detailed?: boolean;
  showHorseNames?: boolean;
  raceType: "upcoming" | "pastBlind";
}) {
  const showOdds = raceType === "pastBlind";
  return <div className="bet-entry-table-wrap"><table className="bet-entry-table">
    <caption className="bet-visually-hidden">출전마 정보{detailed ? " 상세" : ""}</caption>
    <thead><tr><th scope="col">번호</th><th scope="col">마명</th><th scope="col">기수</th>{showOdds && <th scope="col">단승 배당</th>}{detailed && <><th scope="col">최근 5전</th><th scope="col">스타일</th><th scope="col">전적</th><th scope="col">부담중량</th></>}</tr></thead>
    <tbody>{entries.map((entry) => {
      return <tr key={entry.horseNo} className={`${selected.includes(entry.horseNo) ? "is-selected" : ""} ${entry.scratched ? "is-scratched" : ""}`} aria-selected={onToggle ? selected.includes(entry.horseNo) : undefined}>
        <td>{onToggle ? <button type="button" className="bet-entry-number-button" disabled={entry.selectable === false || entry.scratched} aria-pressed={selected.includes(entry.horseNo)} aria-label={`${entry.horseNo}번${showHorseNames && entry.horseName ? ` ${entry.horseName}` : ""} ${selected.includes(entry.horseNo) ? "선택 해제" : "선택"}`} data-tooltip={showHorseNames && entry.horseName ? entry.horseName : undefined} onClick={() => onToggle(entry.horseNo)}><span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span></button> : <span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span>}<span className="bet-visually-hidden">{entry.horseNo}번</span>{entry.scratched && <span className="bet-scratched-label">{entry.entryStatusName ?? "출전취소"}</span>}</td>
        <td>{showHorseNames ? entry.horseName : "비공개"}</td><td>{entry.jockeyName}</td>{showOdds && <td>{entry.odds == null ? "미제공" : `${entry.odds.toFixed(1)}배`}</td>}{detailed && <><td>{entry.recentRaces?.length ? <span title={entry.recentRaces.map((race) => `${race.raceDate} ${race.venue} ${race.raceNo}R`).join(" · ")}>{entry.recentRaces.map((race) => race.finishPosition == null ? "-" : race.finishPosition).join(" · ")}</span> : "기록 없음"}</td><td title={entry.runningStyle ? `최근 ${entry.runningStyleSampleCount}전 · 초반 중앙 위치 ${((entry.runningStyleMedianEarlyPosition ?? 0) * 100).toFixed(0)}%` : `산출 표본 ${entry.runningStyleSampleCount ?? 0}전`}>{entry.runningStyle ? RUNNING_STYLE_LABELS[entry.runningStyle] : "기록 부족"}</td><td title={`말 통산 ${careerText(entry.career?.horse)} · 말 최근 1년 ${entry.career?.horse?.startsLastYear ?? "미제공"}전 ${entry.career?.horse?.winsLastYear ?? "-"}승\n기수 통산 ${careerText(entry.career?.jockey)} · 기수 최근 1년 ${entry.career?.jockey?.startsLastYear ?? "미제공"}전 ${entry.career?.jockey?.winsLastYear ?? "-"}승\n조교사 통산 ${careerText(entry.career?.trainer)} · 조교사 최근 1년 ${entry.career?.trainer?.startsLastYear ?? "미제공"}전 ${entry.career?.trainer?.winsLastYear ?? "-"}승`}>말 {careerText(entry.career?.horse)} · 기수 {careerText(entry.career?.jockey)} · 조교사 {careerText(entry.career?.trainer)}</td><td>{entry.carriedKg == null ? "미제공" : `${entry.carriedKg}kg`}</td></>}
      </tr>;
    })}</tbody>
  </table></div>;
}
