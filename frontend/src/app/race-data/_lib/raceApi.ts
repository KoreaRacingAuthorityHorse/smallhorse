/* 경주 탭이 쓰는 백엔드 API(GET /api/races/**) 타입, 호출 훅, 표시용 헬퍼.
   /api/* 는 next.config.ts 의 rewrites 로 Spring 백엔드에 전달된다. */

import { useEffect, useState } from "react";

/* ---- API 응답 (backend: com.trackon.smallhorse.race.RaceDtos) ---- */

export type RaceStatus = "SCHEDULED" | "FINISHED" | "CANCELLED";

export type RaceDates = { min: string | null; max: string | null; dates: string[] };

export type RaceSummary = {
  raceId: number; raceNo: number; startTime: string | null; status: RaceStatus;
  raceName: string | null; distance: number; grade: string | null; entryCount: number;
};

export type Conditions = {
  raceName: string | null; distance: number; grade: string | null; startTime: string | null;
  ageCond: string | null; weightRule: string | null; originCond: string | null; prize1st: number | null;
  trackState: string | null; waterPct: number | null; weather: string | null;
};

export type Entry = {
  chulNo: number; horseNo: string; horseName: string; jockey: string | null; trainer: string | null;
  owner: string | null; sex: string | null; age: number | null; birthCountry: string | null; rating: number | null;
  carriedKg: number | null; bodyWeightKg: number | null; bodyWeightDelta: number | null; equipment: string | null;
  status: string; statusName: string; finishPos: number | null; finishTime: string | null; margin: string | null;
  winOdds: number | null; placeOdds: number | null;
  /** 구간(S1F, 3C, G1F ...) 통과 순위. 순위를 알 수 없으면 null */
  passOrder: Record<string, number | null>;
  jockeyNo: string | null; trainerNo: string | null;
};

export type RaceDetail = {
  raceId: number; meetCode: number; meetName: string; date: string; raceNo: number; status: RaceStatus;
  conditions: Conditions; entries: Entry[];
  /** 이 경주에 구간 순위가 있는 지점(달리는 순서) */
  checkpoints: string[];
  /** 배당을 볼 수 있는 승식 */
  oddsPools: Pool[];
};

export type OddsRow = { combination: string; odds: number };

export const racesApi = {
  dates: (meet: number) => `/api/races/dates?meet=${meet}`,
  list: (meet: number, date: string) => `/api/races?meet=${meet}&date=${date}`,
  detail: (raceId: number) => `/api/races/${raceId}`,
  odds: (raceId: number, pool: Pool, limit = 10) => `/api/races/${raceId}/odds?pool=${pool}&limit=${limit}`,
};

/* ---- 호출 훅 ---- */

const cache = new Map<string, unknown>();

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`요청에 실패했어요 (${res.status})`);
  return (await res.json()) as T;
}

/**
 * GET 한 번을 부르고 결과를 세션 동안 기억한다. url 이 null 이면 아무것도 하지 않는다.
 * 같은 url 을 다시 쓰면 네트워크 없이 바로 돌려준다.
 */
export function useApi<T>(url: string | null, keepPrevious = false) {
  const [state, setState] = useState<{ url: string | null; data?: T; error?: Error }>({ url: null });
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState<T>();

  useEffect(() => {
    if (!url || cache.has(url)) return;
    const ac = new AbortController();
    fetchJson<T>(url, ac.signal).then(
      (data) => { cache.set(url, data); setState({ url, data }); },
      (error: Error) => { if (!ac.signal.aborted) setState({ url, error }); },
    );
    return () => ac.abort();
  }, [url, attempt]);

  const cached = url ? (cache.get(url) as T | undefined) : undefined;
  const settled = state.url === url;
  const fresh = cached ?? (settled ? state.data : undefined);
  // 새 데이터가 오기 전까지 이전 데이터를 그대로 보여줘 화면이 비었다 채워지며 깜빡이지 않게 한다
  if (keepPrevious && fresh && fresh !== last) setLast(fresh);
  const data = fresh ?? (keepPrevious && url ? last : undefined);
  const error = !fresh && settled ? state.error : undefined;
  return {
    data,
    error,
    /** 이전 데이터를 보여주는 중 (새 데이터를 불러오는 동안) */
    stale: !fresh && data !== undefined && !error,
    loading: url !== null && !data && !error,
    retry: () => { setState({ url: null }); setAttempt((a) => a + 1); },
  };
}

/* ---- 승식 ---- */

export type Pool = "WIN" | "PLACE" | "QUINELLA" | "QUINELLA_PLACE" | "EXACTA" | "TRIO" | "TRIFECTA";
export const POOLS: Record<Pool, string> = {
  WIN: "단승", PLACE: "연승", QUINELLA: "복승", QUINELLA_PLACE: "복연승", EXACTA: "쌍승", TRIO: "삼복승", TRIFECTA: "삼쌍승",
};
export const POOL_ORDER = Object.keys(POOLS) as Pool[];
export const isOrderedPool = (p: Pool) => p === "EXACTA" || p === "TRIFECTA";

/* ---- 날짜 (ISO yyyy-MM-dd 문자열. 사전순이 날짜순이다) ---- */

export const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export const fmtD = (d: string) =>
  `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일 (${WEEK[new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay()]})`;

/** d 이전(같은 날 포함) 중 가장 가까운 경주일. 없으면 가장 이른 경주일. dates 는 오름차순. */
export function nearDate(dates: readonly string[], d: string): string | undefined {
  let lo = 0, hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= d) lo = mid + 1; else hi = mid;
  }
  return dates[lo - 1] ?? dates[0];
}

/** 이전(-1)·다음(1) 경주일. 없으면 null. */
export function stepDate(dates: readonly string[], d: string, dir: 1 | -1): string | null {
  const i = dates.indexOf(d);
  return i < 0 ? null : (dates[i + dir] ?? null);
}

/* ---- 표시 ---- */

export const ORIGIN: Record<string, string> = { 국: "국산", 혼: "혼합", 제: "제주산" };
export const WEATHER_ICON: Record<string, string> = { 맑음: "☀️", 흐림: "☁️", 비: "🌧️", 눈: "❄️", 안개: "🌫️", 강풍: "💨" };

/** 출전하지 못했거나 경주가 열리지 않은 상태 */
export const NON_STARTER = new Set(["SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID"]);

/** 도착차: "1¾" → "1¾마신", "목"·"코"·"머리"는 그대로 */
export const marginText = (m: string | null) => (!m ? "-" : /^[0-9½¼¾]+$/.test(m) ? `${m}마신` : m);

/* ---- 기수·조교사 (backend: com.trackon.smallhorse.racedata.dto.PeopleDtos) ---- */

export type Person = {
  no: string; name: string; meet: string | null; age: number | null;
  starts: number; wins: number; seconds: number; thirds: number; starts1y: number; wins1y: number;
  /** 최근 경기 기록이 있는지 (결과가 나온 경주 출주 이력) */
  hasRecent: boolean;
};
export type RecentRun = { date: string; meet: string | null; meetCode: number | null; raceNo: number; horseName: string; finishPos: number | null };
export type PersonType = "jk" | "tr";

export type PersonStat = { starts: number; wins: number; seconds: number; thirds: number };
/** avgRate: 같은 조건에서 출주 수가 비슷한 사람들의 평균 승률(%) */
export type PersonBucket = { label: string; starts: number; wins: number; top3: number; avgRate: number | null };
export type PersonDetail = {
  no: string; name: string; meet: string | null; age: number | null; part: string | null;
  debutDate: string | null; careerYears: number | null;
  /** 기승 가능 최저 중량(kg). 기수만 있다 */
  carryKgMin: number | null;
  total: PersonStat; year: PersonStat;
  /** 첫 출주 달부터 마지막 출주 달까지, 오래된 달부터 */
  monthly: { month: string; starts: number; wins: number; days: number }[];
  byDistance: PersonBucket[]; byPopularity: PersonBucket[];
  /** 단승 100원씩 걸었을 때 회수율(%). 배당이 있는 출주가 없으면 rate 는 null */
  roi: { bets: number; rate: number | null };
  topHorses: { no: string; name: string; starts: number; wins: number; top3: number }[];
};

export const peopleApi = {
  list: (type: PersonType) => (type === "jk" ? "/api/jockeys" : "/api/trainers"),
  detail: (type: PersonType, no: string) => `${peopleApi.list(type)}/${encodeURIComponent(no)}`,
  recent: (type: PersonType, no: string) => `${peopleApi.list(type)}/${encodeURIComponent(no)}/recent`,
};

/* ---- 경주마 (backend: com.trackon.smallhorse.racedata.dto.HorseDtos) ---- */

export type HorseSummary = {
  no: string; name: string; meet: string | null; sex: string | null; age: number | null; grade: string | null;
  trainer: string | null; starts: number; wins: number; seconds: number; thirds: number; starts1y: number; prize: number;
};
export type HorseStat = { starts: number; wins: number; seconds: number; thirds: number };
export type HorseCondition = {
  date: string; meet: string | null; raceNo: number; equipment: string[];
  bleedingCount: number; lastBleedingDate: string | null; treatments: { date: string; name: string }[];
};
export type HorseRun = {
  date: string; meet: string | null; meetCode: number | null; raceNo: number; distance: number | null; finishPos: number | null;
  jockey: string | null; time: string | null; bodyWeightKg: number | null;
};
export type HorseDetail = {
  no: string; name: string; nameEn: string | null; meet: string | null; sex: string | null; age: number | null;
  birthDate: string | null; grade: string | null; origin: string | null; trainer: string | null; owner: string | null;
  sire: string | null; dam: string | null; purchase: string | null; prize: number;
  total: HorseStat; year: HorseStat; sixMonths: HorseStat;
  /** 가장 최근 출전 기준. 출전 기록이 없으면 null */
  condition: HorseCondition | null;
  recent: HorseRun[];
};

export const horseApi = {
  list: "/api/horses",
  detail: (no: string) => `/api/horses/${encodeURIComponent(no)}`,
};
