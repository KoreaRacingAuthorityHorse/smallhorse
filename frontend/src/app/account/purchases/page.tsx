"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { useAuth } from "@/components/auth-context";
import styles from "./page.module.css";

type PurchaseLine = { lineId: string; betType: string; selections: { horseNo: number; position: number | null }[]; unitStake: number };
type Purchase = { id: string; raceId: number; totalStake: number; confirmedAt: string; lines: PurchaseLine[]; resultStatus: string };

const betNames: Record<string, string> = { WIN: "단승", PLACE: "연승", QUINELLA: "복승", EXACTA: "쌍승", QUINELLA_PLACE: "복연승", TRIO: "삼복승", TRIFECTA: "삼쌍승" };

export default function PurchaseHistoryPage() {
  const user = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    fetch("/api/bet-purchases", { credentials: "include", cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("구매 내역을 불러오지 못했습니다.");
        return response.json() as Promise<Purchase[]>;
      })
      .then((rows) => { setPurchases(rows); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [user, reload]);

  return <>
    <AppHeader active="dashboard" />
    <main className={styles.page}>
      <p className={styles.eyebrow}>MY ACCOUNT</p>
      <h1>구매 내역</h1>
      <p className={styles.description}>로그인한 계정으로 서버에 저장된 베팅 구매 내역입니다.</p>
      {!user && <section className={styles.notice}><p>구매 내역을 보려면 로그인해 주세요.</p><Link href="/login">로그인</Link></section>}
      {user && state === "loading" && <p className={styles.notice}>구매 내역을 불러오는 중입니다.</p>}
      {user && state === "error" && <section className={styles.notice} role="alert"><p>구매 내역을 불러오지 못했습니다.</p><button onClick={() => { setState("loading"); setReload((value) => value + 1); }}>다시 불러오기</button></section>}
      {user && state === "ready" && purchases.length === 0 && <p className={styles.notice}>저장된 구매 내역이 없습니다.</p>}
      {user && state === "ready" && purchases.length > 0 && <div className={styles.list}>
        {purchases.map((purchase) => <article className={styles.card} key={purchase.id}>
          <div className={styles.cardHead}><div><strong>경주 #{purchase.raceId}</strong><time dateTime={purchase.confirmedAt}>{new Date(purchase.confirmedAt).toLocaleString("ko-KR")}</time></div><b>{purchase.totalStake.toLocaleString("ko-KR")} P</b></div>
          <ul>{purchase.lines.map((line) => <li key={line.lineId}><span>{betNames[line.betType] ?? line.betType}</span><span>{line.selections.map((selection) => `${selection.position ? `${selection.position}착 ` : ""}${selection.horseNo}번`).join(" · ")}</span><b>{line.unitStake.toLocaleString("ko-KR")} P</b></li>)}</ul>
          <Link className={styles.detail} href={`/betting/upcoming/${purchase.raceId}/result/${encodeURIComponent(purchase.id)}`}>구매 상세 보기</Link>
        </article>)}
      </div>}
    </main>
  </>;
}
