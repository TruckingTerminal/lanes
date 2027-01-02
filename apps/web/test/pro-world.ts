import { applyLevers, type EconomyConfig } from "@lanes/config";
import { askOf, companyAccount, payFloor, poolOf, type Company, type World } from "@lanes/engine";
import { h } from "preact";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { MONEY } from "../src/copy.js";
import { hearRecords } from "../src/hear.js";
import { R6, R6_F, recorderOf } from "../src/pro/recorder.js";
import { cashLine } from "../src/pro/readers.js";
import { bumpData, feed, S } from "../src/state.js";
import { openSchool, closeSchool } from "../src/school/run.js";
import { TAB_IDS } from "../src/tabs.js";
import type { Tab } from "../src/tabs.js";
import { CityPane } from "../src/ui/CityPane.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { closeFees, openFees } from "../src/ui/FeeNotice.js";
import { RackBody } from "../src/ui/Rack.js";
import { TopBar } from "../src/ui/TopBar.js";
import { closePro } from "../src/ui/pro/route.js";
import { at, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * A test world with LANES Pro on (token.pro.enabled) for the Pro tests, its company's Pro put in a state by hand, and the
 * page's main screens drawn whole with their markup as text.
 */
export const PRO_ON: EconomyConfig = applyLevers(GAME_CONFIG, { "token.pro.enabled": true });

export const proWorld = (seed = 7_117): FeesWorld => feesWorld(PRO_ON, seed);

const DAY = 1440;
/**
 * A world of Pro's with a history, for the screens whose older part lives in Pro: a two-truck carrier under its dispatcher
 * and its brokerage, both with their own closed months, a log over its days, and a cash record with one day taken out
 * (`gone`: a day the recorder never read). Fees are paid from cash, which is topped up by hand.
 */
export interface PastWorld extends FeesWorld {
  bro: Company;
  /** The day with no cash row. */
  gone: number;
}
export function pastWorld(seed = 7_441, days = 100): PastWorld {
  const x = feesWorld(PRO_ON, seed, 24, "fleet");
  const { g, c, w } = x;
  c.firstHandBidDay = 0;
  g.onEvent((e) => hearRecords(w, e));
  cashTo(w, c, 600_000);
  if (w.ladder) w.ladder.brokerage = Math.floor(w.t / DAY);
  const made = g.act({ type: "form_brokerage", name: "Mesa Logistics", capitalFd: 100_000 }, "carrier");
  if (!made.ok) throw new Error(made.reason);
  const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId);
  const s = poolOf(w, "driver")[0];
  if (second && s) g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: second.id });
  const set = g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
  if (!set.ok) throw new Error(set.reason);
  for (let h = 0; h < days * 24; h++) g.stepHour();
  const own = recorderOf(w)!.own.get(c.id)!;
  const gone = Math.floor(w.t / DAY) - 12;
  const i = own.cash.findIndex((v, k) => k % R6_F === R6.day && v === gone);
  own.cash.splice(i, R6_F);
  return { ...x, bro: g.brokerage!, gone };
}

export type ProStand = "trial" | "paid" | "lapsed" | "lapsedPaid" | "never" | "handOn" | "handOff";
export function stand({ w, c }: FeesWorld, s: ProStand): void {
  const end = (Math.floor(w.t / 1440) + 9) * 1440;
  const past = (Math.floor(w.t / 1440) - 1) * 1440;
  if (s === "never") delete c.pro;
  else c.pro = { paidThrough: s === "trial" || s === "paid" ? end : s === "handOn" ? Number.MAX_SAFE_INTEGER : past, kind: s === "trial" || s === "lapsed" ? "trial" : s === "paid" || s === "lapsedPaid" ? "paid" : "test", asleep: [] };
}
/** The switch itself, in this world alone. */
export const setSwitch = (w: World, on: boolean): void => void (w.cfg = applyLevers(w.cfg, { "token.pro.enabled": on }));

/**
 * This page's own cash days set to the ones the record holds, as a page open since the company's first day has them: then the
 * cash line on Money is the same line with Pro's switch on and off.
 */
export function sameCashDays({ g, w, c }: FeesWorld): void {
  const days = cashLine(recorderOf(w)!.own.get(c.id)!).days;
  feed(g as never).history = days.map((d) => ({ day: d.day, cash: d.cash }));
}

export const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
export function cashTo(w: World, c: Company, fd: number): void {
  const now = cashOf(w, c);
  if (fd > now) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}

/** The one figure every company sees that has a help line and a sheet of Pro's where Pro shows: the kept cash line (ui/pro/CashKept.tsx). It is no part of Pro. */
const ownLine = (e: MiniEl): boolean => e.getAttribute("data-explain") === "pro.cash" && e.getAttribute("data-help") === "pro.cash";
/** Anything of Pro on an element: a class, an id or a help line of its own ("pro" alone or before a dash or a dot; the page's "profit" classes are other words). */
export const PRO_MARK = /^pro(?:[-.]|$)/;
export const isPro = (e: MiniEl): boolean => [...(e.getAttribute("class") ?? "").split(" "), e.getAttribute("id") ?? "", ownLine(e) ? "" : (e.getAttribute("data-help") ?? ""), e.getAttribute("data-screen") ?? ""].some((k) => PRO_MARK.test(k));

/** An element as text, its attributes and styles in order; `strip`: what is Pro's left out whole, and the cash line with the help line and the sheet it has elsewhere. */
export function markup(e: MiniEl, strip = false): string {
  if (strip && isPro(e)) return "";
  const own: [string, string][] = strip && ownLine(e) ? [...e.attrs].filter(([k]) => k !== "data-help" && k !== "data-explain").concat([["data-explain", "money.trend"], ["data-help", "explain.fig"], ["data-help-arg", MONEY.cash]]) : [...e.attrs];
  const attrs = own.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => ` ${k}="${v}"`);
  const style = Object.entries(e.style).filter(([, v]) => typeof v !== "function" && v !== "").map(([k, v]) => `${k}:${String(v)}`).sort().join(";");
  return `<${e.localName}${attrs.join("")}${style ? ` style="${style}"` : ""}>${e.childNodes.map((n) => (n instanceof MiniEl ? markup(n, strip) : n.data)).join("")}</${e.localName}>`;
}

// What the browser gives and the small DOM doesn't: a canvas that takes the paint, and the element classes the page asks after.
const ctx2d: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 0 }) : k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop: () => undefined }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : () => undefined), set: () => true });
export function browserBits(): void {
  const proto = MiniEl.prototype as unknown as Record<string, unknown>;
  proto.getContext = () => ctx2d;
  proto.toDataURL ??= () => "data:,";
  const gl = globalThis as Record<string, unknown>;
  for (const k of ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"]) gl[k] ??= class {};
}

/** The page's main screens: every tab as the panel draws it, the top bar with its menu, the Fees page, the school's list, a city's page and the confirm sheet. */
export const SCREENS: Record<string, { open?: () => void; close?: () => void; tab?: Tab; tree?: () => unknown }> = {
  ...Object.fromEntries(TAB_IDS.map((tab) => [tab, { tab }])),
  topbar: { tree: () => h(TopBar, null) },
  fees: { tab: "money", open: () => openFees(), close: closeFees },
  school: { tab: "fleet", open: openSchool, close: closeSchool },
  city: { open: () => void (S.cityView = S.game!.player!.homeHub), close: () => void (S.cityView = null), tree: () => h(CityPane, null) },
  confirm: {
    open: () => void (S.confirm = { verb: "Buy", item: "this truck", costFd: 1_000, does: "", risk: null, run: () => undefined, openedAt: 0, swap: false, tab: S.tab } as never),
    close: () => void (S.confirm = null),
    tree: () => h(ConfirmSheet, null),
  },
};

/** With no truck on the company's list: the board's other return. */
export async function noTrucks<T>({ w, c }: FeesWorld, f: () => Promise<T>): Promise<T> {
  const mine = w.trucksByCompany.get(c.id)!;
  w.trucksByCompany.set(c.id, []);
  try {
    return await f();
  } finally {
    w.trucksByCompany.set(c.id, mine);
  }
}

/** One screen drawn from nothing, as text; `table`: the Loads tab's table, by its own button. */
export async function drawScreen(name: string, o: { strip?: boolean; width?: number; table?: boolean } = {}): Promise<{ html: string; text: string }> {
  const s = SCREENS[name]!;
  return withMiniDom(async (root) => {
    paperCanvas();
    (document as unknown as { body: MiniEl }).body = root;
    const was = S.tab;
    S.tab = s.tab ?? "fleet";
    s.open?.();
    bumpData();
    draw(root, (s.tree?.() ?? h(RackBody, null)) as never);
    await settle();
    if (o.table) {
      press(all(root).find((e) => e.getAttribute("data-help") === "board.table")!);
      await settle();
    }
    const html = markup(root, o.strip);
    s.close?.();
    S.tab = was;
    return { html, text: html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() };
  }, { width: o.width });
}

/** Everything a test opened put away. */
export function putAway(): void {
  S.confirm = null;
  closeFees();
  S.tab = "money";
  closePro();
  S.tab = "fleet";
}
export { at, type FeesWorld };
