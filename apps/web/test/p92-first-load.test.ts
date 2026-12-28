import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { ordersWaitForHand, whySits, type Company, type Truck } from "@lanes/engine";
import { noteActApplied } from "../src/actsapplied.js";
import { ARRIVAL, DISPATCHER } from "../src/copy.js";
import { DESK, FIRST_LOAD } from "../src/copy-cockpit.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { helpLine } from "../src/helplines.js";
import { limitsShown, placeWithState } from "../src/limitsui.js";
import { idleTitle, idleWhy, needs, satTitle, satTruck, truckName, wallLine, wallTrucks } from "../src/logic.js";
import { firstLoadHold, sitFigure, sitWays } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { SitWays } from "../src/ui/SitsUI.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P92, item 1: while a new company's dispatcher waits for the owner's first load by hand (truckSits.ts WhySits.hold
 * "firstByHand"), the sat and wall cards' figure leads with it (sitsui.ts sitFigure), their ways out start with the load board
 * for the truck and offer no order change (ui/SitsUI.tsx SitWays, sitsui.ts sitWays), and Needs you's row for the truck says
 * so with the same button (logic.tsx needs). Once the owner has made that first call, or with freeEntry.firstBidByHand off,
 * none of this shows and the lines read the same either way.
 */

const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, tab: S.tab };

let g: TestGame;
let c: Company;
let t: Truck;

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 9_292, GAME_RUN);
  c = g.join("First Call Freight", "oo", "LAX")!;
  t = g.w.trucksByCompany.get(c.id)![0]!;
  // The dispatcher on, with no first load by hand yet.
  expect(g.act({ type: "set_standing_orders", orders: structuredClone(PLAYER_DISPATCHER_ORDERS) }).ok).toBe(true);
  t.idleSinceT = g.w.t - 30 * 60;
  t.sitSinceT = g.w.t - 30 * 60;
  S.game = g as never;
  for (const k of HTML_CLASSES) if (!(k in globalThis)) (globalThis as Record<string, unknown>)[k] = class {};
}, 180_000);
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = was.game;
  S.tab = was.tab;
});

/** Runs `body` with the world's rules moved by these levers, then puts them back. */
function withRules<T>(levers: Record<string, unknown>, body: () => T): T {
  const cfg: EconomyConfig = g.w.cfg;
  g.w.cfg = applyLevers(cfg, levers);
  noteActApplied();
  try {
    return body();
  } finally {
    g.w.cfg = cfg;
    noteActApplied();
  }
}
/** Runs `body` with the owner's first call made (Company.firstHandBidDay), then takes it back. */
function afterFirstCall<T>(body: () => T): T {
  c.firstHandBidDay = 0;
  noteActApplied();
  try {
    return body();
  } finally {
    c.firstHandBidDay = null;
    noteActApplied();
  }
}
/** The truck's row in Needs you. */
const rowOf = () => needs().find((n) => n.key === `idle:${t.id}` || n.key === `wall:${t.id}`);
/** The row's text and button as they read with no hold: the sat card's title, else the wall's or the idle card's line. */
const plainText = (): string => (satTruck(t) ? satTitle(t) : wallTrucks().some((x) => x.id === t.id) ? wallLine(t) : idleTitle(t));

async function drawWays(): Promise<MiniEl[]> {
  return withMiniDom(async (root) => {
    draw(root, h(SitWays, { t }));
    await settle();
    return all(root).filter((e) => e.localName === "button");
  });
}

describe("while the dispatcher waits for the first load by hand", () => {
  it("the engine names the hold and the page reads it", () => {
    expect(limitsShown(g.w)).toBe(true);
    expect(ordersWaitForHand(g.w, c)).toBe(true);
    expect(whySits(g.w, t).hold).toBe("firstByHand");
    expect(firstLoadHold(g.w, t)).toBe(true);
  });

  it("the card's figure leads with it, in the desk's own words", () => {
    const fig = sitFigure(g.w, t)!;
    expect(fig.startsWith(FIRST_LOAD.sitLead)).toBe(true);
    expect(FIRST_LOAD.sitLead.toLowerCase().startsWith(DESK.firstByHand)).toBe(true);
    // Nothing before it, and the rest, where there is any, after one space.
    expect(fig === FIRST_LOAD.sitLead || fig.startsWith(`${FIRST_LOAD.sitLead} `)).toBe(true);
  });

  it("the ways out offer no order change, and the card's first button opens the load board for the truck", async () => {
    expect(sitWays(g.w, c, t).some((x) => x.kind === "order")).toBe(false);
    S.tab = "fleet";
    const buttons = await drawWays();
    const first = buttons[0]!;
    expect(first.getAttribute("data-help")).toBe("needs.showBoard");
    expect(first.textContent).toBe(ARRIVAL.showBoard);
    expect(first.getAttribute("class") ?? "").toContain("primary");
    // It alone is primary, and the board's own fallback button is not drawn beside it.
    expect(buttons.filter((b) => (b.getAttribute("class") ?? "").split(" ").includes("primary")).length).toBe(1);
    expect(buttons.some((b) => b.getAttribute("data-help") === "truck.waysBoard")).toBe(false);
    press(first);
    expect(S.tab).toBe("loads");
    expect(helpLine("needs.showBoard")).toContain("until you book or bid on a load by hand");
  });

  it("Needs you's row for the truck says so, with the idle card's button to the board", () => {
    const row = rowOf()!;
    expect(row).toBeTruthy();
    expect(row.text).toBe(FIRST_LOAD.need(truckName(t), placeWithState(g.w, t.place)));
    expect(row.text).toContain(DESK.firstByHand);
    expect(row.button).toBe(ARRIVAL.showBoard);
    S.tab = "fleet";
    row.run!();
    expect(S.tab).toBe("loads");
    // The idle card already led with the same call, in its own words.
    expect(idleWhy(t).why).toBe(DISPATCHER.waitingCard(g.w.net.hubs[t.hub]!.name));
  });
});

describe("once the owner has made the first call, or with the rule off", () => {
  it("no hold, no lead, the order changes back where the reason gives one", () => {
    const ways: ((f: () => void) => void)[] = [(f) => afterFirstCall(f), (f) => withRules({ "freeEntry.firstBidByHand": false }, f)];
    for (const run of ways) {
      run(() => {
        expect(whySits(g.w, t).hold).toBeUndefined();
        expect(firstLoadHold(g.w, t)).toBe(false);
        const fig = sitFigure(g.w, t);
        expect(fig === null || !fig.includes(FIRST_LOAD.sitLead)).toBe(true);
      });
    }
  });

  it("the figure reads the same whichever way the hold is off", () => {
    const a = afterFirstCall(() => sitFigure(g.w, t));
    const b = withRules({ "freeEntry.firstBidByHand": false }, () => {
      c.firstHandBidDay = 0;
      noteActApplied();
      try {
        return sitFigure(g.w, t);
      } finally {
        c.firstHandBidDay = null;
      }
    });
    expect(a).toBe(b);
  });

  it("the card's ways have no board button of their own and their first way is primary", async () => {
    c.firstHandBidDay = 0;
    noteActApplied();
    let buttons: MiniEl[];
    let ways: ReturnType<typeof sitWays>;
    try {
      buttons = await drawWays();
      ways = sitWays(g.w, c, t);
    } finally {
      c.firstHandBidDay = null;
      noteActApplied();
    }
    expect(buttons.some((b) => b.getAttribute("data-help") === "needs.showBoard")).toBe(false);
    if (ways.length) expect((buttons[0]!.getAttribute("class") ?? "").split(" ")).toContain("primary");
    else expect(buttons.map((b) => b.getAttribute("data-help"))).toEqual(["truck.waysBoard"]);
  });

  it("Needs you's row reads its own title and button", () => {
    afterFirstCall(() => {
      const row = rowOf()!;
      expect(row).toBeTruthy();
      expect(row.text).toBe(plainText());
      expect(row.text).not.toContain(DESK.firstByHand);
      expect(row.button).not.toBe(ARRIVAL.showBoard);
    });
  });
});
