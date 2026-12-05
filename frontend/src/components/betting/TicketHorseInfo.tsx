import styles from "./RaceTicketsFloating.module.css";

type Props = {
  horseNo: number;
  horseName?: string | null;
  jockeyName?: string | null;
  position?: number | null;
  bodyWeightKg?: number | null;
  bodyWeightDelta?: number | null;
  truncateName?: boolean;
};

function displayName(name: string | null | undefined, horseNo: number, truncate: boolean) {
  const value = name || `출주마 ${horseNo}번`;
  if (!truncate) return value;
  const characters = Array.from(value);
  return characters.length > 6 ? `${characters.slice(0, 6).join("")}...` : value;
}

export default function TicketHorseInfo({ horseNo, horseName, jockeyName, position, bodyWeightKg, bodyWeightDelta, truncateName = false }: Props) {
  return <span className={styles.horseInfo}>
    <span className={styles.horseNumberWrap}>
      <b className={styles.horseNo}>{horseNo}</b>
      {position != null && <small className={styles.horsePosition}>{position}</small>}
    </span>
    <span className={styles.horseIdentity}>
      <strong className={styles.horseName}>{displayName(horseName, horseNo, truncateName)}</strong>
      <small className={styles.jockeyName}>{jockeyName ? `기수 ${jockeyName}` : "기수 정보 없음"}{bodyWeightKg != null && ` · ${bodyWeightKg}kg${bodyWeightDelta == null ? "" : ` (${bodyWeightDelta > 0 ? "+" : ""}${bodyWeightDelta})`}`}</small>
    </span>
  </span>;
}
