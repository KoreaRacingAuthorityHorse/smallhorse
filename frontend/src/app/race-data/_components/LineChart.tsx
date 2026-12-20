"use client";

import { useState } from "react";

export type ChartPoint = {
  /** 값. null 이면 점을 찍지 않고 선을 끊는다 */
  v: number | null;
  /** 툴팁에 보여 줄 줄들. 첫 줄은 굵게 */
  tip: string[];
};

const CW = 400, CH = 150, PX = 20, PY = 22, PL = 46;

/**
 * 점이 찍힌 꺾은선 그래프. 마우스를 올리거나(터치·키보드 ←/→ 포함) 가까운 점을 고르면 툴팁이 뜬다.
 * min·max 를 주지 않으면 데이터의 최소·최대에 맞춘다.
 */
export default function LineChart({ points, label, min, max, from, to, yTicks, yFmt, marks }: {
  points: ChartPoint[]; label: string; min?: number; max?: number; from?: string; to?: string;
  /** 세로축에 눈금선과 값을 그릴 값들 */
  yTicks?: number[]; yFmt?: (v: number) => string;
  /** 세로 구분선(예: 연도 경계). at 은 새 구간이 시작되는 점의 번호 */
  marks?: { at: number; label: string }[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const vs = points.map((p) => p.v).filter((v): v is number => v != null);
  if (n < 2 || !vs.length) return null;

  const lo = min ?? Math.min(...vs), hi = max ?? Math.max(...vs);
  const pl = yTicks?.length ? PL : PX; // 눈금 값을 쓸 왼쪽 여백
  const px = (i: number) => pl + (i * (CW - pl - PX)) / (n - 1);
  const py = (v: number) => (hi === lo ? CH / 2 : PY + (1 - (v - lo) / (hi - lo)) * (CH - PY * 2));
  const near = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * CW;
    return Math.min(n - 1, Math.max(0, Math.round(((x - pl) / (CW - pl - PX)) * (n - 1))));
  };

  // 값이 있는 구간끼리만 선으로 잇는다
  const runs: string[] = [];
  let cur: string[] = [];
  points.forEach((p, i) => {
    if (p.v == null) { if (cur.length > 1) runs.push(cur.join(" ")); cur = []; }
    else cur.push(`${px(i)},${py(p.v)}`);
  });
  if (cur.length > 1) runs.push(cur.join(" "));

  const a = active != null ? points[active] : null;
  const ax = active != null ? (px(active) / CW) * 100 : 0;
  const ay = active != null ? ((a?.v != null ? py(a.v) : CH - PY) / CH) * 100 : 0;

  return (
    <>
      <div
        className="rd-wc"
        tabIndex={0}
        role="img"
        aria-label={label}
        onPointerMove={(e) => setActive(near(e.clientX, e.currentTarget))}
        onPointerDown={(e) => setActive(near(e.clientX, e.currentTarget))}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const d = e.key === "ArrowRight" ? 1 : -1;
          setActive((i) => Math.min(n - 1, Math.max(0, (i ?? (d > 0 ? -1 : n)) + d)));
        }}
      >
        <svg viewBox={`0 0 ${CW} ${CH}`} aria-hidden="true">
          {marks?.map((m) => <line key={m.at} className="ym" x1={(px(m.at - 1) + px(m.at)) / 2} x2={(px(m.at - 1) + px(m.at)) / 2} y1={PY / 2} y2={CH} />)}
          {yTicks?.map((t) => <line key={t} className="gr" x1={pl} x2={CW - PX} y1={py(t)} y2={py(t)} />)}
          {active != null && <line className="gl" x1={px(active)} x2={px(active)} y1={PY / 2} y2={CH - PY / 2} />}
          {runs.map((r) => <polyline key={r} points={r} />)}
          {points.map((p, i) => p.v != null && <circle key={i} className={i === active ? "on" : undefined} cx={px(i)} cy={py(p.v)} r={i === active ? 6 : 4} />)}
        </svg>
        {marks?.map((m) => <span key={m.at} className="mk num" style={{ left: `${(((px(m.at - 1) + px(m.at)) / 2) / CW) * 100}%` }}>{m.label}</span>)}
        {yTicks?.map((t) => <span key={t} className="yt num" style={{ top: `${(py(t) / CH) * 100}%` }}>{yFmt ? yFmt(t) : t}</span>)}
        {a && (
          <div className="tip" style={{ left: `${ax}%`, top: `${ay}%`, transform: `translate(${ax < 22 ? "-12%" : ax > 78 ? "-88%" : "-50%"}, calc(-100% - 12px))` }}>
            <b className="num">{a.tip[0]}</b>
            {a.tip.slice(1).map((t, i) => <span key={i} className="num">{t}</span>)}
          </div>
        )}
      </div>
      {(from || to) && <div className="rd-wc-ax"><span className="num">{from}</span><span className="num">{to}</span></div>}
    </>
  );
}
