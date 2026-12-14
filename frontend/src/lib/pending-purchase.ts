import type { BetSlipItem } from "@/types/racing";

export type PendingPurchaseRequest = { id: string; raceId: string; items: BetSlipItem[]; submitted: true };

export function pendingPurchaseKey(userId: number | string, raceId: string) {
  return `trackon:pending-purchase:${userId}:${raceId}`;
}

export function readPendingPurchase(userId: number | string, raceId: string, storage: Storage = sessionStorage): PendingPurchaseRequest | null {
  try {
    const value = JSON.parse(storage.getItem(pendingPurchaseKey(userId, raceId)) ?? "null") as Partial<PendingPurchaseRequest> | null;
    if (!value || value.raceId !== raceId || value.submitted !== true || typeof value.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id) ||
      !Array.isArray(value.items) || !value.items.length ||
      !value.items.every((item) => item && item.raceId === raceId && (item.raceKind === "upcoming" || item.raceKind === "pastBlind") && Array.isArray(item.combinations) && item.combinations.length > 0)) return null;
    return value as PendingPurchaseRequest;
  } catch { return null; }
}
