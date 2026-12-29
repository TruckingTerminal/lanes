import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { contractSlots, dutyResetAt, handBidFloorFd, type Load, type Truck, type World } from "@lanes/engine";
import { BROKERAGE } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { DEMAND_BOOM_AT, DEMAND_SLUMP_AT } from "../src/demandwords.js";
import { GAME_CONFIG, joinCompany, newWorld } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { bidRange, contractsHeld, rateCurve } from "../src/guide/market.js";
import { DETENTION_NONE, dutyDayWords } from "../src/guide/operations.js";
import { pct, pctx } from "../src/guide/util.js";
import { TABS } from "../src/tabs.js";
import { glossary } from "../src/wiki/glossary.js";
import { hubs, PRODUCE_SEASONS } from "@lanes/data";
import { offerStaff, poolOf, contractSlots as slotsOf } from "@lanes/engine";
import { STAFF } from "../src/copy-staff.js";
import { CONTRACT_UX } from "../src/copy-standing.js";
import { HELP_DESK } from "../src/help/desk.js";
import { busyMonths, produceCalendar } from "../src/produceseasons.js";
import { roadmapPages } from "../src/guide/roadmap.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";

/**
 * Page batch P84: the Guide says what the game does. Each figure a fix prints is held to the engine's or the config's
 * own, at the live config, so a page that drifts from the rules fails here.
 */
const page = (id: string, cfg: EconomyConfig = GAME_CONFIG): string => guidePages(cfg).find((g) => g.id === id)!.html;
const C = GAME_CONFIG;

describe("the Guide's facts at the live config (page batch P84)", () => {
  it("hours: a shift's hours come back the rest after the truck last drove, as the engine's reset reads", () => {
    const hos = C.hos;
    expect(hos.restHours).toBeGreaterThan(0);
    const html = page("hours");
    expect(html).toContain(`A driver gets ${hos.drivingHoursPerDay} driving hours a shift`);
    expect(html).toContain(`Those hours come back ${hos.restHours} hours after the truck last drove`);
    expect(html).toContain(`A team of two drivers gets ${C.safety.hos.teamHours}.`);
    expect(html).toContain(`After ${hos.breakAfterHours} hours of driving in a shift, the driver takes a ${hos.breakMinutes}-minute break`);
    expect(html).toContain(`A driver can drive ${hos.cycleHours} hours in all (a team truck gets ${hos.cycleHours * 2}). It takes ${hos.restartHours} hours in a row without driving to get them back.`);
    expect(html).not.toContain("24-hour duty day");
    // The engine: a truck that drove until minute 600 of a duty day opened at 0 gets its hours back restHours after 600.
    const w = { cfg: C } as World;
    const t = { shiftStartT: 0, offDutySinceT: 600 } as Truck;
    expect(dutyResetAt(w, t)).toBe(600 + hos.restHours * 60);
    // The glossary's duty day, the Guide's and the wiki's alike.
    expect(page("glossary")).toContain(`<td>Duty day</td><td>${dutyDayWords(C)}</td>`);
    expect(glossary(C).find((t) => t.id === "duty-day")!.def).toBe(`${dutyDayWords(C)}.`);
    expect(dutyDayWords(C)).toContain(`${hos.restHours} hours after the truck last drove`);
  });

  it("detention: with fromOpening on, the hours page and the glossary say it never pays", () => {
    expect(C.detention.enabled && C.detention.fromOpening).toBe(true);
    expect(page("hours")).toContain(DETENTION_NONE);
    expect(page("hours")).not.toContain("within two hours");
    expect(page("glossary")).toContain("LANES doesn't pay it today");
  });

  it("the dispatcher: priced on the true break-even for a person, the AI's error printed as the config has it", () => {
    const [green, best] = C.labor.dispatcher.noise;
    expect(best).toBe(0.005);
    const html = page("dispatch");
    // A world of people's companies at the live config (2026-12-23): the stand-ins in a test world are the AI's error.
    expect(C.population.humansOnly?.enabled).toBe(true);
    expect(html).toContain(`The stand-in carriers in a test world misjudge their costs by about ${pctx(green)} when green and ${pctx(best)} at their best`);
    // A world of the game's companies (the live config before 2026-12-23): an AI company's.
    expect(page("dispatch", GAME_RUN)).toContain(`about ${pctx(green)} when green and ${pctx(best)} at its best`);
    expect(pctx(best)).toBe("0.5%");
    expect(html).toContain("they know your costs exactly");
    expect(page("dispatchers")).not.toContain("Pricing error");
    // With the limits off, the column and the line come back, to a tenth of a percent.
    const off = { ...C, dispatcher: { ...C.dispatcher, limits: { ...C.dispatcher.limits, enabled: false } } };
    expect(page("dispatch", off)).toContain(`they misjudge their own costs by about ${pctx(green)} when green and ${pctx(best)} at their best`);
    expect(page("dispatchers", off)).toContain("Pricing error");
  });

  it("bids: the range a hand bid may take, from the board's floor to the ceiling, as the engine's floor reads", () => {
    const f = C.board.handBidFloor!;
    expect(bidRange(C)).toBe(`from ${f === 0.5 ? "half" : pctx(f)} of its book-now up to its ceiling`);
    expect(page("board")).toContain(`Or <b>bid</b> your own rate, ${bidRange(C)}, and wait`);
    expect(page("booknow")).toContain(`Or bid your own rate, ${bidRange(C)}, and wait for the round`);
    for (const id of ["board", "booknow"]) expect(page(id)).not.toMatch(/[Bb]id (more than|above) (the posted price|it)/);
    const w = newWorld(1);
    const c = joinCompany(w, "p84", "Facts Freight", "DAL")!;
    expect(handBidFloorFd(w, c, { bookNow: 3 } as Load)).toBeCloseTo(f * 3, 9);
  });

  it("Book now's climb is in words: no figure a round, no advice to wait", () => {
    const step = `${Math.round(C.board.rolloverCeilingStep * 100)}% a round`;
    for (const id of ["board", "booknow"]) expect(page(id)).not.toContain(step);
    expect(page("booknow")).toContain("goes up as the pickup window closes");
    expect(page("booknow")).toContain("another carrier could book the load first");
    expect(page("booknow")).not.toContain("if you can wait, the poster has to come up");
  });

  it("contracts: a sales rep's book, from the config, and the engine gives a company without one none", () => {
    expect(C.contracts.direct.enabled).toBe(true);
    const each = C.labor.managers.sales.contractsEach;
    expect(contractsHeld(C)).toContain(`each rep can carry ${each} contracts`);
    expect(page("leverage")).toContain(contractsHeld(C));
    expect(page("leverage")).not.toContain(`hold ${C.contracts.maxPerCompany} at a time`);
    const w = newWorld(1);
    const c = joinCompany(w, "p84", "Facts Freight", "DAL")!;
    expect(contractSlots(w, c)).toBe(0);
    const off = { ...C, contracts: { ...C.contracts, direct: { ...C.contracts.direct, enabled: false } } };
    expect(page("leverage", off)).toContain(`You can hold ${C.contracts.maxPerCompany} at a time.`);
  });

  it("rates: the ratio's exponent and clamp the engine reads under delivery windows", () => {
    expect(C.windows.enabled).toBe(true);
    const curve = rateCurve(C);
    expect(curve).toEqual({ exponent: C.windows.ratioExponent, lo: C.rates.ratioClamp[0], hi: C.windows.ratioClampTop ?? C.rates.ratioClamp[1] });
    expect(page("rates")).toContain(`to the power ${curve.exponent} (kept within ${curve.lo}–${curve.hi})`);
    const off = { ...C, windows: { ...C.windows, enabled: false } };
    expect(page("rates", off)).toContain(`to the power ${C.rates.ratioExponent} (kept within ${C.rates.ratioClamp[0]}–${C.rates.ratioClamp[1]})`);
  });

  it("weather and diesel: the page's world has neutral feeds, and the pages say only the rack spread moves diesel", () => {
    const w = newWorld(1);
    for (const day of [0, 40, 120, 300]) {
      expect(w.feeds.weather("DAL", day)).toBe(1);
      expect(w.feeds.dieselRatio(day)).toBe(1);
    }
    expect(page("rates")).not.toContain("<b>Weather</b>");
    expect(page("rates")).toContain("The weather doesn't change rates");
    expect(page("fuel")).not.toContain("real diesel");
    expect(page("fuel")).toContain(`within ±${Math.round(C.stabilizers.rackSpreadBand * 100)}%`);
  });

  it("commodities, leasing, the screen and the demand dial", () => {
    expect(page("commodities")).not.toContain("what the load is worth");
    expect(page("start")).not.toContain("maintains the truck");
    expect(page("start")).toContain("You pay for the fuel and for upkeep by the mile.");
    expect(page("screen")).toContain("Ranks (the leaderboard");
    expect(page("screen")).not.toContain("Company (your record, the leaderboard)");
    expect(TABS.some((t) => t.id === "ranks" && t.label === "Ranks")).toBe(true);
    expect(page("cycle")).toContain(`above ${DEMAND_BOOM_AT} is a boom (more freight, higher rates), and below ${DEMAND_SLUMP_AT} is a slump`);
    expect(page("autostaff")).toContain("operations and maintenance managers");
    expect(page("shutdowns")).not.toContain("any locked airdrop are forfeited");
  });

  it("a tender's stake and a declined tender say where the money and the load go", () => {
    expect(PENDING.tenderRelease("80%", "120", false)).toContain("you lose 120 FD of the performance stake for good");
    expect(PENDING.tenderRelease("80%", "120", false)).not.toContain("goes to the shipper");
    expect(BROKERAGE.ifNotDecline).toBe("If you don't decide, it goes on the open board as the shipper's own load.");
  });

  it("every see-also in the glossary names a term", () => {
    const terms = glossary(C);
    const ids = new Set(terms.map((t) => t.id));
    const also = terms.filter((t) => t.seeAlso);
    expect(also.length).toBeGreaterThanOrEqual(4);
    for (const t of also) expect(ids.has(t.seeAlso!), `${t.id} → ${t.seeAlso}`).toBe(true);
  });

  // --- Part 2 -----------------------------------------------------------------------------------------------------------

  it("a lapsed tender: what it costs and frees, and the term's end is an offer of a new one", () => {
    const d = C.contracts.direct;
    const html = page("leverage");
    expect(html).not.toContain("chase the spike");
    // The fix round: the stake's cost said once on the page, as the engine reads it (contracts.ts slashFdOf), and the truck's fate plainly.
    const cost = `whatever the load's Book now pays over the contract, plus ${pct(d.failFee)} of the load at the contract rate. You don't get that money back`;
    expect(html).toContain(`If you turn down a tender or let one lapse, the stake loses ${cost}`);
    expect(html.split("Book now pays over the contract").length).toBe(2);
    expect(html).toContain("Letting a tender lapse counts as turning it down and costs the same: your acceptance drops, and the stake loses just as much. The load goes to the board at spot, and your truck stays unbooked");
    expect(html).not.toContain("What it frees");
    expect(html).toContain(`If you're at ${pct(C.contracts.renewAbove)} or better when the term ends, the shipper offers you a new contract at the current rate`);
    expect(PENDING.guideContracts).toContain("Letting one lapse counts as refusing it.");
  });

  it("the reserve on spot rates, and contracts against spot", () => {
    const k = C.token.circular;
    expect(k.enabled && C.token.enabled).toBe(true);
    expect(page("rates")).toContain(`kept within ${k.reserveFactor.clamp[0]}–${k.reserveFactor.clamp[1]}`);
    expect(page("leverage")).not.toContain("below spot in a tight season");
  });

  it("brokers with population.humansOnly: the players' brokerages only, and no game-run entrant", () => {
    const on = { ...C, population: { ...C.population, humansOnly: { ...C.population.humansOnly!, enabled: true } } };
    const html = page("brokers", on);
    expect(html).not.toContain("AI broker");
    expect(html).not.toContain("the game's own brokers");
    expect(html).toContain("the brokerages players run");
    // The live config since 2026-12-23 is a world of people's companies; a world of the game's companies has the game's own brokers.
    expect(page("brokers")).toBe(html);
    expect(page("brokers", GAME_RUN)).toContain("the game's own brokers");
  });

  it("the road ahead: the yard on day one is the home yard; the map's line follows how the freight is placed", () => {
    // The map opening city by city, every city open with each one's freight by its own trucks, or neither (before 2026-12-23): new territory.
    const html = roadmapPages(GAME_RUN)[0]!.html;
    expect(html).toContain("your yard at home");
    expect(html).toContain("and more yard space");
    expect(html).toContain("new territory when the hubs get crowded");
    const opened = roadmapPages(MAP_CONFIG)[0]!.html;
    const every = roadmapPages(OPEN_CONFIG)[0]!.html;
    // The live config's page is one of the two.
    expect([opened, every]).toContain(roadmapPages(C)[0]!.html);
    for (const x of ["your yard at home", "and more yard space"]) for (const h of [opened, every]) expect(h).toContain(x);
    expect(opened).toContain(`the world starts with ${C.freight.openMap!.start.length} cities`);
    expect(opened).not.toContain("new territory");
    expect(every).toContain(`all ${hubs.length} cities on the map post freight from the world's first day`);
    expect(every).not.toContain("new territory");
    expect(every).not.toContain("city by city");
  });

  it("the produce calendar is the data's, on Company's Seasons card and the Guide", () => {
    expect(busyMonths(PRODUCE_SEASONS.winter!)).toEqual([10, 3]);
    expect(busyMonths(PRODUCE_SEASONS.west!)).toEqual([3, 9]);
    expect(busyMonths(PRODUCE_SEASONS.summer!)).toEqual([4, 9]);
    expect(produceCalendar()).toBe("South Florida, the Rio Grande Valley and Yuma November to April; the Central Valley and the Salinas Valley April to October; Georgia, the Carolinas, Michigan, the Northeast and Washington May to October");
    expect(page("commodities")).toContain(`Produce follows each region's calendar (${produceCalendar()})`);
  });

  it("typed figures: road speeds, the shop's days, the economy tab's month", () => {
    const [fast, slow] = C.roads.routing.mph;
    expect(page("numbers")).toContain(`${fast} mph interstate, ${slow} mph two-lane`);
    expect(page("numbers")).not.toContain("Average speed");
    expect(page("hours")).toContain(`at ${fast} mph on interstates and ${slow} on two-lane highways`);
    expect(C.wear.rebuildDays).toBe(2);
    expect(HELP_DESK["truck.rebuild"]).toContain("for two days");
    const econ = TABS.find((t) => t.id === "economy")!;
    const w = newWorld(1);
    expect(econ.teaser!.open(w, null as never)).toBe(false);
    w.t = C.time.daysPerMonth * C.time.gameMinutesPerDay;
    expect(econ.teaser!.open(w, null as never)).toBe(true);
  });

  it("the optional roles can be hired by hand, as Staff lists them, and Contracts says where", () => {
    expect(C.labor.managers.roles && C.contracts.direct.enabled).toBe(true);
    const w = newWorld(1);
    const c = joinCompany(w, "p84", "Facts Freight", "DAL")!;
    const rep = poolOf(w, "salesRep")[0]!;
    expect(rep).toBeDefined();
    expect(offerStaff(w, c, rep, 50_000, 0)).toBeNull();
    expect(slotsOf(w, c)).toBe(C.labor.managers.sales.contractsEach);
    expect(STAFF.salesDoes(3, "5%")).toBe("Brings in contract offers from shippers: room for 3, with up to +5% on the rate");
    // The fix round (F3, F5): a security manager's edge is full up to span × the ladder's fullUpTo a manager, with no span off
    // the ladder (labor.ts managerEffect, spanFor); a chief executive also lifts dispatch (labor.ts dispatchProfile, dispatchBonus).
    expect(STAFF.securityDoes("50%", "10%", 20)).toBe("Up to 50% less theft and 10% off insurance, full strength up to 20 trucks each");
    expect(STAFF.securityDoes("50%", "10%", null)).toBe("Up to 50% less theft and 10% off insurance");
    expect(STAFF.ceoDoes("30%")).toBe("Lifts every manager's edge by up to 30%, and your dispatching a little");
    expect(C.labor.managers.ceo.dispatchBonus).toBeGreaterThan(0);
    expect(CONTRACT_UX.needRep(3, "1,200")).toContain("Hire one on Staff, under Managers");
    expect(page("leverage")).toContain("Hire one on the Staff tab, under Managers");
  });
});
