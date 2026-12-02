"use client";

import type { BetPurchase, BetSlipItem } from "@/types/racing";

const apiBase = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

export async function createServerPurchase(raceId: string, items: BetSlipItem[], requestId: string): Promise<{ purchase: BetPurchase; balance: number }> {
  const lines = items.flatMap((item) => item.combinations.map((line) => ({
    lineId: line.lineId,
    betType: line.betType,
    unitStake: line.unitStake,
    selections: line.selections.map(({ horseNo, position }) => ({ horseNo, position: position ?? null })),
  })));
  const response = await fetch(`${apiBase}/api/bet-purchases`, {
    method: "POST", credentials: "include", cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ requestId, raceId: Number(raceId), raceKind: "UPCOMING", lines }),
  });
  if (!response.ok) {
    let message = "구매를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    try { const body = await response.json() as { detail?: string; message?: string }; message = body.detail ?? body.message ?? message; } catch {}
    throw new Error(response.status === 401 ? "로그인 후 구매할 수 있습니다." : message);
  }
  const saved = await response.json() as { id: string; raceId: number; totalStake: number; confirmedAt: string; balance: number; lines: typeof lines; resultStatus: "PENDING" };
  const purchaseLines = items.flatMap((item) => item.combinations.map((line) => ({ ...line, raceId, raceKind: item.raceKind, slipItemId: item.id, mode: item.mode, groupId: item.groupId })));
  return { balance: saved.balance, purchase: {
    id: saved.id, raceId: String(saved.raceId), raceKind: "upcoming",
    mode: new Set(items.map(({ mode }) => mode)).size > 1 ? "mixed" : items[0].mode,
    items: structuredClone(items), lines: purchaseLines, combinations: purchaseLines,
    totalStake: saved.totalStake, confirmedAt: saved.confirmedAt, resultStatus: "pending",
  } };
}
