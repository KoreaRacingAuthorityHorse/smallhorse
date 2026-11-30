import { notFound } from "next/navigation";
import RaceBettingClient from "@/components/betting/RaceBettingClient";
import UpcomingRaceDetail from "@/components/race/UpcomingRaceDetail";
import { getBlindRaceById } from "@/lib/past-race/service";
import type { Race, RaceEntry } from "@/types/racing";
import "../../../races/[id]/racing.css";

export default function BettingRoute({ params }: { params: Promise<{ kind: string; raceId: string }> }) {
  return <BettingRouteContent params={params} />;
}

async function BettingRouteContent({ params }: { params: Promise<{ kind: string; raceId: string }> }) {
  const { kind, raceId } = await params;
  if (kind === "upcoming") {
    return <UpcomingRaceDetail key={`${kind}:${raceId}`} raceKey={raceId} />;
  }
  if (kind === "pastBlind") {
    const blind = await getBlindRaceById(raceId);
    if (!blind) notFound();
    const race: Race = { id: blind.id, trackCode: blind.meet === "서울" ? "SEOUL" : blind.meet === "제주" ? "JEJU" : "BUSAN", raceDate: "", raceNo: 1, startTime: "", distance: blind.distance, status: "OPEN", className: blind.grade, image: "race-a.jpg", entryCount: blind.starters };
    const entries: RaceEntry[] = blind.entries.map((entry) => ({ raceId: blind.id, horseNo: entry.no, horseName: `출전마 ${entry.no}번`, jockeyName: "비공개", scratched: entry.scratched, odds: entry.winOdds ?? 0 }));
    return <RaceBettingClient key={`${kind}:${raceId}`} race={race} entries={entries} raceKind="pastBlind" />;
  }
  notFound();
}
