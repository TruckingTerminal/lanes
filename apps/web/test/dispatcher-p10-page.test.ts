import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EQUIPMENT, planIndex, placeOfHub, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { BOARD, DISPATCHER, HUB_CARD, LOAD } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { PENDING_RULES } from "../src/copy-pending-rules.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { operationsPages } from "../src/guide/operations.js";
import { staffPages } from "../src/guide/staff.js";
import { hubFacts } from "../src/hubcard.js";
import { reloadLabel } from "../src/logic.js";
import { emptyRun } from "../src/rolling.js";
import { askStands, exitHomeTap, homeDaysOf, homeMinimumDue, homeTap, tapAsk } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { emptyLine } from "../src/ui/LimitsUI.js";
import { homePress, setTapConfirm } from "../src/ui/SitsUI.js";
import { walkSteps } from "../src/walkthrough.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P10 of the dispatcher's set (2026-12-10): 1 the truck card's home buttons take P9's second tap; 2 the
 * switch-on sheet's two dispatcher lines come first; 3 every control at least 40 px tall at a phone's width; 4 Julia's
 * "The reload" leaves once a load is picked; 5 one name for each of the dispatcher's rules, and the guide's table from the
 * form's own strings; 6 the board's market chip and the load sheet say which measure they read, in the same words as the
 * hub card. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");
const count = (s: string, x: string): number => s.split(x).length - 1;

async function game(seed = 5_050): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P10 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the card read them). */
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.confirm = null;
    S.tapConfirm = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** The dispatcher on, inside the limits, its floor at break-even and the region anywhere. */
async function sitting(seed?: number): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** The truck standing idle at a town far from its home hub (Dallas, from Los Angeles). */
function away(g: TestGame, truck: Truck): number {
  const hub = g.w.net.hubs.findIndex((h) => h.id === "DAL");
  truck.hub = hub;
  truck.place = placeOfHub(hub);
  expect(truck.status).toBe("idle");
  return hub;
}
/** What changes in the world when a home button does its work: the truck and its driver. */
const stateOf = (g: TestGame, truck: Truck): string => {
  const t = g.w.trucks[truck.id - 1]!;
  const d = t.driverId ? g.w.staff[t.driverId - 1] : null;
  return JSON.stringify({ status: t.status, hub: t.hub, target: t.targetHub ?? null, load: t.loadId, driver: d ?? null, cash: g.w.ledger.balance(`co:${t.companyId}`) });
};
/** The press, through R6's card where the run is over its share of cash (confirmSpend), as the tap did before. */
const pressed = (run: () => void): void => {
  run();
  const card = S.confirm as { run?: () => void } | null;
  if (card?.run) {
    card.run();
    S.confirm = null;
  }
};

describe("1: the truck card's home buttons take a second tap", () => {
  it("the rows' words, from the run's own figures (the button's price line), Send home and Home time", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    away(g, truck);
    await withGame(g, () => {
      const days = homeDaysOf(w, c);
      const r = emptyRun(w, truck, truck.hub, c.homeHub);
      const work = homeTap(w, c, truck, "work", days);
      expect(work.ask).toBe(PENDING.sitConfirmRun(r.mi, r.fd, r.cash, true));
      // Page batch P16, item 8: the buttons' own words.
      expect(work.ask).toMatch(/^Run it home, then keep working\? [\d,]+ mi empty · /);
      expect(work.go).toBe("Run home");
      const off = homeTap(w, c, truck, "days", days);
      // Page batch P13, item 3: for a leased truck whose days off run past the week's close, the minimum still due after it.
      const due = homeMinimumDue(w, truck, (r.arriveT ?? w.t) + days * w.cfg.time.gameMinutesPerDay);
      expect(off.ask).toBe(`Run it home for ${days} ${days === 1 ? "day" : "days"} off? ${r.mi} mi empty · ${PENDING.sitConfirmRun(r.mi, r.fd, r.cash, true).split(" mi empty · ")[1]}${due ? `. ${due}` : ""}`);
      expect(off.go).toBe("Run home");
      expect(PENDING.homeConfirmDays("310", "243", true, 2)).toBe("Run it home for 2 days off? 310 mi empty · about 243 FD from cash");
      expect(PENDING.sitConfirmRun("310", "243", true, true)).toBe("Run it home, then keep working? 310 mi empty · about 243 FD from cash");
      // One source: the button's own price line carries the same miles and FD.
      const price = PENDING.movePrice(r.mi, r.fd, r.time, r.cash);
      expect(price).toContain(r.mi);
      expect(price).toContain(r.fd);
      // The days are the home-time order's, else the rules' reset.
      const hm = c.orders.find((o) => o.kind === "homeTime") as Extract<StandingOrder, { kind: "homeTime" }> | undefined;
      expect(days).toBe(hm?.restDays ?? w.cfg.fatigue.resetDays);
    });
  }, 120_000);

  it("one tap changes nothing; Cancel, another button, another truck and a moved figure go back to the first step", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    away(g, truck);
    await withGame(g, () => {
      const days = homeDaysOf(w, c);
      const work = homeTap(w, c, truck, "work", days);
      const before = stateOf(g, truck);
      setTapConfirm(tapAsk(truck, work));
      expect(stateOf(g, truck)).toBe(before);
      expect(askStands(S.tapConfirm, truck, work)).toBe(true);
      // Cancel (the row's Cancel and Escape call the same): the first step.
      setTapConfirm(null);
      expect(askStands(S.tapConfirm, truck, work)).toBe(false);
      // One confirm at a time: opening the other button's closes this one.
      setTapConfirm(tapAsk(truck, work));
      const off = homeTap(w, c, truck, "days", days);
      setTapConfirm(tapAsk(truck, off));
      expect(askStands(S.tapConfirm, truck, work)).toBe(false);
      expect(askStands(S.tapConfirm, truck, off)).toBe(true);
      // Another truck's card in its place.
      expect(askStands(S.tapConfirm, { ...truck, id: truck.id + 1_000 }, off)).toBe(false);
      // A round passing, then the truck's town moving its figures: the first step.
      const r0 = w.round;
      w.round = r0 + 1;
      expect(askStands(S.tapConfirm, truck, homeTap(w, c, truck, "days", days))).toBe(false);
      w.round = r0;
      expect(askStands(S.tapConfirm, truck, homeTap(w, c, truck, "days", days))).toBe(true);
      const hou = w.net.hubs.findIndex((h) => h.id === "HOU");
      truck.hub = hou;
      truck.place = placeOfHub(hou);
      const moved = homeTap(w, c, truck, "days", days);
      expect(moved.sig).not.toBe(off.sig);
      expect(askStands(S.tapConfirm, truck, moved)).toBe(false);
      expect(stateOf(g, truck)).not.toContain('"status":"repositioning"');
    });
  }, 120_000);

  it("the second tap does what the one tap did: the run home to work, and home time", async () => {
    for (const which of ["work", "days"] as const) {
      const a = await sitting(5_151);
      const b = await sitting(5_151);
      away(a.g, a.truck);
      away(b.g, b.truck);
      // Before page batch P10: the button's tap, MoveBtn's confirmSpend over its own run.
      await withGame(b.g, () =>
        pressed(() => {
          const w = b.g.w;
          const run =
            which === "work"
              ? () => b.g.act({ type: "reposition_truck", truckId: b.truck.id, hubId: w.net.hubs[b.c.homeHub]!.id })
              : () => b.g.act({ type: "send_home", truckId: b.truck.id });
          run();
        }),
      );
      await withGame(a.g, () => pressed(() => homePress(a.truck, which)));
      expect(stateOf(a.g, a.truck)).toBe(stateOf(b.g, b.truck));
      expect(a.g.w.trucks[a.truck.id - 1]!.status).not.toBe("idle");
    }
  }, 300_000);

  it("a truck running empty: Send home now turns it, as one tap did", async () => {
    const a = await sitting(5_252);
    const b = await sitting(5_252);
    for (const x of [a, b]) {
      const to = x.g.w.net.hubs.findIndex((h) => h.id === "PHX" || h.id === "DAL");
      expect(x.g.act({ type: "reposition_truck", truckId: x.truck.id, hubId: x.g.w.net.hubs[to]!.id }).ok).toBe(true);
      expect(x.truck.status).toBe("repositioning");
    }
    await withGame(a.g, () => {
      const w = a.g.w;
      const x = homeTap(w, a.c, a.truck, "nowDays", homeDaysOf(w, a.c));
      setTapConfirm(tapAsk(a.truck, x));
      expect(a.truck.targetHub).not.toBe(a.c.homeHub);
      expect(x.ask).toMatch(/^Run it home for \d+ days? off\? [\d,]+ mi empty · /);
      homePress(a.truck, "nowDays");
    });
    expect(b.g.act({ type: "send_home", truckId: b.truck.id }).ok).toBe(true);
    expect(stateOf(a.g, a.truck)).toBe(stateOf(b.g, b.truck));
  }, 300_000);

  it("the ways-out list's run home and What now?'s take the row; Send home after this run stays one tap", async () => {
    const e = { hub: 3, home: true, runFd: 917, cash: true, mi: "1,021", fd: "917", time: "2 days driving", pays: 2 };
    const { g, truck } = await sitting();
    await withGame(g, () => {
      const x = exitHomeTap(g.w, e as never);
      expect(x.ask).toBe("Run it home, then keep working? 1,021 mi empty · about 917 FD from cash");
      expect(x.go).toBe("Run home");
      setTapConfirm(tapAsk(truck, x));
      expect(askStands(S.tapConfirm, truck, exitHomeTap(g.w, { ...e, fd: "940" } as never))).toBe(false);
    });
    const fleet = src("ui", "panels", "Fleet.tsx");
    // The four that start an empty run home or take the truck off work for days.
    expect(count(fleet, "<TwoTap t={t} x={homeTap(w, c, t, ")).toBe(4);
    for (const k of ["work", "days", "nowWork", "nowDays"]) expect(fleet).toContain(`x={homeTap(w, c, t, "${k}", days)} go={(ev) => homePress(t, "${k}", ev)}`);
    // The two after this run queue the trip. Page batch P11, item 1: they take the row too, their action the one tap's.
    expect(fleet).toContain('go={() => act({ type: "send_home", truckId: t.id, work: true }, PENDING_RULES.homeAfterWorkToast, "truck:sendHome")}');
    // Page batch P16, item 8: the button's words, a load in hand or a run.
    expect(PENDING_RULES.homeAfterWork(true)).toBe("Run home after this load, then keep working");
    // Page batch P11, item 1: a run to another town takes the row too (runTap).
    expect(src("ui", "WaysOut.tsx")).toContain('<TwoTap t={t} x={e.home ? exitHomeTap(w, e) : runTap(w, e, "exit")} go={(ev) => takeExit(t, e, ev)}>');
    const now = src("ui", "WhatNow.tsx");
    expect(now).toContain('tap: { t, x: homeTap(w, c, t, "days", homeDaysOf(w, c)) }');
    expect(now).toContain('tap: { t, x: first.home ? exitHomeTap(w, first) : runTap(w, first, "now") }');
    expect(src("ui", "ReturnCard.tsx")).toContain("<AnswerButton view={next} done={close} />");
    // P9's row and rules, wherever the button sits: Escape, the action focused, a tap elsewhere closing it.
    const ui = src("ui", "SitsUI.tsx");
    // Page batch P12, item 1: the focus moves without its own scroll, and the whole row comes into view.
    expect(ui).toContain('el?.querySelector<HTMLElement>(".sitconfirmgo")?.focus({ preventScroll: true });');
    expect(ui).toContain('document.addEventListener("click", other, true);');
    const page = src("page.html");
    expect(page).toContain(".sitway { display: contents; }");
    expect(page).toContain(".sitconfirm .row .btn { width: auto; flex: 1 1 0; min-height: 40px; }");
  }, 120_000);
});

describe("2: the switch-on sheet's two dispatcher lines come first", () => {
  it("the empty line and the no-run line before the region and the floor, their words as they were", async () => {
    const ui = src("ui", "LimitsUI.tsx");
    const body = ui.slice(ui.indexOf("function SheetBody("), ui.indexOf("\n}\n", ui.indexOf("function SheetBody(")));
    const at = (x: string): number => {
      const i = body.indexOf(x);
      expect(i).toBeGreaterThan(-1);
      return i;
    };
    expect(at('class="muted small limitsempty"')).toBeLessThan(at("{PENDING.limitsRegionAsk}"));
    expect(at('class="small limitsnorun"')).toBeLessThan(at("{PENDING.limitsRegionAsk}"));
    expect(at('class="small limitsnorun"')).toBeLessThan(at("{PENDING.limitsMarginAsk}"));
    expect(count(body, "limitsempty")).toBe(1);
    expect(count(body, "limitsnorun")).toBe(1);
    const { g, c } = await sitting();
    await withGame(g, () => {
      expect(emptyLine(g.w, c)).toMatch(/^It sends a truck up to [\d,]+ mi empty/);
    });
    expect(PENDING.limitsNoRun("800", null)).toMatch(/^A truck with no load in reach stays where it is/);
  }, 120_000);
});

describe("3: every control at least 40 px tall at a phone's width", () => {
  it("one rule in the page's styles, and each listed control carries what it targets", () => {
    const page = src("page.html");
    const phone = page.slice(page.indexOf("@media (max-width: 899px)"));
    expect(phone).toContain(".btn.sm, .topbar .btn, .tap40, input[type=text], input[type=number], select { min-height: 40px; }");
    expect(phone).toContain(".tap40, .menudd > summary.tap40 { min-width: 40px; }");
    expect(phone).toContain("label.tap40 { display: flex; align-items: center; gap: 6px; }");
    expect(page).not.toContain(".topbar .btn { min-height: 36px; }");
    expect(page).not.toContain(".btn.sm { min-height: 36px;");
    // The map's three zoom buttons; the top bar's speed and menu; What now?; Release on the truck card.
    expect(count(src("ui", "MapRegion.tsx"), '<Btn sm class="tap40"')).toBe(3);
    const top = src("ui", "TopBar.tsx");
    expect(top).toContain('class="btn sm tap40 speedpick phone-only"');
    expect(top).toContain('<summary class="btn sm tap40" aria-label={open ? "Close the menu" : "Menu"}');
    expect(src("ui", "WhatNow.tsx")).toContain('<Btn sm class="whatnowchip tap40" onClick={askWhatNow}');
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(count(fleet, "WINDOWS.release(")).toBe(4);
    expect(fleet.match(/<Btn (sm )?class="tap40" onClick=\{\(ev\) => release\(/g)?.length).toBe(4);
    // The dispatcher's form: each tick's whole label row, More rules.
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(count(form, '<label class="label tap40">')).toBe(4);
    expect(count(form, '<label class="label">')).toBe(0);
    expect(form).toContain('<summary class="tap40" {...help("desk.moreRules")} onClick={() => iuliiaFirst("dispatcher:rules")}>');
    expect(src("ui", "LimitsUI.tsx")).toMatch(/<label class="label tap40">\s*<input type="checkbox" id="o-cheapout"/);
  });
});

describe("4: Julia's \"The reload\" leaves once a load is picked", () => {
  it("gone with a load or the next one booked, and from the third delivery for good", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const step = walkSteps(GAME_RUN).find((s) => s.id === "reload")!;
    expect(step.title).toBe("The reload");
    c.delivered = 2;
    truck.loadId = null;
    delete truck.nextLoadId;
    expect(step.done(w, c)).toBe(false);
    truck.nextLoadId = 999_999;
    expect(step.done(w, c)).toBe(true);
    delete truck.nextLoadId;
    truck.loadId = 999_999;
    expect(step.done(w, c)).toBe(true);
    // Delivered: the truck empty again does not bring it back.
    truck.loadId = null;
    c.delivered = 3;
    expect(step.done(w, c)).toBe(true);
    c.delivered = 1;
    truck.loadId = 999_999;
    expect(step.done(w, c)).toBe(false);
    truck.loadId = null;
  }, 120_000);
});

describe("5: one name for each of the dispatcher's rules, and the guide's table from the form", () => {
  it("the sheet's headings and the form's floor lead with the rule's name", () => {
    expect(PENDING.limitsMarginAsk).toBe("The floor: the least a load must pay");
    expect(PENDING.limitsRegionAsk).toBe("Home region: how far from home can it send the truck?");
    expect(PENDING.floorLabel).toBe("Floor: ask at least break-even plus");
    expect(PENDING.limitsRegionAsk.startsWith(PENDING.limitsRegionLabel)).toBe(true);
  });

  it("one row for each field the form draws with the live rules, in the form's order, named by the form's own string", () => {
    expect(GAME_CONFIG.dispatcher.limits.enabled).toBe(true);
    const html = operationsPages(GAME_CONFIG).find((p) => p.id === "orders")!.html;
    const first = [...html.matchAll(/<tr><td>(.*?)<\/td><td>/g)].map((m) => m[1]);
    // The desk's four big controls first, then More rules (the dispatcher's desk, wave 4).
    const want = [
      `${PENDING.floorLabel} … %`,
      `${PENDING.emptyUpToPickup} … mi`,
      // Page batch P20, items 2 and 11: with Book now first, the form's own label for the order.
      `${GAME_CONFIG.dispatcher.limits.bookNowFirst?.enabled === true ? PENDING.bookFirstLabel : DISPATCHER.bookNow} … %`,
      `${DISPATCHER.homeAfter} … days`,
      `${DISPATCHER.bidAtClears} … %`,
      PENDING.limitsRegionLabel,
      PENDING.limitsCheapOut,
      `${PENDING.runFormLead} … ${PENDING.runFormRounds} … mi`,
      `${PENDING.contractsFormLabel} …`,
      ...(GAME_CONFIG.businesses.parking.stopInTown ? [PENDING.nightStopSwitchName] : []),
    ];
    expect(first).toEqual(want);
    // The form draws them in that order, from the same strings.
    const form = src("ui", "panels", "Dispatcher.tsx");
    const order = ['<div class="deskctl">{floorRows}</div>', "PENDING.emptyUpToPickup", "PENDING.bookFirstLabel : DISPATCHER.bookNow}", "aria-label={DISPATCHER.homeAfter}", "{DISPATCHER.moreRules}", "DISPATCHER.bidAtClears", 'only="region"', 'only="cheapOut"', "{PENDING.runFormLead}", "{PENDING.contractsFormLabel}", "name={PENDING.nightStopSwitchName}"];
    const at = order.map((x) => form.indexOf(x));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
    expect(form).toContain("<Label for=\"o-floor\">{PENDING.floorLabel}</Label>");
    expect(form).not.toContain("Contracts: take offers from local shippers and");
    const fields = src("ui", "LimitsUI.tsx");
    expect(fields).toContain("{PENDING.limitsRegionLabel}");
    expect(fields).toContain("{PENDING.limitsCheapOut}");
    // Rows the form never shows with the live rules go; the new rows' words, with the config's figure.
    for (const gone of ["Bid at break-even plus %", "Bid at % of the ceiling", "Max empty miles", "Bring drivers home", "Book loads between rounds<"]) expect(html).not.toContain(`<td>${gone}`);
    expect(html).toContain(PENDING.guideBidClears(0));
    // The cheap way out's row with the live rules (2026-12-23): dispatcher.backhaul on, so the box switches on the backhaul rule.
    expect(GAME_CONFIG.dispatcher.backhaul?.enabled).toBe(true);
    expect(html).toContain("take a cheap load toward a market where it shouldn't have to wait as long");
    expect(html).not.toContain(`for up to ${Math.round(GAME_CONFIG.dispatcher.limits.cheapOutShare * 100)}% under break-even.`);
    // With the backhaul rule off (the rules before 2026-12-23), the cheap way out under break-even, with the config's figure.
    const before = operationsPages(GAME_RUN).find((p) => p.id === "orders")!.html;
    expect(before).toContain(`for up to ${Math.round(GAME_RUN.dispatcher.limits.cheapOutShare * 100)}% under break-even.`);
    expect(html).toContain(PENDING.guideContracts);
    expect(html).not.toContain("\u2014");
  });

  it("the guide's staff page and the truck card call the home rule by the form's name", () => {
    const staff = staffPages(GAME_CONFIG).map((p) => p.html).join("");
    expect(staff).toContain(`The standing order "${DISPATCHER.homeAfter} … days" brings a truck home`);
    expect(staff).not.toContain("Bring drivers home");
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("const RULE_HOME = `${DISPATCHER.homeAfter} … days`;");
    expect(fleet).not.toContain("home-time rule turns it");
  });
});

describe("6: the board's market chip and the load sheet say which measure they read", () => {
  it("the chip names the market; the hub card's words for loads per truck are the chip's, at each level", async () => {
    expect(BOARD.hotTo("Reno")).toBe("Reno: market hot");
    expect(BOARD.tightTo("Reno")).toBe("Reno: market tight");
    expect(BOARD.tightTo("Salt Lake City").length).toBeLessThanOrEqual(28);
    // The chip's thresholds as they were (Board.tsx): hot at 1.5, tight at 1.1. Page batch P11, item 5: small muted text, not a pill.
    expect(src("ui", "panels", "Board.tsx")).toContain("{r.heat >= 1.5 ? <span class=\"small muted marketnote\">{BOARD.hotTo(name(l.dest))}</span> : r.heat >= 1.1 ? <span class=\"small muted marketnote\">{BOARD.tightTo(name(l.dest))}</span> : null}");
    const { g } = await game();
    const w = g.w;
    const hub = w.net.hubs.findIndex((h) => h.id === "DAL");
    const van = EQUIPMENT.indexOf("van");
    const town = w.net.hubs[hub]!.name;
    const chip = (x: number): string | null => (x >= 1.5 ? BOARD.hotTo(town) : x >= 1.1 ? BOARD.tightTo(town) : null);
    for (const [ratio, word] of [[1.6, "hot"], [1.2, "tight"], [0.9, "balanced"], [0.6, "loose"]] as const) {
      w.lastRatioEq[planIndex(hub, van)] = ratio;
      expect(hubFacts(w, hub).freight[1]).toBe(HUB_CARD.perTruck(ratio.toFixed(1), word));
      const c = chip(ratio);
      if (c) expect(c).toBe(`${town}: market ${word}`);
    }
  }, 120_000);

  it("the hub card's reload and the load sheet's give the same word for the same town", async () => {
    const { g } = await game();
    const w = g.w;
    await withGame(g, () => {
      for (const h of w.net.hubs.map((_, i) => i)) {
        const word = reloadLabel(h, "van");
        expect(hubFacts(w, h).freight[3]).toBe(HUB_CARD.reload(word as "good" | "fair" | "poor"));
        expect(LOAD.reloadValue(word, 100).startsWith(`${word} · `)).toBe(true);
      }
    });
    // Page batch P11, item 5: the thresholds in one function, the hub card's and the load sheet's.
    expect(src("hubcard.ts")).toContain('export const marketWord = (ratio: number): string => (ratio >= 1.5 ? "hot" : ratio >= 1.1 ? "tight" : ratio <= 0.7 ? "loose" : "balanced");');
    expect(src("hubcard.ts")).toContain("const ratioWord = marketWord(ratio);");
    // Page batch P90: the reload's word is the engine's (freight.ts reloadGrade), as the load sheet's.
    expect(src("hubcard.ts")).toContain('const reload = reloadGrade(w, hub, "van");');
    expect(src("hubcard.ts")).toContain("HUB_CARD.reload(reload),");
  }, 120_000);
});

describe("7: housekeeping", () => {
  it("checkAttention no longer skips keys no item carries", () => {
    expect(src("logic.tsx")).not.toContain('a.key.startsWith("idle:")');
  });
});
