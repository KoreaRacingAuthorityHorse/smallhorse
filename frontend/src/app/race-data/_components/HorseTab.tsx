"use client";

import { useEffect, useRef, useState } from "react";
import { MEETS, MEET_NAMES, pct, tier, wonBig, type MeetId } from "../_lib/data";
import { consumeReturn, goToRace, peekReturn } from "../_lib/raceFocus";
import { horseApi, useApi, type HorseDetail as HorseDetailData, type HorseSummary } from "../_lib/raceApi";
import { useIncremental } from "../_lib/useIncremental";
import { useDetailNav, usePersistedState } from "../_lib/usePersisted";
import LineChart from "./LineChart";
import RecentRuns from "./RecentRuns";

const dotDate = (d: string) => d.replaceAll("-", ".");
/** 원본이 "5,000천원(개별)" 꼴이라 "500만원 (개별)"로 바꾼다. 금액이 아닌 값("수증" 등)은 그대로 둔다. */
const purchaseText = (s: string | null) => {
  const m = s?.match(/^([\d,]+)천원\s*(?:\((.+)\))?$/);
  if (!s || !m) return s ?? "-";
  return `${wonBig(Number(m[1].replaceAll(",", "")) * 1000)}${m[2] ? ` (${m[2]})` : ""}`;
};
const rateOf = (h: HorseSummary) => (h.starts ? (h.wins / h.starts) * 100 : 0);
const sub = (h: HorseSummary) =>
  [h.meet, h.sex && h.age != null ? `${h.sex} ${h.age}세` : (h.sex ?? (h.age != null ? `${h.age}세` : null))].filter(Boolean).join(" · ");

/** 세로축 눈금: 최저·최고, 차이가 크면 가운데 값도. */
const ticks = (mn: number, mx: number) => (mx === mn ? [mn] : mx - mn >= 4 ? [mn, Math.round((mn + mx) / 2), mx] : [mn, mx]);

/** 최근 경기 체중 변화. */
function WeightChart({ runs }: { runs: HorseDetailData["recent"] }) {
  const pts = runs.filter((x) => x.bodyWeightKg != null).reverse();
  if (pts.length < 2) return null;
  const ws = pts.map((x) => x.bodyWeightKg as number);
  return (
    <div className="rd-hz-box">
      <h3>체중 변화<small className="num">{Math.min(...ws)}~{Math.max(...ws)}kg</small></h3>
      <LineChart
        label={`최근 ${pts.length}경기 체중 변화. ${Math.min(...ws)}kg에서 ${Math.max(...ws)}kg 사이`}
        points={pts.map((x) => ({ v: x.bodyWeightKg, tip: [`${x.bodyWeightKg}kg`, dotDate(x.date), `${x.meet} ${x.raceNo}경주 · ${x.finishPos != null ? `${x.finishPos}착` : "중지"}`] }))}
        yTicks={ticks(Math.min(...ws), Math.max(...ws))} yFmt={(v) => `${v}kg`}
        from={dotDate(pts[0].date)} to={dotDate(pts[pts.length - 1].date)}
      />
    </div>
  );
}

function HorseDetail({ hrNo, onBack }: { hrNo: string; onBack: () => void }) {
  const { data: h, error, loading, retry } = useApi<HorseDetailData>(horseApi.detail(hrNo));

  if (error) return <div><button type="button" className="rd-back" onClick={onBack}>‹ 목록으로</button><div className="rd-state" role="alert"><p>경주마 정보를 불러오지 못했어요.</p><button type="button" onClick={retry}>다시 시도</button></div></div>;
  if (loading || !h) return <div><button type="button" className="rd-back" onClick={onBack}>‹ 목록으로</button><div className="rd-empty" role="status">불러오는 중이에요…</div></div>;

  const c = h.condition;
  const stats: [string, typeof h.total][] = [["통산", h.total], ["최근 1년", h.year], ["최근 6개월", h.sixMonths]];
  const tags = [h.meet, h.sex && h.age != null ? `${h.sex} ${h.age}세` : null, h.grade, h.origin ? `${h.origin} 산` : null].filter(Boolean);

  return (
    <div>
      <button type="button" className="rd-back" onClick={onBack}>‹ 목록으로</button>
      <div className="rd-hz-prof">
        <div className="top1">
          <div>
            <h2>{h.name}</h2>
            {h.nameEn && <div className="en">{h.nameEn}</div>}
            <div className="rd-hz-tags">{tags.map((t) => <span key={t}>{t}</span>)}</div>
          </div>
          <div className="no">마번<b className="num">{h.no}</b></div>
        </div>
        <dl className="rd-hz-info">
          <div><dt>조교사</dt><dd>{h.trainer ?? "-"}</dd></div>
          <div><dt>마주</dt><dd>{h.owner ?? "-"}</dd></div>
          <div><dt>생년월일</dt><dd className="num">{h.birthDate ? dotDate(h.birthDate) : "-"}</dd></div>
          <div><dt>최근 거래가</dt><dd>{purchaseText(h.purchase)}</dd></div>
          <div className="full">
            <dt>혈통</dt>
            <dd className="ped">
              <span><small>부마</small>{h.sire ?? "-"}</span>
              <i>×</i>
              <span><small>모마</small>{h.dam ?? "-"}</span>
            </dd>
          </div>
        </dl>
      </div>

      <div className="rd-hz-grid swap">
        <div>
          <div className="rd-hz-box">
            <h3>통산 성적</h3>
            <div className="rd-scroll">
              <table className="rd-hz-st">
                <thead><tr><th></th><th>출주</th><th>1착</th><th>2착</th><th>3착</th><th>승률</th><th>3착 이내</th></tr></thead>
                <tbody>
                  {stats.map(([l, s]) => (
                    <tr key={l}>
                      <td>{l}</td><td className="num">{s.starts}</td><td className="num"><b>{s.wins}</b></td><td className="num">{s.seconds}</td><td className="num">{s.thirds}</td>
                      <td className="num">{pct(s.wins, s.starts)}</td><td className="num">{pct(s.wins + s.seconds + s.thirds, s.starts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rd-hz-prize"><span>통산 착순상금</span><b className="num">{wonBig(h.prize)}</b></div>
          </div>
          <div className="rd-hz-box">
            <h3>몸 상태{c && <small> {+c.date.slice(5, 7)}월 {+c.date.slice(8, 10)}일 {c.meet} {c.raceNo}경주 기준</small>}</h3>
            {c ? (
              <>
                <div className="rd-hz-row">
                  <span>장구</span>
                  <div>{c.equipment.length ? <div className="rd-hz-chips">{c.equipment.map((b) => <em key={b}>{b}</em>)}</div> : <span className="none">사용 안 함</span>}</div>
                </div>
                <div className="rd-hz-row">
                  <span>폐출혈</span>
                  <div>{c.bleedingCount ? <div className="warn"><b>{c.bleedingCount}회</b>{c.lastBleedingDate && <> · 최근 {dotDate(c.lastBleedingDate)}</>}</div> : <span className="ok">기록 없음</span>}</div>
                </div>
                <div className="rd-hz-row">
                  <span>최근 진료</span>
                  <div>
                    {c.treatments.length ? (
                      <ul className="rd-hz-log">{c.treatments.map((x, i) => <li key={i}><time className="num">{dotDate(x.date)}</time>{x.name}</li>)}</ul>
                    ) : <span className="ok">기록 없음</span>}
                  </div>
                </div>
              </>
            ) : <p className="rd-empty">출전 기록이 없어 몸 상태를 알 수 없어요.</p>}
          </div>
          <WeightChart runs={h.recent} />
        </div>
        <div>
          <div className="rd-hz-box">
            <h3>최근 {h.recent.length}경기 <small>{h.recent.filter((x) => x.finishPos === 1).length}승 · 3착 이내 {h.recent.filter((x) => x.finishPos && x.finishPos <= 3).length}회</small></h3>
            {h.recent.length ? (
              <RecentRuns rows={h.recent.map((x) => ({
                date: x.date, pos: x.finishPos,
                onOpen: x.meetCode != null && x.meetCode in MEETS
                  ? () => goToRace({ meet: x.meetCode as MeetId, date: x.date, no: x.raceNo, target: { by: "horse", no: h.no } }, { tab: "horse", no: h.no })
                  : undefined,
                title: `${x.meet} ${x.raceNo}경주${x.distance != null ? ` · ${x.distance}m` : ""}`,
                sub: [x.jockey && `${x.jockey} 기수`, x.time].filter(Boolean).join(" · ") || undefined,
                side: x.bodyWeightKg != null ? `${x.bodyWeightKg}kg` : undefined,
              }))} />
            ) : <p className="rd-empty">최근 경기 기록이 없어요.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 정렬 기준. 값이 큰 말이 위로 온다. */
const ratio = (n: number, d: number) => (d ? (n / d) * 100 : 0);
const SORTS = {
  rate: { label: "통산 승률", value: (h: HorseSummary) => ratio(h.wins, h.starts) },
  top3: { label: "3착 이내 비율", value: (h: HorseSummary) => ratio(h.wins + h.seconds + h.thirds, h.starts) },
  prize: { label: "상금", value: (h: HorseSummary) => h.prize },
  starts: { label: "출주 수", value: (h: HorseSummary) => h.starts },
  wins: { label: "1착 수", value: (h: HorseSummary) => h.wins },
} as const;
type SortKey = keyof typeof SORTS;
const SORT_KEYS = Object.keys(SORTS) as SortKey[];

/** 출주가 적으면 승률이 쉽게 100%가 되므로 기본으로 표본이 적은 말을 뺀다. */
const MIN_STARTS = [0, 5, 10, 20, 30, 50];
const DEFAULT_MIN = 50;
const SEXES = ["수", "암", "거"];

type FilterProps = {
  open: boolean; onClose: () => void; count: number;
  sort: SortKey; setSort: (k: SortKey) => void; minStarts: number; setMinStarts: (n: number) => void;
  sex: string; setSex: (s: string) => void; activeOnly: boolean; setActiveOnly: (v: boolean) => void; changed: number; reset: () => void;
};

function FilterDialog({ open, onClose, count, sort, setSort, minStarts, setMinStarts, sex, setSex, activeOnly, setActiveOnly, changed, reset }: FilterProps) {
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
          <span className="fl">성별</span>
          <div className="chips" role="group" aria-label="성별">
            {["", ...SEXES].map((s) => (
              <button type="button" className="rd-pill" key={s || "all"} aria-pressed={sex === s} onClick={() => setSex(s)}>{s || "전체"}</button>
            ))}
          </div>
        </div>
        <div className="fg">
          <span className="fl">활동 여부</span>
          <div className="chips">
            <button type="button" className="rd-pill" aria-pressed={activeOnly} onClick={() => setActiveOnly(!activeOnly)}>최근 1년 출주한 현역만</button>
          </div>
        </div>
      </div>
      <div className="fs">
        <button type="button" className="rs" disabled={changed === 0} onClick={reset}>초기화</button>
        <button type="button" className="go" onClick={() => ref.current?.close()}>경주마 {count.toLocaleString()}마리 보기</button>
      </div>
    </dialog>
  );
}

export default function HorseTab() {
  const [meet, setMeet] = usePersistedState("horse.meet", "", (v) => typeof v === "string");
  const [q, setQ] = usePersistedState("horse.q", "", (v) => typeof v === "string");
  const [sort, setSort] = usePersistedState<SortKey>("horse.sort", "rate", (v) => typeof v === "string" && v in SORTS);
  const [minStarts, setMinStarts] = usePersistedState("horse.minStarts", DEFAULT_MIN, (v) => MIN_STARTS.includes(v as number));
  const [sex, setSex] = usePersistedState("horse.sex", "", (v) => v === "" || SEXES.includes(v as string));
  const [activeOnly, setActiveOnly] = usePersistedState("horse.activeOnly", false, (v) => typeof v === "boolean");
  const [panel, setPanel] = useState(false);
  // 경주 결과에서 뒤로 돌아왔다면 보던 경주마 상세를 그대로 연다
  const [selected, open] = useDetailNav(peekReturn("horse"));
  useEffect(() => { consumeReturn("horse"); }, []);
  const list = useApi<HorseSummary[]>(horseApi.list, true);


  const query = q.trim();
  const rows = (list.data ?? [])
    .filter((h) => h.name.includes(query) && (!meet || h.meet === meet) && h.starts >= minStarts
      && (!sex || h.sex === sex) && (!activeOnly || h.starts1y > 0))
    .map((h) => ({ ...h, rate: rateOf(h) }))
    .sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a) || b.starts - a.starts);
  const changed = (sort !== "rate" ? 1 : 0) + (minStarts !== DEFAULT_MIN ? 1 : 0) + (sex ? 1 : 0) + (activeOnly ? 1 : 0);
  const reset = () => { setSort("rate"); setMinStarts(DEFAULT_MIN); setSex(""); setActiveOnly(false); };
  const { visible, sentinel, hasMore } = useIncremental(rows, [meet, query, sort, minStarts, sex, activeOnly].join("|"));

  if (selected) return <section className="rd-page"><HorseDetail hrNo={selected} onBack={() => open(null)} /></section>;

  return (
    <section className="rd-page" aria-labelledby="rdHorseTitle">
      <header className="rd-ph"><h2 id="rdHorseTitle">경주마</h2><p>혈통과 성적, 몸 상태를 살펴보세요.</p></header>
      <div className="rd-tool">
        <div className="rd-bar" role="search">
          <label className="rd-find solo">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="9" cy="9" r="6" /><path d="M14 14l4 4" /></svg>
            <input type="search" placeholder="마명으로 찾기" aria-label="마명 검색" spellCheck={false} autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <button type="button" className="clr" aria-label="검색어 지우기" onClick={() => setQ("")}>✕</button>}
          </label>
          <button type="button" className="rd-fbtn" aria-haspopup="dialog" onClick={() => setPanel(true)}>
            정렬·필터{changed > 0 && <span className="n">{changed}</span>}
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 6h14M6 10h8M9 14h2" /></svg>
          </button>
        </div>
        <FilterDialog
          open={panel} onClose={() => setPanel(false)} count={rows.length}
          sort={sort} setSort={setSort} minStarts={minStarts} setMinStarts={setMinStarts}
          sex={sex} setSex={setSex} activeOnly={activeOnly} setActiveOnly={setActiveOnly} changed={changed} reset={reset}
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
          <p className="rd-count" aria-live="polite">{minStarts > 0 && `출주 ${minStarts}회 이상 · `}경주마 <b>{rows.length.toLocaleString()}</b>마리 · {SORTS[sort].label} 높은 순</p>
          <div className="rd-cards">
            {rows.length ? visible.map((h) => (
              <button type="button" className={`rd-pc ${tier(h.rate)}`} key={h.no} aria-label={`${h.name} 상세 보기`} onClick={() => open(h.no)}>
                <span className="who"><b>{h.name}</b><span>{sub(h)}</span></span>
                <span className="big-rate"><b className="num">{h.rate.toFixed(1)}%</b><span>승률</span></span>
                <span className="meter"><i style={{ width: `${Math.min((h.rate / 25) * 100, 100)}%` }} /></span>
                <span className="mini">
                  <span><b className="num">{h.starts}</b><span>출주</span></span>
                  <span><b className="num">{h.wins}</b><span>1착</span></span>
                  <span><b className="num">{h.wins + h.seconds + h.thirds}</b><span>3착 이내</span></span>
                </span>
                <span className="peek"><span>{h.trainer ? `${h.trainer} 조교사` : "조교사 정보 없음"}{h.grade && ` · ${h.grade}`}</span><em>자세히 보기</em></span>
              </button>
            )) : (
              <div className="rd-empty">
                <b>{query ? `"${query}"을(를) 찾지 못했어요` : "조건에 맞는 말이 없어요"}</b>
                <span>마명을 다시 확인하거나 경마장을 &quot;전체&quot;로 바꾸거나 최소 출주 조건을 낮춰 보세요.</span>
              </div>
            )}
          </div>
          {hasMore && <div ref={sentinel} aria-hidden="true" style={{ height: 1 }} />}
        </>
      )}
      <p className="rd-foot">말을 누르면 혈통과 성적, 몸 상태, 최근 경주를 볼 수 있어요.</p>
    </section>
  );
}
