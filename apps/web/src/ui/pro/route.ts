import type { Company } from "@lanes/engine";
import { proNow, proShown } from "../../pro/gate.js";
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
/** The row last pressed into the page, kept until the player goes to another tab: Money is drawn afresh on the way back. */
let trip: string | null = null;
onWorldReset(() => {
  from = null;
  trip = null;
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

/**
 * Closes the school's list, which stands over the panel. ProPage.tsx gives it: screens the lessons themselves stand on import
 * this file, which therefore can't import the school.
 */
let shutSchool = (): void => undefined;
export const setSchoolShut = (f: () => void): void => void (shutSchool = f);

/** Opens the Pro page from the screen in view; `row`: the locked row pressed, which its Back returns to. */
export function openPro(row: string | null = null): void {
  if (!proHere()) return;
  if (proPageOpen()) return toTop();
  const at: From = { tab: S.tab, fees: feesPageOpen() && feesShown() ? feesOpenedFrom() : null, row };
  setTab("money");
  // Before the first load Money is shut, and the press has said so (state.ts setTab).
  if (S.tab !== "money") return;
  shutSchool();
  feesPageLeft();
  from = at;
  trip = row;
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

/** The page is gone from the screen; a tab pressed meanwhile ends the trip with it. */
export function proPageLeft(): void {
  from = null;
  if (S.tab !== "money") trip = null;
}

// --- Julia's letter (ReportPro.tsx), the other inner page of Pro's on Money -----------------------------------------------

/** Where the letter was opened from: a tab, or the Pro page with its own way back. */
interface ReportFrom {
  tab: Tab;
  page: From | null;
}
let report: ReportFrom | null = null;
/** A screen one of the letter's buttons opened, which has a way back to it for as long as the player stays there. */
let aside: { tab: Tab; to: ReportFrom } | null = null;
onWorldReset(() => {
  report = null;
  aside = null;
});

/** Whether the letter is there for the company: Pro shows, and the company has it now. */
export const reportHere = (): boolean => proHere() && proNow(S.game!.w, proCompany());
/** Whether Money shows the letter now. */
export const reportOpen = (): boolean => report !== null && S.tab === "money" && reportHere();
export const reportOpenedFrom = (): ReportFrom => report ?? { tab: "money", page: null };

/** Opens the letter from the screen in view. */
export function openReport(): void {
  if (!reportHere() || reportOpen()) return;
  const at: ReportFrom = { tab: S.tab, page: proPageOpen() ? from : null };
  setTab("money");
  if (S.tab !== "money") return;
  shutSchool();
  feesPageLeft();
  from = null;
  show(at);
}
function show(at: ReportFrom): void {
  report = at;
  aside = null;
  if (phoneNow() && S.sheet === "strip") S.sheet = "half";
  bumpData();
  toTop();
}
/** Closes the letter and goes back where it was opened from. */
export function closeReport(): void {
  const at = reportOpenedFrom();
  report = null;
  if (at.page) {
    from = at.page;
    toTop();
  } else if (at.tab !== "money") setTab(at.tab);
  bumpData();
}
/** The letter is gone from the screen: closed for good, unless the Fees page stands over it, whose own Back goes to Money and so to the letter. */
export function reportLeft(): void {
  if (!feesPageOpen()) report = null;
}
/** One of the letter's buttons: `go` opens the screen it names, and that screen has the way back to the letter. */
export function leaveReport(go: () => void): void {
  const at = report;
  report = null;
  go();
  if (!at) return;
  if (feesPageOpen()) report = at;
  else aside = { tab: S.tab, to: at };
  bumpData();
}
/** Whether the screen in view was opened from the letter and stands on its own, so the panel gives it the way back (Rack.tsx). Another tab ends the letter's hold on both. */
export function reportAside(): boolean {
  if (report && S.tab !== "money") report = null;
  if (aside && aside.tab !== S.tab) aside = null;
  return aside !== null && reportHere() && !reportOpen() && !proPageOpen() && !feesPageOpen();
}
export function backToReport(): void {
  const at = aside?.to ?? { tab: "money", page: null };
  setTab("money");
  show(at);
}
/** A section on the screen in view, opened and brought to the top, once it is drawn. */
export const toSection = (id: string): void =>
  drawn(() => {
    const el = document.getElementById(id) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;
    drawn(() => el.scrollIntoView?.({ block: "start" }));
  });

/** Whether the player is back on Money from a trip to the Pro page through this row; `proTripOver` once that has been used. */
export const proTripFrom = (row: string): boolean => trip === row;
export const proTripOver = (): void => void (trip = null);

export const phoneNow = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && isPhone();

/** Once the next screen is drawn. */
function drawn(f: () => void): void {
  if (typeof requestAnimationFrame !== "function" || typeof document === "undefined") return;
  requestAnimationFrame(() => requestAnimationFrame(f));
}
/** The page from its top: the laptop scrolls its panel, the phone its sheet. */
export const toTop = (): void => drawn(() => document.querySelectorAll(".panelbox, .sheetbody").forEach((b) => b.scrollTo?.(0, 0)));
/** How long a screen takes to come to rest: a phone's Truck tab brings a fresh pay card to its top as it opens (Rolling.tsx LandInView). */
const REST_MS = 500;
/** What a player moves the screen with. */
const INPUTS = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"] as const;
/** Once the screen is at rest: not after anything the player did since, nor on another tab or for another company. */
function atRest(f: () => void): void {
  const at = { tab: S.tab, game: S.game, view: S.game?.inView };
  let touched = false;
  const note = (): void => void (touched = true);
  for (const k of INPUTS) document.addEventListener(k, note, { capture: true, passive: true });
  setTimeout(() => {
    for (const k of INPUTS) document.removeEventListener(k, note, { capture: true });
    if (!touched && S.tab === at.tab && S.game === at.game && S.game?.inView === at.view) f();
  }, REST_MS);
}
/** The first of these cards the screen has, by the page's own landing (Walkthrough.tsx walkTop, given by the caller); and once more at rest, where the screen moved by itself. */
export function toCard(targets: readonly string[], land: (el: Element) => void): void {
  const go = (): void => {
    const el = targets.map((t) => document.querySelector(t)).find((e) => e);
    if (el) land(el);
  };
  drawn(() => (go(), atRest(go)));
}
/**
 * The row in view again, any fold round it open; and once more at rest if the screen has moved away from it by itself: not
 * after anything the player did since, nor on another tab or for another company, and then it opens no fold.
 */
function toRow(row: string): void {
  const find = (): HTMLElement | null => document.getElementById(proRowId(row));
  drawn(() => {
    const el = find();
    if (!el) return;
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) (d as HTMLDetailsElement).open = true;
    el.scrollIntoView?.({ block: "center" });
    atRest(() => {
      const now = find();
      const r = now?.getBoundingClientRect();
      // No height: inside a fold that is shut.
      if (!now || !r || r.height === 0 || (r.bottom > 0 && r.top < window.innerHeight)) return;
      now.scrollIntoView?.({ block: "center" });
    });
  });
}
