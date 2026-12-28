import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { brokerageLog, companyAccount, holdsAtEnd, laneRate, postFloor, type Company, type Load } from "@lanes/engine";
import { deskFloor, orderDeclines } from "../src/brokerdesk.js";
import { BROKERAGE } from "../src/copy.js";
import { DESK } from "../src/copy-broker.js";
import { pct } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { COURSES } from "../src/school/catalog.js";
import { S } from "../src/state.js";
import { Book } from "../src/ui/panels/Brokerage.js";
import { buildWiki } from "../src/wiki/site.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";
import { byKey, faults } from "./helpguard.js";
import { all, draw, press, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * Page batch P93, items 2 and 3: a held tender's card against the lane's floor (engine brokerage.ts postFloor). With
 * brokerage.playerCarrierFloor on it shows the floor beside the pay, and marks and says where a post at this margin falls
 * under it before Post is pressed; with brokerage.refusePostUnderFloor on it says the post is refused, shows the engine's
 * reason as given, and says when the standing order declines. With the floor off the card draws as without it.
 */
let g: TestGame;
let b: Company;
let load: Load;
const wasOn = BROKERAGE_BOTH.enabled;
const savedGame = S.game;
const RATE = 3;
const fd2 = (x: number): string => x.toFixed(2);

beforeAll(async () => {
  BROKERAGE_BOTH.enabled = true;
  g = await TestGame.create(undefined, undefined, 9_312, GAME_RUN);
  const c = g.join("Floor Test Freight", "fleet", "DAL")!;
  if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
  g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
  const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000;
  expect(g.act({ type: "form_brokerage", name: "Floor Test Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
  b = g.brokerage!;
  load = [...g.w.loads.values()].find((l) => l.status === "open" && l.shipperId === null && !l.contractId)!;
  S.game = g as never;
  g.inView = "brokerage";
}, 240_000);
afterAll(() => {
  BROKERAGE_BOTH.enabled = wasOn;
  S.game = savedGame;
});

interface Case {
  /** The lane's floor as a share of the shipper's rate (its recent clears set to give it). */
  floorAt: number;
  floor?: boolean;
  refuse?: boolean;
  declinable?: boolean;
  order?: Company["orders"][number] | null;
}
/** Runs `body` with the tender held on a 20% margin at 3 a mile and the lane's floor at a share of it. */
async function withCase<T>(o: Case, body: (root: MiniEl) => Promise<T> | T): Promise<T> {
  const w = g.w;
  const was = w.cfg;
  w.cfg = applyLevers(was, { "brokerage.playerCarrierFloor": o.floor ?? true, "brokerage.refusePostUnderFloor": o.refuse ?? false });
  const orders = b.orders;
  b.orders = o.order ? [o.order] : [];
  const keep = structuredClone(load);
  Object.assign(load, { brokerId: b.id, shipperRate: RATE, spotShipperRate: RATE, ceiling: RATE, hold: { brokerId: b.id, until: w.t + 600, declinable: o.declinable ?? true, marginPct: 0.2 } });
  const rates = brokerageLog(w).laneRates;
  const hadRate = rates[load.laneId];
  // The lane's rate that puts the floor there, whatever the band's low end is.
  rates[load.laneId] = [1, 1_000];
  const perFd = postFloor(applyFloor(w), b, load)!.floor / laneRate(w, load);
  rates[load.laneId] = [(RATE * o.floorAt) / perFd, 1_000];
  try {
    return await withMiniDom(body);
  } finally {
    if (hadRate) rates[load.laneId] = hadRate;
    else delete rates[load.laneId];
    for (const k of Object.keys(load)) if (!(k in keep)) delete (load as unknown as Record<string, unknown>)[k];
    Object.assign(load, keep);
    b.orders = orders;
    w.cfg = was;
  }
}
/** The world read with the floor on, for finding the lane's rate a case needs. */
const applyFloor = (w: TestGame["w"]): TestGame["w"] => Object.assign(Object.create(w) as TestGame["w"], { cfg: applyLevers(w.cfg, { "brokerage.playerCarrierFloor": true }) });

const has = (e: MiniEl, c: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(c);
function card(root: MiniEl): MiniEl {
  draw(root, h(Book, null));
  return all(root).find((e) => e.getAttribute("data-load") === String(load.id) && has(e, "offer"))!;
}
const part = (at: MiniEl, c: string): MiniEl | undefined => all(at).find((e) => has(e, c));
const key = (at: MiniEl): string[] => part(at, "brailkey")!.childNodes.map((n) => n.textContent);
async function slideTo(at: MiniEl, whole: number): Promise<void> {
  const el = byKey(at, "broker.rail") as MiniEl & { value: string };
  el.value = String(whole);
  press(el, "input");
  await settle();
}
const ORDER = { kind: "broker", marginPct: 0.2, maxOpenLoads: 10 } as Company["orders"][number];

describe("a held tender's card", () => {
  it("with brokerage.playerCarrierFloor off: no floor, no mark, no line", () =>
    withCase({ floorAt: 0.95, floor: false, refuse: true, order: ORDER }, (root) => {
      const at = card(root);
      expect(deskFloor(g.w, b, load, 0.2)).toBeNull();
      expect(key(at).length).toBe(3);
      expect(part(at, "brailkey")!.getAttribute("class")).toBe("brailkey small");
      for (const c of ["brailfloor", "brailbelow", "low", "underfloor"]) expect(part(at, c)).toBeUndefined();
      expect(byKey(at, "broker.post").getAttribute("data-help-arg") ?? "").toBe("");
      expect(byKey(at, "broker.rail").getAttribute("data-help-arg") ?? "").toBe("");
      expect(at.textContent).not.toContain("lane's floor");
    }));

  it("a post that clears: the floor beside the pay, its mark on the rail, and nothing said against it", () =>
    withCase({ floorAt: 0.75, refuse: true, order: ORDER }, (root) => {
      const f = postFloor(g.w, b, load, RATE * 0.8)!;
      expect(f.under).toBe(false);
      const at = card(root);
      expect(key(at)[1]).toBe(DESK.floor(fd2(f.floor)));
      expect(part(at, "brailfloor")).toBeTruthy();
      expect(part(at, "low")).toBeUndefined();
      expect(part(at, "underfloor")).toBeUndefined();
      expect(byKey(at, "broker.post").getAttribute("data-help-arg") ?? "").toBe("");
      expect(faults(root)).toEqual([]);
    }));

  for (const refuse of [false, true])
    it(`a margin under the floor, refused ${refuse}: marked and said before Post, and gone at the margin it names`, () =>
      withCase({ floorAt: 0.9, refuse, order: ORDER }, async (root) => {
        const f = deskFloor(g.w, b, load, 0.2)!;
        expect([f.under, f.whole, f.refused]).toEqual([true, false, refuse]);
        // The widest whole percent that clears it, and no wider.
        expect(postFloor(g.w, b, load, RATE * (1 - f.clears!))!.under).toBe(false);
        expect(postFloor(g.w, b, load, RATE * (1 - f.clears! - 0.01))!.under).toBe(true);
        const at = card(root);
        expect(part(at, "low")).toBeTruthy();
        expect(part(at, "brailbelow")).toBeTruthy();
        expect(part(at, "underfloor")!.textContent).toBe(DESK.underFloor(fd2(f.floor), pct(f.clears!), refuse));
        expect(byKey(at, "broker.post").getAttribute("data-help-arg") ?? "").toBe(refuse ? fd2(f.floor) : "");
        expect(faults(root)).toEqual([]);
        await slideTo(at, Math.round(f.clears! * 100));
        expect(part(at, "underfloor")).toBeUndefined();
        expect(part(at, "low")).toBeUndefined();
        await slideTo(at, Math.round(f.clears! * 100) + 1);
        expect(part(at, "underfloor")).toBeTruthy();
      }));

  for (const [declinable, floorAt] of [[true, 0.9], [false, 0.9], [true, 1.1], [false, 1.1]] as const)
    it(`a refused post shows the engine's reason as given, and it goes when the margin moves (declinable ${declinable}, floor at ${floorAt})`, () =>
      withCase({ floorAt, refuse: true, declinable, order: ORDER }, async (root) => {
        const at = card(root);
        const whole = floorAt > 1;
        const f = deskFloor(g.w, b, load, 0.2)!;
        expect(f.whole).toBe(whole);
        if (whole) expect(part(at, "underfloor")!.textContent).toBe(DESK.underFloorWhole(fd2(f.floor), true, declinable));
        const r = g.act({ type: "post_tender", loadId: load.id, marginPct: 0.2 }, "brokerage");
        expect(r.ok).toBe(false);
        const reason = (r as { reason: string }).reason;
        expect(load.hold).toBeTruthy();
        press(byKey(at, "broker.post"));
        await settle();
        await settle();
        const note = () => at.children.find((e) => e.localName === "p" && e.getAttribute("class") === "bad small")?.textContent;
        expect(note()).toBe(reason);
        await slideTo(at, 5);
        expect(note()).toBeUndefined();
      }));

  it("what happens if the owner doesn't decide is what the engine does at the hold's end", () => {
    const said = (o: Case) => withCase(o, (root) => {
      const text = card(root).textContent;
      return { text, declines: orderDeclines(g.w, b, load) };
    });
    return (async () => {
      const under = await said({ floorAt: 1.1, refuse: true, order: ORDER });
      expect(under.declines).toBe(true);
      expect(under.text).toContain(BROKERAGE.ifNotDeclineFloor);
      for (const o of [{ floorAt: 1.1, refuse: false }, { floorAt: 1.1, refuse: true, declinable: false }, { floorAt: 0.9, refuse: true }, { floorAt: 1.1, refuse: true, floor: false }]) {
        const s = await said({ ...o, order: ORDER });
        expect(s.declines).toBe(false);
        expect(s.text).toContain(BROKERAGE.ifNotPost(pct(0.2)));
      }
      const none = await said({ floorAt: 1.1, refuse: true });
      expect(none.declines).toBe(false);
      expect(none.text).toContain(BROKERAGE.ifNotDecline);
      // The engine at the hold's end, on the same tenders.
      for (const refuse of [true, false])
        await withCase({ floorAt: 1.1, refuse, order: ORDER }, () => {
          const open = b.openBrokerLoads;
          load.hold!.until = g.w.t;
          holdsAtEnd(g.w);
          expect(load.hold).toBeUndefined();
          expect(load.brokerId).toBe(refuse ? null : b.id);
          b.openBrokerLoads = open;
        });
    })();
  });
});

describe("the words", () => {
  it("the rail's and the post's help lines, inside the limit", () => {
    expect(helpLine("broker.post")).toBe("Posts this load to the board at the margin shown. Carriers bid on it in the next round.");
    for (const s of [helpLine("broker.rail")!, helpLine("broker.rail", DESK.railFloor)!, helpLine("broker.post")!, helpLine("broker.post", "12.34")!]) expect(s.length).toBeLessThanOrEqual(HELP_MAX);
    expect(helpLine("broker.rail")).toContain("Farther right pays the carrier more");
  });

  it("where nothing but no margin clears the floor, the line says so", () => {
    expect(DESK.underFloor("2.31", null, true)).toContain("It clears the floor only with no margin at all.");
  });

  const at = (levers: Record<string, unknown>): EconomyConfig => applyLevers(GAME_CONFIG, levers);
  const article = (cfg: EconomyConfig): string => buildWiki(cfg).pages.find((p) => p.article.id === "your-brokerage")!.html.replace(/<[^>]+>/g, "");
  const lesson = (cfg: EconomyConfig): string => {
    const l = COURSES.flatMap((c) => c.lessons).find((q) => q.id === "your-brokerage")!;
    return l.steps.map((s) => ("say" in s ? (typeof s.say === "string" ? s.say : s.say({ cfg, w: null, c: null, live: false })) : "")).join("\n");
  };
  const REFUSED = ["The game refuses a post that would pay less than the lane's floor", "because no other player's carrier can take a load below it", "If even the shipper's full rate is below the lane's floor, it declines the tender instead. It can't decline a load your carrier passed to you, so it posts that one."];
  it("the wiki's and the School's Your brokerage tell the refusal and the decline with both switches on, and not otherwise", () => {
    const on = at({ "brokerage.playerCarrierFloor": true, "brokerage.refusePostUnderFloor": true });
    for (const s of REFUSED) expect(article(on)).toContain(s);
    expect(article(on)).toContain(`${pct(on.brokerage.band[0])} of the lane's recent market rate`);
    expect(lesson(on)).toContain("never fatter, never under the lane's floor. Leave it");
    for (const off of [at({ "brokerage.playerCarrierFloor": true, "brokerage.refusePostUnderFloor": false }), at({ "brokerage.playerCarrierFloor": false, "brokerage.refusePostUnderFloor": true })]) {
      expect(article(off)).not.toContain("The game refuses a post");
      expect(article(off)).toContain("decides for you. If you've told it to, it first offers the load to your carrier");
      expect(article(off)).toContain("Otherwise, it posts the load at its margin.");
      expect(article(off)).not.toContain("it declines the tender instead");
      expect(lesson(off)).not.toContain("never under the lane's floor");
      expect(lesson(off)).toContain("never fatter. Leave it");
    }
  }, 60_000);
});
