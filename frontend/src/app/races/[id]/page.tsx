import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getRaceDetail } from "@/lib/race-api";
import RaceBettingClient from "@/components/betting/RaceBettingClient";
import "./racing.css";

export default function RacePage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="container" role="status" style={{ padding: "60px 0" }}>경주 정보를 불러오는 중입니다…</div>}><RacePageContent params={params} /></Suspense>;
}

async function RacePageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let detail: Awaited<ReturnType<typeof getRaceDetail>> | null = null;
  let lookupError: unknown = null;
  try {
    detail = await getRaceDetail(id);
  } catch (error) { lookupError = error; }
  if ((lookupError as Error & { status?: number } | null)?.status === 404) notFound();
  if (lookupError || !detail) return <div className="container" role="alert" style={{ padding: "60px 0" }}>경주 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</div>;
  return <RaceBettingClient key={id} race={detail.race} entries={detail.entries} />;
}
