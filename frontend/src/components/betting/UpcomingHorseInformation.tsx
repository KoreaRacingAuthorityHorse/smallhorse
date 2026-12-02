"use client";

import { useEffect, useRef } from "react";
import type { BlindEntry } from "@/lib/past-race/types";
import type { RaceEntry } from "@/types/racing";
import EntryTable from "@/components/past-race/EntryTable";

export default function UpcomingHorseInformation({ entries, horseEntries, selected, onToggle, className }: {
  entries: BlindEntry[]; horseEntries: RaceEntry[]; selected: number[]; onToggle: (number: number) => void; className?: string;
}) {
  const horseNames = Object.fromEntries(horseEntries.map((entry) => [entry.horseNo, {
    name: entry.horseName, jockey: entry.jockeyName || "기수 미정",
  }]));
  return <div className={className}><EntryTable entries={entries} selected={selected} onToggle={onToggle} horseNames={horseNames} upcoming /></div>;
}

export function UpcomingHorseInformationDialog({ open, entries, horseEntries, selected, onToggle, onClose }: {
  open: boolean; entries: BlindEntry[]; horseEntries: RaceEntry[]; selected: number[];
  onToggle: (number: number) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className="bet-horse-dialog" aria-labelledby="upcoming-horse-info-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClose={onClose}>
    <div className="bet-horse-dialog-head"><div><p className="bet-step">RACE ENTRIES</p><h2 id="upcoming-horse-info-title">출전마 정보</h2></div>
      <button type="button" className="bet-horse-dialog-close" onClick={onClose}>닫기</button></div>
    <p className="bet-muted">출전 번호를 누르면 베팅 선택에 반영됩니다. 실제 DB에서 제공되지 않는 배당과 통계는 표시하지 않습니다.</p>
    <UpcomingHorseInformation entries={entries} horseEntries={horseEntries} selected={selected} onToggle={onToggle} />
  </dialog>;
}
