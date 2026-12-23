import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { botConduct, botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import { companyAccount, createWorld, dayOf, decodeWorld, encodeWorld, hubOpen, stepHour, tractorOrdersOf, type World } from "@lanes/engine";

/**
 * A test world's stand-ins (population.humansOnly) are one-truck carriers for good and honest ones: before and after the
 * token's launch, with the token off and after a restore, none ever has a second truck, owned, on order or leased in, and
 * none steals. The same world's bots without the switch grow, and their outlaws steal when they are desperate.
 */
const LIVE = withLiveLevers();
/** The page's rules (apps/web game.ts GAME_CONFIG): the live levers with the token on and the season's close off. */
const GAME: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false }, token: { ...LIVE.token, enabled: true } };
/** A world of people's companies, its test world's stand-ins arriving monthly, the token launching on day 7. */
const ON = applyLevers(GAME, {
  "population.humansOnly.enabled": true,
  "population.humansOnly.standIns": 20,
  "population.humansOnly.standInsPerMonth": 5,
  "population.humansOnly.standInsCap": 400,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  "freight.openMap.enabled": true,
  "token.betaYears": 0.02,
});
const LAUNCH = Math.round(0.02 * ON.time.daysPerSeason);
const net = buildNetwork(hubs, ON);

/** A test world as the page opens one (game.ts openingPopulation): 20 owner-operators at the open starters, stand-ins or the game's own bots. */
function open(cfg: EconomyConfig, standIns: boolean, seed = 41): World {
  const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed });
  const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
  populate(w, { freeOwnerOperators: 20, fleets: 0, brokers: 0, homes, standIns });
  return w;
}
/**
 * The trucks a company holds: every truck not retired that it runs or owns (leased out to another included), and every
 * tractor on order, but for the free path's first truck on order, which replaces its lease when it comes.
 */
const held = (w: World, id: number): number =>
  w.trucks.filter((t) => t.status !== "retired" && (t.companyId === id || t.lessorId === id)).length + tractorOrdersOf(w, id).filter((o) => !o.replaceNpcLease).length;
/** Rich bots: every company of the game holds at least a million FD at each day's start. */
function rich(w: World): void {
  for (const c of w.companies) if (!c.human && w.ledger.balance(companyAccount(c.id)) < 1_000_000) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 2_000_000, "test");
}
/** Steps a rich world until game day `days` begins; the most trucks any company of the game held at a day's end. */
function run(w: World, days: number): number {
  let most = 0;
  rich(w);
  while (dayOf(w.t, w.cfg) < days) {
    const d = dayOf(w.t, w.cfg);
    stepHour(w, ruleBotHook);
    if (dayOf(w.t, w.cfg) === d) continue;
    rich(w);
    for (const c of w.companies) if (!c.human) most = Math.max(most, held(w, c.id));
  }
  return most;
}
const marked = (w: World) => botState(w).profiles.map(([, p]) => (p as { standIn?: boolean }).standIn === true);
/** The world and the bots' state beside it, as a copy carries them. */
const whole = (w: World) => encodeWorld(w, botState(w));

describe("a test world's stand-in stays a one-truck carrier for good", () => {
  it("rich, from the opening to 60 days past the token's launch, each holds one truck on every day; the same world's bots grow", () => {
    const w = open(ON, true);
    expect(run(w, LAUNCH + 60)).toBe(1);
    expect(w.token.launchDay).toBe(LAUNCH);
    expect(w.standIns!.arrived).toBe(10); // the opening's 20, and 5 more as each of two months began
    expect(w.companies.length).toBe(30);
    expect(marked(w).every(Boolean)).toBe(true);
    for (const c of w.companies) expect(held(w, c.id), c.name).toBe(1);
    // The control: the same world without the switch, its owner-operators the game's own bots, grows past the launch.
    const bots = open(applyLevers(ON, { "population.humansOnly.enabled": false }), false);
    expect(run(bots, LAUNCH + 60)).toBeGreaterThan(1);
    expect(marked(bots).some(Boolean)).toBe(false);
  }, 120_000);

  it("with the token off: one truck each; the same world's bots grow from the start", () => {
    const off = applyLevers(ON, { "token.enabled": false });
    const w = open(off, true);
    expect(run(w, 40)).toBe(1);
    expect(w.standIns!.arrived).toBe(5);
    expect(run(open(applyLevers(off, { "population.humansOnly.enabled": false }), false), 40)).toBeGreaterThan(1);
  }, 120_000);

  it("restored from a copy past the launch: the mark comes back with the bots' state, and the world steps on as the straight run", () => {
    const straight = open(ON, true);
    expect(run(straight, LAUNCH + 60)).toBe(1);
    const saved = open(ON, true);
    expect(run(saved, LAUNCH + 30)).toBe(1);
    const { w: back, extras } = decodeWorld(whole(saved), { cfg: saved.cfg, net: saved.net, feeds: saved.feeds });
    restoreBotState(back, extras as BotState);
    expect(marked(back).length).toBe(back.companies.length);
    expect(marked(back).every(Boolean)).toBe(true);
    expect(run(back, LAUNCH + 60)).toBe(1);
    expect(whole(back)).toBe(whole(straight));
  }, 120_000);
});

describe("a test world's stand-in never steals", () => {
  // The unlock ladder off, so every company may do from the first day what its persona would; a carrier may steal the
  // load it hauls (the 0.18 rules; the live levers turn it off for every company), and every NPC load's cargo is worth it.
  const OPEN = applyLevers(ON, {
    "unlockLadder.enabled": false,
    "unlockLadder.beta.enabled": false,
    "token.betaYears": 2,
    "fraud.theft.byCarrier": true,
    "fraud.cargoMultiple.npcDirect": 20,
  });
  /** A world whose every company of the game is put in debt at the opening, stepped `days` days: the thefts counted. */
  function indebted(cfg: EconomyConfig, standIns: boolean, days: number): { thefts: number; w: World } {
    const w = open(cfg, standIns, 52);
    for (const c of w.companies) w.ledger.post(w.t, companyAccount(c.id), "sink:test", w.ledger.balance(companyAccount(c.id)) + 20_000, "test");
    while (dayOf(w.t, w.cfg) < days) stepHour(w, ruleBotHook);
    return { thefts: w.metrics.days.reduce((s, m) => s + m.thefts, 0), w };
  }

  it("in debt, the game's own outlaws steal loads they haul; the stand-ins, in the same debt, steal none", () => {
    const bots = indebted(applyLevers(OPEN, { "population.humansOnly.enabled": false }), false, 30);
    expect(bots.w.companies.some((c) => botConduct(c) === "outlaw")).toBe(true);
    expect(bots.thefts).toBeGreaterThan(0);
    const standIns = indebted(OPEN, true, 30);
    for (const c of standIns.w.companies) expect(botConduct(c), c.name).toBe("clean");
    expect(standIns.thefts).toBe(0);
  }, 120_000);
});
