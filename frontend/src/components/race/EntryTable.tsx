"use client";

import type { RaceEntry } from "@/types/racing";
import { saddleStyle } from "@/components/past-race/saddle";

const MISSING = "미제공";

/** 최근 성적 한 칸: 1위는 와인, 2·3위는 골드, 숫자가 아니면(출전취소 등) 점선 */
function formClass(v: string) {
  if (v === "1") return "bet-form is-win";
  if (v === "2" || v === "3") return "bet-form is-place";
  if (!/^\d+$/.test(v)) return "bet-form is-other";
  return "bet-form";
}

export default function EntryTable({ entries, selected = [], onToggle, detailed = false, showHorseNames = true }: {
  entries: RaceEntry[];
  selected?: number[];
  onToggle?: (horseNo: number) => void;
  detailed?: boolean;
  showHorseNames?: boolean;
}) {
  // 블라인드(지난 경주)는 마명·기수가 모두 "비공개"라 칸을 빼고, 경주 전에 알 수 있던 정보를 더 보여 준다
  const blind = !showHorseNames;
  return <div className="bet-entry-table-wrap"><table className="bet-entry-table">
    <caption className="bet-visually-hidden">출전마 정보{detailed ? " 상세" : ""}{blind ? ". 마명과 기수는 결과 화면에서 공개돼요" : ""}</caption>
    <thead><tr>
      <th scope="col">번호</th>
      {blind ? <th scope="col">인기</th> : <><th scope="col">마명</th><th scope="col">기수</th></>}
      <th scope="col">단승</th>
      {blind && <th scope="col">연승</th>}
      {detailed && <>
        {blind && <><th scope="col">성별·나이</th><th scope="col">레이팅</th><th scope="col">마체중</th></>}
        <th scope="col">최근 5전</th><th scope="col">스타일</th><th scope="col">전적</th><th scope="col">부담중량</th>
      </>}
    </tr></thead>
    <tbody>{entries.map((entry) => {
      const isSel = selected.includes(entry.horseNo);
      return <tr key={entry.horseNo} className={`${isSel ? "is-selected" : ""} ${entry.scratched ? "is-scratched" : ""}`} aria-selected={onToggle ? isSel : undefined}>
        <td>{onToggle ? <button type="button" className="bet-entry-number-button" disabled={entry.scratched} aria-pressed={isSel} aria-label={`${entry.horseNo}번${showHorseNames && entry.horseName ? ` ${entry.horseName}` : ""} ${isSel ? "선택 해제" : "선택"}`} data-tooltip={showHorseNames && entry.horseName ? entry.horseName : undefined} onClick={() => onToggle(entry.horseNo)}><span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span></button> : <span className="bet-saddle" style={saddleStyle(entry.horseNo)} aria-hidden="true">{entry.horseNo}</span>}<span className="bet-visually-hidden">{entry.horseNo}번</span>{entry.scratched && <span className="bet-scratched-label">{entry.scratchLabel ?? "출전취소"}</span>}</td>
        {blind
          ? <td>{entry.favRank ? <span className={entry.favRank === 1 ? "bet-fav is-top" : "bet-fav"}>{entry.favRank}위</span> : "-"}</td>
          : <><td>{entry.horseName}</td><td>{entry.jockeyName}</td></>}
        <td className="bet-num">{entry.scratched || !entry.odds ? "-" : `${entry.odds.toFixed(1)}배`}</td>
        {blind && <td className="bet-num">{entry.scratched || entry.placeOdds == null ? "-" : `${entry.placeOdds.toFixed(1)}배`}</td>}
        {detailed && <>
          {blind && <>
            <td>{entry.sex ? `${entry.sex} ${entry.age ?? ""}${entry.age != null ? "세" : ""}` : "-"}</td>
            <td className="bet-num">{entry.rating ?? "-"}</td>
            <td className="bet-num">{entry.bodyWeight ?? "-"}{entry.bodyWeightDelta != null && <span className={entry.bodyWeightDelta <= -10 ? "bet-delta is-drop" : "bet-delta"}> ({entry.bodyWeightDelta > 0 ? "+" : ""}{entry.bodyWeightDelta})</span>}</td>
          </>}
          <td>{entry.recent
            ? entry.recent.length
              ? <span className="bet-form-list" aria-label={`최근 5전 ${entry.recent.join(", ")}`}>{entry.recent.map((v, i) => <span key={i} className={formClass(v)} aria-hidden="true">{/^\d+$/.test(v) ? v : v.slice(0, 2)}</span>)}</span>
              : "첫 출전"
            : MISSING}</td>
          <td>{entry.style ? <span className="bet-style">{entry.style}</span> : MISSING}</td>
          <td className="bet-num">{entry.starts != null ? `${entry.starts}전 ${entry.wins ?? 0}승` : MISSING}</td>
          <td className="bet-num">{entry.carriedKg != null ? `${entry.carriedKg}kg` : MISSING}</td>
        </>}
      </tr>;
    })}</tbody>
  </table></div>;
}
