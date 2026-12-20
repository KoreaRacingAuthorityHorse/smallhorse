"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RevealEntry, Venue } from "@/lib/past-race/types";
import { drawHorse } from "./horseSprite";
import styles from "./past-race.module.css";

/**
 * 트랙 한 바퀴 길이(m). 서울·부산경남은 외주로 제원, 제주·영천은 공개 제원이 없어 화면용 근사값.
 * 시뮬레이션 화면 표현에만 쓰이며 기록 계산에는 영향이 없다.
 */
const LAP_M: Record<Venue, number> = { 서울: 1800, 부산경남: 2000, 제주: 1600, 영천: 1800 };

interface Path {
  no: number;
  pts: [number, number][]; // [출발점부터 거리(m), 시간(초)]
}

/** 지점별 누적 기록을 (거리, 시간) 점으로 만들고, 그 사이는 같은 속도로 달렸다고 보고 보간한다. */
function buildPaths(entries: RevealEntry[], distance: number): Path[] {
  return entries
    .filter((e) => e.time != null || e.checkpoints.length)
    .map((e) => {
      const pts: [number, number][] = [[0, 0]];
      e.checkpoints.forEach((c) => {
        if (c.m != null && c.t != null) pts.push([c.m, c.t]);
      });
      if (e.time != null) pts.push([distance, e.time]);
      pts.sort((a, b) => a[1] - b[1]);
      const clean = pts.filter((p, i) => i === 0 || (p[0] >= pts[i - 1][0] && p[1] > pts[i - 1][1]));
      return { no: e.no, pts: clean };
    })
    .sort((a, b) => a.no - b.no);
}

function metersAt(p: Path, t: number) {
  const last = p.pts[p.pts.length - 1];
  if (t >= last[1]) return last[0];
  for (let i = 1; i < p.pts.length; i++) {
    if (t <= p.pts[i][1]) {
      const [m0, t0] = p.pts[i - 1];
      const [m1, t1] = p.pts[i];
      return m0 + ((m1 - m0) * (t - t0)) / (t1 - t0);
    }
  }
  return 0;
}

const secLabel = (s: number) => {
  const m = Math.floor(s / 60);
  return m ? `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}` : s.toFixed(1);
};

/**
 * 경기장형 타원(직선 2 + 반원 2) 트랙.
 * 진행 좌표 s는 아래쪽 직선의 왼쪽 끝에서 시작해 반시계 방향(화면 기준 아래 직선은 왼→오)으로 증가한다.
 */
function makeOval(W: number, H: number, band: number) {
  const pad = 34; // 바깥 주로 말의 머리가 캔버스 밖으로 잘리지 않을 여백
  const R = Math.max(30, (H - pad * 2 - band) / 2);
  const L = Math.max(40, W - pad * 2 - band - 2 * R);
  const cx = W / 2;
  const cy = H / 2;
  const perimeter = 2 * L + 2 * Math.PI * R;
  const xl = cx - L / 2;
  const xr = cx + L / 2;

  /** 중심선 위 진행 좌표 s(px) → [x, y, 바깥쪽 법선 x, 바깥쪽 법선 y] */
  const at = (sRaw: number, r = R): [number, number, number, number] => {
    let s = ((sRaw % perimeter) + perimeter) % perimeter;
    if (s < L) return [xl + s, cy + r, 0, 1];
    s -= L;
    const arc = Math.PI * R;
    if (s < arc) {
      const th = Math.PI / 2 - s / R;
      return [xr + r * Math.cos(th), cy + r * Math.sin(th), Math.cos(th), Math.sin(th)];
    }
    s -= arc;
    if (s < L) return [xr - s, cy - r, 0, -1];
    s -= L;
    const th = -Math.PI / 2 - s / R;
    return [xl + r * Math.cos(th), cy + r * Math.sin(th), Math.cos(th), Math.sin(th)];
  };

  const stadium = (ctx: CanvasRenderingContext2D, r: number) => {
    ctx.beginPath();
    ctx.moveTo(xl, cy + r);
    ctx.lineTo(xr, cy + r);
    ctx.arc(xr, cy, r, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(xl, cy - r);
    ctx.arc(xl, cy, r, -Math.PI / 2, Math.PI / 2, true);
    ctx.closePath();
  };

  return { R, L, cx, cy, perimeter, at, stadium };
}

/** 말 머리 위에 붙는 말풍선. 위로 공간이 없으면(위쪽 직선) 말 아래에 그린다. */
function drawBubble(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, text: string, fill: string, W: number) {
  ctx.save();
  ctx.font = "800 12px 'DM Sans', 'Noto Sans KR', sans-serif";
  const w = ctx.measureText(text).width + 18;
  const h = 24;
  const arrow = 6;
  const above = y - size * 0.95 - arrow - h >= 2;
  const bx = Math.min(W - w - 2, Math.max(2, x - w / 2));
  const by = above ? y - size * 0.95 - arrow - h : y + size * 0.55 + arrow;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 7);
  ctx.fill();
  ctx.beginPath();
  const ax = Math.min(bx + w - 10, Math.max(bx + 10, x));
  if (above) {
    ctx.moveTo(ax - arrow, by + h);
    ctx.lineTo(ax + arrow, by + h);
    ctx.lineTo(ax, by + h + arrow);
  } else {
    ctx.moveTo(ax - arrow, by);
    ctx.lineTo(ax + arrow, by);
    ctx.lineTo(ax, by - arrow);
  }
  ctx.fill();
  ctx.fillStyle = "#fffdfa";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, bx + w / 2, by + h / 2 + 0.5);
  ctx.restore();
}

/** 선두가 바뀐 뒤 "선두 교체!"를 보여 주는 시간(화면 시간, ms) */
const SWAP_MS = 1600;

/** 경주 중 화면이 쓰는 실시간 상태 */
export interface ReplayTick {
  /** 경과 시간(초, 경주 기록 기준) */
  t: number;
  endT: number;
  /** 선두 기준 남은 거리(m) */
  remain: number;
  /** 현재 순위(출주번호, 1위부터) */
  order: number[];
  done: boolean;
}

export default function ReplayCanvas({ entries, distance, meet, myPicks = [], onFinish, onTick, chrome = true, maxHeight = 440, speed = 1 }: {
  entries: RevealEntry[];
  distance: number;
  meet: Venue;
  /** 내가 고른 출주번호. 트랙에서 테두리로 표시하고 "내 말 따라가기"에 쓴다 */
  myPicks?: number[];
  /** 재생이 결승까지 끝났을 때 한 번 부른다 */
  onFinish?: () => void;
  /** 순위·남은 거리가 바뀔 때(최대 초당 10번) 부른다 */
  onTick?: (tick: ReplayTick) => void;
  /** false면 위쪽 정보 줄·따라가기 버튼·현재 순위 줄을 숨긴다(경주 중 화면이 직접 그린다) */
  chrome?: boolean;
  /** 캔버스 최대 높이(px) */
  maxHeight?: number;
  /** 재생 배속 */
  speed?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const [clock, setClock] = useState(0);
  const [order, setOrder] = useState<number[]>([]);
  const [remain, setRemain] = useState(distance);
  const [done, setDone] = useState(false);
  const [follow, setFollow] = useState<"leader" | "mine">("leader");
  const followRef = useRef(follow);
  const onFinishRef = useRef(onFinish);
  const onTickRef = useRef(onTick);
  const speedRef = useRef(speed);
  useEffect(() => {
    followRef.current = follow;
    onFinishRef.current = onFinish;
    onTickRef.current = onTick;
    speedRef.current = speed;
  }, [follow, onFinish, onTick, speed]);
  const myPicksKey = myPicks.join(",");

  const play = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cancelAnimationFrame(rafRef.current);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const paths = buildPaths(entries, distance);
    if (!paths.length) return;
    const endT = Math.max(...paths.map((p) => p.pts[p.pts.length - 1][1]));

    const W = cv.clientWidth;
    const H = Math.round(Math.min(maxHeight, Math.max(230, W * 0.5)));
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const band = Math.min(80, Math.max(48, W * 0.06)); // 주로 폭(px)
    const oval = makeOval(W, H, band);
    const lap = LAP_M[meet] ?? 1800;
    const pxPerM = oval.perimeter / lap;
    const finishS = oval.L * 0.82; // 결승선: 홈 직선(아래쪽) 오른쪽 끝 근처
    const sOf = (m: number) => finishS - (distance - m) * pxPerM;
    const horseSize = Math.min(34, Math.max(22, W * 0.024)); // 말 캐릭터 몸통 길이(px)
    const laneGap = (band - 12) / Math.max(1, paths.length - 1);
    const laneOf = (i: number) => -band / 2 + 6 + i * laneGap; // 출주번호 순서로 안쪽→바깥쪽
    // 다리 움직임은 재생 속도와 상관없이 화면 시간 기준 일정한 박자로(한 걸음 0.45초).
    // 말마다 시작 박자를 조금씩 달리해 모두 똑같이 움직이지 않게 한다.
    const STRIDE_MS = 450;

    const css = getComputedStyle(cv);
    const col = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const C = {
      infield: col("--infield", "#7c946f"),
      infieldLine: col("--infield-line", "#6c8460"),
      track: col("--track", "#e8dcc3"),
      rail: col("--rail", "#fffdfa"),
      ink: col("--ink", "#25201e"),
      wine: col("--wine", "#71192b"),
      muted: col("--muted", "#77706b"),
    };

    const drawTrack = () => {
      // 주로(모래)와 안쪽 잔디
      oval.stadium(ctx, oval.R + band / 2);
      ctx.fillStyle = C.track;
      ctx.fill();
      oval.stadium(ctx, oval.R - band / 2);
      ctx.fillStyle = C.infield;
      ctx.fill();
      // 잔디 안쪽 무늬
      ctx.strokeStyle = C.infieldLine;
      ctx.lineWidth = 1;
      for (let k = 1; k <= 2; k++) {
        const r = oval.R - band / 2 - k * 12;
        if (r > 10) {
          oval.stadium(ctx, r);
          ctx.stroke();
        }
      }
      // 안·바깥 펜스
      ctx.strokeStyle = C.rail;
      ctx.lineWidth = 2;
      oval.stadium(ctx, oval.R + band / 2);
      ctx.stroke();
      oval.stadium(ctx, oval.R - band / 2);
      ctx.stroke();

      const mark = (s: number, color: string, label: string, dash: boolean) => {
        const [xi, yi] = oval.at(s, oval.R - band / 2);
        const [xo, yo, nx, ny] = oval.at(s, oval.R + band / 2);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = dash ? 1.5 : 3;
        ctx.setLineDash(dash ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(xi, yi);
        ctx.lineTo(xo, yo);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = color;
        ctx.font = "800 11px 'DM Sans', 'Noto Sans KR', sans-serif";
        ctx.textAlign = "center";
        // 라벨이 캔버스 밖으로 잘리지 않게 안쪽으로 당긴다
        const half = ctx.measureText(label).width / 2 + 4;
        const tx = Math.min(W - half, Math.max(half, xo + nx * 14));
        const ty = Math.min(H - 4, Math.max(14, yo + ny * 14 + 4));
        ctx.fillText(label, tx, ty);
      };
      mark(sOf(0), C.muted, "출발", true);
      if (distance > 600) mark(sOf(distance - 600), C.muted, "결승 600m 전", true);
      mark(sOf(distance), C.wine, "결승", false);
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = Math.min(18000, Math.max(10000, endT * 130));
    const start = performance.now();
    const mine = new Set(myPicksKey ? myPicksKey.split(",").map(Number) : []);
    let prevLeader: number | null = null;
    let swapUntil = 0;
    let finished = false;
    // 배속을 중간에 바꿔도 위치가 튀지 않게 경과 시간을 누적한다
    let progress = 0;
    let lastNow = start;
    let lastTickAt = 0;
    let lastOrderKey = "";

    const frame = (now: number) => {
      progress += (now - lastNow) * speedRef.current;
      lastNow = now;
      const t = reduce ? endT : Math.min(endT, (progress / duration) * endT);
      ctx.clearRect(0, 0, W, H);
      drawTrack();
      const pos = paths.map((p, i) => ({ p, i, m: metersAt(p, t) }));
      const horses = pos.map(({ p, i, m }) => {
        const s = sOf(m);
        const [x, y, nx, ny] = oval.at(s);
        const [xa] = oval.at(s + 2);
        const off = laneOf(i);
        const last = p.pts[p.pts.length - 1];
        return {
          no: p.no,
          x: x + nx * off,
          y: y + ny * off,
          m,
          // 결승을 통과한 말끼리는 거리가 같으므로 먼저 들어온 순서로 줄 세운다
          finishT: last[1],
          facingLeft: xa < x - 0.05,
          running: m < last[0] - 0.01,
        };
      });
      // 화면 위쪽(멀리 있는) 말부터 그려서 아래쪽 말이 앞에 겹쳐 보이게
      [...horses].sort((a, b) => a.y - b.y).forEach((h) => {
        if (mine.has(h.no)) {
          // 내가 고른 말은 발밑에 와인색 고리
          ctx.save();
          ctx.strokeStyle = C.wine;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(h.x, h.y + horseSize * 0.42, horseSize * 0.62, horseSize * 0.16, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawHorse(ctx, {
          x: h.x,
          y: h.y,
          size: horseSize,
          no: h.no,
          phase: ((now - start) / STRIDE_MS) * Math.PI * 2 + h.no * 1.3,
          running: h.running,
          facingLeft: h.facingLeft,
        });
      });

      const ranked = [...horses].sort((a, b) => b.m - a.m || a.finishT - b.finishT);
      const leader = ranked[0];
      // 출발 직후 몇 m는 순위가 흔들려서 선두 교체로 치지 않는다
      if (prevLeader !== null && leader.no !== prevLeader && leader.m > 50) swapUntil = now + SWAP_MS;
      prevLeader = leader.no;

      const target = followRef.current === "mine" ? horses.find((h) => mine.has(h.no)) : undefined;
      if (target) {
        const rank = ranked.findIndex((h) => h.no === target.no) + 1;
        drawBubble(ctx, target.x, target.y, horseSize, `내 말 ${target.no}번 · ${rank}위`, C.wine, W);
      } else if (t < endT) {
        const swapping = now < swapUntil;
        drawBubble(ctx, leader.x, leader.y, horseSize, swapping ? `선두 교체! ${leader.no}번` : `선두 ${leader.no}번`, swapping ? C.wine : C.ink, W);
      } else {
        drawBubble(ctx, leader.x, leader.y, horseSize, `우승 ${leader.no}번`, C.wine, W);
      }

      setClock(t);
      setOrder(ranked.slice(0, 5).map((o) => o.no));
      setRemain(Math.max(0, Math.round(distance - leader.m)));
      setDone(t >= endT);
      const orderKey = ranked.map((h) => h.no).join(",");
      if (onTickRef.current && (orderKey !== lastOrderKey || now - lastTickAt > 100 || t >= endT)) {
        lastOrderKey = orderKey;
        lastTickAt = now;
        onTickRef.current({ t, endT, remain: Math.max(0, Math.round(distance - leader.m)), order: ranked.map((h) => h.no), done: t >= endT });
      }
      if (t >= endT && !finished) {
        finished = true;
        onFinishRef.current?.();
      }
      // 끝난 뒤에도 "선두 교체!" 표시가 남아 있으면 그 시간까지는 그린다
      if (t < endT || now < swapUntil) rafRef.current = requestAnimationFrame(frame);
    };
    rafRef.current = requestAnimationFrame(frame);
  }, [entries, distance, meet, myPicksKey, maxHeight]);

  useEffect(() => {
    play();
    const onResize = () => play();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, [play]);

  if (!chrome) {
    return <canvas ref={canvasRef} className={styles.canvas} aria-label="타원형 트랙 경주 시뮬레이션" />;
  }

  return (
    <div className={`panel ${styles.replay}`}>
      <div className={styles.replayBar}>
        <span className={styles.fieldLabel}>경주 시뮬레이션 · 실제 구간 기록으로 재구성</span>
        <span className={styles.replayCtl}>
          <span className={styles.num}>{done ? "결승 통과" : `남은 거리 ${remain.toLocaleString("ko-KR")}m`}</span>
          <span className={styles.num}>{secLabel(clock)}초</span>
          <button type="button" className="btn border small" onClick={play}>다시 재생</button>
        </span>
      </div>
      {myPicks.length > 0 && (
        <div className={styles.followToggle} role="group" aria-label="말풍선이 따라갈 말">
          <button type="button" aria-pressed={follow === "leader"} onClick={() => setFollow("leader")}>선두 따라가기</button>
          <button type="button" aria-pressed={follow === "mine"} onClick={() => setFollow("mine")}>내 말({myPicks.join("·")}번) 따라가기</button>
        </div>
      )}
      <canvas ref={canvasRef} className={styles.canvas} aria-label="타원형 트랙 경주 시뮬레이션" />
      <p className={styles.liveOrder} aria-live="off">
        현재 순위 {order.map((n, i) => <b key={n}>{i ? " · " : ""}{n}</b>)}
      </p>
    </div>
  );
}
