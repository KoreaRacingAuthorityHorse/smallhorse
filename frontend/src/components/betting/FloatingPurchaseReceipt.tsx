"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./FloatingPurchaseReceipt.module.css";
import type { TicketLine } from "./PurchaseTicketCard";

const betNames: Record<string, string> = {
  WIN: "단승식", PLACE: "연승식", QUINELLA: "복승식", EXACTA: "쌍승식",
  QUINELLA_PLACE: "복연승식", TRIO: "삼복승식", TRIFECTA: "삼쌍승식",
};
const points = (amount: number) => `${amount.toLocaleString("ko-KR")}P`;

export default function FloatingPurchaseReceipt({
  confirmedAt, totalStake, href, lines, slotCount, recent = false,
}: {
  confirmedAt: string;
  totalStake: number;
  href: string;
  lines: TicketLine[];
  slotCount?: number;
  recent?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const combination = lines.length > 1;
  const betTypes = [...new Set(lines.map((line) => betNames[line.betType] ?? line.betType))];
  const firstLine = lines[0];
  const slotOrder = firstLine?.slotOrder;
  const modeLabel = firstLine?.mode === "COMBINATION" || firstLine?.mode === "combination"
    ? "조합"
    : firstLine?.mode === "INDIVIDUAL" || firstLine?.mode === "individual"
      ? "개별"
      : null;
  const selections = (line: TicketLine) => (line.selections ?? []).slice(0, 3);

  return <article className={`${styles.purchase} ${recent ? styles.recent : ""}`}>
    <div className={styles.purchaseHead}>
      <div className={styles.race}><span className={styles.headBetNames}>{betTypes.join(" · ")}</span>{slotOrder != null ? <small>슬롯 {slotOrder}{modeLabel ? ` · ${modeLabel}` : ""} · {lines.length}마권</small> : slotCount != null && <small>{slotCount}슬롯 · {lines.length}마권</small>}{recent && <b>방금 구매</b>}</div>
      <time dateTime={confirmedAt}>{new Date(confirmedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</time>
    </div>

    {!combination ? <div className={styles.singleLine}>
      <div className={styles.horses}>{selections(lines[0]).map((pick) => <Horse key={`${pick.horseNo}-${pick.position ?? "pick"}`} pick={pick} />)}</div>
      <strong className={styles.amount}>{points(totalStake)}</strong>
    </div> : <>
      <div className={styles.combinationSummary}>
        <div><span className={styles.count}>전체 {lines.length}조합</span></div>
        <strong className={styles.amount}>{points(totalStake)}</strong>
        <button type="button" className={styles.expand} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? "접기" : "조합 펼쳐보기"}<span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
        </button>
      </div>
      {expanded && <div className={styles.combinations}>
        {lines.map((line, index) => <div className={styles.comboLine} key={line.lineId ?? `${line.betType}-${index}`}>
          <div className={styles.horses}>{selections(line).map((pick) => <Horse key={`${pick.horseNo}-${pick.position ?? "pick"}`} pick={pick} compact />)}</div>
          <strong className={styles.comboAmount}>{points(line.unitStake ?? 0)}</strong>
        </div>)}
      </div>}
    </>}

    <Link className={styles.detail} href={href}>마권 상세 보기 <span aria-hidden="true">↗</span></Link>
  </article>;
}

function Horse({ pick, compact = false }: { pick: NonNullable<TicketLine["selections"]>[number]; compact?: boolean }) {
  const horseName = pick.horseName || `${pick.horseNo}번`;
  return <span className={`${styles.horse} ${compact ? styles.horseCompact : ""}`}>
    <b className={styles.number}>{pick.horseNo}</b>
    <span className={styles.identity}><strong title={horseName}>{horseName}</strong><small>{pick.jockeyName ? `기수 ${pick.jockeyName}` : "기수 정보 없음"}</small></span>
  </span>;
}
