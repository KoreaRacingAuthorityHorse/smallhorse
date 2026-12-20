/* 경주데이터 화면 공용 상수·포맷. 데이터는 백엔드 API(raceApi.ts)에서 가져온다. */

export type MeetId = 1 | 2 | 3;
export const MEETS: Record<MeetId, string> = { 1: "서울", 2: "제주", 3: "부산경남" };
export const MEET_IDS: MeetId[] = [1, 2, 3];
export const MEET_NAMES = MEET_IDS.map((m) => MEETS[m]);

/* 공통 포맷 */
export const wonMan = (n: number) => (n / 10000).toLocaleString() + "만원";
export const wonBig = (v: number) =>
  v >= 1e8 ? (v / 1e8).toFixed(2).replace(/\.?0+$/, "") + "억원" : Math.round(v / 1e4).toLocaleString() + "만원";
export const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + "%" : "-");
export const tier = (rate: number) => (rate >= 12 ? "hi" : rate >= 8 ? "mid" : "");
