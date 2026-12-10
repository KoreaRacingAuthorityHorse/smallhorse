export type TicketGroupLine = { slotId?: number | null; ticketId?: string | null; lineId?: string; betType: string };

/** Group lines by their purchase slot ID, falling back to ticket/line IDs for legacy rows. */
export function groupTicketLines<T extends TicketGroupLine>(lines: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    const key = line.slotId != null
      ? `slot:${line.slotId}`
      : line.ticketId
        ? `ticket:${line.ticketId}`
        : `legacy-line:${line.lineId ?? `${line.betType}:${groups.size}`}`;
    const group = groups.get(key);
    if (group) group.push(line);
    else groups.set(key, [line]);
  }
  return [...groups.values()];
}
