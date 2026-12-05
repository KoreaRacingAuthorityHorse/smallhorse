import { getBetTypeMeta } from "@/lib/betting";
import { saddleStyle } from "@/components/past-race/saddle";
import type { BetCombination } from "@/types/racing";

export default function BetSlipPicks({ line }: { line: BetCombination }) {
  const ordered = getBetTypeMeta(line.betType).ordered;
  const spokenPicks = line.selections.map(({ horseNo, position }) => `${position ? `${position}위 ` : ""}${horseNo}번`).join(ordered ? " 다음 " : ", ");

  return <span className="bet-slip-picks" role="img" aria-label={spokenPicks}>
    {line.selections.map((selection, index) => <span className="bet-slip-pick" key={`${selection.horseNo}-${selection.position ?? index}`}>
      {selection.position != null && <small className="bet-slip-pick-position">{selection.position}위</small>}
      <span className="bet-saddle bet-slip-saddle" style={saddleStyle(selection.horseNo)} aria-hidden="true">{selection.horseNo}</span>
      {index < line.selections.length - 1 && <span className="bet-slip-pick-separator" aria-hidden="true">{ordered ? "›" : "·"}</span>}
    </span>)}
  </span>;
}
