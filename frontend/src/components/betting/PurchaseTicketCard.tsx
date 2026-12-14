import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./RaceTicketsFloating.module.css";
import TicketHorseInfo from "./TicketHorseInfo";

export type TicketSelection = { horseNo: number; position?: number | null; horseName?: string | null; jockeyName?: string | null; bodyWeightKg?: number | null; bodyWeightDelta?: number | null };
export type TicketLine = { lineId?: string; ticketId?: string | null; slotId?: number; slotOrder?: number; mode?: "INDIVIDUAL" | "COMBINATION" | "individual" | "combination"; betType: string; selections?: TicketSelection[]; description?: string; unitStake?: number };

type Props = {
  ticketNumber: string;
  raceLabel: string;
  confirmedAt: string;
  totalStake: number;
  href: string;
  lines: TicketLine[];
  combinationCount: number;
  slotCount?: number;
  mode?: "INDIVIDUAL" | "COMBINATION";
  combinationPurchase: boolean;
  combinationIndex?: number;
  purchaseCombinationCount?: number;
  amountLabel?: string;
  recent?: boolean;
  /** 카드 위쪽 작은 글씨. 지난 경주 구매는 PAST RACE */
  raceKindLabel?: string;
  children?: ReactNode;
};

const names: Record<string, string> = { WIN: "단승", PLACE: "연승", QUINELLA: "복승", EXACTA: "쌍승", QUINELLA_PLACE: "복연승", TRIO: "삼복승", TRIFECTA: "삼쌍승" };
const formatPoints = (value: number) => `${value.toLocaleString("ko-KR")}P`;

export default function PurchaseTicketCard({ ticketNumber, raceLabel, confirmedAt, totalStake, href, lines, combinationCount, slotCount, mode, combinationPurchase, combinationIndex, purchaseCombinationCount, amountLabel = "총", recent = false, raceKindLabel = "UPCOMING RACE", children }: Props) {
  return <article className={`${styles.ticket} ${recent ? styles.recent : ""}`}>
    <div className={styles.ticketTop}><span className={styles.ticketMark} aria-hidden="true">TRACK:ON</span><span className={styles.ticketNumber}>TICKET {ticketNumber}</span></div>
    {recent && <span className={styles.recentLabel}>방금 구매</span>}
    <div className={styles.ticketBody}>
      <div className={styles.ticketRace}><span>{raceKindLabel}</span><strong>{raceLabel}</strong></div>
      <div className={styles.ticketLines}>
        {lines.map((line, index) => <div className={`${styles.ticketLine} ${line.unitStake === undefined ? styles.ticketLineNoStake : ""}`} key={line.lineId ?? `${line.betType}-${index}`}>
          <span className={styles.betBadge}>{names[line.betType] ?? line.betType}</span>
          {line.selections ? <span className={`${styles.ticketPicks} ${line.betType === "TRIFECTA" ? styles.ticketPicksTrifecta : ""}`}>{line.selections.map((pick, pickIndex) => <TicketHorseInfo key={`${pick.horseNo}-${pick.position ?? "x"}-${pickIndex}`} horseNo={pick.horseNo} horseName={pick.horseName} jockeyName={pick.jockeyName} position={pick.position} bodyWeightKg={pick.bodyWeightKg} bodyWeightDelta={pick.bodyWeightDelta} truncateName={line.betType === "TRIFECTA"} />)}</span> : <span className={styles.ticketDescription}>{line.description}</span>}
          {line.unitStake !== undefined && <strong>{formatPoints(line.unitStake)}</strong>}
        </div>)}
        {combinationCount > lines.length && <p className={styles.ticketExtra}>외 {combinationCount - lines.length}개 조합 · 상세에서 전체 확인</p>}
      </div>
      {children}
    </div>
    <div className={styles.ticketPerforation}><span className={styles.ticketPurchaseMeta}>구매 {new Date(confirmedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}{slotCount != null && <i className={styles.combinationLabel}>{slotCount}슬롯 · {combinationCount}마권</i>}{mode && <i className={styles.combinationLabel}>{mode === "COMBINATION" ? "조합" : "개별"}</i>}{combinationPurchase && <i className={styles.combinationLabel}>{combinationIndex != null && purchaseCombinationCount != null ? `조합 구매 · ${combinationIndex}/${purchaseCombinationCount}` : `조합 구매 · ${combinationCount}개 조합`}</i>}</span><b>{amountLabel} {formatPoints(totalStake)}</b></div>
    <Link className={styles.ticketLink} href={href}>마권 상세 보기 <span aria-hidden="true">↗</span></Link>
  </article>;
}
