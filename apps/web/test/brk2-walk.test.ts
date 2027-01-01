import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { applyAction, bookLoad, centUp, clearsAt, companyAccount, dayOf, fallOffFdNow, feeCeased, giveUp, openWindow, ownFloor, ownLoadBlock, ownMost, raiseCeiling, tenderedRate, urgencyStep, vettingBlock, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { bidRange, blockLine, boardRows, loadFor, overCeilingWords, rateShown, type BoardRow } from "../src/board.js";
import { deskFloor, deskMargin, deskMoney, deskResults, deskWalk, ownRaiseLine, raiseLine, shipperPays, spreadOf, ticketOf, walkOf, walkRounds, type RaiseLine } from "../src/brokerdesk.js";
import { LEAST_FOR_RAISE, passOnSaid, playerPrice, tenderWalk, walkFrom, walkSaid } from "../src/brokerrules.js";
import { BROKERAGE } from "../src/copy.js";
import { DESK } from "../src/copy-broker.js";
import { fdFull, pct } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { COURSES } from "../src/school/catalog.js";
import { MAX_WORDS, type Ctx, type Words } from "../src/school/kit.js";
import { refusalWords, S } from "../src/state.js";
import { Loads } from "../src/ui/panels/Board.js";
import { Book, Carriers, raiseWords } from "../src/ui/panels/Brokerage.js";
import { buildWiki } from "../src/wiki/site.js";
import { byKey, faults } from "./helpguard.js";
import { all, draw, press, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * How a posted load's pay moves as its pickup nears (brokerage.tenderWalk, engine windows.ts walkTender) in the page's
 * words and figures (src/brokerrules.ts, src/brokerdesk.ts): each form of the rule in words, every line as before with it
 * off, and the desk's line, margin and figures against the engine's own.
 */
type Form = { overOwn?: number | null; minPassOn?: number };
/** The rule on, with a number the form leaves out at the base config's (overOwn 1, minPassOn 0), whatever the live levers have. */
const walking = (k: Form, more: Record<string, unknown> = {}): EconomyConfig => applyLevers(GAME_CONFIG, { "brokerage.tenderWalk.enabled": true, "brokerage.tenderWalk.overOwn": 1, "brokerage.tenderWalk.minPassOn": 0, ...Object.fromEntries(Object.entries(k).map(([key, v]) => [`brokerage.tenderWalk.${key}`, v])), ...more });
const OFF = applyLevers(GAME_CONFIG, { "brokerage.tenderWalk.enabled": false });
const NEVER = walking({ overOwn: 0 });
const TO_OWN = walking({ overOwn: 1 });
const FREE = walking({ overOwn: null });
const TEST = walking({ overOwn: null, minPassOn: 0.85 });
const FORMS: [string, EconomyConfig][] = [["never", NEVER], ["to its own", TO_OWN], ["no limit", FREE], ["with the test", TEST], ["both", walking({ overOwn: 1.2, minPassOn: 0.9 })], ["the numbers absent", applyLevers(GAME_CONFIG, { "brokerage.tenderWalk": { enabled: true } })]];
const rate = (x: number): string => x.toFixed(2);
const strip = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;)])/g, "$1");
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig, id: string): string => {
  if (!wikis.has(cfg)) wikis.set(cfg, buildWiki(cfg));
  return strip(wikis.get(cfg)!.pages.find((p) => p.article.id === id)!.html);
};
const guide = (cfg: EconomyConfig, id: string): string => strip(guidePages(cfg).find((g) => g.id === id)!.html);
const schoolSay = (cfg: EconomyConfig, x: Words | undefined): string => (typeof x === "function" ? x({ cfg, w: null, c: null, live: false } as unknown as Ctx) : (x ?? ""));
const school = (cfg: EconomyConfig, id: string): string[] =>
  COURSES.flatMap((k) => k.lessons)
    .filter((l) => l.id.endsWith(id))
    .flatMap((l) => l.steps.flatMap((s) => (s.kind === "check" ? s.answers.map((a) => schoolSay(cfg, a.reply)) : [schoolSay(cfg, s.say)])));

describe("the rule in words", () => {
  it("is null with the walk off, and its own numbers with it on", () => {
    expect(tenderWalk(OFF)).toBeNull();
    expect(tenderWalk(applyLevers(TEST, { "windows.enabled": false }))).toBeNull();
    const { rolloverCeilingStep: step } = GAME_CONFIG.board;
    const { urgencyRounds: rounds } = GAME_CONFIG.windows;
    const days = rounds / GAME_CONFIG.time.boardRoundHours.length;
    expect(tenderWalk(NEVER)).toEqual({ raises: false, step, rounds, days, overOwn: 0, minPassOn: 0 });
    expect(tenderWalk(walking({}))).toEqual({ raises: true, step, rounds, days, overOwn: 1, minPassOn: 0 });
    expect(tenderWalk(TEST)).toEqual({ raises: true, step, rounds, days, overOwn: null, minPassOn: 0.85 });
  });

  it("says each form in its own sentences, from the config's numbers", () => {
    const climb = " If a load a shipper gave to a player's brokerage is still open in the last 2 days before its pickup closes, its Book now goes up each round, toward the most the brokerage will pay.";
    const keeps = " The brokerage's ceiling goes up by the same share, so it keeps its margin.";
    expect(walkSaid(OFF)).toBe("");
    expect(walkSaid(NEVER)).toBe(`${climb} What the shipper pays the brokerage doesn't change.`);
    expect(walkSaid(FREE)).toBe(`${climb} The shipper can also raise what it pays the brokerage, by 10% a round.${keeps}`);
    expect(walkSaid(TO_OWN)).toBe(`${climb} The shipper can also raise what it pays the brokerage, by 10% a round, but never past what it would be paying by then for a load it posted itself.${keeps}`);
    const test = " The shipper only does that when the brokerage is willing to pay trucks at least 85% of what the shipper would pay them on a load it posted itself.";
    expect(walkSaid(TEST)).toBe(`${climb} The shipper can also raise what it pays the brokerage, by 10% a round.${keeps}${test}`);
    expect([OFF, NEVER, FREE].map(passOnSaid)).toEqual(["", "", ""]);
    const other = walking({ overOwn: 1.25, minPassOn: 0.7 }, { "board.rolloverCeilingStep": 0.05, "windows.urgencyRounds": 2 });
    expect(walkSaid(other)).toMatch(/in the last day before.*by 5% a round, but never past 125% of what.*at least 70% of what/);
    expect(playerPrice(OFF)).toBe("a load posted by a player keeps its price");
    expect(playerPrice(NEVER)).toContain("the ceiling stays where it is, and any other load a player posted keeps its price");
    expect(playerPrice(TEST)).toContain("the ceiling goes up only if the shipper raises its pay, and any other load a player posted keeps its price");
  });

  it("the desk's sentences, whole in every state", () => {
    expect(DESK.under).toBe("This is less than trucks are asking, and the pay won't go up after you post it. You could lose the load.");
    expect(DESK.stays("71")).toBe("The pay won't go up. If no truck takes it in time, it costs you 71 FD.");
    expect(DESK.underWalk("3.22", true, true)).toBe("This is less than trucks are asking right now. Book now can go up to 3.22/mi as pickup gets close, because the shipper raises its pay too. You could still lose the load.");
    expect(DESK.underWalk("3.22", true, true, true)).toBe("This is less than trucks are asking right now. With that raise, Book now can go up to 3.22/mi. You could still lose the load.");
    expect(DESK.underWalk("2.40", false, true)).toBe("This is less than trucks are asking. Book now goes up as pickup gets close, but it only gets to 2.40/mi, and the shipper won't raise its pay. You could lose the load.");
    expect(DESK.underWalk("2.40", false, false, true)).toBe("This is less than trucks are asking. Book now starts at 2.40/mi, the most you'd pay, so it can't go up. You could lose the load.");
    expect(DESK.staysWalk("3.22", true, false, true, "71", true)).toBe("As pickup gets close, Book now can go up to 3.22/mi, and the shipper raises its pay too. If no truck takes it in time, it costs you about 71 FD.");
    expect(DESK.staysWalk("3.22", true, true, true, "71")).toBe("As pickup gets close, Book now can go up to 3.22/mi, and the shipper raises its pay again. If no truck takes it in time, it costs you 71 FD.");
    expect(DESK.staysWalk("2.40", false, false, true, "71")).toBe("As pickup gets close, Book now goes up to 2.40/mi, but the shipper won't raise its pay on this load. If no truck takes it in time, it costs you 71 FD.");
    expect(DESK.staysWalk("2.40", false, true, false, "71")).toBe("Book now is as high as it goes, and the shipper won't raise its pay again. If no truck takes it in time, it costs you 71 FD.");
    const line = (o: Partial<RaiseLine>): RaiseLine => ({ perMi: 2.21, widest: 0.21, passes: true, ...o });
    expect(raiseWords(line({}), 0.15, 0.3)).toBe("At 15%, the shipper will raise its pay as pickup gets close. It does that if you'll pay trucks 2.21/mi or more, so keep your margin at 21% or less.");
    expect(raiseWords(line({}), 0.15, 0.2)).toBe("At 15%, the shipper will raise its pay as pickup gets close. It does that if you'll pay trucks 2.21/mi or more, and any margin you can pick here does.");
    expect(raiseWords(line({ passes: false }), 0.26, 0.3)).toBe("At 26%, the shipper won't raise its pay as pickup gets close. At 21% or less it will, because then you'll pay trucks 2.21/mi or more.");
    expect(raiseWords(line({ passes: false, widest: 0.03 }), 0.15, 0.3)).toBe("The shipper won't raise its pay on this load unless you cut your margin to 3% or less and pay trucks 2.21/mi or more.");
    expect(raiseWords(line({ passes: false, widest: 0 }), 0.15, 0.3)).toBe("The shipper won't raise its pay on this load unless you cut your margin to 0% and pay trucks 2.21/mi or more.");
    expect(raiseWords(line({ passes: false, widest: null }), 0.15, 0.3)).toBe("The shipper won't raise its pay on this load. It would want you to pay trucks at least 2.21/mi, and that's more than it pays you.");
    expect(raiseWords("never", 0.15, 0.3)).toBe("The shipper won't raise its pay on this load, whatever margin you pick.");
    expect(helpLine("broker.margin")).toBe("Your margin is your share of the shipper's pay. The carrier gets the rest. A bigger one earns more. A smaller one finds trucks sooner.");
    expect(helpLine("broker.margin", "raise")).toContain("If it's too wide, the shipper won't raise its pay later on.");
    expect(helpLine("broker.margin", "raise")!.length).toBeLessThanOrEqual(HELP_MAX);
  });
});

describe("the pages", () => {
  it("with the walk off, say what they said", () => {
    expect(wiki(OFF, "book-now")).toContain("There's one limit on the climb. A load posted by a player or a player's brokerage keeps the price its owner set. Every broker here is a player's, so only the game's own shippers raise their prices.");
    expect(wiki(OFF, "delivery-windows")).toContain("with its rate rising. A load that a player posted keeps its price. ");
    expect(wiki(OFF, "your-brokerage")).not.toContain("As pickup gets close");
    expect(wiki(OFF, "your-brokerage")).toContain("is the shipper's rate minus your margin. You can post at a thinner margin");
    expect(guide(OFF, "board")).toContain("its ceiling goes up with it (a load posted by a player keeps its price).");
    expect(guide(OFF, "hours")).toContain("(unless a player posted the load)");
    expect(school(OFF, "book-or-bid").join(" ")).toContain("A load a player posted stays at its owner's price.");
    expect(school(OFF, "brokers-and-vetting").join(" ")).toContain("its owner sets the pay. Either way,");
    expect(school(OFF, "your-brokerage").join(" ")).toContain("Post puts it on the board at your margin, so a carrier can earn at most the shipper's rate less your margin. You can post a thinner margin than they picked, never fatter, never under the lane's floor.");
  });

  it.each(FORMS)("%s: the wiki, the Guide and the School say the rule, and nothing says a player's price never moves", (_name, cfg) => {
    const k = tenderWalk(cfg)!;
    const own = wiki(cfg, "your-brokerage");
    expect(own).toContain("As pickup gets close");
    expect(own.includes("it can raise what it pays you by 10% a round")).toBe(k.raises);
    expect(own.includes("What the shipper pays you doesn't change")).toBe(!k.raises);
    expect(own.includes(`at least ${Math.round(k.minPassOn * 100)}% of what the shipper would pay a truck`)).toBe(k.raises && k.minPassOn > 0);
    expect(own.includes("the shipper pays you what it first offered")).toBe(k.raises);
    expect(wiki(cfg, "brokers")).toContain(walkSaid(cfg).trim());
    expect(guide(cfg, "brokers")).toContain(walkSaid(cfg).trim());
    expect(guide(cfg, "board")).toContain(playerPrice(cfg));
    expect(wiki(cfg, "book-now")).not.toContain("a player's brokerage keeps the price");
    expect(guide(cfg, "hours")).not.toContain("unless a player posted the load");
    for (const id of ["book-or-bid", "brokers-and-vetting", "your-brokerage"])
      for (const bots of [cfg, applyLevers(cfg, { "population.humansOnly.enabled": false })]) for (const t of school(bots, id)) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(MAX_WORDS);
    const post = school(cfg, "your-brokerage").join(" ");
    expect(post).toContain(!k.raises ? "its pay climbs to the shipper's rate less your margin." : k.minPassOn > 0 ? "and so does the shipper's, unless your margin's too wide." : k.overOwn === null ? "and so does the shipper's." : "and so does the shipper's, up to a point.");
  });

  it("the wiki's table of the example load is the engine's walk", () => {
    const rows = [...wiki(TEST, "your-brokerage").matchAll(/(As posted|\b[1-4]) ([\d.]+) FD\/mi ([\d.]+) FD\/mi ([\d.]+) FD\/mi/g)].map((m) => m.slice(2).map(Number));
    expect(rows.length).toBe(GAME_CONFIG.windows.urgencyRounds + 1);
    const [first, last] = [rows[0]!, rows.at(-1)!];
    expect(last[0]! / first[0]!).toBeCloseTo((1 + GAME_CONFIG.board.rolloverCeilingStep) ** GAME_CONFIG.windows.urgencyRounds, 2);
    expect(last[2]).toBe(last[1]);
  });
});

// --- The desk against the engine --------------------------------------------------------------------

/** A test world with a player's carrier and its brokerage, open to any carrier; no standing order unless one is given. */
async function opened(seed: number, cfg: EconomyConfig, marginPct: number): Promise<{ g: TestGame; w: World; b: Company; c: Company }> {
  const g = await TestGame.create(undefined, undefined, seed, cfg);
  const w = g.w;
  const c = g.join("Walk Freight", "fleet", "DAL")!;
  if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
  w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
  const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 40_000;
  expect(g.act({ type: "form_brokerage", name: "Walk Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
  const b = g.brokerage!;
  b.vetting = 0;
  b.orders = [{ kind: "broker", marginPct, maxOpenLoads: 40 }] as Company["orders"];
  return { g, w, b, c };
}
const heldBy = (w: World, b: Company): Load[] => [...w.loads.values()].filter((l) => l.hold?.brokerId === b.id);

describe("the figures and the engine's walk", () => {
  const net = { w: null as unknown as World };
  beforeAll(async () => {
    net.w = (await TestGame.create(undefined, undefined, 41, TEST)).w;
  }, 300_000);

  it.each(FORMS)("%s: walkFrom gives the engine's figures at every step, from any posting", (_name, cfg) => {
    const w = Object.assign(Object.create(net.w) as World, { cfg });
    const any = [...net.w.loads.values()].find((l) => l.status === "open" && l.shipperId === null && !l.contractId)!;
    const b = { ...net.w.companies[0]!, id: net.w.companies.length + 1, human: true, role: "broker" } as Company;
    Object.assign(w, { companies: [...net.w.companies, b] });
    let raised = 0;
    for (let i = 0; i < 400; i++) {
      const ship = 2 + Math.random() * 3;
      const ceiling = ship * (1 - Math.random() * 0.4);
      const l = { ...any, brokerId: b.id, shipperRate: ship, ceiling, bookNow: Math.min(ceiling, 1 + Math.random() * 3), spotShipperRate: 2 + Math.random() * 3, tenderedTo: 0, urgentSteps: 0 } as Load;
      delete l.bookNowOpen;
      delete l.passedBy;
      const from = { ship, ceiling, bookNow: l.bookNow };
      let was = l.bookNow;
      const said = walkFrom(walkOf(w, l)!, from, l.spotShipperRate);
      const done = Math.floor(Math.random() * said.length);
      for (const [n, at] of said.entries()) {
        expect(urgencyStep(w, l, raiseCeiling)).toBe(true);
        for (const [x, y] of [[at.ship, l.shipperRate], [at.ceiling, l.ceiling], [at.bookNow, l.bookNow]] as const) expect(x).toBeCloseTo(y, 9);
        expect(at.bookNow).toBeGreaterThanOrEqual(was - 1e-9); // Book now never falls
        was = at.bookNow;
        // Picked up part way, it goes on to the same end.
        if (n === done && n < said.length - 1) expect(walkFrom(walkOf(w, l)!, { ship: l.shipperRate, ceiling: l.ceiling, bookNow: l.bookNow }, l.spotShipperRate, l.bookNowOpen, l.urgentSteps).at(-1)!.bookNow).toBeCloseTo(said.at(-1)!.bookNow, 9);
      }
      if (l.shipperRate > ship) raised++;
    }
    expect(raised > 0).toBe(tenderWalk(cfg)!.raises);
  });
});

describe.each([["overOwn null, minPassOn 0.85", TEST], ["overOwn 1, minPassOn 0.85", walking({ overOwn: 1, minPassOn: 0.85 })]])("played, %s", (_name, cfg) => {
  it("a load posted at the ticket's line is raised in its first round of the walk that can raise it, one a cent under is not; the desk's margin passes wherever one of 5% or more does; the figures it names are where the load ends", async () => {
    const { g, w, b } = await opened(30_12, cfg, 0.45);
    // The lane's floor aside: it refuses some of the posts this test needs.
    w.cfg = applyLevers(w.cfg, { "brokerage.refusePostUnderFloor": false, "brokerage.playerCarrierFloor": false });
    type Posted = { how: "line" | "under" | "desk"; says: ReturnType<typeof deskWalk>; rounds: number; at: number; raised: boolean; last: Load; steps: number };
    const posted = new Map<number, Posted>();
    const seen = { passes: 0, narrow: 0, asNow: 0, never: 0 };
    let turn = 0;
    for (let hour = 0; hour < 24 * 24; hour++) {
      for (const l of heldBy(w, b)) {
        const was = Math.min(l.hold!.marginPct!, 0.45);
        const line = raiseLine(w, l, was)!;
        const desk = deskMargin(w, b, l);
        if (line === "never") {
          expect(desk).toBe(was);
          seen.never++;
        } else {
          const ok = (m: number) => (raiseLine(w, l, m) as RaiseLine).passes;
          if (line.widest !== null) expect([ok(line.widest), ok(line.widest + 0.01)]).toEqual([true, line.widest >= 0.9]);
          else expect(ok(0)).toBe(false);
          if (line.widest !== null && line.widest >= LEAST_FOR_RAISE) {
            expect(ok(desk)).toBe(true);
            expect(desk).toBe(Math.min(was, line.widest));
            if (desk < was) seen.narrow++;
            else seen.passes++;
          } else {
            expect(desk).toBe(was);
            seen.asNow++;
          }
        }
        const how = (["line", "under", "desk"] as const)[turn++ % 3]!;
        let m = desk;
        if (how !== "desk") {
          if (line === "never" || line.widest === null) continue;
          // The line itself, read off the ticket: the pay a mile at which the margin stops passing.
          let [lo, hi] = [line.widest, line.widest + 0.01];
          for (let i = 0; i < 60; i++) [lo, hi] = (raiseLine(w, l, (lo + hi) / 2) as RaiseLine).passes ? [(lo + hi) / 2, hi] : [lo, (lo + hi) / 2];
          expect(l.shipperRate * (1 - lo)).toBeLessThanOrEqual(line.perMi + 1e-6);
          expect(l.shipperRate * (1 - lo)).toBeGreaterThan(line.perMi - 0.0101);
          m = how === "line" ? lo : lo + 0.01 / l.shipperRate;
          if (m > l.hold!.marginPct!) continue;
        }
        const says = deskWalk(w, l, m);
        const rounds = walkRounds(w, l, walkOf(w, l)!);
        expect(g.act({ type: "post_tender", loadId: l.id, marginPct: m }, "brokerage")).toEqual({ ok: true });
        expect(walkRounds(w, l, walkOf(w, l)!)).toBe(rounds); // the window opens as the ticket read it
        if (says) expect(deskWalk(w, l)!.bookNow).toBeCloseTo(says.bookNow, 9);
        posted.set(l.id, { how, says, rounds, at: l.shipperRate, raised: false, last: { ...l }, steps: 0 });
      }
      g.stepHour();
      for (const [id, p] of posted) {
        const l = w.loads.get(id);
        if (!l || l.status !== "open") continue;
        if (l.shipperRate > p.at) p.raised = true;
        if (w.t < l.latestPickupT!) [p.last, p.steps] = [{ ...l }, l.urgentSteps ?? 0];
      }
    }
    const walked = [...posted.values()].filter((p) => p.steps > 0);
    // The rounds a ticket counted were the load's, for each that nobody took.
    const whole = walked.filter((p) => p.last.latestPickupT! - w.cfg.time.gameMinutesPerDay * 0.5 < w.t && p.steps === p.rounds);
    expect(whole.length).toBeGreaterThan(20);
    for (const p of whole) {
      expect(p.last.bookNow).toBeCloseTo(p.says!.bookNow, 9);
      expect(p.last.shipperRate).toBeCloseTo(p.says!.ship, 9);
      expect(p.raised).toBe(p.says!.raises);
    }
    for (const p of posted.values()) expect(p.steps).toBeLessThanOrEqual(p.rounds);
    const of = (how: Posted["how"]) => whole.filter((p) => p.how === how);
    expect(of("line").length).toBeGreaterThan(3);
    expect(of("under").length).toBeGreaterThan(3);
    for (const p of of("line")) expect(p.raised).toBe(true);
    for (const p of of("under")) expect(p.raised).toBe(false);
    if (cfg === TEST) for (const p of walked) if (p.how !== "desk") expect(p.raised).toBe(p.how === "line"); // no limit: at the first round
    expect(seen.passes + seen.narrow).toBeGreaterThan(20);
    expect(seen.narrow).toBeGreaterThan(5);
  }, 600_000);
});

describe("the desk", () => {
  let g: TestGame;
  let w: World;
  let b: Company;
  let c: Company;
  let l: Load;
  const saved = S.game;
  beforeAll(async () => {
    ({ g, w, b, c } = await opened(9_312, TEST, 0.3));
    l = [...w.loads.values()].find((x) => x.status === "open" && x.shipperId === null && !x.contractId && x.latestPickupT !== undefined)!;
    S.game = g as never;
    g.inView = "brokerage";
  }, 300_000);
  afterAll(() => {
    S.game = saved;
  });

  /** Runs `body` with the brokerage holding or posting one load at 3 a mile whose shipper's own load would pay `own`. */
  async function withLoad<T>(o: { own?: number; held?: number | null; cfg?: EconomyConfig; over?: Partial<Load> }, body: (root: MiniEl) => Promise<T> | T): Promise<T> {
    const [cfg, keep] = [w.cfg, { ...l }];
    w.cfg = applyLevers(o.cfg ?? cfg, { "brokerage.playerCarrierFloor": false });
    const held = o.held === undefined ? 0.3 : o.held;
    Object.assign(l, { brokerId: b.id, hot: 0, vet: 0, shipperRate: 3, spotShipperRate: o.own ?? 2.8, bookNow: 1.6, ceiling: 3 * (1 - (held ?? 0.15)), urgentSteps: 0 });
    delete l.bookNowOpen;
    delete l.tenderedAt;
    delete l.passedBy;
    if (held !== null) l.hold = { brokerId: b.id, until: w.t + 600, declinable: true, marginPct: held, lead: 1 };
    openWindow(w, l, 1);
    Object.assign(l, o.over);
    try {
      return await withMiniDom(body);
    } finally {
      for (const k of Object.keys(l)) if (!(k in keep)) delete (l as unknown as Record<string, unknown>)[k];
      Object.assign(l, keep);
      w.cfg = cfg;
    }
  }
  const has = (e: MiniEl, k: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(k);
  const card = (root: MiniEl): MiniEl => {
    draw(root, h(Book, null));
    return all(root).find((e) => e.getAttribute("data-load") === String(l.id) && has(e, "bticket"))!;
  };
  const part = (at: MiniEl, k: string): MiniEl | undefined => all(at).find((e) => has(e, k));
  const slideTo = async (at: MiniEl, whole: number): Promise<void> => {
    const el = byKey(at, "broker.rail") as MiniEl & { value: string };
    el.value = String(whole);
    press(el, "input");
    await settle();
  };

  it("a ticket opens on the widest margin that gets the raise, says so, and says when a wider one doesn't", () =>
    withLoad({}, async (root) => {
      // 0.85 of 2.8 is 2.38 a mile: 20% of 3 is the widest whole margin that pays it.
      expect(raiseLine(w, l, 0.3)).toEqual({ perMi: 2.38, widest: 0.2, passes: false });
      expect(deskMargin(w, b, l)).toBe(0.2);
      const at = card(root);
      expect(at.textContent).toContain(DESK.postAt("20%"));
      expect(part(at, "raiseline")!.textContent).toBe("At 20%, the shipper will raise its pay as pickup gets close. It does that if you'll pay trucks 2.38/mi or more, so keep your margin at 20% or less.");
      expect(has(part(at, "raiseline")!, "good")).toBe(true);
      // The standing order's own margin, if the player leaves it.
      expect(at.textContent).toContain(`${BROKERAGE.ifNotPost("30%")} ${DESK.raiseIfNot}`);
      expect(at.textContent).not.toContain("won't go up");
      await slideTo(at, 26);
      expect(part(at, "raiseline")!.textContent).toBe("At 26%, the shipper won't raise its pay as pickup gets close. At 20% or less it will, because then you'll pay trucks 2.38/mi or more.");
      expect(has(part(at, "raiseline")!, "warn")).toBe(true);
      await slideTo(at, 10);
      expect(has(part(at, "raiseline")!, "good")).toBe(true);
      expect(faults(root)).toEqual([]);
    }));

  it("where no margin of 5% or more gets it, it opens as it does without the rule and says the shipper won't", async () => {
    await withLoad({ own: 3.45 }, (root) => {
      expect((raiseLine(w, l, 0.3) as RaiseLine).widest).toBe(0.02);
      expect(deskMargin(w, b, l)).toBe(0.3);
      expect(part(card(root), "raiseline")!.textContent).toMatch(/^The shipper won't raise its pay on this load unless you cut your margin to 2% or less/);
    });
    await withLoad({ own: 3.8 }, (root) => {
      expect(deskMargin(w, b, l)).toBe(0.3);
      expect(part(card(root), "raiseline")!.textContent).toBe(DESK.raiseWont("3.23", null));
    });
  });

  it("the line under a thin offer says where Book now gets to and whether the shipper raises its pay, in every form", async () => {
    for (const [name, cfg] of [["off", OFF], ...FORMS] as [string, EconomyConfig][])
      for (const margin of [0.05, 0.3])
        await withLoad({ cfg, held: margin }, async (root) => {
          const at = card(root);
          await slideTo(at, margin * 100);
          const t = ticketOf(w, l, margin);
          if (t.postPerMi >= t.askPerMi - 0.005) return;
          const ahead = deskWalk(w, l, margin);
          expect(ahead === null, name).toBe(name === "off");
          const text = at.textContent!;
          expect(text.includes(DESK.under), name).toBe(ahead === null);
          if (ahead) expect(text, name).toContain(DESK.underWalk(rate(ahead.bookNow), ahead.raises, ahead.climbs, raiseLine(w, l, margin) !== null));
        });
  });

  it("with the walk off, a ticket and a posted load draw no new figure, mark or word", async () => {
    await withLoad({ cfg: OFF }, (root) => {
      expect([raiseLine(w, l, 0.3), deskWalk(w, l, 0.3), walkOf(w, l), deskMargin(w, b, l)]).toEqual([null, null, null, 0.3]);
      const at = card(root);
      expect(part(at, "raiseline")).toBeUndefined();
      expect(at.textContent).not.toMatch(/raise|Book now|At most/);
    });
    await withLoad({ cfg: OFF, held: null }, (root) => {
      const at = card(root);
      const t = ticketOf(w, l);
      expect(part(at, "brailkey")!.childNodes.map((n) => n.textContent)).toEqual([DESK.yours(rate(t.postPerMi)), DESK.ask(rate(t.askPerMi)), DESK.ship("3.00")]);
      expect(at.textContent).not.toMatch(/raise|Book now|At most/);
    });
    await withLoad({ cfg: OFF }, (root) => {
      draw(root, h(Carriers, null));
      expect(root.textContent).not.toContain(DESK.raiseTerms);
      expect(byKey(root, "broker.margin").getAttribute("data-help-arg") ?? "").toBe("");
    });
    await withLoad({}, (root) => {
      draw(root, h(Carriers, null));
      expect(root.textContent).toContain(DESK.raiseTerms);
    });
  });

  it("a brokerage being wound up, or stopped for a fee unpaid, has no walk to show", () =>
    withLoad({}, () => {
      expect(deskWalk(w, l, 0.2)).not.toBeNull();
      const [was, co] = [b.liquidatingSince, w.fees?.co[c.id]];
      b.liquidatingSince = w.t;
      expect([walkOf(w, l), deskWalk(w, l, 0.2), raiseLine(w, l, 0.2)]).toEqual([null, null, null]);
      b.liquidatingSince = was;
      expect(co).toBeTruthy();
      const due = co!.dueUsd;
      co!.dueUsd = 5;
      expect([feeCeased(w, b), walkOf(w, l)]).toEqual([true, null]);
      co!.dueUsd = due;
      expect(walkOf(w, l)).not.toBeNull();
    }));

  it("a load the carrier passed to the brokerage doesn't walk, and keeps the words for one that stays", () =>
    withLoad({ held: null, over: { passedBy: c.id, ceiling: 1.2, bookNow: 1.2 } }, (root) => {
      expect(walkOf(w, l)).toBeNull();
      const at = card(root);
      expect(at.textContent).toContain(DESK.stays(fdFull(fallOffFdNow(w, l)), true));
      expect(part(at, "brailkey")!.childNodes.length).toBe(3);
    }));

  it("a load that has walked shows Book now, the most it pays, the shipper's pay now and what it was; a lost one costs what it was tendered at", () =>
    withLoad({ held: null, over: { ceiling: 2.4, bookNow: 1.6 } }, (root) => {
      const first = fallOffFdNow(w, l);
      urgencyStep(w, l, raiseCeiling);
      urgencyStep(w, l, raiseCeiling);
      expect([l.shipperRate, l.ceiling, l.bookNow, l.tenderedAt].map((x) => rate(x!))).toEqual(["3.63", "2.90", "2.25", "3.00"]);
      const at = card(root);
      const key = part(at, "brailkey")!.childNodes.map((n) => n.textContent);
      expect(key.slice(0, 2)).toEqual(["Book now 2.25", "At most 2.90"]);
      expect(key.at(-1)).toBe(DESK.ship("3.63"));
      expect(at.textContent).toContain(DESK.ofShipper(fdFull(3.63 * l.miles)));
      expect(at.textContent).toContain("The shipper raised its pay from 3.00/mi to 3.63/mi.");
      expect(fallOffFdNow(w, l)).toBe(first);
      const t = ticketOf(w, l);
      if (t.postPerMi < t.askPerMi - 0.005) expect(at.textContent).toContain(`it costs you about ${fdFull(first)} FD.`);
    }));

  it("a post the lane's floor refuses says the floor alone", () =>
    withLoad({}, async (root) => {
      w.cfg = applyLevers(w.cfg, { "brokerage.playerCarrierFloor": true, "brokerage.refusePostUnderFloor": true });
      const at = card(root);
      for (let m = 0; m <= 30; m += 5) {
        await slideTo(at, m);
        const f = deskFloor(w, b, l, m / 100)!;
        expect(part(at, "raiseline") === undefined).toBe(f.under);
        expect(part(at, "underfloor") !== undefined).toBe(f.under);
      }
      expect(pct(0.3)).toBe("30%");
    }));

  /** An open load the brokerage posted where one of `hauler`'s trucks stands, tendered with its ceiling at `share` of the lane's floor and raised in two rounds. */
  function raisedFor(hauler: Company, share: number, bookNow = 0.9): { x: Load; truck: Truck; gone: () => void } {
    const truck = (w.trucksByCompany.get(hauler.id) ?? []).find((t) => t.status === "idle" && t.driverId)!;
    const x = { ...l, id: w.nextLoadId++, origin: truck.hub, originPlace: truck.place, equipment: truck.trailer, brokerId: b.id, hot: 0, vet: 0, urgentSteps: 0, status: "open", carrierId: null, truckId: null, tenderedTo: 0 } as Load;
    for (const k of ["hold", "tenderedAt", "bookNowOpen", "passedBy", "localUntilRound"] as const) delete (x as Partial<Load>)[k];
    const top = ownFloor(w, x) * share;
    Object.assign(x, { shipperRate: top / 0.8, spotShipperRate: top / 0.86, ceiling: top, bookNow: top * bookNow });
    openWindow(w, x, 0);
    w.loads.set(x.id, x);
    b.openBrokerLoads++;
    urgencyStep(w, x, raiseCeiling);
    urgencyStep(w, x, raiseCeiling);
    expect(x.ceiling / top).toBeCloseTo(1.21, 9);
    return {
      x,
      truck,
      gone: () => {
        w.loads.delete(x.id);
        w.manualBids.delete(truck.id);
        b.openBrokerLoads--;
      },
    };
  }
  const rowFor = (k: Company, t: Truck, x: Load): BoardRow => {
    return boardRows(w, k, t, { dest: "any", maxDh: Infinity, query: "", id: x.id })[0]!;
  };
  const reasonOf = (k: Company, a: Parameters<typeof applyAction>[2]): string => {
    const res = applyAction(w, k.id, a);
    expect(res.ok).toBe(false);
    return (res as { reason: string }).reason;
  };
  /** The load's sheet on the owner's carrier's board. */
  const sheet = async (t: Truck, x: Load, body: (root: MiniEl) => void): Promise<void> => {
    const keep = [S.openLoad, S.selTruck, g.inView] as const;
    try {
      await withMiniDom(async (root) => {
        [S.openLoad, S.selTruck, g.inView] = [x.id, t.id, "carrier"];
        draw(root, h(Loads, null));
        await settle();
        body(root);
      });
    } finally {
      [S.openLoad, S.selTruck, g.inView] = keep;
    }
  };

  it("the owner's carrier is shown its own brokerage's raised load at what it clears at, on the board, the sheet and the bid field", async () => {
    const { x, truck, gone } = raisedFor(c, 1.1, 1);
    try {
      const most = ownMost(x);
      expect(most).toBeCloseTo(x.ceiling / 1.21, 9);
      const r = rowFor(c, truck, x);
      expect(r.block).toBeNull();
      expect(r.l.bookNow).toBe(clearsAt(w, x, c.id, x.bookNow));
      expect(r.l.bookNow).toBeLessThan(x.bookNow);
      expect(r.total).toBeCloseTo(r.l.bookNow * x.miles, 6);
      expect(r.l.ceiling).toBeCloseTo(most, 9);
      expect(loadFor(w, c, r.l)).toBe(r.l); // once only
      const [, hi] = bidRange(w, r.l, r.be, c);
      expect(hi).toBe(Math.floor(most * 100 + 1e-6) / 100);
      // Every other company's row is the load as it stands.
      const other = w.companies.find((k) => k.role === "carrier" && !k.human && w.trucksByCompany.get(k.id)?.length)!;
      expect(loadFor(w, other, x)).toBe(x);
      // One a carrier re-posted pays at its own ceiling, raised or not.
      const again = { ...x, doubleBroker: { companyId: other.id } } as Load;
      expect(loadFor(w, c, again)).toBe(again);
      // The engine takes the field's top, and refuses a cent more in the words the page says.
      expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: x.id, rate: hi })).toEqual({ ok: true });
      w.manualBids.delete(truck.id);
      const said = refusalWords(reasonOf(c, { type: "place_bid", truckId: truck.id, loadId: x.id, rate: hi + 0.01 }));
      expect(said).toBe(`Your own brokerage's load pays you at most ${rate(hi)}/mi`);
      expect(overCeilingWords(w, c, r.l)).toBe(`${said}.`);
      await sheet(truck, x, (root) => {
        expect(root.textContent).toContain(`If you haul it yourself, you get ${rate(hi)}/mi at most.`);
        expect(root.textContent).toContain(`${rateShown(r.l, r.l.bookNow)}/mi`);
        expect(root.textContent).not.toContain(rate(x.bookNow));
        expect(root.textContent).not.toContain(rate(x.ceiling));
      });
    } finally {
      gone();
    }
  });

  it("a raised load whose ceiling as tendered is under the lane's floor can't be booked or bid on by the owner's carrier, and its sheet says why", async () => {
    const { x, truck, gone } = raisedFor(c, 0.95);
    try {
      const floor = ownFloor(w, x);
      expect(x.ceiling).toBeGreaterThan(floor);
      const [most, least] = [rate(Math.floor(ownMost(x) * 100 + 1e-6) / 100), rate(centUp(floor))];
      const r = rowFor(c, truck, x);
      expect(r.block).toBe("This load can't pay you the lane's floor, so you can't take it.");
      expect(blockLine(r.block!)).toBe(r.block);
      const why = `Your own brokerage can pay you at most ${most}/mi on this load, because the shipper's raise is for other companies' trucks. That's under the lane's floor of ${least}/mi, so you can't book it or bid on it.`;
      expect(ownRaiseLine(w, c, x)).toBe(why);
      await sheet(truck, x, (root) => {
        expect(root.textContent).toContain(why);
        expect(root.textContent).toContain(r.block!);
        expect(root.textContent).not.toContain("No bid pays here");
        const book = all(root).filter((e) => e.getAttribute("data-help") === "sheet.book");
        expect(book.length).toBeGreaterThan(0);
        for (const e of book) expect(e.getAttribute("aria-disabled") ?? e.getAttribute("disabled")).not.toBeNull();
      });
      // The engine refuses a booking, and a bid at the most the load pays.
      const refused = `Your own brokerage's load has to pay you at least the lane's floor of ${rate(floor)}/mi`;
      expect(refusalWords(reasonOf(c, { type: "book_load", truckId: truck.id, loadId: x.id }))).toBe(refused);
      expect(overCeilingWords(w, c, r.l)).toBe(`${refused}.`);
      expect(refusalWords(reasonOf(c, { type: "place_bid", truckId: truck.id, loadId: x.id, rate: Number(most) }))).toBe(refused);
      // Any other company may take it.
      const other = w.companies.find((k) => k.role === "carrier" && !k.human && k.authority.status === "active" && w.trucksByCompany.get(k.id)?.length)!;
      expect(ownRaiseLine(w, other, x)).toBeNull();
      expect(ownLoadBlock(w, other, x, x.bookNow)).toBeNull();
    } finally {
      gone();
    }
  });

  it("where the page offers the owner's carrier a rate on a raised load, the engine takes it, at any tendered ceiling", () => {
    let [open, shut] = [0, 0];
    for (let share = 0.85; share < 1.3; share += 0.02) {
      const { x, truck, gone } = raisedFor(c, share, 1);
      const r = rowFor(c, truck, x);
      if (r.block !== null) {
        shut++;
        expect(share).toBeLessThan(1 + 1e-9);
        expect(ownLoadBlock(w, c, x, x.ceiling)).not.toBeNull();
      } else {
        open++;
        const [lo, hi] = bidRange(w, r.l, r.be, c);
        expect(ownLoadBlock(w, c, x, r.l.bookNow)).toBeNull();
        for (const at of [lo, hi]) expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: x.id, rate: at })).toEqual({ ok: true });
        expect(clearsAt(w, x, c.id, hi)).toBe(hi);
      }
      gone();
    }
    expect([open > 5, shut > 5]).toEqual([true, true]);
  });

  it.each(["refused", "lapsed"])("a raised load's tender to the owner's carrier, %s: the desk shows the shipper's pay as tendered and the rate offered, and no raise", async (how) => {
    const { x, gone } = raisedFor(c, 1.2);
    try {
      const ship = x.tenderedAt!;
      const desk = async (body: (at: MiniEl, root: MiniEl) => void): Promise<void> =>
        withMiniDom((root) => {
          draw(root, h(Book, null));
          body(all(root).find((e) => e.getAttribute("data-load") === String(x.id) && has(e, "bticket"))!, root);
        });
      await desk((at) => expect(at.textContent).toContain(`The shipper raised its pay from ${rate(ship)}/mi to ${rate(ship * 1.21)}/mi.`));
      const offer = Math.floor(ownMost(x) * 100) / 100;
      expect(applyAction(w, b.id, { type: "tender_own", loadId: x.id, rate: offer })).toEqual({ ok: true });
      if (how === "refused") expect(applyAction(w, c.id, { type: "decline_tender", loadId: x.id })).toEqual({ ok: true });
      else {
        const until = x.tenderUntil;
        for (let i = 0; i < 24 && x.ownTenderRate !== undefined && w.t <= until; i++) g.stepHour();
      }
      expect([x.status, x.ownTenderRate]).toEqual(["open", undefined]);
      expect(rate(x.shipperRate)).toBe(rate(ship));
      expect(rate(x.ceiling)).toBe(rate(offer));
      expect(loadFor(w, c, x)).toBe(x);
      expect(ownRaiseLine(w, c, x)).toBeNull();
      await desk((at) => {
        expect(at.textContent).not.toContain("raised its pay");
        expect(at.textContent).toContain(DESK.ship(rate(ship)));
        expect(at.textContent).toContain(DESK.atMost(rate(offer)));
        expect(at.textContent).toContain(DESK.ofShipper(fdFull(ship * x.miles)));
      });
    } finally {
      if (w.loads.has(x.id)) gone();
    }
  });

  it("another carrier's haul of a raised load is shown at the raised pay and the owner's own at the tendered one, as the ledger pays them", async () => {
    const free = w.companies.find((x) => x.role === "carrier" && !x.human && x.authority.status === "active" && x.liquidatingSince === null && vettingBlock(w, x, { vet: 0 } as Load) === null && (w.trucksByCompany.get(x.id) ?? []).some((t) => t.status === "idle" && t.driverId))!;
    w.cfg = applyLevers(w.cfg, { "brokerRisk.defaultRate": 0, "breakdowns.per1000MiNew": 0 });
    for (const hauler of [free, c]) {
      const truck = (w.trucksByCompany.get(hauler.id) ?? []).find((t) => t.status === "idle" && t.driverId)!;
      const x = { ...l, id: w.nextLoadId++, origin: truck.hub, originPlace: truck.place, equipment: truck.trailer, brokerId: b.id, hot: 0, vet: 0, bookNow: 1.6, urgentSteps: 0, status: "open", carrierId: null, truckId: null } as Load;
      delete x.hold;
      delete x.tenderedAt;
      // Tendered at a ceiling over the lane's floor, so the owner's carrier may take it.
      const top = centUp(ownFloor(w, x) * 1.05);
      const ship = top / 0.8;
      Object.assign(x, { shipperRate: ship, spotShipperRate: top / 0.86, ceiling: top });
      openWindow(w, x, 0);
      w.loads.set(x.id, x);
      b.openBrokerLoads++;
      urgencyStep(w, x, raiseCeiling);
      urgencyStep(w, x, raiseCeiling);
      x.bookNow = Math.max(x.bookNow, ownFloor(w, x));
      let [billed, fee] = [0, 0];
      const post = w.ledger.post.bind(w.ledger);
      w.ledger.post = (t, from, to, fd, ref, mode) => {
        if (ref === `load:${x.id}` && from === companyAccount(b.id) && to === "sink:board_fee") fee += fd;
        return post(t, from, to, fd, ref, mode);
      };
      // The sheet that tenders it to the owner's carrier counts the pay it was tendered at.
      if (hauler === c)
        await withMiniDom(async (root) => {
          draw(root, h(Book, null));
          const at = all(root).find((e) => e.getAttribute("data-load") === String(x.id))!;
          const go = all(at).find((e) => e.getAttribute("data-help") === "broker.tender");
          expect(go).toBeTruthy();
          press(go!);
          await settle();
          expect(root.textContent).toContain(BROKERAGE.tenderRows(fdFull(ship * x.miles), c.name)[0]);
          expect(root.textContent).toMatch(/If Walk Freight hauls it, the shipper pays you what it first offered, without the raise\. The most you can pay Walk Freight is \d\.\d\d\/mi\./);
          expect(root.textContent).toContain(`If Walk Freight turns it down or doesn't answer in time, you lose the shipper's raise so far, and its pay goes back to ${rate(ship)}/mi.`);
          expect(Number(/The most you can pay Walk Freight is (\d\.\d\d)/.exec(root.textContent)![1])).toBeLessThanOrEqual(top + 1e-9);
        });
      // The load's own sheet tells the owner's carrier the most it gets, and no one else.
      expect(ownRaiseLine(w, hauler, x)).toBe(hauler === c ? `Walk Logistics posted this load, and the shipper has raised its pay since then. That raise is for other companies' trucks. If you haul it yourself, you get ${rate(top)}/mi at most.` : null);
      const before = deskMoney(w, b).fromShippersFd;
      expect(bookLoad(w, hauler, truck, x, 0, true)).toBeNull();
      const paid = hauler === c ? ship : ship * 1.21;
      if (hauler === c) expect(x.clearedRate).toBeLessThanOrEqual(top + 1e-9);
      expect(shipperPays(w, x)).toBeCloseTo(paid, 9);
      expect(deskMoney(w, b).fromShippersFd - before).toBeCloseTo(paid * x.miles, 6);
      const spread = spreadOf(w, x);
      await withMiniDom((root) => {
        draw(root, h(Book, null));
        const row = all(root).find((e) => has(e, "bookcard") && e.getAttribute("data-load") === String(x.id))!;
        expect(row.textContent).toContain(BROKERAGE.cardLine2(fdFull(paid * x.miles), fdFull(x.clearedRate * x.miles), fdFull(spread.feeFd), fdFull(spread.fd)).join(""));
      });
      const revenue = b.operating.revenueFd;
      let made = 0;
      for (let i = 0; i < 24 * 10 && w.loads.has(x.id); i++) {
        const was = b.operating.revenueFd;
        g.stepHour();
        if (!w.loads.has(x.id)) made = b.operating.revenueFd - was;
      }
      w.ledger.post = post;
      expect(w.loads.has(x.id)).toBe(false);
      expect(b.operating.revenueFd).toBeGreaterThan(revenue);
      billed = w.receivables.filter((r) => r.payeeId === b.id).map((r) => r.amountFd).find((fd) => Math.abs(fd - paid * x.miles) < 0.02) ?? made;
      expect(billed).toBeCloseTo(paid * x.miles, 1);
      expect(fee).toBeGreaterThan(0);
      const chip = deskResults(w, b).find((r) => r.loadId === x.id && r.kind === "covered")!;
      expect(chip.fd).toBeCloseTo(spread.fd, 6);
      expect(chip.fd).toBeCloseTo(billed * (1 - w.cfg.board.posterFeePct) - x.clearedRate * x.miles, 0);
    }
  }, 300_000);

  it("a raised load nobody took is charged on what it was tendered at", () => {
    const x = { ...l, id: w.nextLoadId++, brokerId: b.id, shipperRate: 3, spotShipperRate: 2.8, ceiling: 2.4, bookNow: 1.6, urgentSteps: 0, status: "open" } as Load;
    delete x.hold;
    w.loads.set(x.id, x);
    b.openBrokerLoads++;
    const said = fallOffFdNow(w, x);
    urgencyStep(w, x, raiseCeiling);
    expect([x.shipperRate > 3, tenderedRate(x)]).toEqual([true, 3]);
    const cash = w.ledger.balance(companyAccount(b.id));
    giveUp(w, x);
    expect(cash - w.ledger.balance(companyAccount(b.id))).toBeCloseTo(said, 1);
  });
});
