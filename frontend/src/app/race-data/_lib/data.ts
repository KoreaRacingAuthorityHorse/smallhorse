/* 경주데이터 목업: 시드 기반 가상 데이터 (서버·클라이언트 렌더 결과가 같도록 Math.random 미사용)
   경주 탭은 백엔드 API(raceApi.ts)를 쓰고, 기수·조교사·경주마·데이터 소개 탭만 아직 이 목업을 쓴다. */

export type MeetId = 1 | 2 | 3;
export const MEETS: Record<MeetId, string> = { 1: "서울", 2: "제주", 3: "부산경남" };
export const MEET_IDS: MeetId[] = [1, 2, 3];
export const MEET_NAMES = MEET_IDS.map((m) => MEETS[m]);

const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const picker = (rnd: () => number) => <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];

export const HORSES = ["한강캡틴", "청룡의꿈", "새벽질주", "황금빛노을", "강철심장", "푸른초원", "불꽃승부", "은빛갈기", "천하무적", "바람의아들", "별빛기수", "폭풍전야", "행운의여신", "대지의왕", "번개발굽", "승리의함성"];
const JK = [["박태종", "080103"], ["김동현", "080211"], ["이서준", "080304"], ["최우진", "080415"], ["정하늘", "080522"], ["문세영", "080098"], ["조은별", "080617"], ["한지호", "080733"], ["유재민", "080844"], ["오태양", "080901"]] as const;
const TR = [["서인석", "070165"], ["김영관", "070101"], ["박대흥", "070188"], ["이신영", "070214"], ["최기홍", "070250"], ["안병기", "070302"], ["송문길", "070377"], ["지용철", "070410"]] as const;

/* 기수·조교사 */
export type RecentRun = { rcDate: string; meet: string; rcNo: number; hrName: string; stOrd: number | null };
export type Person = { name: string; no: string; meet: string; age: number; T: number; w: number; p2: number; p3: number; recent: RecentRun[] };
const RACEDAYS = ["20261011", "20261010", "20261004", "20261003", "20260920", "20260919", "20260913", "20260912", "20260906", "20260905"];

function genPeople() {
  const rnd = seeded(11), pick = picker(rnd);
  const P: Record<"jk" | "tr", Person[]> = { jk: [], tr: [] };
  const mk = (list: readonly (readonly [string, string])[], T0: number, key: "jk" | "tr", extra: number) =>
    list.forEach(([name, no], i) => {
      const T = T0 + Math.floor(rnd() * 2200), w = Math.floor(T * (0.05 + rnd() * 0.1));
      const meet = MEET_NAMES[i % 3], r = w / T;
      const recent = RACEDAYS.map((d) => {
        const u = rnd();
        const stOrd = u < 0.03 ? null : u < r * 1.3 ? 1 : u < r * 2.6 ? 2 + Math.floor(rnd() * 2) : 4 + Math.floor(rnd() * 8);
        return { rcDate: d, meet, rcNo: 1 + Math.floor(rnd() * 10), hrName: pick(HORSES), stOrd };
      });
      P[key].push({ name, no, meet, age: extra + Math.floor(rnd() * 20), T, w, p2: Math.floor(w * 1.1), p3: Math.floor(w * 1.2), recent });
    });
  mk(JK, 300, "jk", 24);
  mk(TR, 800, "tr", 40);
  return P;
}
export const PEOPLE = genPeople();


/* 데이터 소개 */
export const SOURCES = [
  ["경주 출전표", "경주 조건과 출전마, 기수, 조교사, 마주를 보여줘요.", "2024-01 ~", "사전"],
  ["경주 결과", "착순, 주파 기록, 도착차, 확정 단승·연승 배당을 담아요.", "2015-01 ~", "결과"],
  ["주로 상태", "경주마다 주로 상태, 함수율, 날씨를 기록해요.", "2014-01 ~", "사전"],
  ["구간별 순위", "출발·코너·결승 직전 등 구간을 지날 때의 순위와 누적 기록이에요.", "2015-01 ~", "결과"],
  ["확정 배당률", "단승부터 삼쌍승까지 7개 승식의 모든 조합 배당이에요.", "2023-01 ~", "결과"],
  ["기수 변경", "경주 전에 바뀐 기수와 변경 사유를 알려줘요.", "수시 갱신", "사전"],
  ["기수·조교사·마주", "소속, 데뷔일, 통산·최근 1년 성적이에요.", "현재 기준", "누적"],
] as const;
export const FIELDS = [
  ["chulNo · hrName · hrNo", "출주번호, 마명, 마번", "경주 전"],
  ["sex · age · wgBudam · wgHr · df", "성별, 연령, 부담중량, 마체중, 증감", "경주 전"],
  ["jkName · trName · owName", "기수, 조교사, 마주", "경주 전"],
  ["rcDist · rank · stTime · chaksun1~5", "거리, 등급, 출발시각, 착순별 상금", "경주 전"],
  ["track · waterPercent · weather", "주로 상태, 함수율, 날씨", "경주 전"],
  ["stOrd · rcTime · differ · win · plc", "착순, 기록, 도착차, 단승·연승", "경주 후"],
  ["sjS1fOrd · sj_3cOrd · sj_4cOrd · sjG1fOrd", "구간별 통과 순위 (서울 기준)", "경주 후"],
  ["seS1fAccTime · se_3cAccTime · seG1fAccTime", "구간별 누적 기록 (서울)", "경주 후"],
  ["pool · chulNo~chulNo3 · odds", "승식별 확정 배당률", "경주 후"],
] as const;

/* 공통 포맷 */
export const wonMan = (n: number) => (n / 10000).toLocaleString() + "만원";
export const wonBig = (v: number) =>
  v >= 1e8 ? (v / 1e8).toFixed(2).replace(/\.?0+$/, "") + "억원" : Math.round(v / 1e4).toLocaleString() + "만원";
export const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + "%" : "-");
export const tier = (rate: number) => (rate >= 12 ? "hi" : rate >= 8 ? "mid" : "");
