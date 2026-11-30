/* 구간별 순위 지도: 경주로 모양과 지점 좌표.
   지도는 서울 1800m 트랙(둘레 1668 단위)을 본뜬 도식이라, 거리만으로 출발 지점과 각 지점 위치를 계산한다. */

export const TRACK_LEN = 1668;
export const TRACK_PATH = "M312 250H130A100 100 0 0 1 130 50H650A100 100 0 0 1 650 250H312";

const K = TRACK_LEN / 1800; // 1m 당 트랙 좌표
const START_GATE = 90; // 출발 지점에서 '출발' 점까지 (트랙 좌표)
/** 결승선에서부터 잰 코너 위치 (트랙 좌표) */
const CORNER_AT: Record<string, number> = { "1C": 240, "2C": 440, "3C": 1060, "4C": 1290 };

export type SegPoint = { k: string; n: string; l: string; run: number };

/** 지점 이름. S1F 출발, 1C~4C 코너, G{n}F 결승 {n*200}m 전 */
export function segLabel(k: string): { n: string; l: string } {
  if (k === "S1F") return { n: "출발", l: "출발" };
  if (k === "FIN") return { n: "결승", l: "결승" };
  const corner = /^(\d)C$/.exec(k);
  if (corner) return { n: `${corner[1]}코너`, l: k };
  const g = /^G(\d)F$/.exec(k);
  if (g) return { n: `도착 ${+g[1] * 200}m 전`, l: `${+g[1] * 200}m` };
  return { n: k, l: k };
}

/** 결승선(좌표 0)에서 출발 지점까지의 트랙 좌표 */
export const startOffset = (dist: number) => (((TRACK_LEN - dist * K) % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;

/** 출발에서 각 지점까지 달린 거리(트랙 좌표)를 계산해 지점 목록을 만든다. 마지막은 항상 결승. */
export function segPoints(dist: number, checkpoints: readonly string[]): SegPoint[] {
  const d0 = startOffset(dist);
  const run = (k: string) => {
    if (k === "S1F") return START_GATE;
    if (k === "FIN") return dist * K;
    if (k in CORNER_AT) return (CORNER_AT[k] - d0 + TRACK_LEN) % TRACK_LEN;
    const g = /^G(\d)F$/.exec(k);
    return g ? (dist - +g[1] * 200) * K : START_GATE;
  };
  return [...checkpoints, "FIN"].map((k) => ({ k, ...segLabel(k), run: run(k) }));
}

/** 출발점에서 run 만큼 달린 구간만 칠하는 stroke-dasharray. 결승선을 넘어가면 두 조각으로 나눈다. */
export function progressDash(dist: number, run: number): string {
  const s = (startOffset(dist) + START_GATE) % TRACK_LEN;
  const len = Math.min(Math.max(run - START_GATE, 0.01), TRACK_LEN - 1);
  if (s + len <= TRACK_LEN) return `0 ${s} ${len} ${TRACK_LEN * 2}`;
  const wrapped = s + len - TRACK_LEN;
  return `${wrapped} ${s - wrapped} ${TRACK_LEN - s} ${TRACK_LEN}`;
}

/* TRACK_PATH 위 거리 s 지점의 좌표 (직선 182 → 반원 → 직선 520 → 반원 → 직선 338) */
export function trackPoint(s: number): [number, number] {
  const arc = Math.PI * 100;
  let t = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  if (t < 182) return [312 - t, 250];
  t -= 182;
  if (t < arc) { const a = Math.PI / 2 + t / 100; return [130 + 100 * Math.cos(a), 150 + 100 * Math.sin(a)]; }
  t -= arc;
  if (t < 520) return [130 + t, 50];
  t -= 520;
  if (t < arc) { const a = -Math.PI / 2 + t / 100; return [650 + 100 * Math.cos(a), 150 + 100 * Math.sin(a)]; }
  t -= arc;
  return [650 - t, 250];
}
