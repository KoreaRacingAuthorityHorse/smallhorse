import type { MeetId } from "./data";

/** 다른 탭에서 경주 탭으로 넘어올 때 열어야 할 경주와, 그 안에서 눈에 띄게 할 말. */
export type RaceFocus = { meet: MeetId; date: string; no: number; horseNo: string };

/*
 * 탭 사이는 URL 해시(#race, #horse)로만 이동하고 각 탭의 선택 상태는 컴포넌트 안에 있어서,
 * 목적지를 모듈 변수로 한 번 넘겨준다. 경주 탭은 열릴 때 읽어 가고(peek), 읽은 뒤 consume 으로 비운다.
 */
let pending: RaceFocus | null = null;
/** 경주 결과에서 뒤로 돌아왔을 때 다시 열어 줄 경주마 */
let returnHorse: string | null = null;

export function goToRace(focus: RaceFocus, fromHorse: string) {
  pending = focus;
  returnHorse = fromHorse;
  window.location.hash = "race";
}

export const peekRaceFocus = () => pending;
export const consumeRaceFocus = () => { pending = null; };

/** 경주마 탭이 다시 열릴 때 보여 줄 상세. 한 번 쓰면 비운다. */
export const peekReturnHorse = () => returnHorse;
export const consumeReturnHorse = () => { returnHorse = null; };
