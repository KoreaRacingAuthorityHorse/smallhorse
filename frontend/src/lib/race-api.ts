import type { Race, RaceEntry, RaceStatus, TrackCode, RecentRace, Career, RaceDataEntryDetails } from "@/types/racing";

type ApiRace = {
  raceKey: string;
  venue: string;
  raceDate: string;
  raceNo: number;
  scheduledStart: string | null;
  distanceM: number;
  grade: string | null;
  status: string;
  entryCount: number;
  starterCount: number;
  finalResult?: boolean;
};

type ApiRaceList = {
  availability: { earliestDate: string | null; latestDate: string | null };
  races: { content: ApiRace[]; totalElements: number; totalPages: number; number: number; size: number };
};

type ApiRaceDataEntry = RaceDataEntryDetails & { horseNo: number; horseId: string | null; horseName: string; jockeyName: string | null; trainerName: string | null; ownerName: string | null; entryStatus: string; entryStatusName: string; selectable: boolean; carriedKg: number | null; equipment: string | null; finishPosition: number | null; finishTime: number | null; margin: string | null; winOdds: number | null; s1fTime: number | null; last3fTime: number | null; last1fTime: number | null; checkpoints: Array<{ code: string; sequence: number | null; metersFromStart: number | null; passRank: number | null; cumulativeTime: number | null }> };

export type ApiRaceData = {
  race: ApiRace & { name: string; ageCondition: string | null; sexCondition: string | null; weightRule: string | null; weather: string | null; trackState: string | null; waterPct: number | null; finalResult: boolean };
  entries: ApiRaceDataEntry[];
  splits: Array<{ furlong: number; meters: number; splitTime: number | null; cumulativeTime: number | null }>;
  cornerOrders: Array<{ checkpoint: string; order: string }>;
  payouts: Array<{ poolCode: string; poolName: string; hitNo: number | null; combination: string; odds: number | null }>;
};

export type ApiProfile = { type: string; id: string; name: string; nameEn: string | null; meetCode: number | null; sex: string | null; birthDate: string | null; active: boolean | null; rating: number | null; startsTotal: number | null; winsTotal: number | null; secondsTotal: number | null; thirdsTotal: number | null; startsLastYear: number | null; winsLastYear: number | null; winRateTotal: number | null; winRateLastYear: number | null; prizeTotal: number | null; statsAt: string | null };

type ApiEntry = {
  horseNo: number;
  horseName: string;
  jockeyName: string | null;
  entryStatus: string;
  entryStatusName: string;
  selectable: boolean;
  winOdds: number | null;
  carriedKg: number | null;
  recentRaces?: RecentRace[];
  runningStyle?: RaceEntry["runningStyle"];
  runningStyleSampleCount?: number;
  runningStyleMedianEarlyPosition?: number | null;
  runningStyleUnavailableReason?: RaceEntry["runningStyleUnavailableReason"];
  career?: Career;
};

export type ApiRaceDetail = { race: ApiRace; entries: ApiEntry[] };

const apiBase = (typeof window === "undefined"
  ? process.env.RACE_API_BASE_URL ?? process.env.NEXT_PUBLIC_RACE_API_BASE_URL
  : process.env.NEXT_PUBLIC_RACE_API_BASE_URL) ?? "http://localhost:8080";
const normalizedApiBase = apiBase.replace(/\/$/, "");

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${normalizedApiBase}${path}`, { cache: "no-store" });
  if (!response.ok) {
    const error = new Error(response.status === 404 ? "경주를 찾을 수 없습니다." : "경주 정보를 불러오지 못했습니다.");
    Object.assign(error, { status: response.status });
    throw error;
  }
  return response.json() as Promise<T>;
}

function trackCode(venue: string): TrackCode {
  if (venue === "서울") return "SEOUL";
  if (venue === "제주") return "JEJU";
  return "BUSAN";
}

function mapStatus(status: string): RaceStatus {
  return status === "FINISHED" || status === "CANCELLED" ? status : "SCHEDULED";
}

export function mapApiRace(race: ApiRace): Race {
  return {
    id: race.raceKey,
    trackCode: trackCode(race.venue),
    raceDate: race.raceDate,
    raceNo: race.raceNo,
    startTime: race.scheduledStart ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(race.scheduledStart)) : "미정",
    distance: race.distanceM,
    status: mapStatus(race.status),
    className: race.grade ?? "경주 조건 미제공",
    image: "race-a.jpg",
    entryCount: race.entryCount,
  };
}

export function mapApiEntries(raceId: string, entries: ApiEntry[]): RaceEntry[] {
  return entries.map((entry) => ({
    raceId,
    horseNo: entry.horseNo,
    horseName: entry.horseName,
    jockeyName: entry.jockeyName ?? "미정",
    scratched: !entry.selectable,
    odds: entry.winOdds,
    entryStatus: entry.entryStatus,
    entryStatusName: entry.entryStatusName,
    selectable: entry.selectable,
    carriedKg: entry.carriedKg,
    recentRaces: entry.recentRaces ?? [],
    runningStyle: entry.runningStyle ?? null,
    runningStyleSampleCount: entry.runningStyleSampleCount ?? 0,
    runningStyleMedianEarlyPosition: entry.runningStyleMedianEarlyPosition ?? null,
    runningStyleUnavailableReason: entry.runningStyleUnavailableReason ?? "NO_CHECKPOINT_DATA",
    career: entry.career ?? { horse: null, jockey: null, trainer: null },
  }));
}

export function mapApiRaceDataEntries(raceId: string, entries: ApiRaceDataEntry[]): RaceEntry[] {
  return entries.map((entry) => ({
    raceId,
    horseNo: entry.horseNo,
    horseName: entry.horseName,
    jockeyName: entry.jockeyName ?? "未定",
    scratched: !entry.selectable,
    odds: entry.winOdds,
    entryStatus: entry.entryStatus,
    entryStatusName: entry.entryStatusName,
    selectable: entry.selectable,
    carriedKg: entry.carriedKg,
    sex: entry.sex,
    age: entry.age,
    birthCountry: entry.birthCountry,
    rating: entry.rating,
    bodyWeightKg: entry.bodyWeightKg,
    bodyWeightDelta: entry.bodyWeightDelta,
    popularityRank: entry.popularityRank,
    placeOdds: entry.placeOdds,
  }));
}

export async function getRaceDetail(raceKey: string) {
  const response = await request<ApiRaceDetail>(`/api/races/${encodeURIComponent(raceKey)}`);
  const race = mapApiRace(response.race);
  return { race, entries: mapApiEntries(race.id, response.entries) };
}

export async function getRaceList(status?: string, filters: { fromDate?: string; toDate?: string; meet?: number; page?: number; size?: number } = {}) {
  const query = new URLSearchParams({ page: String(filters.page ?? 0), size: String(filters.size ?? 100) });
  if (status) query.set("status", status);
  const today = new Date();
  const dateOffset = (days: number) => {
    const value = new Date(today);
    value.setDate(value.getDate() + days);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
  };
  query.set("fromDate", filters.fromDate ?? dateOffset(-30));
  query.set("toDate", filters.toDate ?? dateOffset(30));
  if (filters.meet) query.set("meet", String(filters.meet));
  const response = await request<ApiRaceList>(`/api/races?${query.toString()}`);
  return {
    races: response.races.content.map(mapApiRace),
    availability: response.availability,
    totalElements: response.races.totalElements,
    totalPages: response.races.totalPages,
  };
}

export function getRaceData(raceKey: string) {
  return request<ApiRaceData>(`/api/races/${encodeURIComponent(raceKey)}/data`);
}

export async function searchProfiles(kind: "horses" | "jockeys" | "trainers", query: string, meet?: number, sort = "winRate") {
  const params = new URLSearchParams({ page: "0", size: "50", sort, direction: "desc" });
  if (query.trim()) params.set("query", query.trim());
  if (meet) params.set("meet", String(meet));
  const response = await request<{ results: { content: ApiProfile[]; totalElements: number; totalPages: number } }>(`/api/${kind}?${params}`);
  return response.results;
}

export async function getProfile(kind: "horses" | "jockeys" | "trainers", id: string) {
  return request<{ profile: ApiProfile; attributes: Record<string, unknown> }>(`/api/${kind}/${encodeURIComponent(id)}`);
}
