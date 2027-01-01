import type { Company } from "@lanes/engine";
import { proShown } from "../../pro/gate.js";
import { closeSchool, schoolOpen } from "../../school/run.js";
import { bumpData, isPhone, onWorldReset, S, setTab } from "../../state.js";
import type { Tab } from "../../tabs.js";
import { feesOpenedFrom, feesPageLeft, feesPageOpen, feesShown, openFees } from "../FeeNotice.js";

/**
 * The way into the Pro page and back: an inner page of Money (Rack.tsx PANELS.money), opened from the ≡ menu, from More, or
 * from a screen's own row (LockedRow.tsx). Its Back goes to the screen it was opened from, and for a row, to that row. The
 * page is page state only, and closed by any other way off Money, so Money opens on its front next time.
 */

/** Where the page was opened from: the tab, the screen the Fees page's own Back goes to where that page stood there (else null), and the row pressed. */
interface From {
  tab: Tab;
  fees: Tab | null;
  row: string | null;
}
let from: From | null = null;
onWorldReset(() => {
  from = null;
});

/** The person's carrier, whose Pro is on screen (a brokerage in view goes by its carrier). */
export function proCompany(): Company | null {
  const g = S.game;
  return g ? (g.carrier ?? g.player ?? null) : null;
}

/** Whether anything of Pro shows for the company in view: its doors, its page and its rows. */
export const proHere = (): boolean => !!proCompany() && proShown(S.game!.w);

/** Whether Money shows the Pro page now. */
export const proPageOpen = (): boolean => from !== null && S.tab === "money" && proHere();

/** Where the page was opened from; Money's front if nothing says. */
export const proOpenedFrom = (): From => from ?? { tab: "money", fees: null, row: null };

/** A row's element id, by its own name. */
export const proRowId = (row: string): string => `pro-row-${row}`;

/** Opens the Pro page from the screen in view; `row`: the locked row pressed, which its Back returns to. */
export function openPro(row: string | null = null): void {
  if (!proHere()) return;
  if (proPageOpen()) return toTop();
  const at: From = { tab: S.tab, fees: feesPageOpen() && feesShown() ? feesOpenedFrom() : null, row };
  setTab("money");
  // Before the first load Money is shut, and the press has said so (state.ts setTab).
  if (S.tab !== "money") return;
  if (schoolOpen()) closeSchool();
  feesPageLeft();
  from = at;
  if (phoneNow() && S.sheet === "strip") S.sheet = "half";
  bumpData();
  toTop();
}

/** Closes the page and goes back where it was opened from. */
export function closePro(): void {
  const at = proOpenedFrom();
  from = null;
  if (at.fees) openFees(undefined, false, at.fees);
  else if (at.tab !== "money") setTab(at.tab);
  bumpData();
  if (at.row) toRow(at.row);
}

/** The page was left by any other way (a tab). */
export function proPageLeft(): void {
  from = null;
}

const phoneNow = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && isPhone();

/** Once the next screen is drawn. */
function drawn(f: () => void): void {
  if (typeof requestAnimationFrame !== "function" || typeof document === "undefined") return;
  requestAnimationFrame(() => requestAnimationFrame(f));
}
const toTop = (): void => drawn(() => document.querySelector(".panelbox")?.scrollTo?.(0, 0));
/** The row in view again, any fold round it open. */
function toRow(row: string): void {
  drawn(() => {
    const el = document.getElementById(proRowId(row));
    if (!el) return;
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) (d as HTMLDetailsElement).open = true;
    el.scrollIntoView?.({ block: "center" });
  });
}
