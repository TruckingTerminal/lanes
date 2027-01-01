import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Company } from "@lanes/engine";
import { PENDING } from "../../copy-pending.js";
import { PRO } from "../../copy-pro.js";
import { help } from "../../helplines.js";
import { DID_EARLIER, DID_LINES, didLog, type DidLine } from "../../limitsui.js";
import { proNow } from "../../pro/gate.js";
import { S, useData } from "../../state.js";
import { truckNumber } from "../../trucknos.js";
import { LockedRow } from "./LockedRow.js";

/**
 * "What the dispatcher did" where LANES Pro shows (ui/LimitsUI.tsx DispatcherDid draws it elsewhere): the newest five
 * lines, and the ones before them under Earlier. With Pro, every line the log keeps, and a pick of one truck where more
 * than one has lines. Without it, freeLog's lines, and the locked row where the log holds more.
 */
export function DidLog({ c }: { c: Company }): JSX.Element {
  useData();
  const [pick, setPick] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const w = S.game!.w;
  const all = didLog(w, c);
  const pro = proNow(w, c);
  const noOf = (id: number): number => {
    const t = w.trucks[id - 1];
    return t ? truckNumber(w, t) : id;
  };
  const trucks = pro ? [...new Set(all.map((x) => x.truckId))].sort((a, b) => noOf(a) - noOf(b)) : [];
  // A truck whose last line has aged out of the log is picked no longer.
  const on = pick !== null && trucks.includes(pick) ? pick : null;
  const shown = !pro ? freeLog(all, w.t - w.cfg.time.gameMinutesPerDay) : on === null ? all : all.filter((x) => x.truckId === on);
  const earlier = shown.slice(DID_LINES);
  return (
    <div class="stack dispatcherdid">
      <h4 class="label">{PENDING.didTitle}</h4>
      {trucks.length > 1 ? (
        <label class="small pro-didtruck">
          <span>{PRO.didShow}</span>
          <select {...help("pro.didTruck")} value={on === null ? "" : String(on)} onChange={(e) => setPick(Number((e.currentTarget as HTMLSelectElement).value) || null)}>
            <option value="">{PRO.didAll}</option>
            {trucks.map((id) => (
              <option key={id} value={String(id)}>
                {PRO.didTruck(noOf(id))}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {shown.length ? <Lines of={shown.slice(0, DID_LINES)} /> : <p class="small muted">{PENDING.didNone}</p>}
      {earlier.length ? (
        <details class="fold didearlier" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary class="small tap40" {...help("desk.didEarlier")}>{PENDING.didEarlier}</summary>
          {/* A long log is drawn only while it is open. */}
          {open || earlier.length <= DID_EARLIER ? <Lines of={earlier} /> : null}
        </details>
      ) : null}
      {shown.length < all.length && !pro ? <LockedRow k="did" line={PRO.lockedDid} /> : null}
    </div>
  );
}

function Lines({ of }: { of: readonly DidLine[] }): JSX.Element {
  return (
    <>
      {of.map((x, i) => (
        <p class="small" key={i}>
          {x.s}
        </p>
      ))}
    </>
  );
}

/**
 * The log without Pro: the lines since `from`, and whatever their age each truck's newest cleared round of bids, what it won
 * or who won instead. A day with no line has the newest one. Fifteen lines at most, a round's lines all there or none: the
 * trucks' rounds come before the day's other lines, and the newest before the older.
 */
export function freeLog(all: readonly DidLine[], from: number): readonly DidLine[] {
  // A round's bid lines for a truck are one piece; any other line is its own.
  const pieces = new Map<string, { lines: DidLine[]; last: boolean }>();
  const trucks = new Set<number>();
  all.forEach((x, i) => {
    const k = x.round === null ? `line ${i}` : `${x.truckId}:${x.round}`;
    const p = pieces.get(k);
    if (p) return void p.lines.push(x);
    pieces.set(k, { lines: [x], last: x.round !== null && !trucks.has(x.truckId) });
    if (x.round !== null) trucks.add(x.truckId);
  });
  const every = [...pieces.values()];
  const day = every.filter((p) => p.lines.some((x) => x.t >= from));
  const free = new Set<DidLine>();
  for (const p of [...every.filter((q) => q.last), ...(day.length ? day : every.slice(0, 1)).filter((q) => !q.last)]) {
    if (free.size + p.lines.length > DID_LINES + DID_EARLIER) break;
    for (const x of p.lines) free.add(x);
  }
  return all.filter((x) => free.has(x));
}
