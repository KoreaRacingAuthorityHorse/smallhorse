"use client";

import { useState } from "react";

export type RunRow = {
  /** yyyy-MM-dd */
  date: string;
  title: string;
  sub?: string;
  /** 오른쪽 끝(착순 왼쪽)에 붙는 짧은 값. 예: 체중 */
  side?: string;
  /** 도착순위. null 이면 완주하지 못한 경기 */
  pos: number | null;
  /** 주면 이 줄을 눌러 해당 경주로 이동할 수 있다 */
  onOpen?: () => void;
};

const cls = (pos: number | null) => (pos == null ? "x" : pos <= 3 ? `r${pos}` : "");
const dot = (d: string) => d.slice(2).replaceAll("-", ".");

/**
 * 최근 경기 목록. 위에는 착순을 칩 한 줄로 요약하고, 아래는 날짜별로 묶은 한 줄 행으로 보여 준다.
 * 처음에는 initial 개만 보이고 나머지는 펼쳐서 본다.
 */
export default function RecentRuns({ rows, initial = 5 }: { rows: RunRow[]; initial?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, initial);

  const groups: { date: string; rows: RunRow[] }[] = [];
  for (const r of shown) {
    const g = groups[groups.length - 1];
    if (g && g.date === r.date) g.rows.push(r);
    else groups.push({ date: r.date, rows: [r] });
  }

  return (
    <>
      <div className="rd-form" aria-label="최근 착순 (최근 경기부터)">
        {rows.map((r, i) => (
          <span key={i} className={`c ${cls(r.pos)}`} title={`${dot(r.date)} ${r.title}`}>{r.pos ?? "중"}</span>
        ))}
      </div>
      <div className="rd-rr">
        {groups.map((g) => (
          <section key={g.date}>
            <h4 className="num">{dot(g.date)}</h4>
            <ul>
              {g.rows.map((r, i) => {
                const body = (
                  <>
                    <span className="t" title={[r.title, r.sub].filter(Boolean).join(" · ")}><b>{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
                    {r.side && <span className="s num">{r.side}</span>}
                    <span className={`o ${cls(r.pos)}`}>{r.pos != null ? `${r.pos}착` : "중지"}</span>
                  </>
                );
                return r.onOpen ? (
                  <li key={i} className="go">
                    <button type="button" className="row" aria-label={`${dot(r.date)} ${r.title} 경주 결과 보기`} onClick={r.onOpen}>
                      {body}<i className="chev" aria-hidden="true">›</i>
                    </button>
                  </li>
                ) : <li key={i}>{body}</li>;
              })}
            </ul>
          </section>
        ))}
      </div>
      {rows.length > initial && (
        <button type="button" className="rd-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "접기" : `나머지 ${rows.length - initial}경기 더보기`}
        </button>
      )}
    </>
  );
}
