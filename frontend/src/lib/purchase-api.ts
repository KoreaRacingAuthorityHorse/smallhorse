"use client";

import type { BetPurchase, BetSlipItem } from "@/types/racing";

// Browser requests use the same-origin Next rewrite so production uses API_URL without exposing it.
const apiBase = "";

export class PurchaseApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly duplicates: { existingTicketId: number; existingStake: number; betType: string }[] = []) {
    super(message);
    this.name = "PurchaseApiError";
  }
}

export type PurchaseQuery = {
  page?: number; size?: number; from?: string; to?: string; dateBasis?: "PURCHASE" | "RACE"; meetCode?: number;
  betType?: string; resultStatus?: "ALL" | "PENDING";
  settlementStatus?: "ALL" | "PENDING" | "COMPLETED";
  sort?: "RECENT" | "OLDEST" | "AMOUNT";
  includeCombinations?: boolean;
};

export async function getServerPurchases(query: PurchaseQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined) params.set(key, String(value)); });
  const response = await fetch(`${apiBase}/api/bet-purchases?${params}`, { credentials: "include", cache: "no-store", signal });
  if (!response.ok) throw new Error("구매 내역을 불러오지 못했습니다.");
  return response.json();
}

export async function getServerPurchaseSummary(query: Omit<PurchaseQuery, "page" | "size" | "sort"> = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined) params.set(key, String(value)); });
  const response = await fetch(`${apiBase}/api/bet-purchases/summary?${params}`, { credentials: "include", cache: "no-store", signal });
  if (!response.ok) throw new Error("구매 요약을 불러오지 못했습니다.");
  return response.json();
}

export async function getServerPurchaseDetail(purchaseId: string, signal?: AbortSignal) {
  const response = await fetch(`${apiBase}/api/bet-purchases/${encodeURIComponent(purchaseId)}`, { credentials: "include", cache: "no-store", signal });
  if (!response.ok) throw new Error("구매 상세를 불러오지 못했습니다.");
  return response.json();
}

/** 화면의 경주 ID → 서버 race_id. 지난 경주는 race-123 형식이다 */
export function serverRaceId(raceId: string) {
  const match = /^(?:race-)?(\d+)$/.exec(raceId);
  if (!match) throw new PurchaseApiError("경주 정보를 확인할 수 없어요.", 400);
  return Number(match[1]);
}

export async function createServerPurchase(raceId: string, items: BetSlipItem[], purchaseId: string, allowDuplicateTickets = false): Promise<{ purchase: BetPurchase; balance: number }> {
  const raceKind = items[0]?.raceKind ?? "upcoming";
  const slots = items.map((item, slotIndex) => ({
    slotOrder: slotIndex + 1,
    mode: item.mode === "combination" ? "COMBINATION" : "INDIVIDUAL",
    tickets: item.combinations.map((line, ticketIndex) => ({
      ticketOrder: ticketIndex + 1, betType: line.betType, unitStake: line.unitStake,
      selections: line.selections.map(({ horseNo, position }) => ({ horseNo, position: position ?? null })),
    })),
  }));
  const response = await fetch(`${apiBase}/api/bet-purchases`, {
    method: "POST", credentials: "include", cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ purchaseId, raceId: serverRaceId(raceId), raceKind: raceKind === "pastBlind" ? "PAST_BLIND" : "UPCOMING", slots, allowDuplicateTickets }),
  });
  if (!response.ok) {
    let message = "구매를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    let code: string | undefined;
    let duplicates: PurchaseApiError["duplicates"] = [];
    try {
      const body = await response.json() as { detail?: string; message?: string; code?: string; duplicates?: PurchaseApiError["duplicates"] };
      message = body.detail ?? body.message ?? message;
      code = body.code;
      duplicates = body.duplicates ?? [];
      if (code === "DUPLICATE_TICKETS" && duplicates.length) {
        message = `이미 구매한 동일 조합 ${duplicates.length}개가 있습니다. 기존 티켓 금액: ${duplicates.map(({ existingStake }) => `${existingStake.toLocaleString()}P`).join(", ")}.`;
      }
    } catch {}
    throw new PurchaseApiError(response.status === 401 ? "로그인 후 구매할 수 있습니다." : message, response.status, code, duplicates);
  }
  const saved = await response.json() as { purchaseId: string; raceId: number; totalStake: number; confirmedAt: string; balance: number; resultStatus: "PENDING" | "SETTLED" };
  const purchaseLines = items.flatMap((item) => item.combinations.map((line) => ({ ...line,
    ticketId: item.id,
    raceId, raceKind: item.raceKind, slipItemId: item.id, mode: item.mode, groupId: item.groupId,
  })));
  return { balance: saved.balance, purchase: {
    // 지난 경주는 화면에서 쓰는 경주 ID(race-123)를 그대로 둔다
    id: saved.purchaseId, raceId: raceKind === "pastBlind" ? raceId : String(saved.raceId), raceKind,
    mode: new Set(items.map(({ mode }) => mode)).size > 1 ? "mixed" : items[0].mode,
    items: structuredClone(items), lines: purchaseLines, combinations: purchaseLines,
    totalStake: saved.totalStake, confirmedAt: saved.confirmedAt, resultStatus: "pending",
  } };
}
