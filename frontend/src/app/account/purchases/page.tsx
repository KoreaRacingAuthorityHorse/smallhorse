"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { useAuth } from "@/components/auth-context";
import PurchaseTicketCard, { type TicketLine } from "@/components/betting/PurchaseTicketCard";
import { groupTicketLines } from "@/lib/ticket-groups";
import styles from "./page.module.css";
import { getServerPurchaseSummary, getServerPurchases, type PurchaseQuery } from "@/lib/purchase-api";

type Purchase = { id: string; raceId: number; raceDate: string; raceNo: number; meetCode: number; meetName: string; totalStake: number; confirmedAt: string; betTypes: string | null; combinationSummary: string | null; combinationCount: number; slotCount: number; combinations?: TicketLine[]; raceStatus: string; raceResultStatus: string; betResultStatus: string; settlementStatus: string; betKind?: "UPCOMING" | "PAST_BLIND"; payoutAmount?: number | null };
type PurchasePage = { items: Purchase[]; page: number; size: number; totalElements: number; totalPages: number };
type PurchaseSummary = { purchaseCount: number; slotCount: number; ticketCount: number; totalStake: number; pendingStake: number; pendingTicketCount: number; hitPurchaseCount: number | null; completedPayoutAmount: number | null };
type View = "cards" | "table";
type ResultFilter = "ALL" | "PENDING";
type RangePreset = "AROUND_TODAY" | "LAST_7_DAYS" | "THIS_MONTH" | "LAST_MONTH" | "ALL" | "CUSTOM";

const betNames: Record<string, string> = { WIN: "단승", PLACE: "연승", QUINELLA: "복승", EXACTA: "쌍승", QUINELLA_PLACE: "복연승", TRIO: "삼복승", TRIFECTA: "삼쌍승" };
const betOptions = Object.entries(betNames);
const raceStatusLabels: Record<string, string> = { SCHEDULED: "경주 예정", OPEN: "경주 진행", RUNNING: "경주 진행", FINISHED: "경주 종료", COMPLETED: "경주 종료", CLOSED: "경주 종료" };
const resultStatusLabels: Record<string, string> = { PENDING: "결과 대기", FINAL: "결과 확정" };
const betResultStatusLabels: Record<string, string> = { PENDING: "판정 대기", HIT: "적중", MISS: "미적중" };
const settlementStatusLabels: Record<string, string> = { PENDING: "정산 대기", COMPLETED: "정산 완료" };
const resultTabs: { value: ResultFilter; label: string }[] = [
  { value: "ALL", label: "전체" }, { value: "PENDING", label: "결과 대기" },
];

function statusLabel(value: string, labels: Record<string, string>, fallback: string) { return labels[value] ?? fallback; }
function points(value: number) { return `${value.toLocaleString("ko-KR")} P`; }
function betLabel(types: string | null) { return (types ?? "").split(", ").map((type) => betNames[type] ?? type).filter(Boolean).join(" · ") || "승식 정보 없음"; }
function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function getDateRange(preset: RangePreset) {
  if (preset === "ALL") return { from: "", to: "" };
  const today = new Date();
  let fromDate: Date;
  let toDate: Date;
  if (preset === "THIS_MONTH") {
    fromDate = new Date(today.getFullYear(), today.getMonth(), 1);
    toDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  } else if (preset === "LAST_MONTH") {
    fromDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    toDate = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (preset === "LAST_7_DAYS") {
    fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    toDate = today;
  } else {
    fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);
    toDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
  }
  return { from: formatLocalDate(fromDate), to: formatLocalDate(toDate) };
}
type ComboHorseDisplay = { horseNo: string; horseName: string; jockeyName: string };
type ComboDisplayLine = { horses: ComboHorseDisplay[]; showHorseNames?: boolean; text?: string; more?: number };
function comboRows(purchase: Purchase): ComboDisplayLine[] {
  const descriptions = (purchase.combinationSummary ?? "").split(/\s*\u00B7\s*/).filter(Boolean);
  const rows: ComboDisplayLine[] = descriptions.slice(0, 1).map((description) => {
    const betType = description.match(/^([A-Z_]+):/)?.[1];
    const showHorseNames = betType === "WIN" || betType === "PLACE";
    const withoutBetType = description.replace(/^[A-Z_]+:\s*/, "");
    const picksText = withoutBetType.split(/\s+\/\s+/)[0];
    const parsedHorses = picksText.split(/,\s*/).map((pick) => {
      const withoutPosition = pick.replace(/^\d+\uCC29\s*/, "");
      const jockey = withoutPosition.match(/\s+\(([^()]*)\)$/);
      const horseText = jockey ? withoutPosition.slice(0, jockey.index).trim() : withoutPosition.trim();
      const match = horseText.match(/^(\d+)\uBC88(?:\s+(.+))?$/);
      return match ? { horseNo: match[1], horseName: match[2] ?? "", jockeyName: jockey?.[1] ?? "" } : null;
    }).filter((horse): horse is ComboHorseDisplay => horse !== null);
    const horses = parsedHorses.length ? parsedHorses : [...picksText.matchAll(/(\d+)\uBC88/g)].map((match) => ({ horseNo: match[1], horseName: "", jockeyName: "" }));
    return horses.length
      ? { horses, showHorseNames }
      : { horses: [], text: withoutBetType.replace(/\s+\/\s+[\d,]+P$/, "") };
  });
  if (!rows.length) rows.push({ horses: [], text: "—" });
  if (purchase.combinationCount > 1) rows.push({ horses: [], more: purchase.combinationCount - 1 });
  return rows;
}
function slotComboRows(slotLines: TicketLine[], purchase: Purchase): ComboDisplayLine[] {
  const first = slotLines[0];
  if (!first?.selections?.length) return comboRows(purchase);
  const showHorseNames = first.betType === "WIN" || first.betType === "PLACE";
  const rows: ComboDisplayLine[] = [{
    horses: first.selections.map((s) => ({ horseNo: String(s.horseNo), horseName: s.horseName ?? "", jockeyName: s.jockeyName ?? "" })),
    showHorseNames,
  }];
  if (slotLines.length > 1) rows.push({ horses: [], more: slotLines.length - 1 });
  return rows;
}
function ticketLines(purchase: Purchase): TicketLine[] {
  if (purchase.combinations?.length) return purchase.combinations;
  const descriptions = (purchase.combinationSummary ?? "").split(/\s*\u00B7\s*/).filter(Boolean);
  if (!descriptions.length) return [{ betType: "", description: "조합 요약 없음", lineId: "empty" }];
  return descriptions.map((description, index) => {
    const separator = description.indexOf(":");
    if (separator < 0) return { betType: "", description, lineId: String(index) };
    return { betType: description.slice(0, separator), description: description.slice(separator + 1).trim(), lineId: String(index) };
  });
}

export default function PurchaseHistoryPage() {
  const user = useAuth();
  const authenticated = Boolean(user);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [summaryState, setSummaryState] = useState<"loading" | "ready" | "error">("loading");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dateBasis, setDateBasis] = useState<"PURCHASE" | "RACE">("PURCHASE");
  const [rangePreset, setRangePreset] = useState<RangePreset>("AROUND_TODAY");
  const [dateRangeInitialized, setDateRangeInitialized] = useState(false);
  const [meetCode, setMeetCode] = useState("");
  const [betType, setBetType] = useState("");
  const [resultStatus, setResultStatus] = useState<ResultFilter>("ALL");
  const [settlementStatus, setSettlementStatus] = useState<"ALL" | "PENDING" | "COMPLETED">("ALL");
  const [sort, setSort] = useState<NonNullable<PurchaseQuery["sort"]>>("RECENT");
  const [view, setView] = useState<View>("cards");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dateError, setDateError] = useState("");

  const query = useMemo<PurchaseQuery>(() => ({
    page, size: 20, from: from || undefined, to: to || undefined, dateBasis, includeCombinations: true,
    meetCode: meetCode ? Number(meetCode) : undefined,
    betType: betType || undefined,
    resultStatus,
    settlementStatus,
    sort,
  }), [page, from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus, sort]);
  const summaryQuery = useMemo(() => ({ from: from || undefined, to: to || undefined, dateBasis, meetCode: meetCode ? Number(meetCode) : undefined, betType: betType || undefined, resultStatus, settlementStatus }), [from, to, dateBasis, meetCode, betType, resultStatus, settlementStatus]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("trackon-purchase-view");
      if (saved === "cards" || saved === "table") queueMicrotask(() => setView(saved));
    } catch { /* 저장 설정에 접근할 수 없으면 카드형 기본값을 사용한다. */ }
  }, []);

  useEffect(() => {
    const range = getDateRange("AROUND_TODAY");
    queueMicrotask(() => {
      setFrom(range.from);
      setTo(range.to);
      setDateRangeInitialized(true);
    });
  }, []);

  useEffect(() => {
    if (!authenticated || !dateRangeInitialized) return;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) setState("loading"); });
    const load = async () => {
      try {
        const result = await getServerPurchases(query, controller.signal) as PurchasePage;
        const items = result.items;
        if (controller.signal.aborted) return;
        setPurchases(items); setTotalPages(result.totalPages); setTotalElements(result.totalElements); setState("ready");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    };
    void load();
    return () => controller.abort();
  }, [authenticated, dateRangeInitialized, query, reload, view]);

  useEffect(() => {
    if (!authenticated || !dateRangeInitialized) return;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) setSummaryState("loading"); });
    getServerPurchaseSummary(summaryQuery, controller.signal)
      .then((result: PurchaseSummary) => { setSummary(result); setSummaryState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setSummaryState("error"); });
    return () => controller.abort();
  }, [authenticated, dateRangeInitialized, summaryQuery, reload]);

  const updateView = useCallback((nextView: View) => {
    setView(nextView);
    try { window.localStorage.setItem("trackon-purchase-view", nextView); } catch { /* 보기 전환은 저장 실패와 무관하게 적용한다. */ }
  }, []);
  const resetFilters = useCallback(() => {
    const range = getDateRange("AROUND_TODAY");
    setFrom(range.from); setTo(range.to); setDateBasis("PURCHASE"); setRangePreset("AROUND_TODAY"); setMeetCode(""); setBetType(""); setResultStatus("ALL"); setSettlementStatus("ALL"); setSort("RECENT"); setDateError(""); setPage(0);
  }, []);
  const applyRangePreset = (preset: RangePreset) => {
    setRangePreset(preset);
    if (preset === "CUSTOM") return;
    const range = getDateRange(preset);
    setFrom(range.from); setTo(range.to); setPage(0); setDateError("");
  };
  const changeDate = (setter: (value: string) => void, value: string) => {
    const nextFrom = setter === setFrom ? value : from;
    const nextTo = setter === setTo ? value : to;
    if (nextFrom && nextTo && nextFrom > nextTo) { setDateError("시작일은 종료일보다 늦을 수 없습니다."); return; }
    setDateError(""); setter(value); setRangePreset("CUSTOM"); setPage(0);
  };

  const groups = useMemo(() => {
    const grouped = new Map<string, Purchase[]>();
    purchases.forEach((purchase) => {
      const key = `${purchase.meetCode}:${purchase.raceDate}:${purchase.raceNo}`;
      grouped.set(key, [...(grouped.get(key) ?? []), purchase]);
    });
    return Array.from(grouped.entries());
  }, [purchases]);
  const filtered = Boolean(rangePreset !== "AROUND_TODAY" || dateBasis !== "PURCHASE" || meetCode || betType || resultStatus !== "ALL" || settlementStatus !== "ALL" || sort !== "RECENT");

  const statusMarkup = (purchase: Purchase) => <div className={styles.statuses} aria-label="경주 및 구매 상태">
    <span><b>경주</b><i>{statusLabel(purchase.raceStatus, raceStatusLabels, "경주 상태 확인 중")}</i></span>
    <span><b>결과</b><i>{statusLabel(purchase.raceResultStatus, resultStatusLabels, "결과 대기")}</i></span>
    <span><b>마권</b><i>{statusLabel(purchase.betResultStatus, betResultStatusLabels, "판정 대기")}</i></span>
    <span><b>정산</b><i>{statusLabel(purchase.settlementStatus, settlementStatusLabels, "정산 대기")}</i></span>
  </div>;
  // 지난 경주 구매는 경주 중 화면·결과가 있는 지난 경주 결과 페이지로 간다
  const detailLink = (purchase: Purchase) => purchase.betKind === "PAST_BLIND"
    ? `/betting/pastBlind/race-${purchase.raceId}/result/${encodeURIComponent(purchase.id)}`
    : `/betting/upcoming/${purchase.raceId}/result/${encodeURIComponent(purchase.id)}`;

  return <>
    <AppHeader active="dashboard" />
    <main className={styles.page}>
      <p className={styles.eyebrow}>MY TICKETS</p>
      <h1>구매내역</h1>
      {!user && <section className={styles.notice}><p>구매 내역을 보려면 로그인해 주세요.</p><Link href="/login">로그인</Link></section>}

      {authenticated && <section className={styles.summarySection} aria-label="구매 요약">
        <h2 />
        {summaryState === "loading" && <p className={styles.subtle}>요약을 불러오는 중입니다.</p>}
        {summaryState === "error" && <p className={styles.inlineError} role="alert">요약을 불러오지 못했습니다. 목록은 계속 이용할 수 있습니다.</p>}
        {summaryState === "ready" && summary && <div className={styles.summaryGrid}>
          <article><span>총 구매 금액</span><strong>{points(summary.totalStake)}</strong></article>
          <article><span>정산 대기 금액</span><strong>{points(summary.pendingStake)}</strong></article>
          <article><span>정산 대기 마권</span><strong>{summary.pendingTicketCount.toLocaleString("ko-KR")}개</strong></article>
          <article><span>구매 건수</span><strong>{summary.purchaseCount.toLocaleString("ko-KR")}건</strong></article>
          <article><span>마권 수</span><strong>{summary.ticketCount.toLocaleString("ko-KR")}개</strong></article>
          <article><span>적중 마권</span><strong>{summary.hitPurchaseCount === null ? "-" : `${summary.hitPurchaseCount.toLocaleString("ko-KR")}건`}</strong></article>
          <article><span>정산 완료 지급 금액</span><strong>{summary.completedPayoutAmount === null ? "-" : points(summary.completedPayoutAmount)}</strong></article>
        </div>}
        {summaryState === "ready" && summary?.totalStake === 0 && <p className={styles.subtle}>선택한 조건에 해당하는 구매 요약이 없습니다.</p>}
      </section>}

      {authenticated && <section className={styles.filterPanel} aria-label="구매 내역 필터">
        <div className={styles.tabs} role="group" aria-label="결과 상태 필터">
          {resultTabs.map((tab) => <button type="button" key={tab.value} className={resultStatus === tab.value ? styles.activeTab : ""} aria-pressed={resultStatus === tab.value} onClick={() => { setResultStatus(tab.value); setPage(0); }}>{tab.label}</button>)}
        </div>
        <div className={styles.filters}>
          <label>날짜 기준<select value={dateBasis} onChange={(event) => { setDateBasis(event.target.value as "PURCHASE" | "RACE"); setPage(0); }}><option value="PURCHASE">구매일자</option><option value="RACE">경주일자</option></select></label>
          <label>{dateBasis === "PURCHASE" ? "구매 기간" : "경주 기간"}<select value={rangePreset} onChange={(event) => applyRangePreset(event.target.value as RangePreset)}><option value="LAST_7_DAYS">최근 7일</option><option value="AROUND_TODAY">오늘 기준 ±7일</option><option value="THIS_MONTH">이번 달</option><option value="LAST_MONTH">지난달</option><option value="CUSTOM">직접 선택</option></select></label>
          <label>시작일<input type="date" value={from} max={to || undefined} onChange={(event) => changeDate(setFrom, event.target.value)} /></label>
          <label>종료일<input type="date" value={to} min={from || undefined} onChange={(event) => changeDate(setTo, event.target.value)} /></label>
          <label>경마장<select value={meetCode} onChange={(event) => { setMeetCode(event.target.value); setPage(0); }}><option value="">전체</option><option value="1">서울</option><option value="2">제주</option><option value="3">부산경남</option></select></label>
          <label>승식<select value={betType} onChange={(event) => { setBetType(event.target.value); setPage(0); }}><option value="">전체</option>{betOptions.map(([code, name]) => <option value={code} key={code}>{name}</option>)}</select></label>
          <label>정렬<select value={sort} onChange={(event) => { setSort(event.target.value as NonNullable<PurchaseQuery["sort"]>); setPage(0); }}><option value="RECENT">최신 구매순</option><option value="OLDEST">오래된 구매순</option><option value="AMOUNT">구매 금액순</option></select></label>
          <label>정산<select value={settlementStatus} onChange={(event) => { setSettlementStatus(event.target.value as "ALL" | "PENDING" | "COMPLETED"); setPage(0); }}><option value="ALL">전체</option><option value="PENDING">정산 대기</option><option value="COMPLETED">정산 완료</option></select></label>
          {filtered && <button type="button" className={styles.resetButton} onClick={resetFilters}>필터 초기화</button>}
        </div>
        {dateError && <p className={styles.inlineError} role="alert">{dateError}</p>}
        {from && to && <p className={styles.dateRangeHint}>{dateBasis === "PURCHASE" ? "구매일자" : "경주일자"} 기준 조회 기간: {from} ~ {to}</p>}
      </section>}

      {authenticated && state === "loading" && <p className={styles.notice}>구매 내역을 불러오는 중입니다.</p>}
      {authenticated && state === "error" && <section className={styles.notice} role="alert"><p>구매 내역을 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.</p><button onClick={() => { setState("loading"); setReload((value) => value + 1); }}>다시 불러오기</button></section>}
      {authenticated && state === "ready" && purchases.length === 0 && <section className={styles.notice}><p>{filtered ? "선택한 조건에 맞는 구매 내역이 없습니다." : page > 0 ? "이 페이지에 표시할 구매 내역이 없습니다." : "저장된 구매 내역이 없습니다."}</p><div className={styles.actions}>{filtered && <button onClick={resetFilters}>필터 초기화</button>}{page > 0 && <button onClick={() => setPage(0)}>첫 페이지로 이동</button>}{!filtered && <><Link href="/betting/upcoming">예정 경주 보기</Link><Link href="/races">경주 결과 보기</Link></>}</div></section>}

      {authenticated && state === "ready" && purchases.length > 0 && <>
        <div className={styles.listToolbar}>
          <span>조회 {totalElements.toLocaleString("ko-KR")}건</span>
          <div role="group" aria-label="목록 보기 방식">
            <button type="button" className={view === "cards" ? styles.selectedView : ""} aria-pressed={view === "cards"} onClick={() => updateView("cards")}>카드형</button>
            <button type="button" className={view === "table" ? styles.selectedView : ""} aria-pressed={view === "table"} onClick={() => updateView("table")}>표형</button>
          </div>
        </div>
        {view === "cards" ? <div className={styles.list}>
          {groups.map(([key, group]) => {
            const first = group[0];
            const isCollapsed = collapsed[key] ?? false;
            return <section className={styles.raceGroup} key={key}>
              <button className={styles.groupToggle} aria-expanded={!isCollapsed} onClick={() => setCollapsed((current) => ({ ...current, [key]: !isCollapsed }))}>
                <span><strong>{first.meetName} · {first.raceDate} 제{first.raceNo}경주</strong><small>현재 페이지 {group.length}건 · {points(group.reduce((sum, item) => sum + item.totalStake, 0))}</small></span><b aria-hidden="true">{isCollapsed ? "+" : "−"}</b>
              </button>
              {!isCollapsed && <div className={styles.groupItems}>{group.flatMap((purchase, purchaseIndex) => {
                const lines = ticketLines(purchase);
                const ticketGroups = lines.map((line) => [line]);
                let ticketIndex = 0;
                return ticketGroups.flatMap((ticketLines, ticketGroupIndex) => {
                  const hasMultipleLines = ticketLines.length > 1;
                  const number = String(purchaseIndex + ticketGroupIndex + 1).padStart(3, "0");
                  const cards = ticketLines.map((line, lineIndex) => {
                    const suffix = hasMultipleLines ? `-${String(lineIndex + 1).padStart(2, "0")}` : "";
                    const currentTicketNumber = `${number}${suffix}`;
                    const currentTicketIndex = ticketIndex++;
                    return <PurchaseTicketCard
                      key={`${purchase.id}-${line.lineId ?? currentTicketIndex}`}
                      ticketNumber={currentTicketNumber}
                      raceLabel={`${purchase.meetName} 제${purchase.raceNo}경주`}
                      raceKindLabel={purchase.betKind === "PAST_BLIND" ? "PAST RACE" : "UPCOMING RACE"}
                      confirmedAt={purchase.confirmedAt}
                      totalStake={line.unitStake ?? purchase.totalStake}
                      href={`${detailLink(purchase)}${line.slotId != null ? `?slotId=${line.slotId}` : ""}`}
                      lines={[{ ...line, unitStake: undefined }]}
                      combinationCount={1}
                      slotCount={purchase.slotCount}
                      mode={line.mode === "COMBINATION" || line.mode === "INDIVIDUAL" ? line.mode : undefined}
                      combinationPurchase={line.mode === "COMBINATION"}
                      combinationIndex={hasMultipleLines ? lineIndex + 1 : undefined}
                      purchaseCombinationCount={hasMultipleLines ? ticketLines.length : undefined}
                      amountLabel={hasMultipleLines ? "조합 금액" : "총"}
                    >{statusMarkup(purchase)}</PurchaseTicketCard>;
                  });
                  return cards;
                });
              })}</div>}
            </section>;
          })}
        </div> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>구매일시</th><th>경주</th><th>승식</th><th>구매 조합 요약</th><th>슬롯</th><th>마권 수</th><th>구매 금액</th><th>마권 결과</th><th>정산 상태</th><th>상세</th></tr></thead><tbody>
          {purchases.flatMap((purchase) => {
            const slotGroups = purchase.combinations?.length ? groupTicketLines(purchase.combinations) : [[] as TicketLine[]];
            return slotGroups.map((slotLines, slotIndex) => {
              const firstLine = slotLines[0];
              const slotBetTypes = firstLine?.betType || purchase.betTypes;
              const slotStake = slotLines.length ? slotLines.reduce((sum, line) => sum + (line.unitStake ?? 0), 0) : purchase.totalStake;
              const slotTicketCount = slotLines.length || purchase.combinationCount;
              const slotModeLabel = firstLine?.mode === "COMBINATION" || firstLine?.mode === "combination"
                ? " (조합)"
                : firstLine?.mode === "INDIVIDUAL" || firstLine?.mode === "individual"
                  ? " (개별)"
                  : "";
              const slotLabel = firstLine?.slotOrder != null ? `슬롯 ${firstLine.slotOrder}${slotModeLabel}` : purchase.slotCount.toLocaleString("ko-KR");
              return <tr key={`${purchase.id}-${firstLine?.slotId ?? slotIndex}`}><td><time dateTime={purchase.confirmedAt}>{new Date(purchase.confirmedAt).toLocaleString("ko-KR")}</time></td><td className={styles.tableRace} title={`${purchase.meetName} ${purchase.raceDate} ${"\uC81C"}${purchase.raceNo}${"\uACBD\uC8FC"}`}>{purchase.meetName} {purchase.raceDate} {"\uC81C"}{purchase.raceNo}{"\uACBD\uC8FC"}</td><td className={styles.tableBet}>{betLabel(slotBetTypes)}</td><td className={styles.tableCombo}><div className={styles.tableComboList}>{slotComboRows(slotLines, purchase).map((line, index) => <div className={styles.tableComboLine} key={index}>{line.horses.length ? line.horses.map((horse, horseIndex) => <span className={styles.tableComboHorse} key={`${horse.horseNo}-${horseIndex}`}><b>{horse.horseNo}</b>{line.horses.length > 1 && horseIndex < line.horses.length - 1 && <span className={styles.comboSeparator}>-</span>}{line.showHorseNames && <span>{horse.horseName}{horse.jockeyName && <> - {horse.jockeyName}</>}</span>}</span>) : line.more ? <span>{`\uC678 ${line.more}\uAC1C`}</span> : line.text}</div>)}</div></td><td>{slotLabel}</td><td>{slotTicketCount.toLocaleString("ko-KR")}</td><td className={styles.tableAmount}>{points(slotStake)}</td><td>{statusLabel(purchase.betResultStatus, betResultStatusLabels, "\uD310\uC815 \uB300\uAE30")}</td><td>{statusLabel(purchase.settlementStatus, settlementStatusLabels, "\uC815\uC0B0 \uB300\uAE30")}</td><td><Link href={`${detailLink(purchase)}${firstLine?.slotId != null ? `?slotId=${firstLine.slotId}` : ""}`}>{"\uBCF4\uAE30"}</Link></td></tr>;
            });
          })}
        </tbody></table></div>}
      </>}

      {authenticated && state === "ready" && totalPages > 1 && <nav className={styles.pagination} aria-label="구매 내역 페이지"><button disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>이전</button><span>{page + 1} / {totalPages}</span><button disabled={page + 1 >= totalPages} onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}>다음</button></nav>}
    </main>
  </>;
}
