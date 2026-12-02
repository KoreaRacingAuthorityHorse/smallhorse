"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { useAuth } from "@/components/auth-context";
import styles from "./page.module.css";
import { getServerPurchases } from "@/lib/purchase-api";

type PurchaseLine = { lineId: string; betType: string; selections: { horseNo: number; position: number | null }[]; unitStake: number };
type Purchase = { id: string; raceId: number; raceDate: string; raceNo: number; meetCode: number; meetName: string; totalStake: number; confirmedAt: string; betTypes: string | null; combinationSummary: string | null; combinationCount: number; raceStatus: string; raceResultStatus: string; betResultStatus: string; settlementStatus: string };
type PurchasePage = { items: Purchase[]; page: number; size: number; totalElements: number; totalPages: number };

const betNames: Record<string, string> = { WIN: "단승", PLACE: "연승", QUINELLA: "복승", EXACTA: "쌍승", QUINELLA_PLACE: "복연승", TRIO: "삼복승", TRIFECTA: "삼쌍승" };

export default function PurchaseHistoryPage() {
  const user = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    (getServerPurchases({ page, size: 20 }, controller.signal) as Promise<PurchasePage>)
      .then((result) => { setPurchases(result.items); setTotalPages(result.totalPages); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [user, reload, page]);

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
          <div className={styles.cardHead}><div><strong>{purchase.meetName} · {purchase.raceDate} 제{purchase.raceNo}경주</strong><time dateTime={purchase.confirmedAt}>{new Date(purchase.confirmedAt).toLocaleString("ko-KR")}</time></div><b>{purchase.totalStake.toLocaleString("ko-KR")} P</b></div>
          <ul><li><span>{(purchase.betTypes ?? "").split(", ").map((type) => betNames[type] ?? type).filter(Boolean).join(" · ") || "승식 정보 없음"}</span><span>{purchase.combinationSummary ?? "조합 요약 없음"}{purchase.combinationCount > 3 ? ` 외 ${purchase.combinationCount - 3}조합` : ""}</span><b>{purchase.combinationCount}조합</b></li></ul>
          <p>경주 {purchase.raceStatus} · 결과 {purchase.raceResultStatus} · 마권 {purchase.betResultStatus} · 정산 {purchase.settlementStatus}</p>
          <Link className={styles.detail} href={`/betting/upcoming/${purchase.raceId}/result/${encodeURIComponent(purchase.id)}`}>구매 상세 보기</Link>
        </article>)}
      </div>}
      {user && state === "ready" && totalPages > 1 && <nav aria-label="구매 내역 페이지"><button disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>이전</button><span>{page + 1} / {totalPages}</span><button disabled={page + 1 >= totalPages} onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}>다음</button></nav>}
    </main>
  </>;
}
