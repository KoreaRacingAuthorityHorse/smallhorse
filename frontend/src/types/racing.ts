export type TrackCode = "SEOUL" | "BUSAN" | "JEJU";
export type RaceStatus = "SCHEDULED" | "OPEN" | "CLOSED" | "CANCELLED" | "FINISHED";
export type BetType = "WIN" | "PLACE" | "QUINELLA" | "EXACTA" | "QUINELLA_PLACE" | "TRIO" | "TRIFECTA";
export type PurchaseMode = "individual" | "combination";

export interface Race {
  id: string;
  trackCode: TrackCode;
  raceDate: string;
  raceNo: number;
  startTime: string;
  distance: number;
  status: RaceStatus;
  className: string;
  image: string;
  entryCount: number;
  result?: number[];
  /** 경마장 이름(영천처럼 trackCode에 없는 곳). 없으면 trackCode로 표시 */
  venueName?: string;
  /** 경주 조건·주로 상태. 지난 경주(블라인드)에서 채운다 */
  conditions?: RaceConditions;
}

export interface RaceConditions {
  weather: string | null;
  track: string | null;
  waterPct: number | null;
  weightRule: string | null;
  ageCond: string | null;
  bigRace: boolean;
}

export interface RaceEntry {
  raceId: Race["id"];
  horseNo: number;
  horseName: string;
  jockeyName: string;
  scratched: boolean;
  /** 고를 수 없는 사유 표시. 없으면 "출전취소" */
  scratchLabel?: string;
  odds: number;
  /** 아래는 상세 표(최근 5전·스타일·전적·부담중량)용. 없으면 "미제공"으로 보인다 */
  recent?: string[];
  style?: string;
  starts?: number | null;
  wins?: number | null;
  carriedKg?: number | null;
  favRank?: number | null;
  placeOdds?: number | null;
  rating?: number | null;
  bodyWeight?: number | null;
  bodyWeightDelta?: number | null;
  sex?: string | null;
  age?: number | null;
  birthCountry?: string | null;
}

export interface Selection {
  horseNo: number;
  position?: number;
  horseName?: string | null;
  jockeyName?: string | null;
  bodyWeightKg?: number | null;
  bodyWeightDelta?: number | null;
}

export interface BetCombination {
  betType: BetType;
  selections: Selection[];
  unitStake: number;
}

export interface BetPurchase {
  id: string;
  raceId: Race["id"];
  mode: PurchaseMode | "mixed";
  combinations: BetCombination[];
  totalStake: number;
  confirmedAt: string;
  raceKind?: BetSlipItem["raceKind"];
  items?: BetSlipItem[];
  lines?: PurchaseLine[];
  resultStatus?: "pending";
}

/** One immutable slip entry; a combination group keeps its own identity. */
export interface BetSlipLine extends BetCombination {
  lineId: string;
}

export interface PurchaseLine extends BetSlipLine {
  ticketId?: string;
  slotId?: number;
  slotOrder?: number;
  raceId: string;
  raceKind: "upcoming" | "pastBlind";
  slipItemId: string;
  mode: PurchaseMode;
  groupId: string | null;
}

interface BetSlipItemBase {
  id: string;
  raceKind: "upcoming" | "pastBlind";
  raceId: string;
  betType: BetType;
  combinations: BetSlipLine[];
  duplicateApproval?: { approvedAt: string; duplicateLineIds: string[] };
}

export type BetSlipItem = BetSlipItemBase & (
  | { mode: "individual"; groupId: null }
  | { mode: "combination"; groupId: string }
);

/** Upcoming purchases have no result source until a real result is supplied. */
export type PurchaseResultState =
  | { raceKind: "upcoming" | "pastBlind"; status: "pending"; reveal?: never }
  | { raceKind: "pastBlind"; status: "settled"; reveal: import("@/lib/past-race/types").RaceReveal };
