"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Bet, BlindRace, RaceReveal } from "@/lib/past-race/types";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { placeDepth } from "@/lib/past-race/settle";
import ReplayCanvas, { type ReplayTick } from "./ReplayCanvas";
import { saddleStyle } from "./saddle";
import styles from "./live.module.css";

type LiveState = "hit" | "close" | "miss";
const LIVE_LABEL: Record<LiveState, string> = { hit: "적중 중!", close: "한 칸 차이", miss: "빗나가는 중" };
const TOAST_MS = 1800;

/**
 * 지금 순위대로 경주가 끝난다고 보고 베팅 1건이 맞는 중인지 본다.
 * 화면 표시용 근사치다. 실제 정산은 결승 후 확정 배당표로 한다.
 */
function liveState(bet: Bet, rankOf: (no: number) => number, places: number): LiveState {
  const r = bet.picks.map(rankOf);
  const inTop = (k: number) => r.filter((x) => x <= k).length;
  switch (bet.pool) {
    case "단승": return r[0] === 1 ? "hit" : r[0] === 2 ? "close" : "miss";
    case "연승": return r[0] <= places ? "hit" : r[0] === places + 1 ? "close" : "miss";
    case "복승": return inTop(2) === 2 ? "hit" : inTop(3) === 2 ? "close" : "miss";
    case "쌍승": return r[0] === 1 && r[1] === 2 ? "hit" : inTop(2) === 2 || inTop(3) === 2 ? "close" : "miss";
    case "복연승": return inTop(3) === 2 ? "hit" : inTop(4) === 2 ? "close" : "miss";
    case "삼복승": return inTop(3) === 3 ? "hit" : inTop(4) === 3 ? "close" : "miss";
    case "삼쌍승": return r[0] === 1 && r[1] === 2 && r[2] === 3 ? "hit" : inTop(3) === 3 ? "close" : "miss";
    default: return "miss";
  }
}

/** 몰입형 경주 중 화면. 결과(마명·손익)는 결승 뒤에 공개한다. */
const noopSubscribe = () => () => {};

export default function LiveRace({ reveal, race, bets, myPicks, onFinish, onSkip, children }: {
  reveal: RaceReveal;
  race: BlindRace;
  bets: Bet[];
  myPicks: number[];
  onFinish: () => void;
  onSkip: () => void;
  /** 경주 중 화면 위에 띄울 것(시상식 팝업). 화면 밖은 inert라 여기 넣어야 눌린다 */
  children?: ReactNode;
}) {
  const [tick, setTick] = useState<ReplayTick | null>(null);
  const [speed, setSpeed] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [maxHeight, setMaxHeight] = useState(520);
  const prevLeader = useRef<number | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 전체 화면에서 아래 페이지가 스크롤되지 않게, 화면 높이에 맞춰 트랙 크기를 정한다
  useEffect(() => {
    const fit = () => setMaxHeight(Math.max(260, Math.min(640, window.innerHeight - 250)));
    fit();
    window.addEventListener("resize", fit);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", fit);
      document.body.style.overflow = overflow;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const places = useMemo(() => placeDepth(reveal), [reveal]);

  // 전체 화면이 떠 있는 동안 뒤에 가려진 페이지(메뉴·버튼)로 Tab 이동이나 스크린리더 탐색이 가지 않게 막는다
  const overlayRef = useRef<HTMLDivElement>(null);
  // 서버 렌더에는 document가 없으므로 브라우저에서만 포털을 연다
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!mounted || !overlay) return;
    const hidden = Array.from(document.body.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el !== overlay && !el.inert);
    hidden.forEach((el) => { el.inert = true; });
    overlay.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return () => hidden.forEach((el) => { el.inert = false; });
  }, [mounted]);

  const onTick = useCallback((next: ReplayTick) => {
    setTick(next);
    const leader = next.order[0];
    const prev = prevLeader.current;
    // 출발 직후 50m는 순위가 흔들려서 선두 교체로 치지 않는다
    if (prev !== null && leader !== prev && !next.done && next.remain < race.distance - 50) {
      setToast(`선두 교체! ${prev}번 → ${leader}번`);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
    }
    prevLeader.current = leader;
  }, [race.distance]);

  const order = tick?.order ?? [];
  const rankOf = (no: number) => {
    const i = order.indexOf(no);
    return i < 0 ? 99 : i + 1;
  };
  const states = tick ? bets.map((b) => liveState(b, rankOf, places)) : [];
  const hits = states.filter((s) => s === "hit").length;
  const overall: LiveState = hits ? "hit" : states.includes("close") ? "close" : "miss";
  const overallText = !tick ? "출발 준비" : hits && bets.length > 1 ? `${bets.length}건 중 ${hits}건 적중 중!` : LIVE_LABEL[overall];
  const progress = tick ? Math.min(1, tick.t / tick.endT) : 0;

  if (!mounted) return null;
  return createPortal(
    <div ref={overlayRef} className={styles.overlay} role="dialog" aria-modal="true" aria-label="경주 중 화면">
      <header className={styles.top}>
        <span className={styles.live}><span className={styles.dot} aria-hidden="true" />LIVE</span>
        <span className={styles.info}>{race.meet} · {race.distance.toLocaleString("ko-KR")}m · {race.grade}</span>
        <div className={styles.remain} aria-live="off">
          <span className={styles.remainLabel}>{tick?.done ? "결승 통과" : "남은 거리"}</span>
          {!tick?.done && <b>{(tick?.remain ?? race.distance).toLocaleString("ko-KR")}m</b>}
          <span className={styles.clock}>{(tick?.t ?? 0).toFixed(1)}초</span>
        </div>
        <span className={`${styles.betState} ${styles[overall]}`}>
          {bets.length === 1 ? `${bets[0].pool} ${bets[0].picks.join("·")}번 · ` : "내 베팅 · "}<strong>{overallText}</strong>
        </span>
        <div className={styles.speed} role="group" aria-label="재생 속도">
          <button type="button" aria-pressed={speed === 1} onClick={() => setSpeed(1)}>1x</button>
          <button type="button" aria-pressed={speed === 2} onClick={() => setSpeed(2)}>2x</button>
        </div>
        <button type="button" className={styles.skip} onClick={onSkip}>결과 바로 보기 →</button>
      </header>
      <div className={styles.progress} aria-hidden="true"><div style={{ width: `${progress * 100}%` }} /></div>

      <div className={styles.stage}>
        <div className={styles.canvasBox}>
          <ReplayCanvas entries={reveal.entries} distance={race.distance} meet={race.meet} myPicks={myPicks}
            chrome={false} maxHeight={maxHeight} speed={speed} onTick={onTick} onFinish={onFinish} />
        </div>
        {toast && <div className={styles.toast} role="status">{toast}</div>}
      </div>

      <footer className={styles.bottom}>
        <span className={styles.rankLabel}>현재 순위</span>
        <ol className={styles.ranks}>
          {(order.length ? order : reveal.entries.filter((e) => e.time != null).map((e) => e.no)).map((no, i) => {
            const mine = myPicks.includes(no);
            return <li key={no} className={mine ? styles.mineCell : undefined}>
              <span className={styles.rankPos}>{order.length ? `${i + 1}위` : "-"}</span>
              <span className={styles.saddle} style={saddleStyle(no)}>{no}</span>
              {mine && <span className={styles.mineTag}>내 말</span>}
            </li>;
          })}
        </ol>
      </footer>
      {children}
    </div>,
    document.body,
  );
}
