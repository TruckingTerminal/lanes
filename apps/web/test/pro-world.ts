import { applyLevers, type EconomyConfig } from "@lanes/config";
import { companyAccount, type Company, type World } from "@lanes/engine";
import { h } from "preact";
import { GAME_CONFIG } from "../src/game.js";
import { bumpData, S } from "../src/state.js";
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
import { draw, MiniEl, paperCanvas, settle, withMiniDom } from "./minidom.js";

/**
 * A test world with LANES Pro on (token.pro.enabled) for the Pro tests, its company's Pro put in a state by hand, and the
 * page's main screens drawn whole with their markup as text.
 */
export const PRO_ON: EconomyConfig = applyLevers(GAME_CONFIG, { "token.pro.enabled": true });

export const proWorld = (seed = 7_117): FeesWorld => feesWorld(PRO_ON, seed);

export type ProStand = "trial" | "paid" | "lapsed" | "lapsedPaid" | "never" | "handOn" | "handOff";
export function stand({ w, c }: FeesWorld, s: ProStand): void {
  const end = (Math.floor(w.t / 1440) + 9) * 1440;
  const past = (Math.floor(w.t / 1440) - 1) * 1440;
  if (s === "never") delete c.pro;
  else c.pro = { paidThrough: s === "trial" || s === "paid" ? end : s === "handOn" ? Number.MAX_SAFE_INTEGER : past, kind: s === "trial" || s === "lapsed" ? "trial" : s === "paid" || s === "lapsedPaid" ? "paid" : "test", asleep: [] };
}
/** The switch itself, in this world alone. */
export const setSwitch = (w: World, on: boolean): void => void (w.cfg = applyLevers(w.cfg, { "token.pro.enabled": on }));

export const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
export function cashTo(w: World, c: Company, fd: number): void {
  const now = cashOf(w, c);
  if (fd > now) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd - now, "test:cash");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test:cash");
}

/** Anything of Pro on an element: a class, an id or a help line of its own ("pro" alone or before a dash or a dot; the page's "profit" classes are other words). */
export const PRO_MARK = /^pro(?:[-.]|$)/;
export const isPro = (e: MiniEl): boolean => [...(e.getAttribute("class") ?? "").split(" "), e.getAttribute("id") ?? "", e.getAttribute("data-help") ?? "", e.getAttribute("data-screen") ?? ""].some((k) => PRO_MARK.test(k));

/** An element as text, its attributes and styles in order; `strip`: what is Pro's left out whole. */
export function markup(e: MiniEl, strip = false): string {
  if (strip && isPro(e)) return "";
  const attrs = [...e.attrs].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => ` ${k}="${v}"`);
  const style = Object.entries(e.style).filter(([, v]) => typeof v !== "function" && v !== "").map(([k, v]) => `${k}:${String(v)}`).sort().join(";");
  return `<${e.localName}${attrs.join("")}${style ? ` style="${style}"` : ""}>${e.childNodes.map((n) => (n instanceof MiniEl ? markup(n, strip) : n.data)).join("")}</${e.localName}>`;
}

// What the browser gives and the small DOM doesn't: a canvas that takes the paint, and the element classes the page asks after.
const ctx2d: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : () => undefined), set: () => true });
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

/** One screen drawn from nothing, as text. */
export async function drawScreen(name: string, o: { strip?: boolean; width?: number } = {}): Promise<{ html: string; text: string }> {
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
