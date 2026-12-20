"use client";

import { useEffect, useRef, useState } from "react";
import { beginGoogleLogin } from "@/lib/google-login";
import { currentRaceSlip } from "@/lib/bet-slip";
import { calculateTotalStake, getBetTypeMeta } from "@/lib/betting";
import { validateSlipPurchase, type PurchaseRace } from "@/lib/demoPurchase";
import { createServerPurchase, PurchaseApiError } from "@/lib/purchase-api";
import { pendingPurchaseKey, readPendingPurchase } from "@/lib/pending-purchase";
import { useAuth, useUpdatePointBalance } from "@/components/auth-context";
import type { BetPurchase, BetSlipItem, RaceEntry } from "@/types/racing";
import BetSlip from "./BetSlip";
import SlipDialog from "./SlipDialog";

const points = (value: number) => `${value.toLocaleString()}P`;
type PurchaseRequest = { id: string; raceId: string; items: BetSlipItem[]; submitted: boolean };

export default function PurchaseController({ race, entries, items, onRemove, onPurchased, onBalanceChanged }: {
  race: PurchaseRace; entries: RaceEntry[]; items: BetSlipItem[];
  onRemove: (id: string) => void; onPurchased: (purchase: BetPurchase) => void; onBalanceChanged?: () => void;
}) {
  const user = useAuth();
  const updatePointBalance = useUpdatePointBalance();
  const pendingRequestKey = pendingPurchaseKey(user?.id ?? "anonymous", race.id);
  const [request, setRequest] = useState<PurchaseRequest | null>(null);
  const [requestReady, setRequestReady] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const slipRace = { raceKind: race.raceKind, raceId: race.id };
  const current = currentRaceSlip(items, slipRace);
  const loginRequired = !user || (error instanceof PurchaseApiError && error.status === 401);
  // A submitted request may already have deducted points; let the server resolve its saved ID.
  const validation = request && !request.submitted && user ? validateSlipPurchase(race, entries, request.items, user.pointBalance) : null;
  const totalStake = request ? calculateTotalStake(request.items.flatMap((item) => item.combinations)) : 0;
  const totalCombinations = request?.items.reduce((count, item) => count + item.combinations.length, 0) ?? 0;
  const hasDuplicates = request ? new Set(request.items.flatMap((item) => item.combinations.map((line) => `${line.betType}:${line.selections.map((selection) => selection.horseNo).join("-")}`))).size < totalCombinations : false;

  useEffect(() => {
    // Restore after hydration so sessionStorage does not change the server-rendered markup.
    /* eslint-disable react-hooks/set-state-in-effect */
    setRequestReady(false);
    const saved = user ? readPendingPurchase(user.id, race.id) : null;
    setRequest(saved);
    setDialogOpen(false);
    setError(null);
    setRequestReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pendingRequestKey]);

  function dismissRequest() {
    if (submittingRef.current) return;
    setDialogOpen(false);
    if (!request?.submitted) setRequest(null);
  }

  async function confirm() {
    if (!request || !requestReady || submittingRef.current || validation || loginRequired) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    const submittedRequest = { ...request, submitted: true };
    try {
      sessionStorage.setItem(pendingRequestKey, JSON.stringify(submittedRequest));
      setRequest(submittedRequest);
      let result: Awaited<ReturnType<typeof createServerPurchase>>;
      try {
        result = await createServerPurchase(submittedRequest.raceId, submittedRequest.items, submittedRequest.id);
      } catch (purchaseError) {
        if (!(purchaseError instanceof PurchaseApiError) || purchaseError.code !== "DUPLICATE_TICKETS") throw purchaseError;
        const proceed = window.confirm(`${purchaseError.message}\n\n같은 조합을 다시 구매할까요?`);
        if (!proceed) {
          sessionStorage.removeItem(pendingRequestKey);
          setRequest((current) => current ? { ...current, submitted: false } : current);
          setError(null);
          return;
        }
        result = await createServerPurchase(submittedRequest.raceId, submittedRequest.items, submittedRequest.id, true);
      }
      const { purchase, balance } = result;
      updatePointBalance(balance);
      sessionStorage.removeItem(pendingRequestKey);
      setRequest(null);
      setDialogOpen(false);
      setError(null);
      onPurchased(purchase);
      onBalanceChanged?.();
    } catch (purchaseError) {
      // The purchase API uses these statuses for input and business-rule rejections.
      if (purchaseError instanceof PurchaseApiError && [400, 404, 409].includes(purchaseError.status) && purchaseError.code !== "DUPLICATE_TICKETS") {
        try { sessionStorage.removeItem(pendingRequestKey); } catch {}
        setRequest((current) => current ? { ...current, submitted: false } : current);
      }
      if (purchaseError instanceof PurchaseApiError && purchaseError.status >= 500) {
        try { sessionStorage.setItem(pendingRequestKey, JSON.stringify(submittedRequest)); } catch {}
        setRequest(submittedRequest);
      }
      setError(purchaseError instanceof PurchaseApiError
        ? purchaseError
        : new Error("구매 완료 여부를 확인하지 못했어요. 다시 확인해도 중복 구매되지 않으니 아래 버튼을 눌러 주세요."));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function clearSlip() {
    if (!request || !request.submitted || submitting) return;
    const confirmed = window.confirm("슬립 초기화는 서버에 접수된 구매를 취소하지 않습니다. 이 요청을 보관한 채 현재 슬립만 비울까요?");
    if (!confirmed) return;
    for (const item of request.items) onRemove(item.id);
    try {
      const [summaryResponse, userResponse] = await Promise.all([
        fetch(`/api/bet-purchases/summary?raceId=${encodeURIComponent(request.raceId)}`, { credentials: "include", cache: "no-store" }),
        fetch("/api/users/me", { credentials: "include", cache: "no-store" }),
      ]);
      if (userResponse.ok) {
        const me = await userResponse.json() as { pointBalance?: number };
        if (typeof me.pointBalance === "number") updatePointBalance(me.pointBalance);
      }
      if (summaryResponse.ok) onBalanceChanged?.();
    } catch { onBalanceChanged?.(); }
    setDialogOpen(false);
  }

  return <>
    {request?.submitted && !dialogOpen && <p className="bet-muted" role="status">구매가 완료됐는지 아직 확인되지 않았어요. 같은 요청으로 다시 확인할 수 있습니다. <button className="bet-button" type="button" onClick={() => setDialogOpen(true)}>구매 상태 확인</button></p>}
    {request?.submitted && <p className="bet-muted" role="status">슬립 초기화는 서버 구매를 취소하지 않습니다. 이 요청은 결과 확인 전까지 보관됩니다.</p>}
    <BetSlip race={slipRace} items={current} onRemove={onRemove}
      onPurchase={() => {
        if (!requestReady) return;
        if (request) { setDialogOpen(true); return; }
        setError(null);
        setRequest({ id: crypto.randomUUID(), raceId: race.id, items: structuredClone(current), submitted: false });
        setDialogOpen(true);
      }}
      isInvalid={(item) => !user || !!validateSlipPurchase(race, entries, [item], user?.pointBalance ?? 0)} />
    <SlipDialog open={dialogOpen && !!request} title={request?.submitted ? "구매 상태 확인" : "구매 확인"} onClose={dismissRequest} className="bet-purchase-dialog">
      {request && <>
        {loginRequired && <div className="bet-login-prompt" role="status"><p>로그인하면 계정 포인트로 구매할 수 있어요.</p><button className="bet-button bet-login-cta" type="button" onClick={() => beginGoogleLogin(`${window.location.pathname}${window.location.search}${window.location.hash}`)}><span aria-hidden="true">G</span> Google 계정으로 로그인</button></div>}
        <section className="bet-purchase-summary" aria-label="구매 요약">
          <p>{request.items.length}슬롯 <span>·</span> {totalCombinations}개 조합</p>
          <strong>{points(totalStake)}</strong>
        </section>
        <div className="bet-purchase-items" aria-label="구매 항목 목록">
          {request.items.map((item) => {
            const itemTotal = calculateTotalStake(item.combinations);
            return <article className="bet-purchase-item" key={item.id}>
              <div className="bet-purchase-item-info">
                <h3>슬롯 {request.items.indexOf(item) + 1} · {getBetTypeMeta(item.betType).label} <span>·</span> {item.mode === "combination" ? "조합" : "개별"}</h3>
                <p>{item.combinations.length}조합 <span>·</span> 조합당 {points(item.combinations[0]?.unitStake ?? 0)}</p>
                <div className="bet-purchase-combinations" aria-label="구매 조합">{item.combinations.map((line) => <span className="bet-purchase-combination-chip" key={line.lineId}>{line.selections.map(({ horseNo }) => horseNo).join("-")}</span>)}</div>
              </div>
              <strong className="bet-purchase-item-total">{points(itemTotal)}</strong>
            </article>;
          })}
        </div>
        <div className="bet-purchase-notices">
          <p>{race.raceKind === "pastBlind"
            ? "맞힌 조합은 베팅 금액의 1.5배를 돌려받아요(원금 포함). 구매 후 바로 결과를 확인할 수 있어요."
            : "맞힌 조합은 베팅 금액의 2배를 돌려받아요(원금 포함). 경주 결과가 확정되면 확인할 수 있어요."}</p>
          <p>맞히지 못한 조합은 포인트를 돌려받지 못해요. 출전취소 등으로 환불되는 조합은 베팅 금액을 그대로 돌려받아요.</p>
          {hasDuplicates && <p>같은 조합을 여러 번 담았다면 각각 별도로 구매돼요.</p>}
        </div>
        {(error || validation) && <p role="alert" className="bet-purchase-error">{error?.message ?? validation}</p>}
        <div className="bet-slip-actions bet-purchase-actions"><button className="bet-horse-dialog-close" type="button" disabled={submitting} onClick={dismissRequest}>취소</button>
          {request.submitted && <button className="bet-horse-dialog-close" type="button" disabled={submitting} onClick={() => void clearSlip()}>슬립 초기화</button>}
          <button className="bet-button" type="button" disabled={submitting || loginRequired || !!validation} onClick={confirm}>{submitting ? "확인 중…" : loginRequired ? "로그인 필요" : request.submitted ? "구매 상태 다시 확인" : `${points(totalStake)} 구매 확정`}</button></div>
      </>}
    </SlipDialog>
  </>;
}
