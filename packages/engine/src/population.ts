/**
 * The population dial (config population.dial; Jeff, 2026-11-02: "Load to truck ratio should maintain within a band so
 * that the game always welcomes new players. Boom and bust cycles still persist though, so there must be variance so
 * that players who are prudent businessmen win in the long run").
 *
 * The measure is national: NPC loads posted a day per truck in service, averaged over a window of days. Inside the band
 * the dial does nothing, so the seasons and the cycle swing the ratio as before. Outside it the dial changes how many
 * simulated carriers (rule-bot carriers) stand in the market, slowly: under the floor a bot that goes under retires
 * instead of restarting and the weakest bots wind down; over the ceiling new bot companies enter on the free path. It
 * never touches freight, cash, rates or costs: nobody is bailed out, and the dial itself posts nothing to the ledger
 * but the ordinary return of a retiring bot's own lease deposit and, since 2026-11-08, the settlement a liquidation
 * would make (solvency.ts settleRetired): its paper paid, its holdings back to the market, and what it still owes
 * written off as a bankruptcy's is — tagged, so it shows — so nothing a retired bot left behind can post again. Players,
 * and the wave's newcomers standing in for them, are never touched.
 */
import { dayOf } from "./clock.js";
import { returnLease } from "./capacity.js";
import { releaseAll } from "./labor.js";
import type { Company, PopulationState } from "./types.js";
import { detachTruck, type World } from "./world.js";
import { ordersOf } from "./dealer.js";
import { endPlayerLease, leasedOut } from "./playerLeases.js";
import { settleRetired } from "./solvency.js";
import { companyAccount } from "./ledger.js";

export const dialOn = (w: World) => w.cfg.population.dial.enabled;

/** A simulated carrier the dial may act on: a rule-bot carrier, not a person and not a wave newcomer standing in for one. */
export const dialBot = (c: Company) => c.role === "carrier" && !c.human && !c.strategy.startsWith("player:") && !c.strategy.startsWith("wave:") && c.partnerId === undefined; // an owner with a brokerage is a player-like pair, not the dial's

function state(w: World): PopulationState {
  return (w.population ??= { daily: [], mean: 0, state: "within", retired: 0, woundDown: 0, entered: 0, daysUnder: 0, daysOver: 0 });
}

/** Where the window's mean sits against the band (pure, for the tests): under the floor, over the ceiling, or within. */
export function bandState(mean: number, band: readonly [number, number]): PopulationState["state"] {
  return mean < band[0] ? "under" : mean > band[1] ? "over" : "within";
}

/**
 * Daily, after the day's metrics close: the day's loads posted per truck in service joins the window, and once the
 * window is full and the opening is past, the window's mean sets the state the bots and the restarts read.
 */
export function dailyPopulationDial(w: World, day: number): void {
  if (!dialOn(w)) return;
  const k = w.cfg.population.dial;
  const s = state(w);
  const m = w.metrics.days.at(-1);
  if (!m) return;
  s.daily.push(m.posted / Math.max(1, m.trucksInService));
  while (s.daily.length > k.windowDays) s.daily.shift();
  s.mean = s.daily.reduce((a, b) => a + b, 0) / s.daily.length;
  s.state = day < k.startDay || s.daily.length < k.windowDays ? "within" : bandState(s.mean, k.band);
  if (s.state === "under") s.daysUnder++;
  if (s.state === "over") s.daysOver++;
}

/** The dial's reading now: "within" when it is off. */
export const dialState = (w: World): PopulationState["state"] => (dialOn(w) ? (w.population?.state ?? "within") : "within");

/** A fleet the opening founded (agents ruleBots.ts populate: "fleet:"), run by no person and paired with no brokerage. */
export const npcFleet = (c: Company) => c.role === "carrier" && !c.human && c.strategy.startsWith("fleet:") && c.partnerId === undefined;

/**
 * insolvency.windUpNpcFleets (the director's §16): a failed NPC fleet is wound up once its liquidation is done, counted once
 * in w.fleetsWoundUp, never restarted. A player's restart on the free path is untouched.
 */
export const windsUpFleet = (w: World, c: Company) => w.cfg.insolvency.windUpNpcFleets === true && npcFleet(c);

/**
 * Under the floor a bot carrier that went under is not restarted: it leaves the market, its debt unwritten (no write-off
 * faucet). Nor is a failed NPC fleet with insolvency.windUpNpcFleets on.
 */
export const holdsRestart = (w: World, c: Company) => (dialState(w) === "under" && dialBot(c)) || windsUpFleet(w, c);

/**
 * A simulated carrier leaves the market: what it still runs on a lease goes back (the NPC lease's deposit, the company's
 * own FD, comes back as when any lease ends), its staff go, its orders stop, and it is never restarted. Owned trucks are
 * sold before this by the wind-down; a bankrupt's were fire-sold by its liquidation; a tractor it leased out comes back
 * and is retired with it. Then everything else it holds or owes is settled as a liquidation settles it (solvency.ts
 * settleRetired), so nothing posts to its account again (the red team's leak, 2026-11-08).
 */
export function retireCompany(w: World, c: Company, why: "held" | "wound down" | "dormant" | "failed fleet"): void {
  for (const t of [...(w.trucksByCompany.get(c.id) ?? [])]) {
    if (t.lease === "npc") {
      detachTruck(w, t); // the lease's deposit comes back with it (world.ts)
      t.status = "retired";
    } else if (t.lease === "lessor" && t.status === "idle") returnLease(w, c, t);
    else if (leasedOut(t) && (t.status === "idle" || t.status === "parked")) {
      endPlayerLease(w, t, true);
      t.status = "retired";
    } else if (t.lease === "owned" && (t.status === "idle" || t.status === "parked")) {
      t.status = "retired";
      if (t.moveNotice !== undefined) delete t.moveNotice; // out of service: a posted move goes with it
    }
  }
  releaseAll(w, c);
  c.orders = [];
  c.suspendedOrders = [];
  settleRetired(w, c);
  c.retiredDay = dayOf(w.t, w.cfg);
  c.windingDownDay = undefined;
  if (why === "held") state(w).retired++;
  else if (why === "wound down") state(w).woundDown++;
  else if (why === "failed fleet") (w.fleetsWoundUp ??= []).push({ day: dayOf(w.t, w.cfg), companyId: c.id }); // counted once, here
  w.listener?.({ kind: "notice", companyId: c.id, topic: "board", text: `${c.name} has left the market.`, tone: "info" });
}

/**
 * brokerRisk.windUpDormant (the economy's condition, economy-broker-windup-2026-11-15.md), weekly: an AI broker that can
 * no longer trade, under its licence stake with nothing open (no loads, no paper it owes) and its cash short of the
 * stake the licence needs, for dormantWeeks checks running, is wound up as a retired bot (retireCompany: its paper paid,
 * its stake back if no bond is held, its debts written off as a bankruptcy's), counted once in w.brokersWoundUp. A
 * transient dip (the bond paying a carrier, refilled while its books are busy) resets the count. A player's brokerage
 * never is: it has its own lapse (brokerage.ts lapsedBrokerage).
 */
export function windUpDormantBrokers(w: World): void {
  const k = w.cfg.brokerRisk;
  if (!k.windUpDormant) return;
  const staking = w.cfg.token.staking;
  const licence = staking.roles.broker;
  for (const c of w.companies) {
    // An AI broker only (brokerEntry.ts aiBrokerCo): not a person's, and not a carrier's own brokerage, a bot carrier's pair
    // included (the economy's 0.25.6 gate: a closed bot pair was counted as an AI broker wound up).
    if (c.role !== "broker" || c.human || c.partnerId !== undefined || c.retiredDay !== undefined || c.liquidatingSince !== null) continue;
    // staking.ts brokerLicensed, read here (no edge to staking.ts).
    const licensed = !staking.enabled || c.stakedFd + 1e-9 >= licence;
    const dormant = !licensed && c.openBrokerLoads === 0 && !w.receivables.some((r) => r.payer === c.id) && w.ledger.balance(companyAccount(c.id)) < licence - c.stakedFd;
    if (!dormant) {
      if (c.dormantWeeks !== undefined) delete c.dormantWeeks;
      continue;
    }
    c.dormantWeeks = (c.dormantWeeks ?? 0) + 1;
    if (c.dormantWeeks < k.dormantWeeks) continue;
    delete c.dormantWeeks;
    retireCompany(w, c, "dormant");
    (w.brokersWoundUp ??= []).push({ day: dayOf(w.t, w.cfg), companyId: c.id });
  }
}

/** A bot carrier starts to wind down: no more orders, so its trucks come home idle and go (population.ts windDownStep). */
export function startWindDown(w: World, c: Company): void {
  c.windingDownDay = dayOf(w.t, w.cfg);
  c.orders = [];
}

/**
 * Daily for a bot winding down: leases go back as their trucks come idle; once nothing it runs is on the road or for
 * sale, it retires. Selling the owned trucks is the bot's (agents), through the used market like any sale.
 */
export function windDownStep(w: World, c: Company): void {
  const fleet = w.trucksByCompany.get(c.id) ?? [];
  for (const t of [...fleet]) {
    if (t.status !== "idle") continue;
    if (leasedOut(t)) endPlayerLease(w, t); // a player's tractor it leases goes back to its owner
    else if (t.lease === "npc") {
      detachTruck(w, t); // the lease's deposit comes back with it (world.ts)
      t.status = "retired";
    } else if (t.lease === "lessor") returnLease(w, c, t);
  }
  // It leaves once nothing it runs is on the road or for sale and no truck it ordered is still to come.
  const left = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired" && t.status !== "parked");
  if (left.length === 0 && ordersOf(w, c.id).length === 0) retireCompany(w, c, "wound down");
}

/** The dial's entrants and wave newcomers are counted here; the bots add them (agents). */
export function countEntrant(w: World): void {
  state(w).entered++;
}
