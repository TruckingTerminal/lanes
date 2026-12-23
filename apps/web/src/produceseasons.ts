import { PRODUCE_SEASONS } from "@lanes/data";

/**
 * Page batch P84, part 2 (d): the produce calendar as the data runs it (packages/data economy.ts PRODUCE_SEASONS, read by
 * flows.ts for each place's fresh produce by its state's region). A region's busy months are the run of months whose
 * multiplier is over 1, January first, wrapping the year's end. The names are the regions' own, from the data's notes.
 */
const REGION_WORDS: Readonly<Record<string, string>> = {
  winter: "South Florida, the Rio Grande Valley and Yuma",
  west: "the Central Valley and the Salinas Valley",
  summer: "Georgia, the Carolinas, Michigan, the Northeast and Washington",
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** The first and last month (0 = January) of the longest run of months over 1, wrapping the year; null if none. */
export function busyMonths(curve: readonly number[]): [number, number] | null {
  const over = curve.map((x) => x > 1);
  if (!over.some(Boolean)) return null;
  if (over.every(Boolean)) return [0, 11];
  let best: [number, number] | null = null;
  let bestLen = 0;
  for (let s = 0; s < 12; s++) {
    if (!over[s] || over[(s + 11) % 12]) continue; // a run starts where the month before is not over 1
    let len = 0;
    while (len < 12 && over[(s + len) % 12]) len++;
    if (len > bestLen) [best, bestLen] = [[s, (s + len - 1) % 12], len];
  }
  return best;
}

/** Each region with its busy months: "South Florida, the Rio Grande Valley and Yuma November to April; …". */
export function produceCalendar(): string {
  return Object.entries(PRODUCE_SEASONS)
    .map(([id, curve]) => {
      const m = busyMonths(curve);
      return m ? `${REGION_WORDS[id] ?? id} ${MONTHS[m[0]]} to ${MONTHS[m[1]]}` : null;
    })
    .filter(Boolean)
    .join("; ");
}
