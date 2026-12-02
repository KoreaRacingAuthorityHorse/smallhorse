"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import RaceBettingClient from "@/components/betting/RaceBettingClient";
import { getUpcomingRaceDetail } from "@/lib/upcoming-races";

export default function UpcomingRaceDetail({ raceId }: { raceId: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error"; message: string } | { kind: "empty" } | { kind: "ready"; detail: Awaited<ReturnType<typeof getUpcomingRaceDetail>> }>({ kind: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    getUpcomingRaceDetail(raceId, controller.signal).then((detail) => {
      if (controller.signal.aborted) return;
      if (detail.race.status === "CANCELLED") setState({ kind: "error", message: "취소된 경주는 베팅할 수 없습니다." });
      else if (!detail.entries.length) setState({ kind: "empty" });
      else setState({ kind: "ready", detail });
    }).catch((error: Error & { status?: number }) => {
      if (controller.signal.aborted) return;
      if (error.status === 404) setState({ kind: "error", message: "경주를 찾을 수 없습니다." });
      else setState({ kind: "error", message: "실제 경주 정보를 불러오지 못했습니다." });
    });
    return () => controller.abort();
  }, [raceId, attempt]);

  if (state.kind === "ready") return <RaceBettingClient key={raceId} race={state.detail.race} entries={state.detail.entries} tableEntries={state.detail.tableEntries} raceKind="upcoming" />;
  return <div className="bet-page"><AppHeader active="bet-upcoming" /><main className="bet-main"><div className="bet-container">
    <button className="bet-back" type="button" onClick={() => router.push("/#races")}>← 경주 목록으로</button>
    <section className="bet-panel" aria-live="polite" aria-busy={state.kind === "loading"}>
      {state.kind === "loading" ? <p>실제 DB에서 경주와 출전마를 불러오는 중입니다.</p>
        : state.kind === "empty" ? <><h1>출전마 정보가 없습니다.</h1><p>출전표가 등록된 뒤 다시 확인해 주세요.</p></>
          : <><h1>{state.message}</h1><p>API 연결과 경주 ID를 확인한 뒤 다시 시도해 주세요.</p><div className="bet-slip-actions">
            <button className="bet-button" type="button" onClick={() => { setState({ kind: "loading" }); setAttempt((value) => value + 1); }}>다시 시도</button>
            <button className="bet-horse-dialog-close" type="button" onClick={() => router.push("/#races")}>경주 목록</button>
          </div></>}
    </section>
  </div></main></div>;
}
