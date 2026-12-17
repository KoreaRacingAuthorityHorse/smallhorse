import type { MeetId } from "./data";

/** 경주 결과 표에서 눈에 띄게 할 대상. 말 한 마리, 기수 한 명, 조교사 한 명(그 조교사의 말 전부). */
export type FocusTarget = { by: "horse" | "jk" | "tr"; no: string };

/** 다른 탭에서 경주 탭으로 넘어올 때 열어야 할 경주와, 그 안에서 눈에 띄게 할 대상. */
export type RaceFocus = { meet: MeetId; date: string; no: number; target: FocusTarget };

/** 경주 결과에서 뒤로 돌아왔을 때 다시 열어 줄 상세. */
export type ReturnTo = { tab: "horse" | "people"; no: string };

/*
 * 탭 사이는 URL 해시(#race, #horse)로만 이동하고 각 탭의 선택 상태는 컴포넌트 안에 있어서,
 * 목적지를 모듈 변수로 한 번 넘겨준다. 경주 탭은 열릴 때 읽어 가고(peek), 읽은 뒤 consume 으로 비운다.
 */
let pending: RaceFocus | null = null;
let returnTo: ReturnTo | null = null;

export function goToRace(focus: RaceFocus, from: ReturnTo) {
  pending = focus;
  returnTo = from;
  window.location.hash = "race";
}

/** 강조 없이 다른 탭의 상세 화면으로만 이동한다. 예) 기수 상세의 "자주 탄 말" → 그 경주마 상세 */
export function goToDetail(tab: ReturnTo["tab"], no: string) {
  returnTo = { tab, no };
  window.location.hash = tab;
}

export const peekRaceFocus = () => pending;
export const consumeRaceFocus = () => { pending = null; };

/** 해당 탭이 다시 열릴 때 보여 줄 상세. 다른 탭용이면 null. 한 번 쓰면 consumeReturn 으로 비운다. */
export const peekReturn = (tab: ReturnTo["tab"]) => (returnTo?.tab === tab ? returnTo.no : null);
export const consumeReturn = (tab: ReturnTo["tab"]) => { if (returnTo?.tab === tab) returnTo = null; };

/** 이 대상이 경주 결과의 한 출전마(entry)에 해당하는지. */
export function isFocused(
  e: { horseNo: string; jockeyNo: string | null; trainerNo: string | null },
  t: FocusTarget | undefined,
) {
  if (!t) return false;
  return t.by === "horse" ? e.horseNo === t.no : t.by === "jk" ? e.jockeyNo === t.no : e.trainerNo === t.no;
}
