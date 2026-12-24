import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { depositCredit, windowsOn } from "@lanes/engine";
import { boardEstimate, profitOver } from "../src/board.js";
import { DISPATCHER } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { breakdown } from "../src/explain.js";
import { firstTruckLine } from "../src/figures.js";
import { fdFull } from "../src/format.js";
import { TestGame } from "../src/game.js";
import { payProfit, wholeLine, type PayLine } from "../src/rolling.js";
import { keyOwnedByField, Switch } from "../src/ui/fields.js";
import { ratioShown, ratioTop } from "../src/ui/panels/Rates.js";
import { liftLine } from "../src/ui/Walkthrough.js";
import { costsFigures } from "../src/walkthrough.js";
import { GAME_RUN } from "./gamerun.js";

/** The player round of 2026-11-24, third page batch: what QA saw on the test page. */

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "src", ...p), "utf8");

/** QA's load as the pay card read it: San Diego → Las Vegas on the lessor's truck, the owner driving. */
const qaLine = { load: 4163, detention: 0, fuel: 387, tolls: 4, driver: 0, upkeep: 110, lessor: 624, settlement: 42, held: 1249, draw: 343, yours: 1747 } as PayLine;

describe("item 1: each switch has a short name of its own; its long text describes it", () => {
  it("the rendered switch is named by aria-label, its state is aria-checked, a description is aria-describedby", () => {
    const flips: boolean[] = [];
    const v = Switch({ on: false, name: DISPATCHER.switchLabel, onFlip: (on) => flips.push(on) }) as unknown as { props: Record<string, unknown> };
    expect(v.props.role).toBe("switch");
    expect(v.props["aria-label"]).toBe("Bid for me while I'm away");
    expect(v.props["aria-checked"]).toBe(false);
    expect(v.props["aria-labelledby"]).toBeUndefined();
    expect(v.props["aria-describedby"]).toBeUndefined();
    (v.props.onChange as (e: unknown) => void)({ currentTarget: { checked: true } });
    expect(flips).toEqual([true]);
    const night = Switch({ on: true, name: PENDING.nightStopSwitchName, describedBy: "nightstop-switch-label", onFlip: () => {} }) as unknown as { props: Record<string, unknown> };
    expect(night.props["aria-label"]).toBe(PENDING.nightStopSwitchName);
    expect(night.props["aria-describedby"]).toBe("nightstop-switch-label");
    expect(night.props["aria-checked"]).toBe(true);
    expect(PENDING.nightStopSwitchName.split(" ").length).toBeLessThanOrEqual(6);
  });

  it("every switch on the page is drawn by Switch, the dispatcher's two with their short names", () => {
    const d = src("ui", "panels", "Dispatcher.tsx");
    expect(d).toContain("<Switch on={switchOn} name={DISPATCHER.switchLabel} onFlip={"); // page batch P20, item 10: off asks first
    expect(d).toContain('<Switch on={c.nightStop === "town"} name={PENDING.nightStopSwitchName} describedBy="nightstop-switch-label"');
    expect(src("ui", "Walkthrough.tsx")).toContain("<Switch on={iuliiaMuted()} name={CAPTION.quiet} help=\"julia.quiet\" onFlip={setIuliiaMuted} />");
    expect(src("ui", "panels", "Brokerage.tsx")).toContain('<Switch on={ownFirst} name={BROKERAGE.ownFirst(partner.name)} help="broker.ownFirst" helpArg={partner.name} onFlip={setOwnFirst} />');
    for (const f of [["ui", "panels", "Dispatcher.tsx"], ["ui", "Walkthrough.tsx"], ["ui", "panels", "Brokerage.tsx"]]) expect(src(...f)).not.toContain('role="switch"');
  });
});

describe("item 2: a bid by hand is said with when its round clears, whatever step the guide is on", () => {
  it("Julia's lock line says the bid without her first Truck beat passed; it stays once-only and off while locked", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Bid Line Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const was = { day: c.firstHandBidDay, bid: w.manualBids.get(t.id), loadId: t.loadId, delivered: c.delivered };
    const none = () => false;
    // Locked (no bid, no load): no line.
    c.firstHandBidDay = null;
    c.delivered = 0;
    t.loadId = null;
    w.manualBids.delete(t.id);
    expect(liftLine(w, c, none)).toBe(false);
    // A bid by hand waiting for its round, her first Truck beat never passed: the line, with the round's hour.
    c.firstHandBidDay = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    w.manualBids.set(t.id, { loadId: 1, rate: 2.5 } as never);
    expect(liftLine(w, c, none)).toBe(true);
    expect(liftLine(w, c, (k) => k === "tut:open")).toBe(false);
    // The bid lost, the beat never passed: nothing to say of a bid.
    w.manualBids.delete(t.id);
    expect(liftLine(w, c, none)).toBe(false);
    expect(liftLine(w, c, (k) => k === "tut:truck:0")).toBe(true);
    c.firstHandBidDay = was.day;
    c.delivered = was.delivered;
    t.loadId = was.loadId;
    if (was.bid) w.manualBids.set(t.id, was.bid);
  }, 120_000);

  it("the load's sheet says the player's own bid on it, its rate and when the round clears; never 'Yours.'", () => {
    expect(PENDING.bidInHere("10.80", "18:00")).toContain("10.80/mi is in");
    expect(PENDING.bidInHere("10.80", "18:00")).toContain("clears at 18:00");
    expect(PENDING.bidInHere("10.80", "18:00")).not.toMatch(/Yours\./);
    const b = src("ui", "panels", "Board.tsx");
    expect(b).toContain("{bidHere ? <p class=\"small bidinhere\">{PENDING.bidInHere(mine!.rate.toFixed(2), nextRoundHour())}</p> : null}");
    expect(src("ui", "Walkthrough.tsx")).toContain("if (liftLine(g.w, c, seen)) {");
  });
});

describe("item 3: Post more bond's confirm says post, with the amount", () => {
  it("its own label, not the stake's", () => {
    expect(PENDING.bondPostGo("1,000")).toBe("Post 1,000 FD");
    const b = src("ui", "panels", "Brokerage.tsx");
    expect(b).toContain("{PENDING.bondPostGo(fd(ask))}");
    expect(b).not.toContain("PENDING.stakeGo(");
  });
});

describe("item 4: the pay card adds up line by line, and the board's estimate is said as one", () => {
  it("QA's load: the rows above the profit, the owner's draw included, make the profit; less the hold, plus the draw, is Yours", () => {
    const l = qaLine;
    const above = l.load + l.detention - l.fuel - l.tolls - l.driver - l.upkeep - l.lessor - l.settlement - l.draw;
    expect(above).toBe(2653);
    expect(payProfit(l)).toBe(above);
    expect(payProfit(l) - l.held + l.draw).toBe(l.yours);
  });

  it("the card draws the draw above the profit and back below the hold, and the chip's estimate beside it", () => {
    const r = src("ui", "panels", "Rolling.tsx");
    const at = (s: string) => {
      const i = r.indexOf(s);
      expect(i).toBeGreaterThan(-1);
      return i;
    };
    const settlement = at('f("pay.settlement"');
    const drawOut = at("[[PENDING.payDrawCost, minus(d.line.draw)]]");
    const profit = at("[[PENDING.payProfitLoad,");
    const held = at('f("truck.leaseDeposit", DELIVERED.held');
    const drawBack = at("[[PENDING.payDrawBack, `+${fdFull(d.line.draw)}`]]");
    expect(settlement < drawOut && drawOut < profit && profit < held && held < drawBack).toBe(true);
    expect(r).toContain("PENDING.payBoardSaid(");
    expect(r).not.toContain("DELIVERED.drawNote");
    expect(PENDING.payBoardSaid("+2,396", false)).toContain("+2,396");
    expect(PENDING.payBoardSaid("+2,396", false)).not.toContain("repairs");
    expect(PENDING.payBoardSaid("+2,396", true)).toContain("repairs");
  });

  it("the estimate is the chip's arithmetic at the rate the load cleared, from the break-even it was booked at", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Chip Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const load = [...w.loads.values()].find((x) => x.status === "open")!;
    const cleared = load.clearedRate;
    load.clearedRate = load.bookNow;
    const be = load.bookNow * 0.8;
    // The chip's arithmetic as the board's card counts it, with the load (board.ts boardRows profitBook): with the rent
    // credit live since 0.27.0 the load's credit is read (null without the load), which moved the last bit.
    expect(boardEstimate(w, t, load, be)).toEqual({ fd: profitOver(w, t, load.bookNow, be, load.miles, load), repairs: t.lease === "owned" });
    load.clearedRate = cleared;
    // Recorded at Book now and at a bid, read and dropped at delivery.
    const b = src("ui", "panels", "Board.tsx");
    expect(b.match(/S\.bookedBe\.set\(l\.id, r\.be\);/g)?.length).toBe(2);
    const m = src("main.tsx");
    expect(m).toContain("const be = S.bookedBe.get(load.id);");
    expect(m).toContain("const estimate = be === undefined ? null : boardEstimate(w, truck, load, be);");
  }, 120_000);
});

describe("item 5: the first-truck card names one goal", () => {
  it("with FD held toward the truck, 'Not yet' gives the bar's own figure", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Goal Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)!.find((x) => x.lease === "npc")!;
    const was = t.depositFd;
    t.depositFd = 1249;
    const f = firstTruckLine(w, c);
    if (f && !f.met && f.progressOf && depositCredit(w, c) >= 0.5 && f.verdict.startsWith("Not yet: buy once")) {
      expect(f.verdict).toBe(PENDING.soundNotYetHeld(fdFull(Math.round(f.progressOf.ofFd))));
    }
    t.depositFd = was;
    expect(src("figures.ts")).toContain("? PENDING.soundNotYetHeld(fdFull(Math.round(atAll)))");
  }, 120_000);
});

describe("item 6: the guide's costs step names every cost, and its figures add to what was kept", () => {
  it("QA's load: tolls and the settlement fee named; paid less every figure is kept", () => {
    const p = costsFigures(qaLine);
    // Page batch P15, item 2: and the cash Julia gives, the pay card's (no fee on this load).
    expect(p).toEqual({ paid: 4163, fuel: 387, rest: [624, 110, 0, 4, 42], held: 1249, kept: 1747, fee: null, cash: 1747 });
    expect(p.paid - p.fuel - p.rest.reduce((a, b) => a + b, 0) - p.held).toBe(p.kept);
  });

  it("figures rounded one by one still add: the remainder goes to the largest cost that is no share of the load", () => {
    const l = { load: 4163.3, detention: 0, fuel: 386.6, tolls: 4.4, driver: 0, upkeep: 110.4, lessor: 624.45, settlement: 41.63, held: 1249.4, draw: 0 } as PayLine;
    l.yours = l.load - l.fuel - l.tolls - l.upkeep - l.lessor - l.settlement - l.held;
    const p = costsFigures(l);
    expect(p.paid - p.fuel - p.rest.reduce((a, b) => a + b, 0) - p.held).toBe(p.kept);
    // The lessor's figure is its share of 4,163 (624); the remainder of 1 is on the fuel (387 on its own).
    expect(p.rest[0]).toBe(624);
    expect(p.fuel).toBe(388);
  });
});

describe("item 7: Rates says a figure at the ratio's top is at least it", () => {
  it("at the top it reads 6+; under it, to two places", async () => {
    expect(ratioShown(6, 6)).toBe("6+");
    expect(ratioShown(5.996, 6)).toBe("6+");
    expect(ratioShown(5.99, 6)).toBe("5.99");
    expect(ratioShown(2.5, 2.5)).toBe("2.5+");
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const w = g.w;
    expect(ratioTop(w)).toBe(windowsOn(w) ? (w.cfg.windows?.ratioClampTop ?? w.cfg.rates.ratioClamp[1]) : w.cfg.rates.ratioClamp[1]);
    const r = src("ui", "panels", "Rates.tsx");
    expect(r).toContain('<td class="num" data-label="Loads/truck">{ratioShown(r.ratio, top)}</td>');
    expect(r).toContain('<td class="num" data-label="Reload">{ratioShown(r.reload, top)}</td>');
  }, 120_000);
});

describe("item 8: no game key acts while a field holds focus", () => {
  /** A stand-in element: `closest` matches its own tag, or its role, in a selector list. */
  const el = (tag: string, role?: string, editable = false) =>
    ({ isContentEditable: editable, closest: (sel: string) => (sel.split(",").some((s) => s === tag || s === `${tag}[href]` || (role !== undefined && s === `[role=${role}]`)) ? {} : null) }) as unknown as EventTarget;

  it("a text or number box, a select, a text area or editable text keeps every key", () => {
    for (const k of [" ", "1", "4", "f", "+", "0", "?", "Escape"]) {
      expect(keyOwnedByField(el("input"), k)).toBe(true);
      expect(keyOwnedByField(el("select"), k)).toBe(true);
      expect(keyOwnedByField(el("textarea"), k)).toBe(true);
      expect(keyOwnedByField(el("div", undefined, true), k)).toBe(true);
    }
  });

  it("a button or switch keeps Space for its own press; elsewhere the game's keys act", () => {
    expect(keyOwnedByField(el("button"), " ")).toBe(true);
    expect(keyOwnedByField(el("div", "switch"), " ")).toBe(true);
    expect(keyOwnedByField(el("a"), " ")).toBe(true);
    expect(keyOwnedByField(el("button"), "1")).toBe(false);
    expect(keyOwnedByField(el("div"), " ")).toBe(false);
    expect(keyOwnedByField(el("body"), "2")).toBe(false);
    expect(keyOwnedByField(null, " ")).toBe(false);
  });

  it("in the game a button left focused by a click leaves Space to the clock; one reached by Tab keeps it", () => {
    expect(keyOwnedByField(el("button"), " ", true)).toBe(false);
    expect(keyOwnedByField(el("button"), "Enter", true)).toBe(false);
    expect(keyOwnedByField(el("button"), " ", false)).toBe(true);
    expect(keyOwnedByField(el("button"), " ")).toBe(true);
    expect(keyOwnedByField(el("input"), " ", true)).toBe(true);
    const m = src("main.tsx");
    expect(m).toContain("      tabbed = false;\n      if ((ev.target as Element | null)?.closest?.(\"#map\")) return;");
    expect(m).toContain('if (ev.key === "Tab") tabbed = true;');
  });

  it("the page's key handler asks first, before any key acts, on the title and in the game", () => {
    const m = src("main.tsx");
    expect(m).toMatch(/document\.addEventListener\("keydown", \(ev\) => \{\n(\s+\/\/[^\n]*\n)*\s+if \(ev\.key === "Tab"\) tabbed = true;\n\s+if \(keyOwnedByField\(ev\.target, ev\.key, Boolean\(S\.game\?\.player\) && !tabbed\)\) return;\n\s+const g = S\.game;/);
    // A new company's world runs at Live pace until the first bid by hand (QA, 2026-11-02); a fleet start at Day a minute.
    expect(m).toContain('S.speed = start === "fleet" ? 2 : 1;');
  });
});

describe("QA's pass on the third batch: one set of whole figures, and a skill that stays", () => {
  it("the pay card and the guide read whole figures that add to the FD, the remainder on the largest cost that is no share of the load", () => {
    const line = { load: 4025.3, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, fuel: 337.6, tolls: 0, driver: 0, upkeep: 89.6, lessor: 603.8, settlement: 40.25, held: 1207.6, draw: 281, yours: 1746.45 } as PayLine;
    const w = wholeLine(line);
    // The lessor's row is its share of the load's whole figure (4,025 at 15% is 604); the remainder (−1) is on the fuel.
    expect([w.load, w.fuel, w.tolls, w.upkeep, w.lessor, w.settlement, w.held, w.draw, w.yours]).toEqual([4025, 337, 0, 90, 604, 40, 1208, 281, 1746]);
    // The card's rows: down to the profit, then down to Yours.
    const profit = w.load + w.detention - w.fuel - w.tolls - w.driver - w.upkeep - w.lessor - w.settlement - w.draw;
    expect(profit).toBe(payProfit(w));
    expect(profit - w.held + w.draw).toBe(w.yours);
    // The guide's costs step gives the card's own figures.
    const g = costsFigures(line);
    expect([g.paid, g.fuel, g.rest[0], g.held, g.kept]).toEqual([w.load + w.detention, w.fuel, w.lessor, w.held, w.yours]);
    expect(src("ui", "panels", "Rolling.tsx")).toContain("const d = { ...shown, line: wholeLine(shown.line) };");
  });

  it("the lessor's row and the fee's are their shares of the load's whole figure, and the lessor's sheet gives the row's figure", async () => {
    // QA's replay of 0.26.0: a load of 822 at 25% read 207 on the card (the remainder of 2 on it) beside a sheet of 206.
    const load = 821.6;
    const line = { load, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, fuel: 118.3, tolls: 0, driver: 0, upkeep: 38.4, lessor: load * 0.25, settlement: load * 0.01, held: 246.48, draw: 111, yours: 204.804 } as PayLine;
    const w = wholeLine(line);
    expect([w.load, w.lessor, w.settlement]).toEqual([822, Math.round(822 * 0.25), Math.round(822 * 0.01)]);
    expect([w.fuel, w.upkeep, w.held, w.yours]).toEqual([119, 38, 246, 205]);
    expect(w.load - w.fuel - w.tolls - w.driver - w.upkeep - w.lessor - w.settlement - w.held).toBe(w.yours);
    // A line with no other cost keeps the rows adding, the remainder on the share.
    const bare = wholeLine({ ...line, fuel: 0, upkeep: 0, yours: line.yours + 118.3 + 38.4 });
    expect(bare.load - bare.lessor - bare.settlement - bare.held).toBe(bare.yours);
    // The sheet's total is the row's own figure, whatever the multiplication of the whole figures would round to.
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Whole Line Freight", "oo", "CMH")!;
    const sheet = breakdown(g.w, c, "pay.lessorShare", { fd: w.load, total: w.lessor })!;
    expect(sheet.total!.value).toBe("206 FD");
    expect(breakdown(g.w, c, "pay.lessorShare", { fd: 1000 })!.total!.value).toBe(`${Math.round(1000 * g.w.cfg.costs.npcLeaseShareOfGross)} FD`);
    expect(src("ui", "panels", "Rolling.tsx")).toContain("minus(d.line.lessor), d.line.load, d.line.lessor)");
  });

  it("a dispatcher with the same skill is said to keep it", () => {
    expect(PENDING.hireDispatchTrade(10, 22, "16%", "16%")).toContain("stays at 16%");
    expect(PENDING.hireDispatchTrade(10, 22, "16%", "18%")).toContain("goes from 16% to 18%");
  });
});
