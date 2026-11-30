"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RaceBettingClient from "@/components/betting/RaceBettingClient";
import RaceDetailSkeleton from "@/components/race/RaceDetailSkeleton";
import AppHeader from "@/components/AppHeader";
import { getRaceDetail } from "@/lib/race-api";
import type { RaceEntry, Race } from "@/types/racing";

type Detail = { race: Race; entries: RaceEntry[] };

export default function UpcomingRaceDetail({ raceKey }: { raceKey: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getRaceDetail(raceKey).then((result) => {
      if (active) setDetail(result);
    }).catch((reason: Error & { status?: number }) => {
      if (!active) return;
      if (reason.status === 404) setError("경주를 찾을 수 없습니다.");
      else setError("경주 정보를 불러오지 못했습니다.");
    });
    return () => { active = false; };
  }, [raceKey, attempt]);

  if (detail) return <RaceBettingClient key={raceKey} race={detail.race} entries={detail.entries} raceKind="upcoming" />;
  if (!error) return <RaceDetailSkeleton />;

  return <div className="bet-page"><AppHeader active="bet-upcoming" /><main className="bet-main"><div className="bet-container">
    <button className="bet-back race-detail-back-button" type="button" onClick={() => router.push("/dashboard")}>← 경주 목록으로</button>
    <section className="bet-panel race-detail-error" role="alert"><h1>{error}</h1><p>네트워크 연결과 API 설정을 확인한 뒤 다시 시도해 주세요.</p>
      <div className="race-detail-error-actions"><button className="btn" type="button" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>다시 시도</button><button className="btn border" type="button" onClick={() => router.push("/dashboard")}>경주 목록으로</button></div>
    </section>
  </div></main></div>;
}
