"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./RaceTicketsFloating.module.css";

type PurchaseLine = { lineId: string; betType: string; selections: { horseNo: number; position: number | null }[]; unitStake: number };
type Purchase = { id: string; raceId: number; totalStake: number; confirmedAt: string; lines: PurchaseLine[]; resultStatus: string };
type PurchaseListItem = { id: string; raceId: number; totalStake: number; confirmedAt: string; combinationCount: number };
type PurchasePage = { items: PurchaseListItem[] };
type Summary = { raceId: number | null; purchaseCount: number; ticketCount: number };

// 같은 출처의 Next rewrite를 사용해 로그인 쿠키를 안정적으로 백엔드에 전달한다.
const API = "";
const names: Record<string, string> = { WIN: "단승", PLACE: "연승", QUINELLA: "복승", EXACTA: "쌍승", QUINELLA_PLACE: "복연승", TRIO: "삼복승", TRIFECTA: "삼쌍승" };
const formatPoints = (value: number) => `${value.toLocaleString("ko-KR")}P`;

export default function RaceTicketsFloating(props: { raceId: string; userId: number | null; refreshKey: number; openKey?: number; recentPurchaseIds: string[] }) {
  return <RaceTicketsFloatingInstance key={`${props.userId ?? "anonymous"}:${props.raceId}`} {...props} />;
}

function RaceTicketsFloatingInstance({ raceId, userId, refreshKey, openKey = 0, recentPurchaseIds }: { raceId: string; userId: number | null; refreshKey: number; openKey?: number; recentPurchaseIds: string[] }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("ready");
  const [listState, setListState] = useState<"loading" | "ready" | "error">("ready");
  const [retry, setRetry] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const requestKey = `${userId ?? "anonymous"}:${raceId}`;
  const recentIds = new Set(recentPurchaseIds);
  const recentPurchases = purchases.filter((purchase) => recentIds.has(purchase.id));
  const previousPurchases = purchases.filter((purchase) => !recentIds.has(purchase.id));
  const activeKey = useRef(requestKey);

  const load = useCallback(async (signal: AbortSignal) => {
    if (!userId || !/^\d+$/.test(raceId)) {
      if (!signal.aborted) { setSummary(null); setPurchases([]); setState("ready"); setListState("ready"); }
      return;
    }
    try {
      const response = await fetch(`${API}/api/bet-purchases/summary?raceId=${encodeURIComponent(raceId)}`, { credentials: "include", cache: "no-store", signal });
      if (!response.ok) throw new Error("내 마권 수를 불러오지 못했습니다.");
      const result = await response.json() as Summary;
      if (signal.aborted) return;
      setSummary(result);
      setState("ready");
    } catch {
      if (!signal.aborted) { setSummary(null); setState("error"); }
    }
  }, [raceId, userId]);

  useEffect(() => {
    activeKey.current = requestKey;
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void load(controller.signal); }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [retry, refreshKey, load, requestKey]);

  useEffect(() => {
    const onFocus = () => setRetry((value) => value + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const fetchAll = useCallback(async () => {
    const keyAtStart = requestKey;
    setListState("loading");
    try {
      const response = await fetch(`${API}/api/bet-purchases?raceId=${encodeURIComponent(raceId)}&page=0&size=100`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("구매 내역을 불러오지 못했습니다.");
      const result = await response.json() as PurchasePage;
      if (activeKey.current !== keyAtStart) return;
      const details = await Promise.all(result.items.map(async (item) => {
        const detailResponse = await fetch(`${API}/api/bet-purchases/${encodeURIComponent(item.id)}`, { credentials: "include", cache: "no-store" });
        if (!detailResponse.ok) throw new Error("구매 상세를 불러오지 못했습니다.");
        return detailResponse.json() as Promise<Purchase>;
      }));
      if (activeKey.current !== keyAtStart) return;
      setPurchases(details);
      setListState("ready");
    } catch {
      if (activeKey.current === keyAtStart) setListState("error");
    }
  }, [raceId, requestKey]);

  useEffect(() => {
    if (!openKey) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
      setPurchases([]);
      void fetchAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openKey, fetchAll]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => panel.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')];
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", onKeyDown); };
  }, [open]);

  if (!userId || state === "ready" && !summary?.ticketCount) return null;

  return <>
    <button ref={trigger} className={styles.trigger} type="button" aria-label={`내 마권 ${summary?.ticketCount ?? 0}장 보기`} aria-expanded={open} aria-controls="race-tickets-panel" onClick={() => { setOpen(true); if (!purchases.length && summary?.purchaseCount) void fetchAll(); }}>
      <span className={styles.icon} aria-hidden="true">♧</span><span>내 마권</span><b>{state === "ready" ? summary?.ticketCount ?? 0 : "…"}</b>
    </button>
    {open && <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) { setOpen(false); trigger.current?.focus(); } }}>
      <section ref={panel} id="race-tickets-panel" className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="race-tickets-title" tabIndex={-1}>
        <header className={styles.header}><div><p>UPCOMING RACE · #{raceId}</p><h2 id="race-tickets-title">내 마권 <span>{summary?.ticketCount ?? 0}장</span></h2></div><button type="button" className={styles.close} onClick={() => { setOpen(false); trigger.current?.focus(); }} aria-label="마권 패널 닫기">×</button></header>
        {state === "loading" && <p className={styles.message} role="status">마권 수를 불러오는 중입니다.</p>}
        {state === "error" && <div className={styles.message} role="alert"><p>현재 경주의 마권 수를 불러오지 못했습니다.</p><button type="button" onClick={() => setRetry((value) => value + 1)}>다시 시도</button></div>}
        {state === "ready" && summary && <>
          <p className={styles.summary}>{summary.purchaseCount}회 구매 · 총 {summary.ticketCount}장</p>
          <div className={styles.list}>
            {recentPurchases.length > 0 && <section className={styles.group} aria-labelledby="recent-tickets-title"><h3 id="recent-tickets-title">방금 구매한 마권 <span>({recentPurchases.length}장)</span></h3>
            {recentPurchases.map((purchase, index) => <article key={purchase.id} className={`${styles.ticket} ${styles.recent}`}>
              <div className={styles.ticketTop}><span className={styles.ticketMark} aria-hidden="true">TRACK:ON</span><span className={styles.ticketNumber}>TICKET {String(index + 1).padStart(3, "0")}</span></div>
              <span className={styles.recentLabel}>방금 구매</span><div className={styles.ticketBody}>
                <div className={styles.ticketRace}><span>UPCOMING RACE</span><strong>제 {raceId} 경주</strong></div>
                <div className={styles.ticketLines}>
                  {purchase.lines.map((line) => <div className={styles.ticketLine} key={line.lineId}>
                    <span className={styles.betBadge}>{names[line.betType] ?? line.betType}</span>
                    <span className={styles.ticketPicks}>{line.selections.map((pick) => <b key={`${pick.horseNo}-${pick.position ?? "x"}`}>{pick.position ? `${pick.position}착 · ` : ""}{pick.horseNo}</b>)}</span>
                    <strong>{formatPoints(line.unitStake)}</strong>
                  </div>)}
                </div>
              </div>
              <div className={styles.ticketPerforation}><span>구매 {new Date(purchase.confirmedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</span><b>총 {formatPoints(purchase.totalStake)}</b></div>
              <Link className={styles.ticketLink} href={`/betting/upcoming/${raceId}/result/${encodeURIComponent(purchase.id)}`}>마권 상세 보기 <span aria-hidden="true">↗</span></Link>
            </article>)}
            </section>}
            {previousPurchases.length > 0 && <section className={styles.group} aria-labelledby="previous-tickets-title">{recentPurchases.length > 0 && <h3 id="previous-tickets-title">이전 구매 내역</h3>}
            {previousPurchases.map((purchase, index) => <article key={purchase.id} className={styles.ticket}>
              <div className={styles.ticketTop}><span className={styles.ticketMark} aria-hidden="true">TRACK:ON</span><span className={styles.ticketNumber}>TICKET {String(index + 1 + recentPurchases.length).padStart(3, "0")}</span></div>
              <div className={styles.ticketBody}>
                <div className={styles.ticketRace}><span>UPCOMING RACE</span><strong>제 {raceId} 경주</strong></div>
                <div className={styles.ticketLines}>{purchase.lines.map((line) => <div className={styles.ticketLine} key={line.lineId}><span className={styles.betBadge}>{names[line.betType] ?? line.betType}</span><span className={styles.ticketPicks}>{line.selections.map((pick) => <b key={`${pick.horseNo}-${pick.position ?? "x"}`}>{pick.position ? `${pick.position}착 · ` : ""}{pick.horseNo}</b>)}</span><strong>{formatPoints(line.unitStake)}</strong></div>)}</div>
              </div>
              <div className={styles.ticketPerforation}><span>구매 {new Date(purchase.confirmedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</span><b>총 {formatPoints(purchase.totalStake)}</b></div>
              <Link className={styles.ticketLink} href={`/betting/upcoming/${raceId}/result/${encodeURIComponent(purchase.id)}`}>마권 상세 보기 <span aria-hidden="true">↗</span></Link>
            </article>)}
            </section>}
            {listState === "loading" && <p className={styles.message} role="status">내역을 불러오는 중입니다.</p>}
            {listState === "error" && <div className={styles.message} role="alert"><p>내역을 불러오지 못했습니다.</p><button type="button" onClick={() => void fetchAll()}>다시 시도</button></div>}
            {listState === "ready" && !purchases.length && <p className={styles.message}>저장된 구매 내역이 없습니다.</p>}
          </div>
          <Link className={styles.all} href="/account/purchases">전체 구매 내역 보기</Link>
        </>}
      </section>
    </div>}
  </>;
}
