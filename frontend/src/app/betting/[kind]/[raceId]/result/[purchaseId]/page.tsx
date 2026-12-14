"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AppHeader from "@/components/AppHeader";
import PodiumModal from "@/components/past-race/PodiumModal";
import PastSteps from "@/components/past-race/PastSteps";
import LiveRace from "@/components/past-race/LiveRace";
import { saddleStyle } from "@/components/past-race/saddle";
import type { PurchaseSettlement, SettledPurchaseGroup, SettledPurchaseLine } from "@/lib/past-race/settle-purchase";
import type { PastPurchase } from "@/lib/past-race/service";
import type { BlindRace, LearningStats, RaceReveal } from "@/lib/past-race/types";
import type { BetPurchase, PurchaseLine } from "@/types/racing";
import { getBetTypeMeta } from "@/lib/betting";
import { groupTicketLines } from "@/lib/ticket-groups";
import { createServerPurchase, PurchaseApiError } from "@/lib/purchase-api";
import { pendingPurchaseKey, readPendingPurchase, type PendingPurchaseRequest } from "@/lib/pending-purchase";
import { useAuth, useUpdatePointBalance } from "@/components/auth-context";
import { getUpcomingRaceDetail } from "@/lib/upcoming-races";
import styles from "./result.module.css";
import "../../../../../races/[id]/racing.css";

type Settled = Extract<PurchaseSettlement, { status: "settled" }>;
type RaceHeaderInfo = { venueName: string; raceDate: string; raceNo: number; distance?: number; className?: string; startTime?: string };
type ViewState = { status: "loading" } | { status: "missing"; message: string; source: "server" | "browser" } | { status: "pending"; purchase: BetPurchase; raceInfo: RaceHeaderInfo; entries: Map<number, { horseName: string; jockeyName: string; bodyWeight?: number | null; bodyWeightDelta?: number | null }> } |
  { status: "settled"; purchase: BetPurchase; reveal: RaceReveal; race: BlindRace; settlement: Settled; stats: LearningStats | null; balance?: number } |
  { status: "unavailable"; purchase: BetPurchase; reasons: string[] };

const formatPoints = (amount: number) => amount.toLocaleString("ko-KR");
const signed = (amount: number) => `${amount > 0 ? "+" : amount < 0 ? "−" : ""}${formatPoints(Math.abs(amount))}P`;
const OUTCOME_LABEL = { hit: "적중", miss: "미적중", refund: "환불" } as const;

/** 서버 지난 경주 구매 → 화면에서 쓰는 구매 모양 */
function pastPurchaseToBetPurchase(saved: PastPurchase): BetPurchase {
  const lines: PurchaseLine[] = saved.tickets.map((t) => ({
    lineId: String(t.ticketId), ticketId: String(t.ticketId), slotId: t.slotId, slotOrder: t.slotOrder,
    betType: t.betType as PurchaseLine["betType"], unitStake: t.stake,
    selections: t.picks.map((horseNo, i) => ({ horseNo, position: t.pool === "쌍승" || t.pool === "삼쌍승" ? i + 1 : undefined })),
    raceId: saved.raceId, raceKind: "pastBlind", slipItemId: String(t.slotId),
    mode: t.mode === "COMBINATION" ? "combination" : "individual", groupId: t.mode === "COMBINATION" ? String(t.slotId) : null,
  }));
  return { id: saved.purchaseId, raceId: saved.raceId, raceKind: "pastBlind",
    mode: new Set(lines.map((l) => l.mode)).size > 1 ? "mixed" : lines[0]?.mode ?? "individual",
    combinations: lines, lines, totalStake: saved.totalStake, confirmedAt: saved.confirmedAt };
}

/** 서버가 마권별로 정산한 결과 → 결과 화면이 쓰는 정산 모양 */
function pastPurchaseToSettlement(saved: PastPurchase): Settled {
  const lines: SettledPurchaseLine[] = saved.tickets.map((t) => {
    const outcome = t.outcome.toLowerCase() as "hit" | "miss" | "refund";
    return { lineId: String(t.ticketId), slipItemId: String(t.slotId), groupId: t.mode === "COMBINATION" ? String(t.slotId) : null,
      mode: t.mode === "COMBINATION" ? "combination" : "individual",
      bet: { pool: t.pool, picks: t.picks, stake: t.stake },
      reward: { outcome, stake: t.stake, returnAmount: t.returnAmount, netChange: t.returnAmount - t.stake } };
  });
  const groups = new Map<string | null, SettledPurchaseGroup>();
  for (const line of lines) {
    const g = groups.get(line.groupId) ?? { groupId: line.groupId, lineIds: [], totalStake: 0, totalReturn: 0, netChange: 0 };
    g.lineIds.push(line.lineId);
    g.totalStake += line.reward.stake;
    g.totalReturn += line.reward.returnAmount;
    g.netChange += line.reward.netChange;
    groups.set(line.groupId, g);
  }
  return { status: "settled", purchaseId: saved.purchaseId, raceKind: "pastBlind", lines, groups: [...groups.values()],
    totalStake: saved.totalStake, totalReturn: saved.totalReturn, netChange: saved.netChange };
}
const ORDERED_POOLS = new Set(["쌍승", "삼쌍승"]);

export default function PurchaseResultPage({ params }: { params: Promise<{ kind: string; raceId: string; purchaseId: string }> }) {
  const [view, setView] = useState<ViewState>({ status: "loading" });
  const user = useAuth();
  const updateBalance = useUpdatePointBalance();
  const [retryRequest, setRetryRequest] = useState<PendingPurchaseRequest | null>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const { kind, raceId, purchaseId } = await params;
        const rawSlotId = new URLSearchParams(window.location.search).get("slotId");
        if (active) setSelectedSlotId(rawSlotId && /^\d+$/.test(rawSlotId) ? Number(rawSlotId) : null);
        if (kind === "upcoming" && user) {
          const pending = readPendingPurchase(user.id, raceId);
          if (pending?.id === purchaseId && active) setRetryRequest(pending);
        }
        if (kind !== "upcoming" && kind !== "pastBlind") { if (active) setView({ status: "missing", source: "server", message: "지원하지 않는 구매 유형입니다." }); return; }
        if (kind === "pastBlind") {
          // 지난 경주는 구매할 때 서버에서 정산까지 끝난다. 결과는 구매한 본인만 볼 수 있다.
          const { getBlindRaceById, getPastPurchase, getLearningStats, PastRaceApiError } = await import("@/lib/past-race/service");
          let saved;
          try {
            saved = await getPastPurchase(purchaseId);
          } catch (error) {
            if (active) setView({ status: "missing", source: "server", message: error instanceof PastRaceApiError && error.status === 401
              ? "로그인하면 내 구매 결과를 볼 수 있어요."
              : "서버에서 구매 기록을 불러오지 못했습니다." });
            return;
          }
          if (!saved || saved.raceId !== raceId) {
            if (active) setView({ status: "missing", source: "server", message: "이 계정의 구매 기록에서 찾지 못했습니다." });
            return;
          }
          const [race, stats] = await Promise.all([getBlindRaceById(raceId), getLearningStats().catch(() => null)]);
          if (!race) {
            if (active) setView({ status: "unavailable", purchase: pastPurchaseToBetPurchase(saved), reasons: ["경주 정보를 찾을 수 없습니다."] });
            return;
          }
          if (active) setView({ status: "settled", purchase: pastPurchaseToBetPurchase(saved), reveal: saved.reveal, race, settlement: pastPurchaseToSettlement(saved), stats, balance: saved.balance });
          return;
        }
        let purchase: BetPurchase | undefined;
        let upcomingFallbackRace: RaceHeaderInfo | null = null;
        if (kind === "upcoming") {
          const response = await fetch(`/api/bet-purchases/${encodeURIComponent(purchaseId)}`, { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
          if (!response.ok) {
            if (active) setView({ status: "missing", source: "server", message: response.status === 404
              ? "서버 DB에서 이 구매 ID를 찾지 못했습니다. 구매 요청이 완료됐는지 확인해 주세요."
              : `서버에서 구매 기록을 불러오지 못했습니다. (HTTP ${response.status})` });
            return;
          }
          const saved = await response.json() as { id: string; raceId: number; raceDate?: string; raceNo?: number; meetName?: string; totalStake: number; slotCount: number; confirmedAt: string; combinations: Array<{ lineId: string; ticketId: string; slotId: number; slotOrder: number; mode: "INDIVIDUAL" | "COMBINATION"; betType: BetPurchase["combinations"][number]["betType"]; unitStake: number; selections: { horseNo: number; position: number | null; horseName: string | null; jockeyName: string | null; bodyWeightKg: number | null; bodyWeightDelta: number | null }[] }> };
          upcomingFallbackRace = {
            venueName: saved.meetName ?? "경마",
            raceDate: saved.raceDate ?? "",
            raceNo: saved.raceNo ?? 0,
          };
          const lines = saved.combinations.map((line) => ({ ...line, selections: line.selections.map(({ horseNo, position, horseName, jockeyName, bodyWeightKg, bodyWeightDelta }) => ({ horseNo, position: position ?? undefined, horseName, jockeyName, bodyWeightKg, bodyWeightDelta })),
            raceId: String(saved.raceId), raceKind: "upcoming" as const, slipItemId: line.ticketId, mode: line.mode === "COMBINATION" ? "combination" as const : "individual" as const, groupId: line.mode === "COMBINATION" ? String(line.slotId) : null }));
          purchase = { id: saved.id, raceId: String(saved.raceId), raceKind: "upcoming", mode: new Set(lines.map((line) => line.mode)).size > 1 ? "mixed" : lines[0]?.mode ?? "individual", combinations: lines, lines, totalStake: saved.totalStake, confirmedAt: saved.confirmedAt, resultStatus: "pending" };
        }
        if (!purchase || purchase.raceId !== raceId || purchase.raceKind !== kind) {
          if (active) setView({ status: "missing", source: kind === "upcoming" ? "server" : "browser", message: "구매 기록이 없거나 경주 정보와 일치하지 않습니다." });
          return;
        }
        {
          // The saved purchase is the source of truth for the receipt. Race entries
          // only add horse and jockey labels, so their API may fail independently.
          const trackLabels: Record<string, string> = { SEOUL: "서울", BUSAN: "부산경남", JEJU: "제주" };
          const detailResult = await getUpcomingRaceDetail(raceId)
            .then((detail) => ({
              raceInfo: {
                venueName: detail.race.venueName ?? trackLabels[detail.race.trackCode] ?? detail.race.trackCode,
                raceDate: detail.race.raceDate,
                raceNo: detail.race.raceNo,
                distance: detail.race.distance,
                className: detail.race.className,
                startTime: detail.race.startTime,
              } satisfies RaceHeaderInfo,
              entries: new Map(detail.entries.map((entry) => [entry.horseNo, { horseName: entry.horseName, jockeyName: entry.jockeyName, bodyWeight: entry.bodyWeight ?? null, bodyWeightDelta: entry.bodyWeightDelta ?? null }])),
            }))
            .catch(() => ({
              raceInfo: upcomingFallbackRace ?? { venueName: "경주", raceDate: "", raceNo: Number(raceId) || 0 },
              entries: new Map<number, { horseName: string; jockeyName: string; bodyWeight?: number | null; bodyWeightDelta?: number | null }>(),
            }));
          if (active) setView({ status: "pending", purchase, raceInfo: detailResult.raceInfo, entries: detailResult.entries });
        }
      } catch {
        if (active) setView({ status: "missing", source: "server", message: "구매 기록을 불러오는 중 서버 응답을 처리하지 못했습니다." });
      }
    }
    void restore();
    return () => { active = false; };
  }, [params, user]);

  // 서버가 정산한 뒤의 잔액을 헤더 포인트에 반영한다(같은 값이면 다시 바꾸지 않는다)
  const settledBalance = view.status === "settled" ? view.balance : undefined;
  useEffect(() => {
    if (settledBalance != null && user && user.pointBalance !== settledBalance) updateBalance(settledBalance);
  }, [settledBalance, user, updateBalance]);

  async function retryPendingPurchase() {
    if (!retryRequest || !user || retrying) return;
    setRetrying(true); setRetryMessage(null);
    try {
      const result = await createServerPurchase(retryRequest.raceId, retryRequest.items, retryRequest.id);
      updateBalance(result.balance);
      sessionStorage.removeItem(pendingPurchaseKey(user.id, retryRequest.raceId));
      setRetryRequest(null); setRetryMessage("구매가 확인됐습니다. 영수증을 다시 불러옵니다.");
      const { raceId } = await params;
      window.location.replace(`/betting/upcoming/${raceId}/result/${encodeURIComponent(result.purchase.id)}`);
    } catch (error) {
      setRetryMessage(error instanceof PurchaseApiError ? error.message : "응답을 확인하지 못했습니다. 같은 요청으로 다시 시도할 수 있습니다.");
    } finally { setRetrying(false); }
  }

  const allSlotGroups = view.status === "pending" ? groupTicketLines(view.purchase.lines ?? []) : [];
  const ticketGroups = selectedSlotId != null
    ? allSlotGroups.filter((group) => group[0]?.slotId === selectedSlotId)
    : allSlotGroups;

  return <div className="bet-page"><AppHeader active="bet-upcoming" /><main className="bet-main"><div className="bet-container">
    <Link className="bet-back" href="/account/purchases">← 구매 목록</Link>
    {view.status === "loading" && <section className={styles.loading} role="status" aria-label="구매 결과 불러오는 중" aria-busy="true">
      <div className={styles.loadingHeading}><i /><i /><i /></div>
      <div className={styles.loadingGrid}><div className={styles.loadingMain}><i /><i /><i /><i /></div><div className={styles.loadingSide}><i /><i /><i /></div></div>
      <div className={styles.loadingTable}><i /><i /><i /><i /><i /></div>
    </section>}
    {view.status === "missing" && <section className="bet-panel"><h1>구매 기록을 불러오지 못했습니다</h1><p>{view.message}</p>{view.source === "browser" && <p className="bet-muted">지난 경주 모의베팅 기록은 구매한 브라우저에 저장됩니다.</p>}{retryRequest && <div className={styles.recovery}><h2>구매 요청 복구</h2><p>저장된 요청 {retryRequest.id}를 같은 번호로 다시 보내 구매 상태를 확인합니다.</p>{retryMessage && <p role="status">{retryMessage}</p>}<button type="button" disabled={retrying} onClick={() => void retryPendingPurchase()}>{retrying ? "확인 중…" : "같은 요청으로 다시 확인"}</button></div>}</section>}
    {view.status === "pending" && retryRequest && <div className={styles.recovery}><p>확정 요청 스냅샷이 이 브라우저에 남아 있습니다.</p>{retryMessage && <p role="status">{retryMessage}</p>}<button type="button" disabled={retrying} onClick={() => void retryPendingPurchase()}>{retrying ? "확인 중…" : "구매 요청 다시 확인"}</button><button type="button" disabled={retrying} onClick={() => { sessionStorage.removeItem(pendingPurchaseKey(user!.id, retryRequest.raceId)); setRetryRequest(null); }}>복구 기록 지우기</button></div>}
    {view.status === "pending" && selectedSlotId != null && ticketGroups.length === 0 && <section className="bet-panel"><h1>슬롯 내역을 찾을 수 없습니다</h1><p>선택한 슬롯이 이 구매 내역에 없습니다.</p><Link href={`/betting/upcoming/${view.purchase.raceId}/result/${encodeURIComponent(view.purchase.id)}`}>슬롯 목록 보기</Link></section>}
    {view.status === "pending" && ticketGroups.length > 0 && <div style={{ display: "grid", gap: "20px" }}>{ticketGroups.map((ticketLines, ticketIndex) => {
      const firstLine = ticketLines[0];
      const isCombination = firstLine.mode === "combination";
      const slotTotal = ticketLines.reduce((sum, line) => sum + line.unitStake, 0);
      const slotLabel = `슬롯 ${firstLine.slotOrder ?? ticketIndex + 1} · ${isCombination ? "조합" : "개별"}`;
      const raceMetaParts = [
        view.raceInfo?.venueName,
        view.raceInfo?.raceDate,
        view.raceInfo?.raceNo ? `제${view.raceInfo.raceNo}경주` : "",
        view.raceInfo?.distance ? `${view.raceInfo.distance.toLocaleString("ko-KR")}m` : "",
      ].filter(Boolean);
      const raceSubParts = [
        view.raceInfo?.className,
        view.raceInfo?.startTime ? `${view.raceInfo.startTime} 출발` : "",
        "경주 결과가 확정되면 마권을 정산합니다.",
      ].filter(Boolean);
      return <section className={styles.receipt} key={`${firstLine.slotId ?? firstLine.ticketId ?? firstLine.lineId ?? ticketIndex}`} aria-labelledby={`receipt-title-${ticketIndex}`}>
        <header className={styles.receiptHeader}>
          <div><p className={styles.receiptEyebrow}>TRACK:ON · PURCHASE RECEIPT</p><h1 id={`receipt-title-${ticketIndex}`}>{raceMetaParts.length ? raceMetaParts.join(" ") : `마권 상세 · ${slotLabel}`}</h1><p className={styles.receiptLead}>{raceSubParts.join(" · ")}</p></div>
          <span className={styles.pendingBadge}><i /> 정산 대기</span>
        </header>
        <div className={styles.receiptMeta}>
          <div><span>승식</span><strong>{[...new Set(ticketLines.map((line) => `${getBetTypeMeta(line.betType).label}식`))].join(", ")}</strong></div>
          <div><span>구매 시각</span><strong>{new Date(view.purchase.confirmedAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" })}</strong></div>
          <div className={styles.total}><span>슬롯 구매 금액</span><strong>{formatPoints(slotTotal)}<small>P</small></strong></div>
        </div>
        <div className={styles.receiptSectionHead}><div><p>YOUR PICKS</p><h2>구매 마권</h2></div><span>{slotLabel} · {ticketLines.length}마권</span></div>
        <ol className={styles.receiptLines}>
          <li className={styles.ticketGroup}>
            <div className={styles.ticketGroupHead}>
              <strong>{getBetTypeMeta(firstLine.betType).label}식</strong>
              <span>{slotLabel}</span>
              <b>{formatPoints(slotTotal)}P</b>
            </div>
            <ol className={styles.ticketGroupLines}>{ticketLines.map((line, lineIndex) => <li key={line.lineId} className={isCombination ? styles.combinationRow : undefined}>
          {isCombination && <span className={styles.combinationNumber} aria-label={`조합 ${lineIndex + 1}`}>{String(lineIndex + 1).padStart(2, "0")}</span>}
          <div className={styles.lineDetails}><p>{line.selections.map((selection, selectionIndex) => { const entry = view.entries.get(selection.horseNo); return <span key={`${selection.position ?? "pick"}-${selection.horseNo}`}>
            <span className={styles.horseBlock}>
              {selection.position != null && <b className={styles.rankLabel}>{selection.position}착</b>}
              <span className={styles.horseInfo}><strong className={styles.horseName}><i>{selection.horseNo}</i><span className={(selection.horseName ?? entry?.horseName ?? "말 이름 미제공").length >= 5 ? styles.longHorseName : undefined}>{selection.horseName ?? entry?.horseName ?? "말 이름 미제공"}</span></strong><small className={styles.jockeyName}><span>기수</span> {selection.jockeyName ?? entry?.jockeyName ?? "미제공"}{(selection.bodyWeightKg ?? entry?.bodyWeight) != null && <> · {selection.bodyWeightKg ?? entry?.bodyWeight}kg{(selection.bodyWeightDelta ?? entry?.bodyWeightDelta) != null && ` (${(selection.bodyWeightDelta ?? entry?.bodyWeightDelta)! > 0 ? "+" : ""}${selection.bodyWeightDelta ?? entry?.bodyWeightDelta})`}</>}</small></span>
            </span>
            {selectionIndex < line.selections.length - 1 && getBetTypeMeta(line.betType).ordered && <span className={styles.comboSeparator} aria-hidden="true">&gt;</span>}
          </span>; })}</p></div>
          <strong className={styles.lineStake}>{formatPoints(line.unitStake)}P</strong>
            </li>)}</ol>
          </li>
        </ol>
        <footer className={styles.receiptFooter}><small className={styles.purchaseId}>No. {view.purchase.id}</small><Link className={styles.receiptLink} href={"/betting/upcoming/" + view.purchase.raceId}>경주 상세 보기 <span aria-hidden="true">↗</span></Link></footer>
      </section>;
    })}</div>}
    {view.status === "unavailable" && <section className="bet-panel"><h1>결과를 확인할 수 없습니다</h1><p>결과 자료가 완전하지 않아 정산을 보류했습니다.</p><ul>{view.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul><p>구매 ID: {view.purchase.id}</p></section>}
    {view.status === "settled" && <SettledResult purchaseId={view.purchase.id} reveal={view.reveal} race={view.race} settlement={view.settlement} stats={view.stats} />}
  </div></main></div>;
}

/** 이 구매의 경주를 끝까지(또는 건너뛰기로) 본 적이 있는지. 새로고침하면 결과 화면으로 바로 간다 */
const watchedKey = (purchaseId: string) => `trackon:watched:${purchaseId}`;
function readWatched(purchaseId: string) {
  try { return localStorage.getItem(watchedKey(purchaseId)) === "1"; } catch { return false; }
}
function markWatched(purchaseId: string) {
  try { localStorage.setItem(watchedKey(purchaseId), "1"); } catch { /* 저장 못 해도 화면 흐름은 그대로 */ }
}

function SettledResult({ purchaseId, reveal, race, settlement, stats }: { purchaseId: string; reveal: RaceReveal; race: BlindRace; settlement: Settled; stats: LearningStats | null }) {
  // 처음 보는 경주는 "경주 중 → 시상식 → 결과" 순서로, 이미 봤거나 움직임 줄이기 설정이면 결과부터
  const [phase, setPhase] = useState<"live" | "result">(() =>
    readWatched(purchaseId) || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "result" : "live");
  const [liveKey, setLiveKey] = useState(0);
  const [podiumOpen, setPodiumOpen] = useState(false);

  const byNo = useMemo(() => new Map(reveal.entries.map((e) => [e.no, e])), [reveal]);
  const favRank = useMemo(() => new Map(race.entries.map((e) => [e.no, e.favRank])), [race]);
  const myPicks = useMemo(() => [...new Set(settlement.lines.flatMap((l) => l.bet.picks))].sort((a, b) => a - b), [settlement]);
  const winner = reveal.entries.find((e) => e.pos === 1);

  const hits = settlement.lines.filter((l) => l.reward.outcome === "hit").length;
  const refunds = settlement.lines.filter((l) => l.reward.outcome === "refund").length;
  const headline = hits ? (hits === settlement.lines.length ? "적중했어요!" : `${settlement.lines.length}건 중 ${hits}건 적중!`)
    : refunds === settlement.lines.length ? "환불됐어요" : "아쉽게 빗나갔어요";

  const pickSummary = myPicks.slice(0, 3).map((no) => {
    const e = byNo.get(no);
    return `${no}번${e ? ` ${e.horse}` : ""}은 ${e?.pos ? `${e.pos}위` : e?.status ?? "기록 없음"}`;
  }).join(", ");
  const winnerFav = winner ? favRank.get(winner.no) : null;
  const podiumSummary = myPicks.length
    ? `내가 고른 ${myPicks.slice(0, 3).map((no) => `${no}번은 ${byNo.get(no)?.pos ? `${byNo.get(no)?.pos}위` : byNo.get(no)?.status ?? "-"}`).join(", ")} · ${signed(settlement.netChange)}`
    : undefined;

  const onLiveFinish = useCallback(() => {
    markWatched(purchaseId);
    setPodiumOpen(true);
  }, [purchaseId]);
  const showResult = () => {
    markWatched(purchaseId);
    setPodiumOpen(false);
    setPhase("result");
    window.scrollTo({ top: 0 });
  };
  // 다시보기는 결과 화면이 아니라 경주 중 화면을 처음부터 다시 튼다
  const replay = () => {
    setPodiumOpen(false);
    setLiveKey((k) => k + 1);
    setPhase("live");
  };

  const ranked = [...reveal.entries].sort((a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity) || a.no - b.no);
  const s1fLeader = reveal.entries.find((e) => e.s1fRank === 1);
  const resultClass = settlement.netChange > 0 ? styles.plus : settlement.netChange < 0 ? styles.minus : "";
  const podium = <PodiumModal open={podiumOpen} entries={reveal.entries} favRank={favRank} summary={podiumSummary}
    onClose={phase === "live" ? showResult : () => setPodiumOpen(false)} onReplay={replay} />;

  if (phase === "live") {
    // 시상식 팝업은 경주 중 화면 안에 넣는다. 화면 밖 페이지는 경주 중에 inert라 거기 두면 눌리지 않는다.
    return <LiveRace key={liveKey} reveal={reveal} race={race} bets={settlement.lines.map((l) => l.bet)} myPicks={myPicks}
      onFinish={onLiveFinish} onSkip={showResult}>{podium}</LiveRace>;
  }

  return <>
    <PastSteps current={3} />
    <section className={styles.verdict} aria-labelledby="purchase-result-title">
      <div className={styles.verdictMain}>
        <p className={styles.raceLine}><span className={styles.revealTag}>공개</span>{reveal.date.replaceAll("-", ".")} {race.meet} {reveal.raceNo}경주 · {reveal.raceName}</p>
        <h1 id="purchase-result-title" className={styles.headline}>{headline}</h1>
        <p className={styles.lead}>
          {pickSummary && <>고른 {pickSummary}였어요. </>}
          {winner && <>우승은 {winnerFav ? <><strong>인기 {winnerFav}위</strong>였던 </> : ""}{winner.no}번 {winner.horse}예요.</>}
        </p>
        <div className={styles.verdictActions}>
          <Link className={styles.primary} href="/challenge/past">다음 경주 도전</Link>
          <button type="button" className={styles.secondary} onClick={replay}>다시보기</button>
          {winner && <button type="button" className={styles.secondary} onClick={() => setPodiumOpen(true)}>시상식</button>}
        </div>
      </div>
      <div className={styles.verdictSide}>
        <p className={styles.sideLabel}>이번 경주 손익</p>
        <p className={`${styles.net} ${resultClass}`}>{signed(settlement.netChange)}</p>
        <p className={styles.sideNote}>베팅 {formatPoints(settlement.totalStake)}P · 돌려받음 {formatPoints(settlement.totalReturn)}P</p>
      </div>
    </section>

    <div className={styles.layout}>
      <div className={styles.mainCol}>
        <section className={`bet-panel ${styles.block}`} aria-labelledby="rank-title">
          <h2 id="rank-title" className={styles.h2}>확정 순위</h2>
          <div className="bet-entry-table-wrap"><table className={`bet-entry-table ${styles.rankTable}`}>
            <thead><tr><th scope="col">순위</th><th scope="col">번호</th><th scope="col">마명</th><th scope="col">기수</th><th scope="col">경주 전 인기</th><th scope="col">기록</th><th scope="col">착차</th><th scope="col">마지막 600m</th></tr></thead>
            <tbody>{ranked.map((entry) => {
              const mine = myPicks.includes(entry.no);
              return <tr key={entry.no} className={mine ? styles.mineRow : entry.pos && entry.pos <= 3 ? styles.topRow : undefined}>
                <td className={styles.pos}>{entry.pos ?? entry.status}</td>
                <td><span className={styles.saddle} style={saddleStyle(entry.no)}>{entry.no}</span></td>
                <td className={styles.horse}>{entry.horse}{mine && <span className={styles.mineTag}>내 선택</span>}</td>
                <td>{entry.jockey}</td>
                <td>{favRank.get(entry.no) ? `${favRank.get(entry.no)}위` : "-"}</td>
                <td className={styles.num}>{entry.time == null ? "-" : entry.time.toFixed(1)}</td>
                <td>{entry.pos && entry.pos > 1 ? entry.margin ?? "-" : "-"}</td>
                <td className={styles.num}>{entry.last3f == null ? "-" : entry.last3f.toFixed(1)}</td>
              </tr>;
            })}</tbody>
          </table></div>
        </section>
      </div>

      <aside className={styles.sideCol}>
        <section className={`bet-panel ${styles.block}`} aria-labelledby="mybet-title">
          <h2 id="mybet-title" className={styles.h2}>내 베팅</h2>
          <ul className={styles.betList}>{settlement.lines.map((line) => <li key={line.lineId} className={styles.betItem}>
            <span className={styles.betPicks}>{line.bet.picks.map((no, i) => <span key={`${no}-${i}`} className={styles.saddleSm} style={saddleStyle(no)}>{no}</span>)}</span>
            <span className={styles.betText}><b>{line.bet.pool} · {formatPoints(line.reward.stake)}P</b><small>돌려받음 {formatPoints(line.reward.returnAmount)}P</small></span>
            <span className={`${styles.outcome} ${styles[line.reward.outcome]}`}>{OUTCOME_LABEL[line.reward.outcome]}</span>
          </li>)}</ul>
          <p className={styles.betTotal}><span>합계</span><b>{formatPoints(settlement.totalStake)}P → {formatPoints(settlement.totalReturn)}P</b></p>
        </section>

        {stats && <section className={`${styles.block} ${styles.learn}`} aria-labelledby="learn-title">
          <h2 id="learn-title" className={styles.h2}>이번 경주에서 배울 점</h2>
          {stats.favorite["1"] && <div className={styles.tip}>
            <p className={styles.tipNum}>{stats.favorite["1"].win}%</p>
            <p>인기 1위 말이 실제로 우승하는 비율이에요.{winnerFav ? ` 이번 경주 우승마는 인기 ${winnerFav}위였어요.` : ""}</p>
          </div>}
          <div className={styles.tip}>
            <p className={styles.tipNum}>{stats.s1fLeaderWinPct}%</p>
            <p>출발 200m에서 1위였던 말의 우승 비율이에요.{s1fLeader ? ` 이번 경주는 ${s1fLeader.no}번이 초반 1위였고, 결과는 ${s1fLeader.pos ? `${s1fLeader.pos}위` : s1fLeader.status}였어요.` : ""}</p>
          </div>
        </section>}

        <section className={`bet-panel ${styles.block}`} aria-labelledby="payout-title">
          <h2 id="payout-title" className={styles.h2}>확정 배당</h2>
          <p className={styles.note}>실제 경마에서 맞혔다면 받았을 배수예요. 모의베팅 반환은 1.5배로 고정이에요.</p>
          <dl className={styles.payouts}>{Object.entries(reveal.payouts).map(([pool, payouts]) => <div key={pool} className={styles.payoutRow}>
            <dt>{pool}</dt>
            <dd>{(payouts ?? []).map((p, i) => <span key={i} className={styles.payoutItem}>
              <span>{p.combo.split("-").join(ORDERED_POOLS.has(pool) ? " → " : " + ")}</span><b>{p.odds.toLocaleString("ko-KR", { minimumFractionDigits: 1 })}배</b>
            </span>)}</dd>
          </div>)}</dl>
        </section>
      </aside>
    </div>

    {podium}
  </>;
}
