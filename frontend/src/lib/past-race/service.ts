// 지난 경주 데이터 접근 계층 (백엔드 /api/past-races).
// 브라우저는 같은 출처의 /api(next.config.ts rewrite)로 불러 로그인 쿠키가 함께 간다.
// 서버 컴포넌트에서는 API_URL(기본 http://localhost:8080)로 바로 부른다.
//   getLearningStats → GET /api/past-races/stats
//   countRaces       → GET /api/past-races/count?venue=
//   getBlindRace     → GET /api/past-races/random?venue=&exclude=
//   getBlindRaceById → GET /api/past-races/{id}
//   getRevealById    → GET /api/past-races/{id}/reveal          (로그인 + 그 경주를 구매한 사람만)
//   getPastPurchase  → GET /api/past-races/purchases/{id}       (내 구매 1건의 마권별 정산 결과 + 경주 결과)
// 구매·정산은 POST /api/bet-purchases (raceKind=PAST_BLIND, lib/purchase-api.ts)로 하고 즉시 정산된다.

import type { Bet, BlindRace, LearningStats, PoolKey, RaceReveal, Settlement, Venue } from "./types";

export const DATA_SOURCE_NOTE = "한국마사회 공공데이터 OpenAPI (2023~2026 실제 경주)";

const base = () => typeof window === "undefined"
  ? `${(process.env.API_URL ?? "http://localhost:8080").replace(/\/$/, "")}/api/past-races`
  : "/api/past-races";

export class PastRaceApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PastRaceApiError";
  }
}

/** 404는 null, 그 밖의 실패는 예외 */
async function api<T>(path: string): Promise<T | null> {
  const res = await fetch(`${base()}${path}`, { credentials: "include", headers: { Accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) {
    const message = res.status === 401 ? "로그인이 필요해요."
      : res.status === 403 ? "베팅한 경주의 결과만 볼 수 있어요."
      : `지난 경주 정보를 불러오지 못했어요. (HTTP ${res.status})`;
    throw new PastRaceApiError(message, res.status);
  }
  return (await res.json()) as T;
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) q.set(key, value);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export async function getLearningStats(): Promise<LearningStats> {
  return (await api<LearningStats>("/stats"))!;
}

export async function countRaces(venue?: Venue): Promise<number> {
  return (await api<{ count: number }>(`/count${query({ venue })}`))?.count ?? 0;
}

/** 아직 안 해본 경주 중 하나를 무작위로 고른다. 모두 해봤으면 처음부터 다시. */
export async function getBlindRace(opts: { venue?: Venue; exclude?: string[] } = {}): Promise<BlindRace | null> {
  return api<BlindRace>(`/random${query({ venue: opts.venue, exclude: opts.exclude?.join(",") })}`);
}

export async function getBlindRaceById(id: string): Promise<BlindRace | null> {
  return api<BlindRace>(`/${encodeURIComponent(id)}`);
}

export async function getRevealById(id: string): Promise<RaceReveal | null> {
  return api<RaceReveal>(`/${encodeURIComponent(id)}/reveal`);
}

/** 서버에 저장된 지난 경주 구매 1건 */
export interface PastPurchase {
  purchaseId: string;
  /** 외부 경주 ID (race-123) */
  raceId: string;
  confirmedAt: string;
  totalStake: number;
  totalReturn: number;
  netChange: number;
  balance: number;
  tickets: {
    ticketId: number;
    slotId: number;
    slotOrder: number;
    mode: "INDIVIDUAL" | "COMBINATION";
    betType: string;
    pool: PoolKey;
    /** 고른 출주번호. 순서형 승식은 예측 착순 순서 */
    picks: number[];
    stake: number;
    outcome: "HIT" | "MISS" | "REFUND";
    returnAmount: number;
    odds: number | null;
  }[];
  reveal: RaceReveal;
}

export async function getPastPurchase(purchaseId: string): Promise<PastPurchase | null> {
  return api<PastPurchase>(`/purchases/${encodeURIComponent(purchaseId)}`);
}

/**
 * 예전 화면 안 정산(?legacy=1)용. 정산은 이제 서버 구매(/api/bet-purchases)에서만 하므로 지원하지 않는다.
 * 결과를 미리 볼 수 있던 공개 정산 API를 없앴기 때문이다.
 */
export async function settleRace(_raceId: string, _bets: Bet[]): Promise<Settlement> {
  void _raceId;
  void _bets;
  throw new Error("이 화면에서는 더 이상 정산할 수 없어요. 경주 화면에서 베팅해 주세요.");
}
