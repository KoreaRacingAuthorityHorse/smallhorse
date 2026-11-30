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
const OW = [["나기두", "121008"], ["김해강", "121120"], ["박유진", "121207"], ["이도윤", "121315"]] as const;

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

/* 경주마 */
export type HorseRun = { d: string; meet: string; no: number; dist: number; o: number; jk: string; t: string; wt: number };
export type Horse = {
  name: string; en: string; no: string; meet: string; sex: string; age: number; birth: string; rank: string; origin: string;
  tr: string; ow: string; sire: readonly [string, string]; dam: readonly [string, string];
  T: number; w: number; p2: number; p3: number; Y: number; y1: number; s6: number; prize: number; prizeY: number; price: string;
  bits: string[]; ill: { d: string; n: string }[]; bl: number; bld: string[]; recent: HorseRun[];
};

function genHorses(): Horse[] {
  const r = seeded(77), pk = picker(r);
  const EN: Record<string, string> = { "한강캡틴": "HANGANG CAPTAIN", "청룡의꿈": "CHEONGRYONG DREAM", "새벽질주": "SAEBYEOK SPRINT", "황금빛노을": "GOLDEN SUNSET", "강철심장": "STEEL HEART", "푸른초원": "BLUE MEADOW", "불꽃승부": "FIRE DUEL", "은빛갈기": "SILVER MANE", "천하무적": "INVINCIBLE", "바람의아들": "SON OF WIND", "별빛기수": "STARLIGHT RIDER", "폭풍전야": "BEFORE STORM", "행운의여신": "LADY FORTUNE", "대지의왕": "KING OF EARTH", "번개발굽": "LIGHTNING HOOF", "승리의함성": "VICTORY CRY" };
  const SIRE = [["메니피", "MENIFEE"], ["캡틴스티브", "CAPTAIN STEVE"], ["더웨이", "THE WAY"], ["스마트스트라이크", "SMART STRIKE"], ["애니기븐새터데이", "ANY GIVEN SATURDAY"]] as const;
  const DAM = [["스마트어트랙션", "SMART ATTRACTION"], ["그레이렌", "GREY WREN"], ["달리자", "DALLIJA"], ["별의노래", "STAR SONG"], ["하늘정원", "SKY GARDEN"]] as const;
  const BITS = ["계란형큰고리재갈", "망사눈가면", "혀보정끈", "망사가면", "반가지큰고리재갈", "양털코굴레"];
  const ILL = ["운동기인성 피로회복", "좌전구절찰과상", "인푸렌자예방접종", "교돌상", "양전지 근육통", "감기"];
  const fmtT = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, "0")}`;
  return HORSES.map((name, i) => {
    const meet = MEET_NAMES[i % 3], T = 8 + Math.floor(r() * 50), rate = 0.04 + r() * 0.2;
    const w = Math.round(T * rate), p2 = Math.round(T * (0.08 + r() * 0.1)), p3 = Math.round(T * (0.08 + r() * 0.1));
    const Y = Math.max(2, Math.round(T * (0.3 + r() * 0.4))), y1 = Math.round((w * Y) / T), s6 = Math.max(1, Math.round(Y * 0.5));
    let wt = 440 + Math.floor(r() * 60);
    const recent = RACEDAYS.map((d) => {
      wt += Math.floor(r() * 13) - 6;
      const u = r(), o = u < rate * 1.4 ? 1 : u < rate * 3 ? 2 + Math.floor(r() * 2) : 4 + Math.floor(r() * 8), dist = pk([1000, 1200, 1400, 1700, 1800]);
      return { d, meet, no: 1 + Math.floor(r() * 10), dist, o, jk: pk(JK)[0], t: fmtT(dist / 16.4 + r() * 3), wt };
    });
    const bl = r() < 0.25 ? 1 + Math.floor(r() * 2) : 0;
    return {
      name, en: EN[name], no: String(43000 + i * 517).padStart(7, "0"), meet, sex: pk(["수", "암", "거"]), age: 3 + Math.floor(r() * 4),
      birth: `20${19 + Math.floor(r() * 4)}.0${2 + Math.floor(r() * 3)}.${10 + Math.floor(r() * 18)}`,
      rank: pk(["국6", "국5", "국4", "국3"]), origin: pk(["한국", "한국", "미국", "일본"]), tr: pk(TR)[0], ow: pk(OW)[0], sire: pk(SIRE), dam: pk(DAM),
      T, w, p2, p3, Y, y1, s6, prize: Math.round(((T * 6 + w * 40) * 1e6) / 4 + r() * 5e7), prizeY: Math.round(Y * 7e6),
      price: pk(["50,000천원(개별)", "자가생산", "수증", "12,000천원(경매)"]),
      bits: r() < 0.15 ? [] : Array.from({ length: 1 + Math.floor(r() * 3) }, () => pk(BITS)).filter((x, i, a) => a.indexOf(x) === i),
      ill: Array.from({ length: Math.floor(r() * 3) }, (_, k) => ({ d: `2026.0${9 - k}.${10 + Math.floor(r() * 18)}`, n: pk(ILL) })),
      bl, bld: ["2025.12.20", "2026.03.08"].slice(0, bl), recent,
    };
  });
}
export const HORSE_LIST = genHorses();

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
