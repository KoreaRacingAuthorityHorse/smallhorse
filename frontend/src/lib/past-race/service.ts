// 지난 경주 데이터 접근 계층.
// NEXT_PUBLIC_API_URL 이 있으면 백엔드(/api/past-races, 마사회 실제 경주 약 9,400개)를 부르고,
// 없으면 더미 JSON(src/data/mock/past-races.json, 20경주)을 읽는다. 화면 코드는 어느 쪽이든 그대로다.
//   getLearningStats → GET  /api/past-races/stats
//   countRaces       → GET  /api/past-races/count?venue=
//   getBlindRace     → GET  /api/past-races/random?venue=&exclude=
//   getBlindRaceById → GET  /api/past-races/{id}
//   getRevealById    → GET  /api/past-races/{id}/reveal
//   settleRace       → POST /api/past-races/{id}/settle  { bets }
// 주의: 더미 단계에서는 결과 데이터가 브라우저 번들에 함께 들어간다.

import mock from "@/data/mock/past-races.json";
import { settleBet } from "./settle";
import type { Bet, BlindRace, LearningStats, RaceReveal, Settlement, Venue } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
const BASE = API_URL ? `${API_URL}/api/past-races` : null;

export const DATA_SOURCE_NOTE = BASE ? "한국마사회 공공데이터 OpenAPI (2023~2026 실제 경주)" : mock.source;

/** 404는 null, 그 밖의 실패는 예외 */
async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`지난 경주 API 오류 (${res.status}) ${detail}`.trim());
  }
  return (await res.json()) as T;
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) q.set(key, value);
  const s = q.toString();
  return s ? `?${s}` : "";
}

// ---- 더미 데이터 ----

interface MockRace {
  id: string;
  blind: Omit<BlindRace, "id">;
  reveal: RaceReveal;
}

const RACES = mock.races as unknown as MockRace[];

// ---- 공개 함수 ----

export async function getLearningStats(): Promise<LearningStats> {
  if (BASE) return (await api<LearningStats>("/stats"))!;
  return mock.stats as LearningStats;
}

export async function countRaces(venue?: Venue): Promise<number> {
  if (BASE) return (await api<{ count: number }>(`/count${query({ venue })}`))?.count ?? 0;
  return RACES.filter((r) => !venue || r.blind.meet === venue).length;
}

/** 아직 안 해본 경주 중 하나를 무작위로 고른다. 모두 해봤으면 처음부터 다시. */
export async function getBlindRace(opts: { venue?: Venue; exclude?: string[] } = {}): Promise<BlindRace | null> {
  if (BASE) return api<BlindRace>(`/random${query({ venue: opts.venue, exclude: opts.exclude?.join(",") })}`);
  const pool = RACES.filter((r) => !opts.venue || r.blind.meet === opts.venue);
  if (!pool.length) return null;
  const fresh = pool.filter((r) => !opts.exclude?.includes(r.id));
  const list = fresh.length ? fresh : pool;
  const race = list[Math.floor(Math.random() * list.length)];
  return { id: race.id, ...race.blind };
}

export async function getBlindRaceById(id: string): Promise<BlindRace | null> {
  if (BASE) return api<BlindRace>(`/${encodeURIComponent(id)}`);
  const race = RACES.find((item) => item.id === id);
  return race ? { id: race.id, ...race.blind } : null;
}

export async function getRevealById(id: string): Promise<RaceReveal | null> {
  if (BASE) return api<RaceReveal>(`/${encodeURIComponent(id)}/reveal`);
  const race = RACES.find((item) => item.id === id);
  return race ? race.reveal : null;
}

export async function settleRace(raceId: string, bets: Bet[]): Promise<Settlement> {
  if (BASE) {
    const settled = await api<Settlement>(`/${encodeURIComponent(raceId)}/settle`, {
      method: "POST",
      body: JSON.stringify({ bets }),
    });
    if (!settled) throw new Error(`경주를 찾을 수 없어요: ${raceId}`);
    return settled;
  }
  const race = RACES.find((r) => r.id === raceId);
  if (!race) throw new Error(`경주를 찾을 수 없어요: ${raceId}`);
  const settled = bets.map((bet) => ({ bet, outcome: settleBet(bet, race.reveal) }));
  return {
    reveal: race.reveal,
    bets: settled,
    totalStake: bets.reduce((a, b) => a + b.stake, 0),
    totalPayout: settled.reduce((a, s) => a + s.outcome.payout, 0),
  };
}
