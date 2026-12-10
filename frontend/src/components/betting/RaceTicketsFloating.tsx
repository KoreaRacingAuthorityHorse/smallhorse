"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./RaceTicketsFloating.module.css";
import FloatingPurchaseReceipt from "./FloatingPurchaseReceipt";
import { groupTicketLines } from "@/lib/ticket-groups";
import type { RaceEntry } from "@/types/racing";

type PurchaseLine = { lineId: string; ticketId?: string | null; slotId: number; slotOrder: number; mode: "INDIVIDUAL" | "COMBINATION"; betType: string; selections: { horseNo: number; position: number | null; horseName?: string | null; jockeyName?: string | null; bodyWeightKg?: number | null; bodyWeightDelta?: number | null }[]; unitStake: number };
type Purchase = { id: string; raceId: number; totalStake: number; confirmedAt: string; combinations: PurchaseLine[]; combinationCount: number; slotCount: number };
type PurchasePage = { items: Purchase[]; page: number; totalPages: number; nextCursor?: string | null };
type Summary = { raceId: number | null; purchaseCount: number; slotCount: number; ticketCount: number; totalStake: number };

// 같은 출처의 Next rewrite를 사용해 로그인 쿠키를 안정적으로 백엔드에 전달한다.
const API = "";

export default function RaceTicketsFloating(props: { raceId: string; raceLabel: string; entries: RaceEntry[]; userId: number | null; refreshKey: number; openKey?: number; recentPurchaseIds: string[] }) {
  return <RaceTicketsFloatingInstance key={`${props.userId ?? "anonymous"}:${props.raceId}`} {...props} />;
}

function RaceTicketsFloatingInstance({ raceId, raceLabel, entries, userId, refreshKey, openKey = 0, recentPurchaseIds }: { raceId: string; raceLabel: string; entries: RaceEntry[]; userId: number | null; refreshKey: number; openKey?: number; recentPurchaseIds: string[] }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("ready");
  const [listState, setListState] = useState<"loading" | "ready" | "error">("ready");
  const [retry, setRetry] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const closeTimer = useRef<number | null>(null);
  const requestKey = `${userId ?? "anonymous"}:${raceId}`;
  const summaryPurchaseCount = summary?.purchaseCount;
  const recentIds = new Set(recentPurchaseIds);
  const recentPurchases = purchases.filter((purchase) => recentIds.has(purchase.id));
  const previousPurchases = purchases.filter((purchase) => !recentIds.has(purchase.id));
  const entriesByNumber = new Map(entries.map((entry) => [entry.horseNo, entry]));
  const ticketLines = (purchase: Purchase) => purchase.combinations.map((line) => ({
    ...line,
    selections: line.selections.map((selection) => {
      const entry = entriesByNumber.get(selection.horseNo);
      return {
        ...selection,
        horseName: selection.horseName || entry?.horseName,
        jockeyName: selection.jockeyName || entry?.jockeyName,
        bodyWeightKg: selection.bodyWeightKg ?? entry?.bodyWeight,
        bodyWeightDelta: selection.bodyWeightDelta ?? entry?.bodyWeightDelta,
      };
    }),
  }));
  const toTicketReceipts = (rows: Purchase[]) => rows.flatMap((purchase) => groupTicketLines(ticketLines(purchase)).map((lines, index) => ({
    purchase, lines, key: `${purchase.id}-${lines[0]?.slotId ?? lines[0]?.ticketId ?? lines[0]?.lineId ?? index}`,
  })));
  const recentReceipts = toTicketReceipts(recentPurchases);
  const previousReceipts = toTicketReceipts(previousPurchases);
  const recentTicketCount = recentReceipts.length;
  const raceTitle = raceLabel.replace(/(\d+)경주$/, (_, number: string) => number.padStart(2, "0")).replace(/경주$/, "").trim();
  const activeKey = useRef(requestKey);

  const showPanel = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setClosing(false);
    setOpen(true);
  }, []);
  const closePanel = useCallback(() => {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      closeTimer.current = null;
      trigger.current?.focus();
    }, 280);
  }, [closing]);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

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
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const fetchAll = useCallback(async () => {
    const keyAtStart = requestKey;
    setListState("loading");
    try {
      const response = await fetch(`${API}/api/bet-purchases?raceId=${encodeURIComponent(raceId)}&page=0&size=20&includeCombinations=true`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("구매 내역을 불러오지 못했습니다.");
      const result = await response.json() as PurchasePage;
      if (activeKey.current !== keyAtStart) return;
      setPurchases(result.items);
      setNextCursor(result.nextCursor ?? null);
      setHasMore(!!result.nextCursor);
      setListState("ready");
    } catch {
      if (activeKey.current === keyAtStart) setListState("error");
    }
  }, [raceId, requestKey]);

  const loadMore = useCallback(async () => {
    const keyAtStart = requestKey;
    if (!nextCursor) return;
    setListState("loading");
    try {
      const response = await fetch(`${API}/api/bet-purchases?raceId=${encodeURIComponent(raceId)}&page=0&size=20&sort=RECENT&cursor=${encodeURIComponent(nextCursor)}&includeCombinations=true`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("구매 내역을 불러오지 못했습니다.");
      const result = await response.json() as PurchasePage;
      if (activeKey.current !== keyAtStart) return;
      setPurchases((current) => {
        const seen = new Set(current.map((purchase) => purchase.id));
        return [...current, ...result.items.filter((purchase) => !seen.has(purchase.id))];
      });
      setNextCursor(result.nextCursor ?? null);
      setHasMore(!!result.nextCursor);
      setListState("ready");
    } catch {
      if (activeKey.current === keyAtStart) setListState("error");
    }
  }, [nextCursor, raceId, requestKey]);

  useEffect(() => {
    if (!openKey) return;
    const timer = window.setTimeout(() => {
      showPanel();
      void fetchAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openKey, fetchAll, showPanel]);

  useEffect(() => {
    if (!open || summaryPurchaseCount === undefined) return;
    const timer = window.setTimeout(() => { void fetchAll(); }, 0);
    return () => window.clearTimeout(timer);
  }, [open, summaryPurchaseCount, fetchAll]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => panel.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); closePanel(); }
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')];
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", onKeyDown); };
  }, [open, closePanel]);

  if (!userId || state === "ready" && !summary?.ticketCount) return null;

  return <>
    <button ref={trigger} className={styles.trigger} type="button" aria-label={`내 마권 ${summary?.ticketCount ?? 0}장 보기`} aria-expanded={open && !closing} aria-controls="race-tickets-panel" onClick={() => {
      showPanel();
      void fetchAll();
    }}>
      <span className={styles.icon} aria-hidden="true">♧</span><span>내 마권</span><b>{state === "ready" ? summary?.ticketCount ?? 0 : "…"}</b>
    </button>
    {open && <div className={`${styles.backdrop} ${closing ? styles.backdropClosing : ""}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closePanel(); }}>
      <section ref={panel} id="race-tickets-panel" className={`${styles.panel} ${closing ? styles.panelClosing : ""}`} role="dialog" aria-modal="true" aria-labelledby="race-tickets-title" tabIndex={-1}>
        <header className={styles.header}><div><p>UPCOMING RACE · #{raceId}</p><h2 id="race-tickets-title">{raceTitle} 구매내역</h2><p className={styles.headerSummary}>{summary ? `${summary.purchaseCount}건 구매 · ${summary.slotCount}슬롯 · ${summary.ticketCount}개 마권 · 총 ${summary.totalStake.toLocaleString("ko-KR")}P` : "구매 내역을 불러오는 중입니다."}</p></div><button type="button" className={styles.close} onClick={closePanel} aria-label="마권 패널 닫기">×</button></header>
        {state === "loading" && <p className={styles.message} role="status">마권 수를 불러오는 중입니다.</p>}
        {state === "error" && <div className={styles.message} role="alert"><p>현재 경주의 마권 수를 불러오지 못했습니다.</p><button type="button" onClick={() => setRetry((value) => value + 1)}>다시 시도</button></div>}
        {state === "ready" && summary && <>
          <div className={styles.list}>
            {recentReceipts.length > 0 && <section className={styles.group} aria-labelledby="recent-tickets-title"><h3 id="recent-tickets-title">방금 구매한 마권 <span>({recentTicketCount}슬롯)</span></h3>
            {recentReceipts.map(({ purchase, lines, key }) => <FloatingPurchaseReceipt key={key} confirmedAt={purchase.confirmedAt} totalStake={lines.reduce((sum, line) => sum + line.unitStake, 0)} href={`/betting/upcoming/${raceId}/result/${encodeURIComponent(purchase.id)}${lines[0]?.slotId != null ? `?slotId=${lines[0].slotId}` : ""}`} lines={lines} slotCount={purchase.slotCount} recent />)}
            </section>}
            {previousReceipts.length > 0 && <section className={styles.group} aria-labelledby="previous-tickets-title">{recentReceipts.length > 0 && <h3 id="previous-tickets-title">이전 구매 내역</h3>}
            {previousReceipts.map(({ purchase, lines, key }) => <FloatingPurchaseReceipt key={key} confirmedAt={purchase.confirmedAt} totalStake={lines.reduce((sum, line) => sum + line.unitStake, 0)} href={`/betting/upcoming/${raceId}/result/${encodeURIComponent(purchase.id)}${lines[0]?.slotId != null ? `?slotId=${lines[0].slotId}` : ""}`} lines={lines} slotCount={purchase.slotCount} />)}
            </section>}
            {listState === "loading" && <p className={styles.message} role="status">내역을 불러오는 중입니다.</p>}
            {listState === "error" && <div className={styles.message} role="alert"><p>내역을 불러오지 못했습니다.</p><button type="button" onClick={() => void fetchAll()}>다시 시도</button></div>}
            {listState === "ready" && hasMore && <button className={styles.all} type="button" onClick={() => void loadMore()}>이전 구매 더 보기</button>}
            {listState === "ready" && !purchases.length && <p className={styles.message}>저장된 구매 내역이 없습니다.</p>}
          </div>
          <Link className={styles.all} href="/account/purchases">전체 구매 내역 보기</Link>
        </>}
      </section>
    </div>}
  </>;
}
