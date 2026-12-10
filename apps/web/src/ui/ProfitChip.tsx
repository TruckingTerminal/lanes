import type { JSX } from "preact";
import type { Load, Truck, World } from "@lanes/engine";
import { chipCash, chipFd, dockWaits, type ChipPair } from "../board.js";
import { CHIP, DELIVERED, DOCK } from "../copy.js";
import { cls, hhmm, profitNotRed, roundsToZero, weekdayDate } from "../format.js";
import { FIXES } from "../copy-fixes.js";
import { truckPlan } from "../windowsui.js";

/**
 * R14's chip: "+607 · cash −103 · held 710" while the lease holds (the held part on a laptop only; on a phone it's on the
 * sheet), "+607" when nothing is held. Coloured by the profit; the cash figure amber when negative. Never wraps.
 */
export function ProfitChip({ p }: { p: ChipPair }): JSX.Element {
  // Page batch P9, item 7: a profit that rounds to 0 FD reads "0" with no sign, drawn as a profit of 0 or more is; a loss
  // under half an FD read "−0" in red.
  const zero = roundsToZero(p.profit);
  const up = profitNotRed(p.profit);
  const held = p.held >= 0.5;
  // The cash segment carries the owner's draw (R14's one arithmetic), so cash and held can exceed the profit: said here, as the pay card says it.
  const draw = held && (p.draw ?? 0) >= 0.5 ? ` (${DELIVERED.drawNote(chipFd(p.draw!))})` : "";
  const label = held ? `${CHIP.a11y(chipCash(p.profit), chipCash(p.cash), chipFd(p.held))}${draw}` : CHIP.a11yNoHold(chipCash(p.profit));
  return (
    <span class={cls("chip", "profitchip", up ? "good" : "bad")} aria-label={label} title={label}>
      {zero ? "0" : CHIP.profit(chipFd(p.profit), up)}
      {held ? (
        <>
          {" · "}
          <span class={p.cash < -0.5 ? "warn" : undefined}>{CHIP.cash(chipCash(p.cash))}</span>
          <span class="laptop-only">
            {" · "}
            {CHIP.held(chipFd(p.held))}
          </span>
        </>
      ) : null}
    </span>
  );
}

/** The dock warning at booking (board.ts dockWaits): a closed dock at the pickup or the receiver, when it opens, and the wait. */
export function DockWarning({ w, t, l, dh }: { w: World; t: Truck; l: Load; dh: number }): JSX.Element | null {
  // Page batch P7, item 7: the receiver's line reads the truck line's arrival (the truck's own plan) when there is one.
  const d = dockWaits(w, t, l, dh, truckPlan(w, t, l)?.deliverT);
  if (!d.pickup && !d.delivery) return null;
  const when = (at: number) => `${weekdayDate(Math.floor(at / w.cfg.time.gameMinutesPerDay))} ${hhmm(at)}`;
  return (
    <p class="warn small">
      {d.pickup ? DOCK.pickup(when(d.pickup.openT), Math.round(d.pickup.waitMin / 60)) : null}
      {d.pickup && d.delivery ? <br /> : null}
      {d.delivery ? DOCK.delivery(when(d.delivery.openT), Math.round(d.delivery.waitMin / 60), when(d.delivery.arriveT)) : null}
      {/* The director's §26 and §29 (detention.fromOpening): a wait at a shut dock is the carrier's own time. */}
      {w.cfg.detention.enabled && w.cfg.detention.fromOpening === true ? (
        <>
          <br />
          {FIXES.dockWaitUnpaid}
        </>
      ) : null}
    </p>
  );
}
