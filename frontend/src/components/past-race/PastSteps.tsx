import styles from "./steps.module.css";

const STEPS = ["출전표 보고 고르기", "경주 보기", "결과 확인"] as const;

/** 지난 경주 도전의 진행 단계(1 고르기 → 2 경주 → 3 결과). */
export default function PastSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className={styles.steps} aria-label="진행 단계">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = n < current ? styles.done : n === current ? styles.now : "";
        return (
          <li key={label} className={state} aria-current={n === current ? "step" : undefined}>
            <span className={styles.num} aria-hidden="true">{n}</span>{label}
          </li>
        );
      })}
    </ol>
  );
}
