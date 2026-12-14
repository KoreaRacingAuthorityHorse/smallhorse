"use client";

import { useEffect, useRef, useState } from "react";
import { MEET_NAMES, tier } from "../_lib/data";
import { peopleApi, useApi, type Person, type PersonType, type RecentRun } from "../_lib/raceApi";
import { useIncremental } from "../_lib/useIncremental";

const topN = (rc: RecentRun[]) => rc.filter((x) => x.finishPos && x.finishPos <= 3).length;
const wins = (rc: RecentRun[]) => rc.filter((x) => x.finishPos === 1).length;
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

function RecordDrawer({ type, person, onClose }: { type: PersonType; person: Person | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const recent = useApi<RecentRun[]>(person ? peopleApi.recent(type, person.no) : null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (person && !dlg.open) {
      dlg.showModal();
      dlg.scrollTop = 0;
      document.body.classList.add("modal-open");
    }
    if (!person && dlg.open) dlg.close();
  }, [person]);

  const rc = recent.data ?? [];
  const run = rc.filter((x) => x.finishPos);
  const avg = run.length ? (run.reduce((s, x) => s + (x.finishPos ?? 0), 0) / run.length).toFixed(1) : "-";

  return (
    <dialog
      ref={ref}
      className="rd-drawer"
      aria-label="최근 10경기"
      onClose={() => { document.body.classList.remove("modal-open"); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      {person && (
        <>
          <div className="dh">
            <div>
              <h3>{person.name}</h3>
              <p>{sub(person)} · 통산 승률 {rateOf(person).toFixed(1)}%</p>
            </div>
            <button type="button" className="x" aria-label="닫기" onClick={() => ref.current?.close()}>✕</button>
          </div>
          <div className="db">
            {recent.error ? (
              <div className="rd-state" role="alert"><p>최근 기록을 불러오지 못했어요.</p><button type="button" onClick={recent.retry}>다시 시도</button></div>
            ) : recent.loading ? (
              <p className="rd-empty">불러오는 중이에요…</p>
            ) : (
              <>
                <h4>최근 10경기 요약</h4>
                <div className="rd-sum3">
                  <div><b className="num">{wins(rc)}</b><span>1착</span></div>
                  <div><b className="num">{topN(rc)}</b><span>3착 이내</span></div>
                  <div><b className="num">{avg}</b><span>평균 착순</span></div>
                </div>
                <h4>경기별 기록</h4>
                {rc.length ? (
                  <ul className="rd-rl">
                    {rc.map((x, i) => (
                      <li key={i}>
                        <span className="d num">{+x.date.slice(5, 7)}/{+x.date.slice(8, 10)}</span>
                        <span className="g"><span>{x.meet} {x.raceNo}경주</span><small>{type === "jk" ? "기승마" : "출주마"} {x.horseName}</small></span>
                        <span className={`o ${x.finishPos === null ? "x" : x.finishPos <= 3 ? `r${x.finishPos}` : ""}`}>{x.finishPos ? `${x.finishPos}착` : "중지"}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="rd-empty">최근 경기 기록이 없어요.</p>}
              </>
            )}
          </div>
        </>
      )}
    </dialog>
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
  const [type, setType] = useState<PersonType>("jk");
  const [meet, setMeet] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("rate");
  const [minStarts, setMinStarts] = useState(DEFAULT_MIN);
  const [activeOnly, setActiveOnly] = useState(false);
  const [recentOnly, setRecentOnly] = useState(false);
  const [panel, setPanel] = useState(false);
  const [selected, setSelected] = useState<Person | null>(null);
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
            <button type="button" className={`rd-pc ${tier(p.rate)}`} key={p.no} aria-label={`${p.name} 최근 10경기 보기`} onClick={() => setSelected(p)}>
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
      <p className="rd-foot">통산 성적은 조회한 시점까지의 누적 기록이에요. 카드를 누르면 최근 10경기를 볼 수 있어요.</p>
      <RecordDrawer type={type} person={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
