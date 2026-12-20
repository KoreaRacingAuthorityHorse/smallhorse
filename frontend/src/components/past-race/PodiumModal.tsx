"use client";

import { useEffect, useRef } from "react";
import type { RevealEntry } from "@/lib/past-race/types";
import HorseFigure from "./HorseFigure";
import styles from "./podium.module.css";

const CONFETTI_COLORS = ["#71192b", "#a78651", "#e8d4ae", "#C77FA2", "#fffdfa", "#B95853"];
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  left: `${((i * 37 + 13) % 100)}%`,
  width: 6 + (i % 3) * 3,
  height: i % 2 ? 6 + (i % 3) * 3 : (6 + (i % 3) * 3) * 2,
  round: i % 4 === 0,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  delay: `${((i * 0.23) % 3.2).toFixed(2)}s`,
  duration: `${(2.6 + (i % 5) * 0.3).toFixed(1)}s`,
}));

/**
 * 경주가 끝나면 뜨는 시상식 팝업. 1~3위 말이 시상대에 서고 1위 말이 환호한다.
 * 동착 등으로 1~3위가 비면 있는 말만 세운다.
 */
export default function PodiumModal({ open, entries, favRank, summary, onClose, onReplay }: {
  open: boolean;
  entries: RevealEntry[];
  /** 출주번호 → 경주 전 인기 순위 */
  favRank?: Map<number, number | null>;
  /** "내가 고른 7번은 9위 · −1,000P" 같은 한 줄 */
  summary?: string;
  onClose: () => void;
  onReplay?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const top = [1, 2, 3].map((pos) => entries.find((e) => e.pos === pos));
  const [first, second, third] = top;
  if (!first) return null;
  const fav = favRank?.get(first.no);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="podium-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className={styles.confettiLayer} aria-hidden="true">
        {CONFETTI.map((c, i) => (
          <span key={i} className={styles.confetti} style={{ left: c.left, width: c.width, height: c.height, borderRadius: c.round ? "50%" : 2, background: c.color, animationDelay: c.delay, animationDuration: c.duration }} />
        ))}
      </div>
      <div className={styles.card}>
        <button type="button" className={styles.close} aria-label="닫기" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <p className={styles.eyebrow}>FINISH · 경주 종료</p>
        <h2 id="podium-title" className={styles.title}>{first.no}번 {first.horse} 우승!</h2>
        <p className={styles.sub}>
          {fav ? `경주 전 인기 ${fav}위` : "우승"}{first.time != null ? ` · ${first.time.toFixed(1)}초` : ""}
        </p>

        <div className={styles.stage}>
          <svg className={`${styles.twinkle} ${styles.star1}`} aria-hidden="true" width="22" height="22" viewBox="0 0 20 20"><path d="M10 0L12.5 7.5 20 10 12.5 12.5 10 20 7.5 12.5 0 10 7.5 7.5z" fill="#a78651" /></svg>
          <svg className={`${styles.twinkle} ${styles.star2}`} aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path d="M10 0L12.5 7.5 20 10 12.5 12.5 10 20 7.5 12.5 0 10 7.5 7.5z" fill="#71192b" /></svg>
          <svg className={`${styles.twinkle} ${styles.star3}`} aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M10 0L12.5 7.5 20 10 12.5 12.5 10 20 7.5 12.5 0 10 7.5 7.5z" fill="#e8d4ae" /></svg>

          <div className={styles.columns}>
            <div className={styles.column}>
              {second && <div className={styles.idle}><HorseFigure no={second.no} width={150} label={`2위 ${second.no}번 ${second.horse}`} /></div>}
              <div className={`${styles.step} ${styles.step2}`}><b>2</b><span>{second?.horse ?? "-"}</span></div>
            </div>
            <div className={styles.column}>
              <div className={styles.cheer}><HorseFigure no={first.no} pose="cheer" width={176} label={`1위 ${first.no}번 ${first.horse}가 앞발을 들고 환호해요`} /></div>
              <div className={`${styles.step} ${styles.step1}`}><b>1</b><span>{first.horse}</span></div>
            </div>
            <div className={styles.column}>
              {third && <div className={`${styles.idle} ${styles.idleLate}`}><HorseFigure no={third.no} width={140} label={`3위 ${third.no}번 ${third.horse}`} /></div>}
              <div className={`${styles.step} ${styles.step3}`}><b>3</b><span>{third?.horse ?? "-"}</span></div>
            </div>
          </div>
        </div>

        {summary && <p className={styles.summary}>{summary}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onClose}>결과 자세히 보기</button>
          {onReplay && <button type="button" className={styles.secondary} onClick={onReplay}>다시보기</button>}
        </div>
      </div>
    </dialog>
  );
}
