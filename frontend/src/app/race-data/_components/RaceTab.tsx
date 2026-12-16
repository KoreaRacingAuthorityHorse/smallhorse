"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MEETS, MEET_IDS, wonMan, type MeetId } from "../_lib/data";
import {
  NON_STARTER, ORIGIN, POOLS, POOL_ORDER, WEATHER_ICON, WEEK,
  fmtD, isOrderedPool, marginText, nearDate, racesApi, stepDate, useApi,
  type Entry, type OddsRow, type Pool, type RaceDates, type RaceDetail, type RaceSummary,
} from "../_lib/raceApi";
import { consumeRaceFocus, isFocused, peekRaceFocus, type FocusTarget } from "../_lib/raceFocus";
import { TRACK_PATH, progressDash, segPoints, startOffset, trackPoint } from "../_lib/track";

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

function SegSection({ detail, cur, setSel, map }: { detail: RaceDetail; cur: string; setSel: (k: string) => void; map?: ReactNode }) {
  const pts = segPoints(detail.conditions.distance, detail.checkpoints);
  const i = pts.findIndex((x) => x.k === cur), prev = i > 0 ? pts[i - 1].k : null;
  const ordAt = (e: Entry, k: string) => (k === "FIN" ? e.finishPos : (e.passOrder[k] ?? null));
  // 순위를 알 수 없는 말(출전취소·주행중지 등)은 그 지점에서 뺀다
  const rows = detail.entries
    .flatMap((e) => { const o = ordAt(e, cur); return o == null ? [] : [{ e, o }]; })
    .sort((a, b) => a.o - b.o || a.e.chulNo - b.e.chulNo);
  return (
    <>
      {map}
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

/** 다른 탭에서 넘어왔을 때 강조된 행에 붙는 표시 */
const FOCUS_TAG: Record<FocusTarget["by"], string> = { horse: "조회한 말", jk: "기승마", tr: "출주마" };

function RaceView({ detail, meet, focusTarget }: { detail: RaceDetail; meet: MeetId; focusTarget?: FocusTarget }) {
  const [sel, setSel] = useState("");
  const focusRow = useRef<HTMLTableRowElement>(null);
  // 다른 탭에서 넘어온 대상(말·기수·조교사)의 첫 행이 보이도록 스크롤한다
  useEffect(() => { focusRow.current?.scrollIntoView({ block: "center" }); }, []);
  const c = detail.conditions, entries = detail.entries;
  const starters = entries.filter((e) => !NON_STARTER.has(e.status));
  const hasResult = entries.some((e) => e.finishPos != null);
  const byOrd = [...entries].sort((a, b) => (a.finishPos ?? 999) - (b.finishPos ?? 999) || a.chulNo - b.chulNo);
  const rows = hasResult ? byOrd : entries;
  const firstMe = rows.find((e) => isFocused(e, focusTarget))?.chulNo;
  const hasSeg = detail.checkpoints.length > 0;
  const segPts = segPoints(c.distance, detail.checkpoints);
  const curSeg = segPts.some((x) => x.k === sel) ? sel : (segPts[0]?.k ?? "");
  // 모든 말이 같은 값이거나 값이 없는 칸은 비교할 정보가 없으니 숨긴다
  const showTime = hasResult && entries.some((e) => e.finishTime);
  const showMargin = hasResult && entries.some((e) => e.margin);
  const showWin = entries.some((e) => e.winOdds != null);
  const showPlace = entries.some((e) => e.placeOdds != null);
  const showSex = entries.some((e) => e.sex);
  const showKg = new Set(entries.map((e) => e.carriedKg)).size > 1;
  const showRating = entries.some((e) => e.rating);
  const showBody = entries.some((e) => e.bodyWeightKg != null);
  const oddsCard = hasResult && detail.oddsPools.length > 0 ? (
    <section className="rd-card2" aria-label="배당률">
      <h3>배당률</h3>
      <OddsSection key={detail.raceId} detail={detail} />
    </section>
  ) : null;
  const segCard = hasResult && hasSeg ? (
    <section className="rd-card2" aria-label="구간별 순위">
      <h3>구간별 순위</h3>
      <SegSection
        key={detail.raceId}
        detail={detail}
        cur={curSeg}
        setSel={setSel}
        map={(
          <>
            <div className="rd-segmap"><TrackMap detail={detail} meet={meet} sel={curSeg} onSelect={setSel} /></div>
            <p className="rd-hint">지도의 지점이나 아래 버튼을 누르면 그 지점을 지날 때의 순위를 볼 수 있어요.</p>
          </>
        )}
      />
    </section>
  ) : null;
  // 왼쪽은 표, 오른쪽은 구간별 순위(있을 때)와 배당률을 위에서부터 쌓는다
  const hasSide = Boolean(segCard || oddsCard);

  return (
    <div className="rd-layout">
      <div>
        <section className="rd-summary">
          <div className="rd-head">
            <h2 id="rdRaceTitle">{MEETS[meet]} {detail.raceNo}경주 · {c.raceName ?? "경주"}</h2>
          </div>
          <dl className="rd-info">
            {[
              ["출발", c.startTime ?? "-"],
              ["거리", `${c.distance.toLocaleString()}m`],
              ["등급", c.grade ?? "등급 미정"],
              ["출전", `${starters.length}두`],
            ].map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <ul className="rd-meta">
            {[
              ["연령", c.ageCond ?? "-"],
              ["산지", c.originCond ? (ORIGIN[c.originCond] ?? c.originCond) : "-"],
              ["부담", c.weightRule ?? "-"],
              ["1착 상금", c.prize1st != null ? wonMan(c.prize1st) : "-"],
              ["주로", c.trackState ? `${c.trackState}${c.waterPct != null ? ` · 함수율 ${c.waterPct}%` : ""}` : "-"],
              ["날씨", c.weather ? `${WEATHER_ICON[c.weather] ?? ""} ${c.weather}`.trim() : "-"],
            ].map(([k, v]) => (
              <li key={k}><span>{k}</span>{v}</li>
            ))}
          </ul>
        </section>

        {starters.length === 0 && <p className="rd-state">이 경주는 열리지 않았어요 (취소·불성립).</p>}

        <div className={hasSide ? "rd-rgrid" : undefined}>
          <div className="rd-rcol">
          <div className="rd-tbl">
              <table>
                <thead>
                  <tr>
                    {hasResult && <th className="rk">착순</th>}
                    <th className="g">마번</th>
                    <th className="w">마명 · 기수 · 조교사</th>
                    {showTime && <th className="n">기록</th>}
                    {showMargin && <th className="n opt">도착차</th>}
                    {showWin && <th className="n">단승</th>}
                    {showPlace && <th className="n opt">연승</th>}
                    {showSex && <th className="opt">성별·나이</th>}
                    {showKg && <th className="n opt">부담중량</th>}
                    {showRating && <th className="n opt">레이팅</th>}
                    {showBody && <th className="n">마체중</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const out = e.status !== "FINISHED" && e.status !== "ENTERED";
                    const top = hasResult && e.finishPos != null && e.finishPos <= 3 ? `t${e.finishPos}` : "";
                    const d = e.bodyWeightDelta;
                    const me = isFocused(e, focusTarget);
                    return (
                      <tr key={e.chulNo} ref={e.chulNo === firstMe ? focusRow : undefined} aria-current={me ? "true" : undefined}
                        className={[top, out ? "out" : "", me ? "me" : ""].filter(Boolean).join(" ") || undefined}>
                        {hasResult && <td className="rk num">{e.finishPos ?? "-"}</td>}
                        <td className="g"><span className="gate num" title="출주번호">{e.chulNo}</span></td>
                        <td className="w">
                          <b>{e.horseName}{e.finishPos === 1 && <span className="tagr">우승</span>}{me && <span className="tagm">{FOCUS_TAG[focusTarget!.by]}</span>}{out && <span className="tagx">{e.statusName}</span>}</b>
                          <small>
                            <span>{e.jockey ?? "-"}</span><i aria-hidden="true" /><span>{e.trainer ?? "-"}</span>
                            {e.equipment && <><i aria-hidden="true" /><span className="dim">{e.equipment}</span></>}
                          </small>
                        </td>
                        {showTime && <td className="n num">{e.finishTime ?? "-"}</td>}
                        {showMargin && <td className="n opt">{e.finishPos === 1 ? "-" : marginText(e.margin)}</td>}
                        {showWin && <td className="n num">{e.winOdds ?? "-"}</td>}
                        {showPlace && <td className="n num opt">{e.placeOdds ?? "-"}</td>}
                        {showSex && <td className="sa opt">{e.sex ?? "-"}{e.age != null && ` ${e.age}세`}</td>}
                        {showKg && <td className="n num opt">{e.carriedKg != null ? `${e.carriedKg}kg` : "-"}</td>}
                        {showRating && <td className="n num opt">{e.rating || "-"}</td>}
                        {showBody && (
                          <td className="n num">
                            {e.bodyWeightKg ?? "-"}
                            {d != null && d !== 0 && <small className={d > 0 ? "pos" : "neg"}>{d > 0 ? `+${d}` : d}</small>}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          {hasSide && <div className="rd-rcol">{segCard}{oddsCard}</div>}
        </div>

        {hasResult && !hasSeg && <p className="rd-src-note">이 경주는 구간별 순위와 경주로 지도 데이터가 아직 제공되지 않아요.</p>}
        <p className="rd-src-note">
          {hasResult
            ? "출처: 출전표, 경주로정보, 경주별 상세성적표, 확정배당율종합 (한국마사회)"
            : "출처: 출전표, 경주로정보 (한국마사회)"}
        </p>
      </div>
    </div>
  );
}

export default function RaceTab() {
  // 경주마 상세 등에서 특정 경주를 눌러 넘어온 경우 그 경주를 바로 연다
  const [focus] = useState(peekRaceFocus);
  useEffect(() => { consumeRaceFocus(); }, []);
  const [meet, setMeet] = useState<MeetId>(focus?.meet ?? 1);
  const [pref, setPref] = useState<string | null>(focus?.date ?? null); // 사용자가 고른 날짜. 그 경마장에 경주가 없으면 가까운 경주일로 보정한다
  const [no, setNo] = useState<number | null>(focus?.no ?? null);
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
        <RaceView
          key={detail.raceId} detail={detail} meet={meet}
          focusTarget={focus && detail.meetCode === focus.meet && detail.date === focus.date && detail.raceNo === focus.no ? focus.target : undefined}
        />
        </div>
      )}
    </section>
  );
}
