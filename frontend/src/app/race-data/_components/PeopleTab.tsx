"use client";

import { useEffect, useRef, useState } from "react";
import { MEETS, MEET_NAMES, tier, type MeetId } from "../_lib/data";
import { consumeReturn, goToDetail, goToRace, peekReturn } from "../_lib/raceFocus";
import { peopleApi, useApi, type Person, type PersonBucket, type PersonDetail, type PersonStat, type PersonType, type RecentRun } from "../_lib/raceApi";
import { useIncremental } from "../_lib/useIncremental";
import { useDetailNav, usePersistedState } from "../_lib/usePersisted";
import LineChart from "./LineChart";
import RecentRuns from "./RecentRuns";

const rateOf = (p: Person) => (p.starts ? (p.wins / p.starts) * 100 : 0);
const ratio = (n: number, d: number) => (d ? (n / d) * 100 : 0);

/** 정렬 기준. 값이 큰 사람이 위로 온다. */
const SORTS = {
  rate: { label: "통산 승률", value: (p: Person) => ratio(p.wins, p.starts) },
  top3: { label: "3착 이내 비율", value: (p: Person) => ratio(p.wins + p.seconds + p.thirds, p.starts) },
  starts: { label: "출주 수", value: (p: Person) => p.starts },
  wins: { label: "1착 수", value: (p: Person) => p.wins },
  rate1y: { label: "최근 1년 승률", value: (p: Person) => ratio(p.wins1y, p.starts1y) },
} as const;
type SortKey = keyof typeof SORTS;
const SORT_KEYS = Object.keys(SORTS) as SortKey[];

/** 출주가 적으면 승률이 쉽게 100%가 되므로 기본으로 표본이 적은 사람을 뺀다. */
const MIN_STARTS = [0, 10, 30, 50, 100, 300];
const DEFAULT_MIN = 30;

const sub = (p: Person) => [p.meet, p.age != null ? `${p.age}세` : null].filter(Boolean).join(" · ");

const dotDate = (d: string) => d.replaceAll("-", ".");
const pctOf = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : "-");
const partText = (p: string | null) => (p ? (/^\d+$/.test(p) ? `${p}조` : p) : null);

/** 조건별 성적 막대. 막대 길이는 승률, 옆에 3착 이내 비율과 표본 수를 적는다. */
function Bars({ rows, scale, peer }: { rows: PersonBucket[]; scale: number; peer: string }) {
  const pos = (r: number) => `${Math.min((r / scale) * 100, 100)}%`;
  return (
    <ul className="rd-bars">
      {rows.map((b) => {
        const rate = b.starts ? (b.wins / b.starts) * 100 : null;
        const diff = rate != null && b.avgRate != null && b.starts >= 10 ? rate - b.avgRate : null;
        return (
          <li key={b.label}>
            <div className="top">
              <span>{b.label}</span>
              <span className="r">
                {diff != null && <em className={`df num ${diff >= 0 ? "up" : "dn"}`}>평균 {diff >= 0 ? "+" : "−"}{Math.abs(diff).toFixed(1)}%p</em>}
                <b className="num">{pctOf(b.wins, b.starts)}</b>
              </span>
            </div>
            <div className="track">
              <i style={{ width: rate != null ? pos(rate) : "0%" }} />
              {b.avgRate != null && <u className="avg" style={{ left: pos(b.avgRate) }} title={`${peer} 평균 ${b.avgRate.toFixed(1)}%`} />}
            </div>
            <div className="sub num">{b.starts.toLocaleString()}회 출주 · {b.wins}승 · 3착 이내 {pctOf(b.top3, b.starts)}{b.avgRate != null && ` · ${peer} 평균 ${b.avgRate.toFixed(1)}%`}{b.starts > 0 && b.starts < 10 && " · 표본이 적어요"}</div>
          </li>
        );
      })}
    </ul>
  );
}

type Bucket = { label: string; starts: number; wins: number; days: number };

/**
 * 월별 출주를 그래프용 구간으로 묶는다. 출주가 적은 사람은 승률이 들쭉날쭉하니
 * 구간당 평균 10회 이상이 되도록 1·3·6·12개월 중 가장 짧은 단위를 고른다. 구간이 2개 미만이면 null.
 */
function trendOf(monthly: PersonDetail["monthly"]): { unit: string; rows: Bucket[] } | null {
  const total = monthly.reduce((s, m) => s + m.starts, 0);
  const n = monthly.length;
  const fmt = (m: string) => m.replace("-", ".");
  let pick: number | null = null;
  for (const p of [1, 3, 6, 12]) {
    const k = Math.ceil(n / p);
    if (k >= 2 && total / k >= 10) { pick = p; break; }
  }
  if (pick == null) pick = [1, 3, 6, 12].find((p) => Math.ceil(n / p) >= 2) ?? null;
  if (pick == null || total === 0) return null;

  const rows: Bucket[] = [];
  for (let end = n; end > 0; end -= pick) { // 가장 최근 구간이 꽉 차도록 뒤에서부터 묶는다
    const part = monthly.slice(Math.max(0, end - pick), end);
    const a = part[0].month, b = part[part.length - 1].month;
    rows.unshift({
      label: part.length === 1 ? fmt(a) : `${fmt(a)}~${a.slice(0, 4) === b.slice(0, 4) ? b.slice(5) : fmt(b)}`,
      starts: part.reduce((s, m) => s + m.starts, 0), wins: part.reduce((s, m) => s + m.wins, 0), days: part.reduce((s, m) => s + m.days, 0),
    });
  }
  return { unit: pick === 1 ? "월별" : `${pick}개월 단위`, rows };
}

function PersonView({ type, no, onBack }: { type: PersonType; no: string; onBack: () => void }) {
  const detail = useApi<PersonDetail>(peopleApi.detail(type, no));
  const recent = useApi<RecentRun[]>(peopleApi.recent(type, no));
  const back = <button type="button" className="rd-back" onClick={onBack}>‹ 목록으로</button>;
  const d = detail.data;

  if (detail.error) return <div>{back}<div className="rd-state" role="alert"><p>정보를 불러오지 못했어요.</p><button type="button" onClick={detail.retry}>다시 시도</button></div></div>;
  if (detail.loading || !d) return <div>{back}<div className="rd-empty" role="status">불러오는 중이에요…</div></div>;

  const noun = type === "jk" ? "기수" : "조교사";
  const rc = recent.data ?? [];
  const tags = [d.meet, d.age != null ? `${d.age}세` : null, partText(d.part) && `소속 ${partText(d.part)}`].filter(Boolean);
  const stats: [string, PersonStat][] = [["통산", d.total], ["최근 1년", d.year]];
  const all = [...d.byDistance, ...d.byPopularity];
  const rates = [...all.filter((b) => b.starts >= 10).map((b) => (b.wins / b.starts) * 100), ...all.map((b) => b.avgRate ?? 0)];
  const scale = Math.max(20, ...rates);
  const peer = `출주 수가 비슷한 ${noun}`;
  const trend = trendOf(d.monthly);
  const yearMarks = trend ? trend.rows.flatMap((b, i) => (i > 0 && b.label.slice(0, 4) !== trend.rows[i - 1].label.slice(0, 4) ? [{ at: i, label: b.label.slice(0, 4) }] : [])) : [];
  const trendTop = trend ? Math.max(10, Math.ceil(Math.max(...trend.rows.map((b) => (b.starts ? (b.wins / b.starts) * 100 : 0))) / 10) * 10) : 10;
  const roi = d.roi;

  return (
    <div>
      {back}
      <div className="rd-hz-prof">
        <div className="top1">
          <div>
            <h2>{d.name}</h2>
            <div className="rd-hz-tags">{tags.map((t) => <span key={String(t)}>{t}</span>)}</div>
          </div>
          <div className="no">{noun}번호<b className="num">{d.no}</b></div>
        </div>
        <dl className="rd-hz-info">
          <div><dt>데뷔일</dt><dd className="num">{d.debutDate ? dotDate(d.debutDate) : "-"}</dd></div>
          <div><dt>경력</dt><dd>{d.careerYears != null ? `${d.careerYears}년` : "-"}</dd></div>
          <div><dt>통산 승률</dt><dd className="num">{pctOf(d.total.wins, d.total.starts)}</dd></div>
          {type === "jk" && <div><dt>기승 가능 최저 중량</dt><dd className="num">{d.carryKgMin != null ? `${d.carryKgMin}kg` : "-"}</dd></div>}
        </dl>
      </div>

      <div className="rd-hz-grid swap">
        <div>
          <div className="rd-hz-box">
            <h3>성적</h3>
            <div className="rd-scroll">
              <table className="rd-hz-st">
                <thead><tr><th></th><th>출주</th><th>1착</th><th>2착</th><th>3착</th><th>승률</th><th>3착 이내</th></tr></thead>
                <tbody>
                  {stats.map(([l, s]) => (
                    <tr key={l}>
                      <td>{l}</td><td className="num">{s.starts.toLocaleString()}</td><td className="num"><b>{s.wins.toLocaleString()}</b></td><td className="num">{s.seconds}</td><td className="num">{s.thirds}</td>
                      <td className="num">{pctOf(s.wins, s.starts)}</td><td className="num">{pctOf(s.wins + s.seconds + s.thirds, s.starts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rd-hz-box">
            <h3>승률 추이 {trend && <small>{trend.unit}</small>}</h3>
            {trend ? (
              <LineChart
                label={`${trend.unit} 승률 추이`}
                min={0}
                marks={yearMarks} max={trendTop} yTicks={[0, trendTop / 2, trendTop]} yFmt={(v) => `${v}%`}
                points={trend.rows.map((b) => ({
                  v: b.starts ? (b.wins / b.starts) * 100 : null,
                  tip: b.starts
                    ? [`승률 ${pctOf(b.wins, b.starts)}`, b.label, `${b.starts}회 출주 · ${b.wins}승`, `경마일 ${b.days}일`]
                    : [b.label, "출주 기록이 없어요"],
                }))}
                from={trend.rows[0].label.split("~")[0]} to={trend.rows[trend.rows.length - 1].label.split("~").pop()}
              />
            ) : <p className="rd-empty">기록이 적어 추이를 그리기 어려워요.</p>}
          </div>

          <div className="rd-hz-box">
            <h3>거리별 승률 <small>검은 선은 {peer} 평균</small></h3>
            <Bars rows={d.byDistance} scale={scale} peer={peer} />
          </div>

          <div className="rd-hz-box">
            <h3>말 인기도별 승률 <small>검은 선은 {peer} 평균</small></h3>
            <Bars rows={d.byPopularity} scale={scale} peer={peer} />
          </div>
        </div>

        <div>
          <div className="rd-hz-box">
            <h3>최근 {rc.length || 10}경기 <small>{rc.filter((x) => x.finishPos === 1).length}승 · 3착 이내 {rc.filter((x) => x.finishPos && x.finishPos <= 3).length}회</small></h3>
            {recent.error ? (
              <div className="rd-state" role="alert"><p>최근 기록을 불러오지 못했어요.</p><button type="button" onClick={recent.retry}>다시 시도</button></div>
            ) : recent.loading ? (
              <p className="rd-empty">불러오는 중이에요…</p>
            ) : rc.length ? (
              <RecentRuns rows={rc.map((x) => ({
                date: x.date, pos: x.finishPos,
                onOpen: x.meetCode != null && x.meetCode in MEETS
                  ? () => goToRace({ meet: x.meetCode as MeetId, date: x.date, no: x.raceNo, target: { by: type, no } }, { tab: "people", no })
                  : undefined,
                title: `${x.meet} ${x.raceNo}경주`,
                sub: `${type === "jk" ? "기승마" : "출주마"} ${x.horseName}`,
              }))} />
            ) : <p className="rd-empty">최근 경기 기록이 없어요.</p>}
          </div>
          <div className="rd-hz-box">
            <h3>단승 회수율 <small>{roi.bets.toLocaleString()}번 기준</small></h3>
            {roi.rate != null ? (
              <div className="rd-roi">
                <b className={`num ${roi.rate >= 100 ? "up" : ""}`}>{roi.rate.toFixed(1)}%</b>
                <p>{type === "jk" ? "이 기수가 탄 말" : "이 조교사의 말"}에 단승 100원씩 걸었다면 {Math.round(roi.rate)}원이 돌아왔어요.{roi.rate >= 100 ? " 걸수록 이득이었어요." : " 평균적으로는 손해였어요."}</p>
              </div>
            ) : <p className="rd-empty">배당 기록이 없어요.</p>}
          </div>

          <div className="rd-hz-box">
            <h3>{type === "jk" ? "자주 탄 말" : "자주 출주시킨 말"} <small>상위 {d.topHorses.length}마리</small></h3>
            {d.topHorses.length ? (
              <ol className="rd-top">
                {d.topHorses.map((h, i) => (
                  <li key={h.no}>
                    <button type="button" className="row" aria-label={`${h.name} 경주마 정보 보기`} onClick={() => goToDetail("horse", h.no)}>
                      <span className="n num">{i + 1}</span>
                      <span className="g"><b>{h.name}</b><small className="num">{h.starts}회 · {h.wins}승 · 3착 이내 {h.top3}회</small></span>
                      <span className="r num">{pctOf(h.wins, h.starts)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : <p className="rd-empty">출주 기록이 없어요.</p>}
          </div>
        </div>
      </div>
      <p className="rd-foot">월별·거리별·인기별 성적과 회수율은 서비스에 모인 경주 기록(2023년 1월~) 기준이라 통산 성적과 출주 수가 다를 수 있어요.</p>
    </div>
  );
}

type FilterProps = {
  open: boolean; onClose: () => void; count: number; noun: string;
  sort: SortKey; setSort: (k: SortKey) => void; minStarts: number; setMinStarts: (n: number) => void;
  activeOnly: boolean; setActiveOnly: (v: boolean) => void; recentOnly: boolean; setRecentOnly: (v: boolean) => void; changed: number; reset: () => void;
};

function FilterDialog({ open, onClose, count, noun, sort, setSort, minStarts, setMinStarts, activeOnly, setActiveOnly, recentOnly, setRecentOnly, changed, reset }: FilterProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) { dlg.showModal(); document.body.classList.add("modal-open"); }
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="rd-fmodal"
      aria-label="정렬·필터"
      onClose={() => { document.body.classList.remove("modal-open"); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      <div className="fh">
        <h3>정렬·필터</h3>
        <button type="button" className="x" aria-label="닫기" onClick={() => ref.current?.close()}>✕</button>
      </div>
      <div className="fb">
        <div className="fg">
          <span className="fl">정렬 기준<small>높은 순</small></span>
          <div className="chips" role="group" aria-label="정렬 기준">
            {SORT_KEYS.map((k) => (
              <button type="button" className="rd-pill" key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{SORTS[k].label}</button>
            ))}
          </div>
        </div>
        <div className="fg">
          <span className="fl">최소 출주<small>표본이 적은 기록 제외</small></span>
          <div className="chips" role="group" aria-label="최소 출주 수">
            {MIN_STARTS.map((n) => (
              <button type="button" className="rd-pill" key={n} aria-pressed={minStarts === n} onClick={() => setMinStarts(n)}>{n ? `${n}회 이상` : "전체"}</button>
            ))}
          </div>
        </div>
        <div className="fg">
          <span className="fl">활동 여부<small>중복 선택 가능</small></span>
          <div className="chips">
            <button type="button" className="rd-pill" aria-pressed={activeOnly} onClick={() => setActiveOnly(!activeOnly)}>최근 1년 출주한 현역만</button>
            <button type="button" className="rd-pill" aria-pressed={recentOnly} onClick={() => setRecentOnly(!recentOnly)}>최근 10경기 기록이 있는 사람만</button>
          </div>
        </div>
      </div>
      <div className="fs">
        <button type="button" className="rs" disabled={changed === 0} onClick={reset}>초기화</button>
        <button type="button" className="go" onClick={() => ref.current?.close()}>{noun} {count.toLocaleString()}명 보기</button>
      </div>
    </dialog>
  );
}

export default function PeopleTab() {
  const [type, setType] = usePersistedState<PersonType>("people.type", "jk", (v) => v === "jk" || v === "tr");
  const [meet, setMeet] = usePersistedState("people.meet", "", (v) => typeof v === "string");
  const [q, setQ] = usePersistedState("people.q", "", (v) => typeof v === "string");
  const [sort, setSort] = usePersistedState<SortKey>("people.sort", "rate", (v) => typeof v === "string" && v in SORTS);
  const [minStarts, setMinStarts] = usePersistedState("people.minStarts", DEFAULT_MIN, (v) => MIN_STARTS.includes(v as number));
  const [activeOnly, setActiveOnly] = usePersistedState("people.activeOnly", false, (v) => typeof v === "boolean");
  const [recentOnly, setRecentOnly] = usePersistedState("people.recentOnly", false, (v) => typeof v === "boolean");
  const [panel, setPanel] = useState(false);
  // 경주 결과에서 뒤로 돌아왔다면 보던 기수·조교사 상세를 그대로 연다 (기수/조교사 구분은 위에서 저장된 값으로 복원된다)
  const [selected, open] = useDetailNav(peekReturn("people"));
  useEffect(() => { consumeReturn("people"); }, []);
  const list = useApi<Person[]>(peopleApi.list(type), true);

  const query = q.trim();
  const rows = (list.data ?? [])
    .filter((p) => p.name.includes(query) && (!meet || p.meet === meet)
      && p.starts >= minStarts && (!activeOnly || p.starts1y > 0) && (!recentOnly || p.hasRecent))
    .map((p) => ({ ...p, rate: rateOf(p) }))
    .sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a) || b.starts - a.starts);
  const changed = (sort !== "rate" ? 1 : 0) + (minStarts !== DEFAULT_MIN ? 1 : 0) + (activeOnly ? 1 : 0) + (recentOnly ? 1 : 0);
  const reset = () => { setSort("rate"); setMinStarts(DEFAULT_MIN); setActiveOnly(false); setRecentOnly(false); };
  const { visible, sentinel, hasMore } = useIncremental(rows, [type, meet, query, sort, minStarts, activeOnly, recentOnly].join("|"));

  if (selected) return <section className="rd-page"><PersonView type={type} no={selected} onBack={() => open(null)} /></section>;

  return (
    <section className="rd-page" aria-labelledby="rdPeopleTitle">
      <header className="rd-ph">
        <h2 id="rdPeopleTitle">기수·조교사</h2>
        <p>통산 성적을 한눈에 비교해 보세요.</p>
      </header>
      <div className="rd-tool">
      <div className="rd-bar" role="search">
        <div className="rd-seg" role="group" aria-label="구분">
          <button type="button" aria-pressed={type === "jk"} onClick={() => setType("jk")}>기수</button>
          <button type="button" aria-pressed={type === "tr"} onClick={() => setType("tr")}>조교사</button>
        </div>
        <label className="rd-find">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="9" cy="9" r="6" /><path d="M14 14l4 4" /></svg>
          <input type="search" placeholder="이름으로 찾기" aria-label="이름 검색" spellCheck={false} autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" className="clr" aria-label="검색어 지우기" onClick={() => setQ("")}>✕</button>}
        </label>
        <button type="button" className="rd-fbtn" aria-haspopup="dialog" onClick={() => setPanel(true)}>
          정렬·필터{changed > 0 && <span className="n">{changed}</span>}
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 6h14M6 10h8M9 14h2" /></svg>
        </button>
      </div>
      <FilterDialog
        open={panel} onClose={() => setPanel(false)} count={rows.length} noun={type === "jk" ? "기수" : "조교사"}
        sort={sort} setSort={setSort} minStarts={minStarts} setMinStarts={setMinStarts}
        activeOnly={activeOnly} setActiveOnly={setActiveOnly} recentOnly={recentOnly} setRecentOnly={setRecentOnly} changed={changed} reset={reset}
      />
      <div className="rd-mrow">
      <span className="ml">경마장</span>
      <div className="rd-mtabs pp" role="tablist" aria-label="경마장">
        {["", ...MEET_NAMES].map((m) => (
          <button type="button" role="tab" key={m || "all"} aria-selected={m === meet} onClick={() => setMeet(m)}>{m || "전체"}</button>
        ))}
      </div>
      </div>
      </div>
      {list.error ? (
        <div className="rd-state" role="alert"><p>목록을 불러오지 못했어요.</p><button type="button" onClick={list.retry}>다시 시도</button></div>
      ) : list.loading ? (
        <div className="rd-empty" role="status">불러오는 중이에요…</div>
      ) : (
        <>
        <p className="rd-count" aria-live="polite">{minStarts > 0 && `출주 ${minStarts}회 이상 · `}{type === "jk" ? "기수" : "조교사"} <b>{rows.length.toLocaleString()}</b>명 · {SORTS[sort].label} 높은 순</p>
        <div className="rd-cards">
          {rows.length ? visible.map((p) => (
            <button type="button" className={`rd-pc ${tier(p.rate)}`} key={p.no} aria-label={`${p.name} 최근 10경기 보기`} onClick={() => open(p.no)}>
              <span className="who"><b>{p.name}</b><span>{sub(p)}</span></span>
              <span className="big-rate"><b className="num">{p.rate.toFixed(1)}%</b><span>승률</span></span>
              <span className="meter"><i style={{ width: `${Math.min((p.rate / 20) * 100, 100)}%` }} /></span>
              <span className="mini">
                <span><b className="num">{p.starts.toLocaleString()}</b><span>출주</span></span>
                <span><b className="num">{p.wins}</b><span>1착</span></span>
                <span><b className="num">{p.wins + p.seconds + p.thirds}</b><span>3착 이내</span></span>
              </span>
              <span className="peek"><span>최근 1년 <b>{p.starts1y.toLocaleString()}회 출주 · {p.wins1y}승</b></span><em>자세히 보기</em></span>
            </button>
          )) : (
            <div className="rd-empty">
              <b>{query ? `"${query}"을(를) 찾지 못했어요` : "조건에 맞는 사람이 없어요"}</b>
              <span>이름을 다시 확인하거나 경마장을 &quot;전체&quot;로 바꾸거나 최소 출주 조건을 낮춰 보세요.</span>
            </div>
          )}
        </div>
        {hasMore && <div ref={sentinel} aria-hidden="true" style={{ height: 1 }} />}
        </>
      )}
      <p className="rd-foot">통산 성적은 조회한 시점까지의 누적 기록이에요. 카드를 누르면 월별 추이, 거리·인기별 성적 같은 자세한 기록을 볼 수 있어요.</p>
    </section>
  );
}
