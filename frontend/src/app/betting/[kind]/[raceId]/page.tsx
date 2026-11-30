import { notFound } from "next/navigation";
import RaceBettingClient from "@/components/betting/RaceBettingClient";
import { getRaceWithEntries } from "@/data/races";
import { getBlindRaceById } from "@/lib/past-race/service";
import type { Race, RaceEntry } from "@/types/racing";
import "../../../races/[id]/racing.css";

export async function generateStaticParams() {
  const { getRaces } = await import("@/data/races");
  return getRaces({ status: "OPEN" }).filter((race) => race.id.startsWith("u")).map((race) => ({ kind: "upcoming", raceId: race.id }));
}

/** 지난 경주의 경주 전 정보는 바뀌지 않으므로 캐시한다(백엔드 API 호출이 페이지 로딩을 막지 않게). */
async function loadBlindRace(raceId: string) {
  "use cache";
  return getBlindRaceById(raceId);
}

export default async function BettingRoute({ params }: { params: Promise<{ kind: string; raceId: string }> }) {
  const { kind, raceId } = await params;
  if (kind === "upcoming") {
    const detail = getRaceWithEntries(raceId);
    if (!detail || !detail.race.id.startsWith("u")) notFound();
    return <RaceBettingClient key={`${kind}:${raceId}`} race={detail.race} entries={detail.entries} raceKind="upcoming" />;
  }
  if (kind === "pastBlind") {
    const blind = await loadBlindRace(raceId);
    if (!blind) notFound();
    const race: Race = { id: blind.id, trackCode: blind.meet === "서울" ? "SEOUL" : blind.meet === "제주" ? "JEJU" : "BUSAN", raceDate: "", raceNo: 1, startTime: "", distance: blind.distance, status: "OPEN", className: blind.grade, image: "race-a.jpg", entryCount: blind.starters,
      venueName: blind.meet,
      conditions: { weather: blind.weather, track: blind.track, waterPct: blind.waterPct, weightRule: blind.weightRule, ageCond: blind.ageCond, bigRace: blind.bigRace } };
    const entries: RaceEntry[] = blind.entries.map((entry) => ({ raceId: blind.id, horseNo: entry.no, horseName: `출전마 ${entry.no}번`, jockeyName: "비공개", scratched: entry.scratched, odds: entry.winOdds ?? 0,
      recent: entry.recent, style: entry.style, starts: entry.starts, wins: entry.wins, carriedKg: entry.carriedKg,
      favRank: entry.favRank, placeOdds: entry.placeOdds, rating: entry.rating, bodyWeight: entry.bodyWeight,
      bodyWeightDelta: entry.bodyWeightDelta, sex: entry.sex, age: entry.age }));
    return <RaceBettingClient key={`${kind}:${raceId}`} race={race} entries={entries} raceKind="pastBlind" />;
  }
  notFound();
}
