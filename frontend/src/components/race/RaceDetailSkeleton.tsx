import AppHeader from "@/components/AppHeader";

export default function RaceDetailSkeleton() {
  return <div className="bet-page">
    <AppHeader active="bet-upcoming" />
    <main className="bet-main"><div className="bet-container" aria-busy="true" aria-label="경주 정보 불러오는 중">
      <div className="bet-back">← 경주 목록으로</div>
      <header className="bet-heading race-detail-skeleton-heading">
        <div><div className="race-skeleton race-skeleton-eyebrow" /><div className="race-skeleton race-skeleton-title" /><div className="race-skeleton race-skeleton-meta" /></div>
        <div className="race-skeleton race-skeleton-status" />
      </header>
      <div className="bet-layout">
        <div className="bet-primary"><section className="bet-panel bet-entries">
          <div className="bet-section-head"><div><div className="race-skeleton race-skeleton-eyebrow" /><div className="race-skeleton race-skeleton-subtitle" /></div></div>
          <div className="race-skeleton-table" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <div className="race-skeleton-row" key={index}><i className="race-skeleton race-skeleton-number" /><i className="race-skeleton race-skeleton-name" /><i className="race-skeleton race-skeleton-jockey" /></div>)}</div>
        </section></div>
        <aside className="bet-sidebar"><section className="bet-panel race-skeleton-controls" aria-hidden="true"><div className="race-skeleton race-skeleton-subtitle" /><div className="race-skeleton race-skeleton-control" /><div className="race-skeleton race-skeleton-control" /><div className="race-skeleton race-skeleton-control" /></section></aside>
      </div>
    </div></main>
  </div>;
}
