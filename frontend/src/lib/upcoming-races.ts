import type { Race, RaceConditions, RaceEntry, RaceStatus, TrackCode } from "@/types/racing";
import type { BlindEntry, RunningStyle } from "@/lib/past-race/types";

type ApiRaceSummary = {
  raceId: number;
  raceNo: number;
  startTime: string | null;
  status: string;
  raceName: string | null;
  distance: number;
  grade: string | null;
  entryCount: number;
};

type ApiRaceDates = { min: string | null; max: string | null; dates: string[] };
type ApiConditions = {
  raceName: string | null; distance: number; grade: string | null; startTime: string | null;
  ageCond: string | null; weightRule: string | null; originCond: string | null; prize1st: number | null;
  trackState: string | null; waterPct: number | null; weather: string | null;
};
type ApiEntry = {
  chulNo: number; horseNo: string; horseName: string; jockey: string | null; trainer: string | null;
  owner: string | null; sex: string | null; age: number | null; birthCountry: string | null; rating: number | null;
  carriedKg: number | null; bodyWeightKg: number | null; bodyWeightDelta: number | null; equipment: string | null;
  status: string; statusName: string; finishPos: number | null; finishTime: string | null; margin: string | null;
  winOdds: number | null; placeOdds: number | null; passOrder: Record<string, number | null>;
};
type ApiRaceDetail = {
  raceId: number; meetCode: number; meetName: string; date: string; raceNo: number; status: string;
  conditions: ApiConditions; entries: ApiEntry[]; checkpoints: string[]; oddsPools: string[];
};
type ApiUpcomingDetail = {
  race: ApiRaceDetail;
  tableEntries: Array<{
    chulNo: number; recent: string[]; style: string; starts: number | null; wins: number | null;
    jockeyWinPct: number | null; popularityRank: number | null; winOdds: number | null; placeOdds: number | null;
  }>;
};

const apiBase = (typeof window === "undefined" ? process.env.API_URL : process.env.NEXT_PUBLIC_API_URL)
  ?.replace(/\/$/, "") ?? "http://localhost:8080";
const canceledEntryStatuses = new Set(["SCRATCHED", "EXCLUDED", "START_EXCLUDED", "RACE_CANCELLED", "RACE_VOID"]);

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, { signal, cache: "no-store", headers: { Accept: "application/json" } });
  if (!response.ok) {
    const error = new Error(response.status === 404 ? "경주를 찾을 수 없습니다." : `경주 정보를 불러오지 못했습니다. (${response.status})`);
    Object.assign(error, { status: response.status });
    throw error;
  }
  return response.json() as Promise<T>;
}

function trackFor(meet: number): { code: TrackCode; name: string } {
  if (meet === 1) return { code: "SEOUL", name: "서울" };
  if (meet === 2) return { code: "JEJU", name: "제주" };
  if (meet === 3) return { code: "BUSAN", name: "부산경남" };
  throw new Error(`지원하지 않는 경마장 코드입니다: ${meet}`);
}

function raceStatus(status: string): RaceStatus {
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "FINISHED") return "FINISHED";
  if (status === "CLOSED") return "CLOSED";
  return "SCHEDULED";
}

function raceFrom(summary: ApiRaceSummary, meetCode: number, raceDate: string): Race {
  const track = trackFor(meetCode);
  return {
    id: String(summary.raceId), trackCode: track.code, venueName: track.name, raceDate, raceNo: summary.raceNo,
    startTime: summary.startTime ?? "미정", distance: summary.distance, status: raceStatus(summary.status),
    className: summary.grade ?? "경주 조건 미제공", image: "race-a.jpg", entryCount: summary.entryCount,
  };
}

export type UpcomingRaceListItem = { race: Race; meetCode: number };

export async function getUpcomingRaceDates(meetCode: number, signal?: AbortSignal): Promise<ApiRaceDates> {
  return request<ApiRaceDates>(`/api/races/dates?meet=${meetCode}`, signal);
}

export async function getNextUpcomingRaces(meetCode: number, fromDate: string, signal?: AbortSignal): Promise<UpcomingRaceListItem[]> {
  const dates = await getUpcomingRaceDates(meetCode, signal);
  const date = dates.dates.find((candidate) => candidate >= fromDate);
  if (!date) return [];
  const races = await getUpcomingRaces(meetCode, date, signal);
  return races.filter(({ race }) => race.status !== "CANCELLED" && race.status !== "FINISHED");
}

export async function getRacesForDate(meetCode: number, date: string, signal?: AbortSignal): Promise<UpcomingRaceListItem[]> {
  const dates = await getUpcomingRaceDates(meetCode, signal);
  if (!dates.dates.includes(date)) return [];
  return getUpcomingRaces(meetCode, date, signal);
}

export async function getAllUpcomingRaces(fromDate: string, signal?: AbortSignal): Promise<UpcomingRaceListItem[]> {
  const byMeet = await Promise.all([1, 2, 3].map(async (meetCode) => {
    const { dates } = await getUpcomingRaceDates(meetCode, signal);
    const futureDates = dates.filter((date) => date >= fromDate);
    const lists = await Promise.all(futureDates.map((date) => getUpcomingRaces(meetCode, date, signal)));
    return lists.flat();
  }));
  return byMeet.flat()
    .filter(({ race }) => race.status !== "CANCELLED" && race.status !== "FINISHED")
    .sort((a, b) => a.race.raceDate.localeCompare(b.race.raceDate) ||
      (a.race.startTime === "미정" ? "99:99" : a.race.startTime).localeCompare(b.race.startTime === "미정" ? "99:99" : b.race.startTime) ||
      a.meetCode - b.meetCode || a.race.raceNo - b.race.raceNo);
}

export async function getUpcomingRaces(meetCode: number, date: string, signal?: AbortSignal): Promise<UpcomingRaceListItem[]> {
  const rows = await request<ApiRaceSummary[]>(`/api/races?meet=${meetCode}&date=${encodeURIComponent(date)}`, signal);
  return rows.map((row) => ({ race: raceFrom(row, meetCode, date), meetCode }));
}

export async function getUpcomingRaceDetail(raceId: string, signal?: AbortSignal): Promise<{ race: Race; entries: RaceEntry[]; tableEntries: BlindEntry[] }> {
  if (!/^\d+$/.test(raceId)) {
    const error = new Error("유효하지 않은 경주 ID입니다.");
    Object.assign(error, { status: 404 });
    throw error;
  }
  const response = await request<ApiUpcomingDetail>(`/api/races/${encodeURIComponent(raceId)}/betting-detail`, signal);
  const detail = response.race;
  const tableData = new Map(response.tableEntries.map((entry) => [entry.chulNo, entry]));
  const track = trackFor(detail.meetCode);
  const race: Race = {
    id: String(detail.raceId), trackCode: track.code, venueName: detail.meetName || track.name, raceDate: detail.date,
    raceNo: detail.raceNo, startTime: detail.conditions.startTime ?? "미정", distance: detail.conditions.distance,
    status: raceStatus(detail.status), entryCount: detail.entries.length, image: "race-a.jpg",
    className: detail.conditions.grade ?? "경주 조건 미제공",
    conditions: {
      weather: detail.conditions.weather, track: detail.conditions.trackState, waterPct: detail.conditions.waterPct,
      weightRule: detail.conditions.weightRule, ageCond: detail.conditions.ageCond, bigRace: false,
    } satisfies RaceConditions,
  };
  const entries = detail.entries.map((entry): RaceEntry => ({
    raceId: race.id, horseNo: entry.chulNo, horseName: entry.horseName,
    jockeyName: entry.jockey ?? "미정", scratched: canceledEntryStatuses.has(entry.status), odds: entry.winOdds ?? 0,
    sex: entry.sex, age: entry.age, birthCountry: entry.birthCountry, rating: entry.rating,
    carriedKg: entry.carriedKg, bodyWeight: entry.bodyWeightKg, bodyWeightDelta: entry.bodyWeightDelta,
  }));
  const tableEntries = detail.entries.map((entry): BlindEntry => {
    const stats = tableData.get(entry.chulNo);
    const hasKnownNoStarts = stats?.starts === 0;
    const recent = stats?.recent ?? [];
    return ({
    no: entry.chulNo, scratched: canceledEntryStatuses.has(entry.status), sex: entry.sex ?? "미제공", age: entry.age,
    origin: entry.birthCountry, rating: entry.rating, carriedKg: entry.carriedKg, jockeyAllowanceKg: null,
    bodyWeight: entry.bodyWeightKg, bodyWeightDelta: entry.bodyWeightDelta,
    // The legacy table treats an empty list as a debut; keep it empty only when the DB confirms zero starts.
    recent: recent.length ? recent : hasKnownNoStarts ? [] : ["-"],
    style: (stats?.style ?? "기록 없음") as RunningStyle, starts: stats?.starts ?? null,
    wins: stats?.wins ?? null, jockeyWinPct: stats?.jockeyWinPct ?? null,
    winOdds: null, placeOdds: null, favRank: stats?.popularityRank ?? null,
  });
  });
  return { race, entries, tableEntries };
}
