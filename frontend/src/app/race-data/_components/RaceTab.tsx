"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MEETS, MEET_IDS, wonMan, type MeetId } from "../_lib/data";
import {
  NON_STARTER, ORIGIN, POOLS, POOL_ORDER, WEATHER_ICON, WEEK,
  fmtD, isOrderedPool, marginText, nearDate, racesApi, stepDate, useApi,
  type Entry, type OddsRow, type Pool, type RaceDates, type RaceDetail, type RaceSummary,
} from "../_lib/raceApi";
import { TRACK_PATH, progressDash, segPoints, startOffset, trackPoint } from "../_lib/track";

function Chevron() {
  return (
    <svg className="rd-chev" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 8l5 5 5-5" />
    </svg>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function Calendar({ meet, date, days, min, max, onPick, onClose }: {
  meet: MeetId; date: string; days: ReadonlySet<string>; min: string; max: string;
  onPick: (d: string) => void; onClose: () => void;
}) {
  const [y, setY] = useState(+date.slice(0, 4));
  const [mo, setMo] = useState(+date.slice(5, 7));
  const [view, setView] = useState<"day" | "month">("day");
  const minY = +min.slice(0, 4), maxY = +max.slice(0, 4), minMo = +min.slice(5, 7), maxMo = +max.slice(5, 7);

  if (view === "month") {
    return (
      <>
        <div className="rd-cal-h">
          <button type="button" aria-label="이전 해" disabled={y <= minY} onClick={() => setY(y - 1)}>‹</button>
          <button type="button" className="t" onClick={() => setView("day")}>{y}년</button>
          <button type="button" aria-label="다음 해" disabled={y >= maxY} onClick={() => setY(y + 1)}>›</button>
        </div>
        <div className="rd-cal-m">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={y === +date.slice(0, 4) && m === +date.slice(5, 7)}
              disabled={(y === minY && m < minMo) || (y === maxY && m > maxMo)}
              onClick={() => { setMo(m); setView("day"); }}
            >
              {m}월
            </button>
          ))}
        </div>
      </>
    );
  }

  const first = new Date(y, mo - 1, 1).getDay(), count = new Date(y, mo, 0).getDate();
  const atMin = y === minY && mo <= minMo, atMax = y === maxY && mo >= maxMo;
  const moveMonth = (dir: 1 | -1) => {
    const n = mo + dir;
    if (n < 1) { setMo(12); setY(y - 1); } else if (n > 12) { setMo(1); setY(y + 1); } else setMo(n);
  };
  return (
    <>
      <div className="rd-cal-h">
        <button type="button" aria-label="이전 달" disabled={atMin} onClick={() => moveMonth(-1)}>‹</button>
        <button type="button" className="t" onClick={() => setView("month")}>{y}년 {mo}월 ▾</button>
        <button type="button" aria-label="다음 달" disabled={atMax} onClick={() => moveMonth(1)}>›</button>
      </div>
      <div className="rd-cal-w">{WEEK.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="rd-cal-g">
        {Array.from({ length: first }, (_, i) => <i key={`e${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const x = `${y}-${pad2(mo)}-${pad2(i + 1)}`, ok = days.has(x);
          return (
            <button type="button" key={x} className={ok ? "on" : ""} disabled={!ok} aria-pressed={x === date}
              aria-label={`${mo}월 ${i + 1}일${ok ? " 경주일" : ""}`} onClick={() => onPick(x)}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="rd-cal-f">
        <span>{MEETS[meet]} 경주일만 선택할 수 있어요</span>
        <button type="button" onClick={() => { onPick(max); onClose(); }}>최근 경주일</button>
      </div>
    </>
  );
}

function TrackMap({ detail, meet, sel, onSelect }: { detail: RaceDetail; meet: MeetId; sel: string; onSelect: (k: string) => void }) {
  const dist = detail.conditions.distance;
  const pts = segPoints(dist, detail.checkpoints), d0 = startOffset(dist), cur = pts.find((x) => x.k === sel) ?? pts[0];
  return (
    <svg viewBox="0 0 780 300" role="img" aria-label="경주로 지도">
      <rect className="inf" x="130" y="73" width="520" height="154" rx="77" />
      <path className="tk-o" d={TRACK_PATH} fill="none" strokeWidth="54" />
      <path className="tk-i" d={TRACK_PATH} fill="none" strokeWidth="48" />
      <path className="prog" d={TRACK_PATH} strokeWidth="6" strokeDasharray={progressDash(dist, cur.run)} />
      <rect className="goal" x="309" y="226" width="6" height="48" rx="2" />
      <text className="ctr" x="390" y="150">{dist.toLocaleString()}m</text>
      <text className="ctr2" x="390" y="178">{MEETS[meet]} · 시계 방향</text>
      {pts.map((x) => {
        const [px, py] = trackPoint(d0 + x.run), on = x.k === sel;
        return (
          <g key={x.k} role="button" tabIndex={0} aria-pressed={on} aria-label={x.n} onClick={() => onSelect(x.k)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(x.k); } }}>
            <circle className="dot" cx={px} cy={py} r={on ? 15 : 12} />
            {on && <text className="lb" x={px} y={py + (py < 150 ? -26 : 34)}>{x.l}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function SegSection({ detail, cur, setSel }: { detail: RaceDetail; cur: string; setSel: (k: string) => void }) {
  const pts = segPoints(detail.conditions.distance, detail.checkpoints);
  const i = pts.findIndex((x) => x.k === cur), prev = i > 0 ? pts[i - 1].k : null;
  const ordAt = (e: Entry, k: string) => (k === "FIN" ? e.finishPos : (e.passOrder[k] ?? null));
  // 순위를 알 수 없는 말(출전취소·주행중지 등)은 그 지점에서 뺀다
  const rows = detail.entries
    .flatMap((e) => { const o = ordAt(e, cur); return o == null ? [] : [{ e, o }]; })
    .sort((a, b) => a.o - b.o || a.e.chulNo - b.e.chulNo);
  return (
    <>
      <div className="rd-segchips" role="tablist" aria-label="구간">
        {pts.map((x) => (
          <button type="button" key={x.k} className="rd-pill" aria-pressed={x.k === cur} onClick={() => setSel(x.k)}>{x.n}</button>
        ))}
      </div>
      <ol className="rd-segrank">
        {rows.map(({ e, o }) => {
          const before = prev ? ordAt(e, prev) : null, dlt = before == null ? 0 : before - o;
          return (
            <li key={e.chulNo}>
              <span className="r num">{o}</span>
              <span className="g num">{e.chulNo}</span>
              <span className="n">{e.horseName}</span>
              <span className="c num">{dlt ? <span className={dlt > 0 ? "up" : "down"}>{dlt > 0 ? "▲" : "▼"}{Math.abs(dlt)}</span> : null}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function OddsSection({ detail }: { detail: RaceDetail }) {
  const pools = POOL_ORDER.filter((p) => detail.oddsPools.includes(p));
  const [picked, setPicked] = useState<Pool>(pools[0]);
  const pool = pools.includes(picked) ? picked : pools[0];
  const odds = useApi<OddsRow[]>(racesApi.odds(detail.raceId, pool));
  const minOdds = Math.min(...(odds.data?.map((r) => Number(r.odds)).filter((n) => n > 0) ?? [1]));
  const names = useMemo(() => new Map(detail.entries.map((e) => [e.chulNo, e.horseName])), [detail.entries]);
  return (
    <>
      <div className="rd-row">
        {pools.map((p) => (
          <button type="button" key={p} className="rd-pill" aria-pressed={p === pool} onClick={() => setPicked(p)}>{POOLS[p]}</button>
        ))}
      </div>
      {odds.error ? (
        <div className="rd-state" role="alert"><p>배당을 불러오지 못했어요.</p><button type="button" onClick={odds.retry}>다시 시도</button></div>
      ) : odds.loading ? (
        <p className="rd-state" role="status">불러오는 중이에요…</p>
      ) : (
        <div className="rd-combos">
          {odds.data?.map((r) => (
            <div className="rd-combo" key={r.combination} title={r.combination.split("-").map((n) => names.get(+n) ?? `${n}번`).join(isOrderedPool(pool) ? " › " : " · ")}>
              <i className="bar" aria-hidden="true" style={{ width: `${Math.max(4, Math.round((minOdds / Number(r.odds)) * 100))}%` }} />
              <div className="balls">
                {r.combination.split("-").map((n, i) => (
                  <span key={n} className="balls-item">
                    {i > 0 && isOrderedPool(pool) && <span aria-hidden="true">›</span>}
                    <span className="ball num">{n}</span>
                  </span>
                ))}
              </div>
              {!r.combination.includes("-") && <span className="names">{names.get(+r.combination) ?? ""}</span>}
              <b className="num">{r.odds}<small> 배</small></b>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function RaceView({ detail, meet, result, onResult }: {
  detail: RaceDetail; meet: MeetId; result: boolean; onResult: (v: boolean) => void;
}) {
  const [openHorse, setOpenHorse] = useState<number | null>(null);
  const [sel, setSel] = useState("");
  const c = detail.conditions, entries = detail.entries;
  const starters = entries.filter((e) => !NON_STARTER.has(e.status));
  const hasResult = entries.some((e) => e.finishPos != null);
  const showResult = result && hasResult;
  const byOrd = [...entries].sort((a, b) => (a.finishPos ?? 999) - (b.finishPos ?? 999) || a.chulNo - b.chulNo);
  const podium = byOrd.filter((e) => e.finishPos != null && e.finishPos <= 3).slice(0, 3);
  const segPts = segPoints(c.distance, detail.checkpoints);
  const curSeg = segPts.some((x) => x.k === sel) ? sel : segPts[0].k;
  const rows = showResult ? byOrd : entries;
  // 모든 말이 같은 값이거나 값이 없는 칸은 비교할 정보가 없으니 숨긴다
  const showBody = entries.some((e) => e.bodyWeightKg != null);
  const showKg = new Set(entries.map((e) => e.carriedKg)).size > 1;
  const showRating = entries.some((e) => e.rating);

  return (
    <div className="rd-layout">
      <div>
        <div className="rd-head">
          <div>
            <h2 id="rdRaceTitle">{MEETS[meet]} {detail.raceNo}경주 · {c.raceName ?? "경주"}</h2>
            <p>{c.startTime ? `${c.startTime} 출발 · ` : ""}{c.distance}m · {c.grade ?? "등급 미정"} · {starters.length}두 출전</p>
          </div>
          <div className="rd-seg" role="group" aria-label="보기">
            <button type="button" aria-pressed={!showResult} onClick={() => onResult(false)}>출전표</button>
            <button type="button" aria-pressed={showResult} disabled={!hasResult} title={hasResult ? undefined : "아직 결과가 없어요"} onClick={() => onResult(true)}>결과</button>
          </div>
        </div>

        {starters.length === 0 && <p className="rd-state">이 경주는 열리지 않았어요 (취소·불성립).</p>}

        {showResult && (
          <>
            <div className="rd-podium">
              {podium.map((e, i) => (
                <div className={`pd r${i + 1}`} key={e.chulNo}>
                  <div className="medal" aria-label={`${e.finishPos}착`}>{e.finishPos}</div>
                  <div className="tx">
                    <b>{e.horseName}</b>
                    <span className="num">{e.chulNo}번 · {e.finishTime ?? "-"}</span>
                    {e.winOdds != null && <span>단승 {e.winOdds}배</span>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className={showResult ? "rd-rgrid" : undefined}>
        {(
          <div className={`rd-list ${showResult ? "rk3" : "ent"}`}>
            {showResult && (
              <div className="rd-rhead" aria-hidden="true">
                <span>착순</span><span>마번</span><span>마명</span><span />
              </div>
            )}
            {!showResult && (
              <div className="rd-ehead" aria-hidden="true">
                <span className="g">번호</span><span className="w">마명 · 기수 · 조교사</span>
                {showBody && <span className="c bw">마체중</span>}
                {showKg && <span className="c kg">부담중량</span>}
                {showRating && <span className="c rt">레이팅</span>}
              </div>
            )}
            {rows.map((e) => {
              const out = e.status !== "FINISHED" && e.status !== "ENTERED";
              if (!showResult) {
                const d = e.bodyWeightDelta;
                return (
                  <div key={e.chulNo} className={`rd-erow${out ? " out" : ""}`}>
                    <span className="gate num" title="출주번호">{e.chulNo}</span>
                    <span className="who">
                      <b>{e.horseName}{out && <span className="tagx">{e.statusName}</span>}</b>
                      <small>
                        <span>{e.jockey ?? "-"}</span><i aria-hidden="true" /><span>{e.trainer ?? "-"}</span>
                        {e.sex && <><i aria-hidden="true" /><span className="dim">{e.sex}{e.age != null && ` ${e.age}세`}</span></>}
                        {e.equipment && <><i aria-hidden="true" /><span className="dim">{e.equipment}</span></>}
                      </small>
                    </span>
                    {showBody && (
                      <span className="c bw num">
                        {e.bodyWeightKg ?? "-"}
                        {d != null && d !== 0 && <small className={d > 0 ? "pos" : "neg"}>{d > 0 ? `+${d}` : d}</small>}
                      </span>
                    )}
                    {showKg && <span className="c kg num">{e.carriedKg != null ? `${e.carriedKg}kg` : "-"}</span>}
                    {showRating && <span className="c rt num">{e.rating || "-"}</span>}
                  </div>
                );
              }
              return (
                <details
                  key={e.chulNo}
                  className={`rd-horse${e.finishPos != null && e.finishPos <= 3 ? ` t${e.finishPos}` : ""}${out ? " out" : ""}`}
                  open={openHorse === e.chulNo}
                  onToggle={(ev) => {
                    const isOpen = (ev.currentTarget as HTMLDetailsElement).open;
                    if (isOpen) setOpenHorse(e.chulNo);
                    else if (openHorse === e.chulNo) setOpenHorse(null);
                  }}
                >
                  <summary className="rs">
                    <b className="rk num">{e.finishPos ?? "-"}</b>
                    <span className="gate num" title="출주번호">{e.chulNo}</span>
                    <span className="nm">{e.horseName}{e.finishPos === 1 && <span className="tagr">우승</span>}{out && <span className="tagx">{e.statusName}</span>}</span>
                    <Chevron />
                  </summary>
                  <dl className="rd-more">
                    <div><dt>성별 · 나이</dt><dd>{e.sex ?? "-"}{e.age != null && ` ${e.age}세`}</dd></div>
                    <div><dt>부담중량</dt><dd>{e.carriedKg != null ? `${e.carriedKg}kg` : "-"}</dd></div>
                    <div><dt>기수</dt><dd>{e.jockey ?? "-"}</dd></div>
                    <div><dt>기록</dt><dd className="num">{e.finishTime ?? "-"}</dd></div>
                    <div><dt>도착차</dt><dd>{e.finishPos === 1 ? "-" : marginText(e.margin)}</dd></div>
                    <div><dt>단승 · 연승</dt><dd className="num">{e.winOdds != null ? `${e.winOdds}배` : "-"} · {e.placeOdds != null ? `${e.placeOdds}배` : "-"}</dd></div>
                  </dl>
                </details>
              );
            })}
          </div>
        )}

        {showResult && (
          <div className="rd-cards2">
            {detail.checkpoints.length === 0 && (
              <section className="rd-card2" aria-label="구간별 순위와 경주로 지도">
                <h3>구간별 순위 · 경주로 지도</h3>
                <p className="rd-state">이 경주는 구간 기록이 아직 제공되지 않아요.</p>
              </section>
            )}
            {detail.checkpoints.length > 0 && (
              <section className="rd-card2" aria-label="구간별 순위">
                <h3>구간별 순위</h3>
                <SegSection key={detail.raceId} detail={detail} cur={curSeg} setSel={setSel} />
              </section>
            )}
            {detail.oddsPools.length > 0 && (
              <section className="rd-card2" aria-label="배당률">
                <h3>배당률</h3>
                <OddsSection key={detail.raceId} detail={detail} />
              </section>
            )}
            {detail.checkpoints.length > 0 && (
              <section className="rd-card2" aria-label="경주로 지도">
                <h3>경주로 지도</h3>
                <div className="rd-segmap"><TrackMap detail={detail} meet={meet} sel={curSeg} onSelect={setSel} /></div>
                <p className="rd-hint">지점을 누르면 그 지점을 지날 때의 순위를 볼 수 있어요.</p>
              </section>
            )}
          </div>
        )}
        </div>
      </div>

      <aside className="rd-side">
        <div className="rd-box">
          <h3>경주 조건</h3>
          <dl className="rd-facts">
            {[
              ["거리", `${c.distance.toLocaleString()}m`],
              ["등급", c.grade ?? "-"],
              ["출전", `${starters.length}두`],
              ["연령", c.ageCond ?? "-"],
              ["산지", c.originCond ? (ORIGIN[c.originCond] ?? c.originCond) : "-"],
              ["부담", c.weightRule ?? "-"],
              ["1착 상금", c.prize1st != null ? wonMan(c.prize1st) : "-"],
              ["출발", c.startTime ?? "-"],
            ].map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="rd-box">
          <h3>주로 상태</h3>
          <div className="rd-track">
            <span className="big" aria-hidden="true">{c.weather ? (WEATHER_ICON[c.weather] ?? "") : ""}</span>
            <div>
              <b>{c.trackState ?? "주로 정보 없음"}{c.waterPct != null && ` · 함수율 ${c.waterPct}%`}</b>
              <span>{c.weather ?? "날씨 정보 없음"}</span>
            </div>
          </div>
        </div>
        <p className="rd-src-note">
          {showResult
            ? "출처: 출전표, 경주로정보, 경주별 상세성적표, 확정배당율종합 (한국마사회)"
            : hasResult ? "출처: 출전표, 경주로정보 (한국마사회) · 결과는 숨겨져 있어요" : "출처: 출전표, 경주로정보 (한국마사회)"}
        </p>
      </aside>
    </div>
  );
}

export default function RaceTab() {
  const [meet, setMeet] = useState<MeetId>(1);
  const [pref, setPref] = useState<string | null>(null); // 사용자가 고른 날짜. 그 경마장에 경주가 없으면 가까운 경주일로 보정한다
  const [no, setNo] = useState<number | null>(null);
  const [result, setResult] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const calWrapRef = useRef<HTMLDivElement>(null);

  const datesApi = useApi<RaceDates>(racesApi.dates(meet));
  const dates = datesApi.data?.dates;
  const days = useMemo(() => new Set<string>(dates), [dates]);
  const date = dates?.length ? (nearDate(dates, pref ?? "9999-12-31") ?? null) : null;
  const listApi = useApi<RaceSummary[]>(date ? racesApi.list(meet, date) : null, true);
  const races = listApi.data;
  const current = races?.find((r) => r.raceNo === no) ?? races?.[0];
  const detailApi = useApi<RaceDetail>(current ? racesApi.detail(current.raceId) : null, true);
  const detail = detailApi.data;

  useEffect(() => {
    if (!calOpen) return;
    const onDown = (e: MouseEvent) => { if (!calWrapRef.current?.contains(e.target as Node)) setCalOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setCalOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [calOpen]);

  const goDate = (d: string) => { setPref(d); setNo(null); setCalOpen(false); };
  const pv = dates && date ? stepDate(dates, date, -1) : null;
  const nx = dates && date ? stepDate(dates, date, 1) : null;

  const failed = datesApi.error ? datesApi : listApi.error ? listApi : detailApi.error ? detailApi : null;
  const busy = !failed && !detail && (datesApi.loading || listApi.loading || detailApi.loading);

  return (
    <section className="rd-page" aria-labelledby="rdRaceTitle">
      <div className="rd-filter">
      <div className="rd-ftop">
      <div className="rd-mtabs m3" role="tablist" aria-label="경마장">
        {MEET_IDS.map((m) => (
          <button type="button" role="tab" key={m} aria-selected={m === meet}
            onClick={() => { if (m === meet) return; setMeet(m); setPref(date); setNo(null); setCalOpen(false); }}>
            {MEETS[m]}
          </button>
        ))}
      </div>

      {dates && date && (
        <div className="rd-dwrap" ref={calWrapRef}>
          <div className="rd-datebar">
            <button type="button" aria-label="이전 경주일" disabled={!pv} onClick={() => pv && goDate(pv)}>‹</button>
            <button type="button" className="dl" aria-haspopup="dialog" aria-expanded={calOpen} aria-label="달력에서 날짜 선택" onClick={() => setCalOpen(!calOpen)}>
              <b>
                {date.slice(0, 4)}년 {fmtD(date)}
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
                </svg>
              </b>
              <span>{MEETS[meet]}{races ? ` · ${races.length}경주` : ""}</span>
            </button>
            <button type="button" aria-label="다음 경주일" disabled={!nx} onClick={() => nx && goDate(nx)}>›</button>
          </div>
          {calOpen && (
            <div className="rd-cal" role="dialog" aria-label="날짜 선택">
              <Calendar key={`${meet}-${date}`} meet={meet} date={date} days={days} min={dates[0]} max={dates[dates.length - 1]} onPick={goDate} onClose={() => setCalOpen(false)} />
            </div>
          )}
        </div>
      )}
      </div>

      {races && races.length > 0 && (
        <div className="rd-rtabs" role="tablist" aria-label="경주 번호">
          {races.map((r) => (
            <button type="button" role="tab" key={r.raceId} aria-selected={r.raceId === current?.raceId} onClick={() => setNo(r.raceNo)}>
              <b>{r.raceNo}경주</b><span>{r.startTime ?? "-"}</span>
            </button>
          ))}
        </div>
      )}
      </div>

      {failed && (
        <div className="rd-state" role="alert">
          <p>경주 정보를 불러오지 못했어요. 백엔드가 실행 중인지 확인해 주세요.</p>
          <button type="button" onClick={failed.retry}>다시 시도</button>
        </div>
      )}
      {busy && <p className="rd-state" role="status">경주 정보를 불러오는 중이에요…</p>}
      {dates && dates.length === 0 && <p className="rd-state">이 경마장은 아직 경주 데이터가 없어요.</p>}
      {races && races.length === 0 && <p className="rd-state">이 날은 열린 경주가 없어요.</p>}

      {detail && (
        <div className={detailApi.stale || listApi.stale ? "rd-stale" : undefined}>
        <RaceView key={detail.raceId} detail={detail} meet={meet} result={result} onResult={setResult} />
        </div>
      )}
    </section>
  );
}
