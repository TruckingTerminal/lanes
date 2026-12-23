import type { JSX } from "preact";
import type { Load, World } from "@lanes/engine";
import { HAUL } from "../copy-haul.js";
import { cls } from "../format.js";
import { help } from "../helplines.js";
import { haulHelp, haulOf } from "../haulwords.js";

/**
 * Page batch P90: a load's Headhaul or Backhaul mark (standingOrders.ts loadHaul), with its help line; nothing for a load
 * that is neither. `compact`: the board row's small word.
 */
export function HaulMark({ w, l, compact = false }: { w: World; l: Pick<Load, "origin" | "dest" | "equipment">; compact?: boolean }): JSX.Element | null {
  const h = haulOf(w, l);
  if (h === null) return null;
  return (
    <span class={cls("haulmark", h, compact && "small")} data-haul={h} {...help(haulHelp(h))}>
      {HAUL.word[h]}
    </span>
  );
}
