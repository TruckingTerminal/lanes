import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import { Btn } from "../bits.js";
import { ProPlate } from "./ProPlate.js";
import { openPro, proHere, proRowId } from "./route.js";

/**
 * The row a screen shows where something of it lives in Pro and the company has none: one quiet line, the Pro plate, and
 * "See Pro", which opens the Pro page with its Back to this row. It says what is there and never teases a figure. Nothing
 * where Pro doesn't show. `k`: the row's own name, one of a kind on the page.
 */
export function LockedRow({ k, line }: { k: string; line: string }): JSX.Element | null {
  if (!proHere()) return null;
  return (
    <div class="pro-row" id={proRowId(k)}>
      <span class="pro-rowline small muted">{line}</span>
      <ProPlate />
      <Btn sm ghost class="tap40" help="pro.see" onClick={() => openPro(k)}>
        {PRO.see}
      </Btn>
    </div>
  );
}
