"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getRaceData, getRaceList, type ApiRaceData } from "@/lib/race-api";
import type { Race } from "@/types/racing";

const MEETS = [{ id: 1, name: "서울" }, { id: 3, name: "부산경남" }, { id: 2, name: "제주" }];
const dateText = (date: string) => date ? new Date(`${date}T00:00:00`).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }) : "날짜 미정";
const subscribeToDate = () => () => {};
const getToday = () => new Date().toISOString().slice(0, 10);

export default function RaceTab() {
  const today = useSyncExternalStore(subscribeToDate, getToday, () => "");
  const [date, setDate] = useState(today);
  const [meet, setMeet] = useState(1);
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedKey, setSelectedKey] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("raceKey") ?? "");
  const [detail, setDetail] = useState<ApiRaceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    if (!date) return;
    let active = true;
    const timer = window.setTimeout(() => setLoading(true), 0);
    getRaceList(undefined, { fromDate: date, toDate: date, meet, size: 100 })
      .then(({ races: items }) => { if (active) { setRaces(items); setError(""); setLoading(false); } })
      .catch(() => { if (active) { setRaces([]); setError("경주 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."); setLoading(false); } });
    return () => { active = false; window.clearTimeout(timer); };
  }, [date, meet]);

  useEffect(() => {
    if (!selectedKey) return;
    let active = true;
    const timer = window.setTimeout(() => setDetailLoading(true), 0);
    getRaceData(selectedKey).then((data) => { if (active) { setDetail(data); setDetailError(""); } })
      .catch(() => { if (active) { setDetail(null); setDetailError("경주 상세 정보를 불러오지 못했습니다."); } })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; window.clearTimeout(timer); };
  }, [selectedKey]);

  const race = races.find((item) => item.id === selectedKey);
  const displayedRace = race ?? (detail ? {
    id: detail.race.raceKey,
    raceNo: detail.race.raceNo,
    distance: detail.race.distanceM,
    className: detail.race.grade ?? "등급 정보 없음",
    status: detail.race.status,
    startTime: detail.race.scheduledStart
      ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(detail.race.scheduledStart))
      : "미정",
  } : undefined);
  return <section className="rd-page" aria-labelledby="rdRaceTitle">
    <header className="rd-ph"><h2 id="rdRaceTitle">경주 기록</h2><p>선택한 날짜와 경마장의 DB 경주 및 확정 결과를 조회합니다.</p></header>
    <div className="rd-bar">
      <label>경주일 <input type="date" value={date} onChange={(event) => { setSelectedKey(""); setDate(event.target.value); }} /></label>
      <label>경마장 <select value={meet} onChange={(event) => { setSelectedKey(""); setMeet(Number(event.target.value)); }}>{MEETS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </div>
    {loading ? <p role="status" className="rd-empty">경주 목록을 불러오는 중입니다…</p> : error ? <p role="alert" className="rd-empty">{error}</p> : races.length === 0 && !selectedKey ? <p className="rd-empty">{dateText(date)}에는 제공 중인 경주 데이터가 없습니다. 다른 날짜를 선택해 주세요.</p> : <>
      <div className="rd-mtabs" role="tablist" aria-label="경주 번호">{races.map((item) => <button type="button" role="tab" key={item.id} aria-selected={selectedKey === item.id} onClick={() => setSelectedKey(item.id)}>{item.raceNo}경주</button>)}</div>
      {(displayedRace || detailLoading || detailError) && <>
        {displayedRace && <div className="rd-head"><div><h3>{dateText(detail?.race.raceDate ?? date)} · {displayedRace.raceNo}경주</h3><p>{displayedRace.distance.toLocaleString()}m · {displayedRace.className} · {displayedRace.status}</p></div><span>{displayedRace.startTime === "미정" ? "출발 시각 미정" : displayedRace.startTime}</span></div>}
        {detailLoading ? <p role="status" className="rd-empty">상세 정보를 불러오는 중입니다…</p> : detailError ? <p role="alert" className="rd-empty">{detailError}</p> : detail && <RaceDetail data={detail} />}
      </>}
    </>}
    <p className="rd-foot">데이터 제공 범위는 적재된 경주에 한정됩니다. 일정이 없는 날짜의 경주는 생성하지 않습니다.</p>
  </section>;
}

function RaceDetail({ data }: { data: ApiRaceData }) {
  const { race, entries, splits, cornerOrders, payouts } = data;
  const hasResult = race.finalResult;
  return <>
    <div className="rd-scroll"><table className="rd-hz-st"><thead><tr><th>순위</th><th>번호</th><th>말</th><th>기수</th><th>조교사</th><th>부담중량</th><th>마체중</th><th>기록</th><th>상태</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.horseNo}><td>{hasResult ? entry.finishPosition ?? "—" : "—"}</td><td>{entry.horseNo}</td><td>{entry.horseName}</td><td>{entry.jockeyName ?? "정보 없음"}</td><td>{entry.trainerName ?? "정보 없음"}</td><td>{entry.carriedKg == null ? "—" : `${entry.carriedKg}kg`}</td><td>{entry.bodyWeightKg == null ? "—" : `${entry.bodyWeightKg}kg`}</td><td>{hasResult && entry.finishTime != null ? `${entry.finishTime}초` : "—"}</td><td>{entry.entryStatusName}</td></tr>)}</tbody></table></div>
    {hasResult && <div className="rd-layout">
      <section><h3>구간 기록</h3>{splits.length ? <div className="rd-scroll"><table className="rd-hz-st"><thead><tr><th>구간</th><th>거리</th><th>구간 기록</th><th>누적 기록</th></tr></thead><tbody>{splits.map((split, index) => <tr key={`${split.furlong}-${index}`}><td>{split.furlong}F</td><td>{split.meters}m</td><td>{split.splitTime ?? "—"}</td><td>{split.cumulativeTime ?? "—"}</td></tr>)}</tbody></table></div> : <p>구간 기록이 제공되지 않습니다.</p>}
        <h3>코너 통과 순서</h3>{cornerOrders.length ? cornerOrders.map((item) => <p key={item.checkpoint}>{item.checkpoint}: {item.order}</p>) : <p>코너 통과 정보가 제공되지 않습니다.</p>}</section>
      <section><h3>확정 배당</h3>{payouts.length ? <div className="rd-scroll"><table className="rd-hz-st"><thead><tr><th>승식</th><th>조합</th><th>적중 번호</th><th>배당</th></tr></thead><tbody>{payouts.map((item, index) => <tr key={`${item.poolCode}-${index}`}><td>{item.poolName}</td><td>{item.combination}</td><td>{item.hitNo ?? "—"}</td><td>{item.odds == null ? "—" : `${item.odds}배`}</td></tr>)}</tbody></table></div> : <p>확정 배당 데이터가 없습니다.</p>}</section>
    </div>}
    {!hasResult && <p className="rd-foot">예정 경주입니다. 착순·기록·확정 배당은 결과 확정 후 표시됩니다.</p>}
  </>;
}
