import { logbookCount } from "./logbook.js";
import { partnerOf, passTender } from "./brokerage.js";
import type { Equipment } from "@lanes/config";
import { COMMODITY_COUNT, dlog, marketMix, originWeights, destWeights as placeDestWeights, PLACE_OF_HUB } from "@lanes/data";
import { dayOf } from "./clock.js";
import { EQUIPMENT, planIndex } from "./demand.js";
import { clamp, fmtInt, fscPerMile, fuelPrice } from "./economics.js";
import { laneDestWeights, reloadFactor } from "./freight.js";
import { dispatchProfile, salesContracts, salesRatePremium } from "./labor.js";
import { companyAccount } from "./ledger.js";
import { backhaulFloorOf, backhaulMarkOf, backhaulOn, backhaulRiskFd, basisFloor, heldPass, cashBreakEven, cashFloorOn, desperation, pricedAt, resting, trueBreakEven } from "./standingOrders.js";
import { cheapOutBelow, figures, laneOf, limitsOn, logDispatch, orderEmptyMi, passedThisRound } from "./dispatcherLimits.js";
import { busiestLane, declineFirstCall, scorecard, standingIndex, standingOn, standingStats } from "./standing.js";
import { canMake, windowsOn } from "./windows.js";
import type { BackhaulMark, Company, Contract, Load, StandingOrder, Truck } from "./types.js";
import { crewed, emptyMiles, hubMiles, placeToll, type World } from "./world.js";
import { placeEndsInRegion, regionMeasure } from "./region.js";
import { truckWeight, workingTrucksOn } from "./workingTrucks.js";
import { closedHubRefusal, hubOpen, localFreightOn, noOpenDest, openDestWeights } from "./openMap.js";
import { openMix, openReceivers, openShippers, placeOpen } from "./localFreight.js";
import { feeCeased } from "./fees.js";

/**
 * Shipper leverage, local-first tendering and contracts (Jeff's design, 2026-10-28).
 *
 * The fewer trucks a market has per load, the more its shippers open to outside
 * carriers; the more trucks pile up, the more they work with carriers based nearby:
 * a share of each market's loads is tendered to local carriers only for the first
 * round. Local shippers also offer contract lanes to local carriers: a weekly volume
 * at a fixed rate priced off the market's trailing level, for a term. Each tender can
 * be accepted or left for the spot board; rejecting to chase spot costs trust, volume,
 * and for a while the local-first access that earns the next contract.
 */

const today = (w: World) => dayOf(w.t, w.cfg);
const LN2 = 0.6931471805599453;

/** The share of a market's loads its shippers tender to local carriers first, by trailer. */
export function localShare(w: World, hub: number, eq: Equipment): number {
  const k = w.cfg.leverage;
  const ratio = w.reloadIndex[planIndex(hub, EQUIPMENT.indexOf(eq))] ?? 1;
  return clamp(k.localShareAtBalance - (k.localShareSlope * dlog(Math.max(0.01, ratio))) / LN2, k.localShareClamp[0], k.localShareClamp[1]);
}

/** A load still in its local-first window. */
export const localOnly = (w: World, load: Load): boolean => load.localUntilRound > 0 && w.round <= load.localUntilRound;

/** A carrier counts as local to a market when it's based within the nearby radius and hasn't burned its shippers lately. */
export function isLocal(w: World, c: Company, hub: number): boolean {
  return hubMiles(w, c.homeHub, hub) <= w.cfg.map.nearbyRadiusMi && c.localBanUntilDay <= today(w);
}

/**
 * leverage.localHoldHandBids: a visitor's hand bid on a load held for local carriers is filed for the opening clearing when
 * this is the last round of the hold (the load opens to everyone at the next clearing), and nothing else keeps the company
 * off it (no tender to another, no brokerage hold). Off, never.
 */
export function filesForOpening(w: World, c: Company, load: Load): boolean {
  return w.cfg.leverage.localHoldHandBids === true && load.tenderedTo === 0 && !load.hold && localOnly(w, load) && !isLocal(w, c, load.origin) && w.round >= load.localUntilRound;
}

/** Whether this company may take a load at all: the local-first window and tenders to someone else keep others off. */
export function mayTake(w: World, c: Company, load: Load): boolean {
  return mayTakeWhy(w, c, load) === null;
}

/**
 * The round a test of mayTake is read for (standingOrders.ts dispatcherWouldBid, truckSits.ts takeable): `round`, the
 * round's number, which the local-first window reads (a load is held for local carriers through its localUntilRound);
 * and `lapseT`, the game minute the round runs at, by which a contract tender to another carrier lapses as the round
 * opens (expireTenders), or null to read the tenders as they stand.
 */
export interface RoundView {
  round: number;
  lapseT: number | null;
}

/** Why a company may not take a load (mayTake): tendered to another carrier, released by this one, held for a player's brokerage, or held for local carriers. */
export type MayTakeWhy = "tendered" | "released" | "held" | "local";

/**
 * mayTake's first refusal, or null when the company may take the load. Without `view`, read for the round in hand
 * (w.round) with the tenders as they stand, exactly as mayTake. With it, for the round it names: the local-first window
 * at its number, and a tender to another carrier read as lapsed when expireTenders would reject it as that round opens
 * (tenderLapsesBy).
 */
export function mayTakeWhy(w: World, c: Company, load: Load, view?: RoundView): MayTakeWhy | null {
  if (load.tenderedTo !== 0 && load.tenderedTo !== c.id && !(view && tenderLapsesBy(w, load, view.lapseT))) return "tendered";
  if (load.releasedBy?.includes(c.id)) return "released"; // released by this carrier (the red team's bundle pass, finding 1)
  if (load.hold) return "held"; // held for a player's brokerage, not on the board yet (brokerage.ts)
  if (load.localUntilRound > 0 && (view ? view.round : w.round) <= load.localUntilRound && !isLocal(w, c, load.origin)) return "local";
  return null;
}

/**
 * Whether a tender to a carrier is back on the board for everyone once a round at game minute `t` opens: expireTenders
 * rejects it then (its tenderUntil reached, no first call open), and rejectTender clears it with nothing else changed.
 * Not for a brokerage's tender to its own carrier (rejectTender re-prices that load) or a contract tender whose carrier
 * passes tenders to its brokerage (expireTenders may pass it there): those read as still tendered. False with `t` null.
 */
export function tenderLapsesBy(w: World, load: Load, t: number | null): boolean {
  if (t === null || load.tenderedTo === 0 || load.status !== "open" || t < load.tenderUntil || load.firstCall?.state === "open") return false;
  if (load.ownTenderRate !== undefined) return false;
  return !(load.contractId !== 0 && w.companies[load.tenderedTo - 1]?.passTenders === true);
}

/** What a local shipper offers per mile on a lane: the market's trailing contract level, like the brokers get. */
export function contractRate(w: World, origin: number, dest: number, eq: Equipment, memoryFree = false): number {
  const { cfg, net } = w;
  const lane = net.lanesFrom[origin]!.find((l) => l.dest === dest);
  if (!lane) return 0;
  // `memoryFree` (standing's dedicated lane, the red team's S5): the index without the lost-load memory, where it's kept.
  const idx = (memoryFree && w.contractIndexBase ? w.contractIndexBase : w.contractIndex)[planIndex(origin, EQUIPMENT.indexOf(eq))];
  const level = idx === undefined || Number.isNaN(idx) ? 1 : idx;
  const fsc = fscPerMile(cfg, fuelPrice(w));
  const toll = cfg.roads.tollsInRates ? lane.tollFd / lane.miles : 0;
  // The emission cap's rate lever (emission.ts; 1 with the cap off) reaches the NPC shipper's contract pay as it reaches spot: the haul's pay, not the cost pass-throughs.
  return lane.baseRate * (w.stab.emissionMult ?? 1) * level * cfg.rates.equipmentPremium[eq] * reloadFactor(w, dest, eq) * cfg.contracts.rateVsIndex + fsc + toll;
}

const contractOrder = (c: Company) => c.orders.find((o): o is Extract<StandingOrder, { kind: "contracts" }> => o.kind === "contracts");

export const activeContracts = (w: World, companyId: number): Contract[] => w.contracts.filter((k) => k.carrierId === companyId && k.status === "active");

/** Direct freight (contracts.direct): the contracts a carrier can carry, its sales reps' book; else the flat cap. */
export function contractSlots(w: World, c: Company): number {
  return w.cfg.contracts.direct.enabled ? salesContracts(w, c) : w.cfg.contracts.maxPerCompany;
}

/**
 * The loads a week an offer carries: what the shipper wants, at most what the carrier's trucks have room for; with
 * freight.workingTrucks on (room in working trucks' share, not whole trucks), at most the whole loads of that room.
 */
export const offerVolume = (w: World, wanted: number, room: number): number => Math.min(wanted, workingTrucksOn(w) ? Math.floor(room) : room);

/** Direct freight: the loads a week this carrier's own trucks of this trailer can still take on (no limit when off). */
export function contractRoom(w: World, c: Company, eq: Equipment): number {
  if (!w.cfg.contracts.direct.enabled) return Infinity;
  let trucks = 0;
  for (const t of w.trucksByCompany.get(c.id) ?? []) if (t.trailer === eq && t.status !== "retired" && t.status !== "listed" && t.status !== "parked") trucks += truckWeight(w, t); // freight.workingTrucks: 1 when off
  const held = w.contracts.filter((k) => k.carrierId === c.id && k.equipment === eq && (k.status === "active" || k.status === "offered")).reduce((s, k) => s + k.loadsPerWeek, 0);
  return trucks * w.cfg.contracts.direct.loadsPerTruckWeek - held;
}

export const contractStakeAccount = (id: number): string => `co:contractstake:${id}`;

/** A contract's freight for a week at its rate, on its lane's miles. */
function weeklyValue(w: World, k: Contract): number {
  const lane = w.net.lanesFrom[k.origin]!.find((l) => l.id === k.laneId);
  return k.loadsPerWeek * (lane?.miles ?? 0) * k.ratePerMile;
}

/** A contract ends: its performance stake (what's left of it) goes back to the carrier. */
function endContract(w: World, k: Contract): void {
  k.status = "ended";
  const left = w.ledger.balance(contractStakeAccount(k.id));
  if (left > 0.005) w.ledger.post(w.t, contractStakeAccount(k.id), companyAccount(k.carrierId), left, `contract:${k.id}`);
  k.stakeFd = 0;
}
export const offeredContracts = (w: World, companyId: number): Contract[] => w.contracts.filter((k) => k.carrierId === companyId && k.status === "offered");

function note(w: World, companyId: number, text: string, tone: "good" | "bad" | "info"): void {
  w.listener?.({ kind: "notice", companyId, topic: "contracts", text, tone });
}

/**
 * The two places an offer made anew on a contract's lane runs between (a renewal's, a lane offered again): the contract's
 * own. freight.localFreight: where one of them is not open now, it is drawn again as a new offer's is, from the city's open
 * places: a commodity from the lane's mix between open places, one the place that stays ships or receives where there is
 * one, then a shipper or a receiver of it by weight; the city's own point where nobody there trades one. The cities and the
 * trailer stay. Nothing is drawn where both are open, or with the switch off.
 */
function openEnds(w: World, k: Contract): { originPlace: number; destPlace: number } {
  const keepOrigin = placeOpen(w, k.originPlace);
  const keepDest = placeOpen(w, k.destPlace);
  let { originPlace, destPlace } = k;
  if (keepOrigin && keepDest) return { originPlace, destPlace };
  const rng = w.rng.contracts;
  const { production, consumption } = w.net.economy;
  const season = w.cfg.time.daysPerSeason;
  const month = Math.floor(((today(w) % season) / season) * 12);
  const mix = openMix(w, k.origin, k.dest, k.equipment, month);
  const kept = mix.filter((x) => (keepOrigin ? production[originPlace * COMMODITY_COUNT + x.commodity]! > 0 : !keepDest || consumption[destPlace * COMMODITY_COUNT + x.commodity]! > 0));
  const from = kept.length > 0 ? kept : mix;
  const commodity = from.length > 0 ? from[rng.weighted(from.map((x) => x.weight))]!.commodity : -1;
  const draw = (list: { place: number; weight: number }[], own: number): number => (list.length > 0 ? list[rng.weighted(list.map((x) => x.weight))]!.place : own);
  if (!keepOrigin) originPlace = draw(commodity < 0 ? [] : openShippers(w, k.origin, commodity, month), PLACE_OF_HUB[k.origin]!);
  if (!keepDest) destPlace = draw(commodity < 0 ? [] : openReceivers(w, k.dest, commodity), PLACE_OF_HUB[k.dest]!);
  return { originPlace, destPlace };
}

/** Weekly: offers expire or are taken, terms end or renew, unreliable carriers lose volume, and new offers go out. */
export function weeklyContracts(w: World): void {
  const { cfg } = w;
  const k = cfg.contracts;
  const day = today(w);
  const rng = w.rng.contracts;
  for (const c of w.contracts) {
    if (c.status === "offered") {
      const carrier = w.companies[c.carrierId - 1]!;
      const order = contractOrder(carrier);
      // token.fees: nothing is signed for a carrier stopped for a fee (off: never stopped).
      const taken = order?.acceptOffers && carrier.authority.status === "active" && !(carrier.human && feeCeased(w, carrier)) && activeContracts(w, carrier.id).length < contractSlots(w, carrier) && acceptOffer(w, carrier, c) === null;
      if (!taken && day >= c.offerExpiresDay) c.status = "ended";
      continue;
    }
    if (c.status !== "active") continue;
    const carrier = w.companies[c.carrierId - 1]!;
    if (carrier.authority.status !== "active" || carrier.liquidatingSince !== null) {
      endContract(w, c);
      continue;
    }
    if (day >= c.endDay) {
      endContract(w, c);
      if (c.acceptance >= k.renewAbove) logbookCount(carrier, "contractsKept");
      const rated = c.acceptance >= k.renewAbove ? contractRatingBlock(w, carrier) : null;
      // freight.openMap: no new term from or to a closed hub.
      const shut = closedEnd(w, c);
      if (shut) note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} ${c.equipment} contract ended, and it won't be renewed. ${shut}`, "info");
      // token.fees: a carrier stopped for a fee is offered no new term.
      else if (c.acceptance >= k.renewAbove && carrier.human && feeCeased(w, carrier)) note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} ${c.equipment} contract ended. The shipper won't offer a new term while a fee is due.`, "bad");
      else if (rated) note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} ${c.equipment} contract ended. With ${rated}, you can't renew it.`, "bad");
      else if (c.acceptance >= k.renewAbove) {
        const rate = contractRate(w, c.origin, c.dest, c.equipment);
        const ends = openEnds(w, c);
        offer(w, carrier, c.origin, c.dest, c.equipment, ends.originPlace, ends.destPlace, c.loadsPerWeek, rate, c.dedicated === true);
        note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} ${c.equipment} contract ended with ${Math.round(c.acceptance * 100)}% acceptance. The shipper offers a new term at ${rate.toFixed(2)}/mi.`, "good");
      } else note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} ${c.equipment} contract ended. At ${Math.round(c.acceptance * 100)}% acceptance, the shipper won't renew it.`, "bad");
      continue;
    }
    // Rejections cost volume, and the shippers talk.
    if (c.tendered >= k.afterTenders && c.acceptance < k.cutBelow && !c.cut) {
      c.cut = true;
      c.loadsPerWeek--;
      carrier.localBanUntilDay = day + cfg.leverage.unreliableDays;
      if (c.loadsPerWeek <= 0) {
        endContract(w, c);
        note(w, carrier.id, `The shipper pulled your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} contract because you turned down too many tenders. Local shippers will pass you over for ${cfg.leverage.unreliableDays} days.`, "bad");
      } else note(w, carrier.id, `Your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} contract was cut to ${c.loadsPerWeek} a week because you turned down tenders, and local shippers will pass you over for ${cfg.leverage.unreliableDays} days.`, "bad");
    }
  }
  w.contracts = w.contracts.filter((c) => c.status !== "ended" || day - c.endDay < 60);

  // New offers: at each market, shippers pick local carriers in good standing, more of them where trucks pile up.
  const month = Math.floor(((day % cfg.time.daysPerSeason) / cfg.time.daysPerSeason) * 12);
  // Standing (standing.ts): carriers at the contract tier with a market's shippers are offered its contracts first, local
  // or not, the higher tier first; the rest as before. Off, nobody.
  const callers = standingOn(w) ? standingIndex(w, cfg.standing.perks.contractTier) : null;
  for (let m = 0; m < w.net.hubs.length; m++) {
    if (!hubOpen(w, m)) continue; // freight.openMap: a closed market's shippers offer nothing
    const top = callers?.get(m);
    const tierOf = top ? new Map(top.map((x) => [x.c.id, x.tier])) : null;
    const locals = w.companies.filter((c) => c.role === "carrier" && c.authority.status === "active" && c.liquidatingSince === null && !(c.human && feeCeased(w, c)) && (isLocal(w, c, m) || (tierOf?.has(c.id) === true && c.localBanUntilDay <= day)) && activeContracts(w, c.id).length + offeredContracts(w, c.id).length < contractSlots(w, c) && contractRatingBlock(w, c) === null);
    if (locals.length === 0) continue;
    for (const eq of EQUIPMENT) {
      // Only carriers that run this trailer.
      const fit = locals.filter((c) => w.trucksByCompany.get(c.id)!.some((t) => t.trailer === eq && t.status !== "retired" && t.status !== "listed" && truckWeight(w, t) > 0) && contractRoom(w, c, eq) >= 1); // freight.workingTrucks: a truck of weight 0 doesn't make a carrier fit
      if (fit.length === 0) continue;
      const share = localShare(w, m, eq);
      // Expected offers this week; the fraction is a draw, so a market with one local carrier still sees offers.
      const expected = fit.length * k.offerShareOfLocals * share * 2;
      const n = Math.min(fit.length, Math.floor(expected) + (rng.next() < expected - Math.floor(expected) ? 1 : 0));
      if (n <= 0) continue;
      // Standing: reputation and how they've treated tenders before; a carrier with no contract yet gets a look first; a seeded draw breaks ties.
      const ranked = fit
        .map((c) => ({ c, s: c.reputation * (0.5 + 0.5 * c.tenderAcceptance) * (activeContracts(w, c.id).length === 0 ? k.newcomerBoost : 1) + rng.next() * 0.1 }))
        .sort((a, b) => (tierOf ? (tierOf.get(b.c.id) ?? 0) - (tierOf.get(a.c.id) ?? 0) : 0) || b.s - a.s || a.c.id - b.c.id)
        .slice(0, n);
      const weights = openDestWeights(w, m, laneDestWeights(cfg, w.net, m, eq)); // freight.openMap: none to a closed hub (off: the weights)
      if (noOpenDest(w, weights)) continue;
      const lanes = w.net.lanesFrom[m]!;
      for (const { c } of ranked) {
        if (lanes.length === 0) break;
        const lane = lanes[rng.weighted(weights)]!;
        // freight.localFreight: between the two cities' open places.
        const local = localFreightOn(w);
        const mix = local ? openMix(w, m, lane.dest, eq, month) : marketMix(w.net.economy, m, eq, month);
        let originPlace = PLACE_OF_HUB[m]!;
        let destPlace = PLACE_OF_HUB[lane.dest]!;
        if (mix.length > 0) {
          const commodity = mix[rng.weighted(mix.map((x) => x.weight))]!.commodity;
          const o = local ? openShippers(w, m, commodity, month) : originWeights(w.net.economy, m, commodity, month);
          if (o.length > 0) originPlace = o[rng.weighted(o.map((x) => x.weight))]!.place;
          const d = local ? openReceivers(w, lane.dest, commodity) : placeDestWeights(w.net.economy, lane.dest, commodity);
          if (d.length > 0) destPlace = d[rng.weighted(d.map((x) => x.weight))]!.place;
        }
        // Direct freight: a sales rep wins a better rate, and the volume fits what the fleet can haul.
        const rate = contractRate(w, m, lane.dest, eq) * (k.direct.enabled ? 1 + salesRatePremium(w, c) : 1);
        if (!(rate > 0)) continue;
        offer(w, c, m, lane.dest, eq, originPlace, destPlace, offerVolume(w, rng.int(k.loadsPerWeek[0], k.loadsPerWeek[1]), contractRoom(w, c, eq)), rate);
      }
    }
  }
  if (standingOn(w)) dedicatedOffers(w, day);
}

/**
 * token.fees.repostContracts: a company liquidated for unpaid fees has each active contract ended (its stake back to it)
 * and the same lane, places and volume offered to one other carrier at the origin market, picked as the weekly new offers
 * pick (local or at the contract tier with the market, active, not in liquidation, not stopped for a fee, a free slot, no rating block, a working
 * truck of the trailer with room; the tier first, then reputation x tender acceptance x the newcomer boost and the same
 * seeded tie-break from the contracts' stream), at today's contract rate, for as many whole loads a week as the carrier
 * has room for. A contract with no such carrier just ends. Returns the offers made.
 */
export function repostContracts(w: World, from: Company): Contract[] {
  const { cfg } = w;
  const k = cfg.contracts;
  const day = today(w);
  const rng = w.rng.contracts;
  const out: Contract[] = [];
  const callers = standingOn(w) ? standingIndex(w, cfg.standing.perks.contractTier) : null;
  for (const old of activeContracts(w, from.id)) {
    endContract(w, old);
    const m = old.origin;
    const eq = old.equipment;
    if (!hubOpen(w, m)) continue;
    const top = callers?.get(m);
    const tierOf = top ? new Map(top.map((x) => [x.c.id, x.tier])) : null;
    const fit = w.companies.filter(
      (c) =>
        c.id !== from.id &&
        c.role === "carrier" &&
        c.authority.status === "active" &&
        c.liquidatingSince === null &&
        !(c.human && feeCeased(w, c)) &&
        (isLocal(w, c, m) || (tierOf?.has(c.id) === true && c.localBanUntilDay <= day)) &&
        activeContracts(w, c.id).length + offeredContracts(w, c.id).length < contractSlots(w, c) &&
        contractRatingBlock(w, c) === null &&
        w.trucksByCompany.get(c.id)!.some((t) => t.trailer === eq && t.status !== "retired" && t.status !== "listed" && truckWeight(w, t) > 0) &&
        contractRoom(w, c, eq) >= 1,
    );
    if (fit.length === 0) continue;
    const best = fit
      .map((c) => ({ c, s: c.reputation * (0.5 + 0.5 * c.tenderAcceptance) * (activeContracts(w, c.id).length === 0 ? k.newcomerBoost : 1) + rng.next() * 0.1 }))
      .sort((a, b) => (tierOf ? (tierOf.get(b.c.id) ?? 0) - (tierOf.get(a.c.id) ?? 0) : 0) || b.s - a.s || a.c.id - b.c.id)[0]!.c;
    const rate = contractRate(w, m, old.dest, eq) * (k.direct.enabled ? 1 + salesRatePremium(w, best) : 1);
    if (!(rate > 0)) continue;
    const ends = openEnds(w, old);
    out.push(offer(w, best, m, old.dest, eq, ends.originPlace, ends.destPlace, offerVolume(w, old.loadsPerWeek, contractRoom(w, best, eq)), rate, old.dedicated === true));
  }
  return out;
}

/**
 * Standing's top milestone (standing.ts): a carrier at the dedicated tier with a market's shippers is offered a dedicated
 * lane there, on the lane its last loads from the market ran most: the market's contract rate, standing's term and
 * volume (up to what its trucks can haul), and the direct freight's performance stake and failure fee whether or not
 * direct freight is on. One open at a time a market, offered again after reofferDays. No draws.
 */
function dedicatedOffers(w: World, day: number): void {
  const p = w.cfg.standing.perks;
  for (const [hub, list] of standingIndex(w, p.dedicatedTier)) {
    if (!hubOpen(w, hub)) continue; // freight.openMap: no dedicated lane from a closed hub
    for (const { c } of list) {
      if (c.human && feeCeased(w, c)) continue; // token.fees: none for a carrier stopped for a fee
      const s = scorecard(w, c, hub);
      if (!s || (s.dedicatedDay !== undefined && day - s.dedicatedDay < p.dedicated.reofferDays)) continue;
      if (w.contracts.some((k) => k.carrierId === c.id && k.dedicated === true && k.origin === hub && (k.status === "active" || k.status === "offered"))) continue;
      if (activeContracts(w, c.id).length + offeredContracts(w, c.id).length >= contractSlots(w, c) || contractRatingBlock(w, c) !== null) continue;
      const pick = busiestLane(s);
      const lane = pick ? w.net.lanesFrom[hub]!.find((l) => l.id === pick.laneId) : undefined;
      if (!pick || !lane || !hubOpen(w, lane.dest)) continue; // freight.openMap: nor to one
      const eq = pick.equipment;
      if (!w.trucksByCompany.get(c.id)!.some((t) => t.trailer === eq && t.status !== "retired" && t.status !== "listed" && truckWeight(w, t) > 0)) continue; // freight.workingTrucks: a truck of weight 0 doesn't make a carrier fit
      const room = contractRoom(w, c, eq);
      if (room < 1) continue;
      const rate = contractRate(w, hub, lane.dest, eq, true) * (w.cfg.contracts.direct.enabled ? 1 + salesRatePremium(w, c) : 1);
      if (!(rate > 0)) continue;
      offer(w, c, hub, lane.dest, eq, PLACE_OF_HUB[hub]!, PLACE_OF_HUB[lane.dest]!, offerVolume(w, p.dedicated.loadsPerWeek, room), rate, true);
      s.dedicatedDay = day;
      standingStats(w).dedicatedOffered++;
    }
  }
}

function offer(w: World, c: Company, origin: number, dest: number, eq: Equipment, originPlace: number, destPlace: number, loadsPerWeek: number, rate: number, dedicated = false): Contract {
  const k = w.cfg.contracts;
  const day = today(w);
  const lane = w.net.lanesFrom[origin]!.find((l) => l.dest === dest)!;
  const contract: Contract = {
    id: w.nextContractId++,
    carrierId: c.id,
    origin,
    dest,
    laneId: lane.id,
    equipment: eq,
    originPlace,
    destPlace,
    ratePerMile: rate,
    loadsPerWeek,
    startDay: 0,
    endDay: 0,
    offerExpiresDay: day + k.offerDays,
    tendered: 0,
    accepted: 0,
    acceptance: 1,
    cut: false,
    status: "offered",
    stakeFd: 0,
    ...(dedicated ? { dedicated: true as const } : {}),
  };
  w.contracts.push(contract);
  if (dedicated) note(w, c.id, `${w.net.hubs[origin]!.name} shippers offer you a dedicated lane: ${w.net.hubs[origin]!.id}→${w.net.hubs[dest]!.id} ${eq}, ${loadsPerWeek} a week at ${rate.toFixed(2)}/mi for ${w.cfg.standing.perks.dedicated.termDays} days, with a performance stake.`, "info");
  else note(w, c.id, `A shipper in ${w.net.places[originPlace]!.name} offers a contract: ${w.net.hubs[origin]!.id}→${w.net.hubs[dest]!.id} ${eq}, ${loadsPerWeek} a week at ${rate.toFixed(2)}/mi for ${k.termDays} days.`, "info");
  return contract;
}

/** R18 (contracts.closedToBadRating): why a carrier's safety rating keeps it from contract offers, or null. */
export function contractRatingBlock(w: World, c: Company): string | null {
  if (!w.cfg.contracts.closedToBadRating) return null;
  if (c.safety.rating === "unsatisfactory") return "an unsatisfactory safety rating";
  if (c.safety.rating === "conditional") return "a conditional safety rating";
  return null;
}

/** freight.openMap: the refusal for a contract from or to a closed hub; null when both ends are open (always, with the switch off). */
function closedEnd(w: World, k: Contract): string | null {
  const end = !hubOpen(w, k.origin) ? k.origin : !hubOpen(w, k.dest) ? k.dest : -1;
  return end < 0 ? null : closedHubRefusal(w, w.net.hubs[end]!.id);
}

export function acceptOffer(w: World, c: Company, contract: Contract): string | null {
  if (contract.carrierId !== c.id || contract.status !== "offered") return "that offer isn't yours to take";
  // freight.openMap: no contract from or to a closed hub is taken.
  const shut = closedEnd(w, contract);
  if (shut) return shut;
  const rated = contractRatingBlock(w, c);
  if (rated) return `shippers won't sign a carrier with ${rated}`;
  const slots = contractSlots(w, c);
  if (activeContracts(w, c.id).length >= slots) return w.cfg.contracts.direct.enabled ? `your contract limit is ${slots}: hire a sales rep` : `you can hold ${slots} contracts at a time`;
  // Direct freight: a performance stake against the contract, slashed to make the shipper whole when a tender is turned down.
  const d = w.cfg.contracts.direct;
  if (d.enabled || contract.dedicated) {
    const stake = d.stakeWeeks * weeklyValue(w, contract);
    if (w.ledger.balance(companyAccount(c.id)) < stake) return "not enough FD for the contract's performance stake";
    if (stake > 0.005) w.ledger.post(w.t, companyAccount(c.id), contractStakeAccount(contract.id), stake, `contract:${contract.id}`);
    contract.stakeFd = stake;
  }
  const day = today(w);
  contract.status = "active";
  contract.startDay = day;
  contract.endDay = day + (contract.dedicated ? w.cfg.standing.perks.dedicated.termDays : w.cfg.contracts.termDays);
  return null;
}

export function declineOffer(w: World, c: Company, contract: Contract): string | null {
  if (contract.carrierId !== c.id || contract.status !== "offered") return "that offer isn't yours";
  contract.status = "ended";
  return null;
}

/** Each round, after posting: a tender is a load created for the contract's lane, held for its carrier until the next round. */
export function tenderOdds(w: World, c: Contract): number {
  return c.loadsPerWeek / (7 * w.cfg.time.boardRoundHours.length);
}

/** Marks a freshly posted load as a tender under a contract. */
export function tender(w: World, load: Load, c: Contract): void {
  load.contractId = c.id;
  load.tenderedTo = c.carrierId;
  load.tenderUntil = w.t + w.cfg.contracts.tenderHours * 60;
  load.localUntilRound = 0;
  load.originPlace = c.originPlace;
  load.destPlace = c.destPlace;
  note(w, c.carrierId, `Tender: ${w.net.places[load.originPlace]!.name} → ${w.net.places[load.destPlace]!.name} at your contract rate of ${c.ratePerMile.toFixed(2)}/mi (the spot rate is ${load.bookNow.toFixed(2)}). Accept it within ${w.cfg.contracts.tenderHours} h, or it goes to the board.`, "info");
}

function record(w: World, c: Contract, accepted: boolean): void {
  const a = w.cfg.contracts.acceptanceAdjust;
  c.tendered++;
  if (accepted) c.accepted++;
  c.acceptance = c.acceptance * (1 - a) + (accepted ? 1 : 0) * a;
  const carrier = w.companies[c.carrierId - 1]!;
  carrier.tenderAcceptance = carrier.tenderAcceptance * (1 - a) + (accepted ? 1 : 0) * a;
}

/** Tenders nobody accepted in time go to the open board at spot (or, Rule A, to the carrier's brokerage when it passes them). */
export function expireTenders(w: World): void {
  for (const load of w.loads.values()) {
    if (load.tenderedTo === 0 || load.status !== "open" || w.t < load.tenderUntil || load.firstCall?.state === "open") continue; // a first call settles after its clearing (standing.ts)
    // Player brokerages (brokerage.ts): a carrier that passes what its trucks don't take hands a direct tender to its
    // brokerage at the window's end, when the contract pays at least the board's book-now (a load posted under the
    // going rate falls off, and the fall-off charge costs more than the turned-down tender's slash).
    if (load.contractId !== 0 && load.ownTenderRate === undefined) {
      const carrier = w.companies[load.tenderedTo - 1]!;
      const c = carrier.passTenders ? w.contracts.find((k) => k.id === load.contractId) : undefined;
      // Standing's dedicated lane (the red team's S5) is the carrier's own to haul: never passed to its brokerage.
      if (c && !c.dedicated && c.ratePerMile >= load.bookNow && partnerOf(w, carrier) && passTender(w, carrier, load, true) === null) continue;
    }
    rejectTender(w, load);
  }
}

/** Rule A: a passed load booked counts as the tender covered; one that fell off counts against the shipper's trust only (its brokerage paid the fall-off). */
export function coverPassed(w: World, load: Load, covered: boolean): void {
  const c = w.contracts.find((k) => k.id === load.contractId);
  if (c) record(w, c, covered);
}

export function rejectTender(w: World, load: Load): void {
  if (load.firstCall?.state === "open") {
    declineFirstCall(w, load); // standing.ts: a first call turned down
    return;
  }
  if (load.ownTenderRate !== undefined) {
    // Rule B: the own carrier let its brokerage's tender lapse (or left it); the load is the brokerage's on the board
    // again, at the rate the carrier was offered (QA's S4): posted this round, and the card says so.
    const rate = load.ownTenderRate;
    load.ownTenderRate = undefined;
    load.tenderedTo = 0;
    load.tenderUntil = 0;
    if (w.cfg.brokerage.enabled) {
      load.ceiling = rate;
      // brokerage.tenderWalk: the shipper's pay goes back with the ceiling, to what it tendered the load at. The rate
      // offered is never over the ceiling posted against that pay (brokerage.ts ownBand), so the margin is no smaller.
      if (load.tenderedAt !== undefined) load.shipperRate = load.tenderedAt;
      load.bookNow = Math.min(load.bookNow, rate);
      load.postedRound = w.round;
      load.roundsUnfilled = 0;
      load.ownTenderLapsed = rate;
    }
    return;
  }
  const c = w.contracts.find((k) => k.id === load.contractId);
  if (c) {
    record(w, c, false);
    slashStake(w, c, load, 0);
  }
  load.tenderedTo = 0;
  load.tenderUntil = 0;
}

/** Whether a refused tender touches the contract's stake: direct freight, or a dedicated lane, with a stake on it. */
const staked = (w: World, c: Contract): boolean => (w.cfg.contracts.direct.enabled || c.dedicated === true) && c.stakeFd > 0.005;

/**
 * What a tender refused takes from the contract's stake: what moving it at spot costs the shipper over the contract plus a
 * fee, less `lessFd` (contracts.releaseCountsRefused: the claim already charged), never under 0 nor over the stake. Reads only.
 */
function slashFdOf(w: World, c: Contract, load: Load, lessFd: number): number {
  if (!staked(w, c)) return 0;
  const owed = (Math.max(0, load.bookNow - c.ratePerMile) + w.cfg.contracts.direct.failFee * c.ratePerMile) * load.miles;
  return Math.min(Math.max(0, owed - lessFd), w.ledger.balance(contractStakeAccount(c.id)));
}

/** Direct freight: a tender refused, the stake makes the shipper whole (slashFdOf). The stake spent, the contract ends. Returns what it took. */
function slashStake(w: World, c: Contract, load: Load, lessFd: number): number {
  if (!staked(w, c)) return 0;
  const slash = slashFdOf(w, c, load, lessFd);
  if (slash > 0.005) w.ledger.post(w.t, contractStakeAccount(c.id), "sink:contract_failure", slash, `contract:${c.id}`);
  c.stakeFd = w.ledger.balance(contractStakeAccount(c.id));
  if (c.stakeFd <= 0.01 && c.status === "active") {
    endContract(w, c);
    note(w, c.carrierId, `The shipper pulled your ${w.net.hubs[c.origin]!.id}→${w.net.hubs[c.dest]!.id} contract because the loads you didn't cover used up its performance stake.`, "bad");
  }
  return slash > 0.005 ? slash : 0;
}

/** contracts.releaseCountsRefused binds the company: the switch on and the company a person's. */
const releaseRefusedOn = (w: World, company: Company): boolean => w.cfg.contracts.releaseCountsRefused === true && company.human;

/** contracts.releaseCountsRefused: the load was taken as its contract's tender by a person's company (Load.tenderTaken). */
function markTaken(w: World, company: Company, load: Load): void {
  if (releaseRefusedOn(w, company)) load.tenderTaken = true;
}

/**
 * contracts.releaseCountsRefused: a load its contract's carrier accepted as a tender (Load.tenderTaken), released before
 * pickup or not shown for (windows.ts releaseLoad, noShow), counts as that tender refused, once: one acceptance less, the
 * tenders as they were, the contract's and the carrier's acceptance each down by the weight the acceptance added
 * (acceptanceAdjust), never under 0; and the stake slashed as for a refusal (rejectTender), less `claimFd`, the claim
 * charged for the release or the no-show (`kind`), never under 0. `forced`: a release a breakdown forced, or one answering
 * its ask, is not counted, nor a no-show with the ask unanswered. The mark is cleared either way.
 */
export function tenderReleased(w: World, company: Company, load: Load, claimFd: number, kind: "release" | "noShow", forced = false): void {
  if (load.tenderTaken === undefined) return;
  delete load.tenderTaken;
  if (forced || !releaseRefusedOn(w, company)) return;
  const c = w.contracts.find((k) => k.id === load.contractId);
  if (!c || c.carrierId !== company.id) return;
  const a = w.cfg.contracts.acceptanceAdjust;
  c.accepted = Math.max(0, c.accepted - 1);
  c.acceptance = Math.max(0, c.acceptance - a);
  company.tenderAcceptance = Math.max(0, company.tenderAcceptance - a);
  const slashFd = slashStake(w, c, load, claimFd);
  w.listener?.({ kind: "notice", companyId: company.id, topic: "contracts", text: `Load #${load.id}, a tender you accepted, was ${kind === "noShow" ? "not picked up before its pickup closed" : "released before pickup"}: it counts as a refused tender${slashFd > 0 ? `, and you lose ${fmtInt(slashFd)} FD of the performance stake for good` : ""}.`, tone: "bad" });
}

/**
 * contracts.releaseCountsRefused, for the page: what releasing this load now does beyond its claim of `claimFd` when its
 * carrier accepted it as a contract's tender: `slashFd`, what the stake pays the shipper, `acceptance`, the contract's after
 * it, and `ends`, whether the stake is spent and the contract ends with it. Null where the release counts nothing: not such a
 * tender, a breakdown's ask standing on it, a bot, the switch off. Reads only.
 */
export function tenderReleaseCost(w: World, company: Company, load: Load, claimFd: number): { slashFd: number; acceptance: number; ends: boolean } | null {
  if (load.tenderTaken === undefined || load.releaseAsk !== undefined || !releaseRefusedOn(w, company)) return null;
  const c = w.contracts.find((k) => k.id === load.contractId);
  if (!c || c.carrierId !== company.id) return null;
  const slashFd = slashFdOf(w, c, load, claimFd);
  const left = w.ledger.balance(contractStakeAccount(c.id)) - slashFd;
  return { slashFd, acceptance: Math.max(0, c.acceptance - w.cfg.contracts.acceptanceAdjust), ends: staked(w, c) && c.status === "active" && left <= 0.01 };
}

/** Takes a tender at the contract rate onto an idle truck within reach. */
/** A tendered load its carrier books through the ordinary board (a bid, a book-now) counts as the tender accepted. */
export function settleTender(w: World, company: Company, load: Load): void {
  if (load.tenderedTo !== company.id) return;
  if (load.ownTenderRate !== undefined) {
    load.tenderedTo = 0;
    load.tenderUntil = 0;
    return;
  }
  const c = w.contracts.find((k) => k.id === load.contractId);
  if (c) {
    record(w, c, true);
    markTaken(w, company, load);
  }
  load.tenderedTo = 0;
  load.tenderUntil = 0;
}

/**
 * contracts.acceptAfterBooking (the director's ruling 6b of 2026-12-14): a person's company's tender is accepted when its
 * booking is made. acceptTender runs the tender's checks and closes nothing; bookLoad settles the tender (settleTender:
 * the acceptance recorded, the tender closed) only once the booking's own checks pass. False for a bot and with the
 * switch off.
 */
export const acceptAfterBookingOn = (w: World, company: Company): boolean => w.cfg.contracts.acceptAfterBooking === true && company.human;

/**
 * The tender's checks (open to this company, the truck idle with a driver, the trailer), then, unless
 * contracts.acceptAfterBooking binds the company, the acceptance recorded and the tender closed. Null when they pass.
 */
export function acceptTender(w: World, company: Company, load: Load, truck: Truck): string | null {
  const c = w.contracts.find((k) => k.id === load.contractId);
  const own = load.ownTenderRate !== undefined; // Rule B: the own brokerage's tender, no contract behind it
  const first = load.firstCall?.state === "open"; // standing.ts: a first call, taken at the board's book-now
  if ((!c && !own && !first) || load.tenderedTo !== company.id || load.status !== "open") return "that tender isn't open to you";
  if (truck.companyId !== company.id || truck.status !== "idle" || !crewed(truck)) return "the truck isn't idle with a driver";
  if (truck.trailer !== load.equipment) return "wrong trailer";
  // contracts.acceptAfterBooking: for a person's company these are the tender's checks only; the booking records the
  // acceptance and closes the tender once its own checks pass (board.ts bookLoad, settleTender).
  if (acceptAfterBookingOn(w, company)) return null;
  // Assignment is the board's job (bookLoad with the contract rate); the caller passes it on.
  if (c && !own) {
    record(w, c, true);
    markTaken(w, company, load);
  }
  load.tenderedTo = 0;
  load.tenderUntil = 0;
  return null;
}

/**
 * Hourly, with auto-booking: dispatchers with a contracts order take tenders onto an
 * idle truck within reach, unless the order says to chase spot and spot is far enough
 * above the contract. Returns the bookings to make (the board assigns them).
 * dispatcher.limits (a human company): no truck with a hand bid pending (rule 4), only a run that ends inside the home
 * region or nearer home (rule 3), and only at a rate at or over the floor on the card's break-even for that truck (rules 1
 * and 2); `breakEven` is that figure, for the log. dispatcher.backhaul, where the rule binds such a company: no cheap way
 * out read; a free truck takes a tender under its ordinary floor that saves it waiting down to the rule's least
 * (standingOrders.ts backhaulFloorOf), and `backhaul` is then the mark of the tender (backhaulMarkOf). What the tenders
 * taken so far in the pass by the rule would take from each company's cash (backhaulRiskFd) is taken off the share the
 * rule's cash bound allows, after what the rule's loads in hand take (backhaulHeldFd).
 */
export function autoTenders(w: World): { company: Company; load: Load; truck: Truck; rate: number; dh: number; breakEven?: number; backhaul?: BackhaulMark }[] {
  return heldPass(w, () => tendersOf(w)); // the held sum read once for the pass, which books nothing (standingOrders.ts heldPass)
}

function tendersOf(w: World): { company: Company; load: Load; truck: Truck; rate: number; dh: number; breakEven?: number; backhaul?: BackhaulMark }[] {
  const out: { company: Company; load: Load; truck: Truck; rate: number; dh: number; breakEven?: number; backhaul?: BackhaulMark }[] = [];
  const risk = new Map<number, number>();
  const taken = new Set<number>();
  for (const load of w.loads.values()) {
    if (load.tenderedTo === 0 || load.status !== "open") continue;
    const company = w.companies[load.tenderedTo - 1]!;
    if (company.human && feeCeased(w, company)) continue; // token.fees: a stopped company's contracts dispatch nothing
    const order = contractOrder(company);
    const c = w.contracts.find((k) => k.id === load.contractId);
    const own = load.ownTenderRate; // Rule B: the own brokerage's tender, at its pay
    if (!order || (!c && own === undefined)) continue;
    const rate = own ?? c!.ratePerMile;
    if (order.spotAbovePct !== null && load.bookNow > rate * (1 + order.spotAbovePct)) continue; // chasing spot: let it lapse
    const fleet = w.trucksByCompany.get(company.id)!;
    const team = dispatchProfile(w, company, fleet.filter((t) => t.status !== "parked" && t.status !== "listed").length);
    const lim = limitsOn(w, company);
    const floor = lim ? company.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor") : undefined;
    let best: { truck: Truck; dh: number; be?: number; mark?: BackhaulMark } | null = null;
    // dispatcher.limits: the nearest truck that would have taken the tender but for the region or the floor (logged as a pass).
    let refused: { truck: Truck; dh: number; be: number; least: number; limit: "floor" | "region" } | null = null;
    for (const truck of fleet) {
      if (truck.status !== "idle" || !crewed(truck) || resting(w, truck) || taken.has(truck.id) || truck.trailer !== load.equipment) continue;
      if (lim && w.manualBids.has(truck.id)) continue; // dispatcher.limits, rule 4: the owner's hand bid goes first
      if (team.coverage < 1 && w.rng.dispatch.next() >= team.coverage) continue;
      const dh = emptyMiles(w, company, truck.place, load.originPlace); // board.roadMilesHuman: the road's
      if (dh > orderEmptyMi(w, company, order.maxDeadheadMi)) continue; // read at most reach.capMi for a company the limits bind
      if (load.latestPickupT !== undefined && windowsOn(w) && !canMake(w, truck, load).ok) continue; // delivery windows: one it can make
      let be: number | undefined;
      if (lim) {
        const card = trueBreakEven(w, truck, load, dh, placeToll(w, truck.place, load.originPlace), team.foresightDays, team.reloadWeight);
        // dispatcher.limits.cashFloor: a truck on the cash basis is judged on the load's cash cost (standingOrders.ts basisFloor).
        const cashBe = cashFloorOn(w, company, truck) ? cashBreakEven(w, truck, load, dh, placeToll(w, truck.place, load.originPlace)) : undefined;
        be = cashBe ?? card;
        const desperate = desperation(w, company, truck);
        // dispatcher.backhaul: no cheap way out where the rule binds; a tender under the ordinary floor that saves the truck
        // waiting is taken down to the rule's least (standingOrders.ts backhaulFloorOf).
        const rule = backhaulOn(w, company);
        const ordinary = basisFloor(w, load, card, cashBe, floor, desperate, rule ? 0 : cheapOutBelow(w, floor));
        const bh = rule && rate < ordinary ? backhaulFloorOf(w, company, truck, load, dh, placeToll(w, truck.place, load.originPlace), undefined, undefined, risk.get(company.id) ?? 0) : null;
        const least = bh ? Math.min(ordinary, bh.floorRate) : ordinary;
        const limit = !placeEndsInRegion(w, company, truck.place, load.destPlace) ? "region" : rate < least ? "floor" : null; // rules 3, then 1 and 2
        if (limit !== null) {
          if (!refused || dh < refused.dh) refused = { truck, dh, be, least, limit };
          continue;
        }
        const mark = bh ? backhaulMarkOf(w, truck, load, rate, card, ordinary, bh) : undefined;
        if (!best || dh < best.dh) best = mark ? { truck, dh, be, mark } : { truck, dh, be };
        continue;
      }
      if (!best || dh < best.dh) best = { truck, dh, be };
    }
    if (!best) {
      // dispatcher.limits, rule 6: a tender refused for the region or the floor is logged as a pass, once a round per truck.
      if (refused && !passedThisRound(w, company, refused.truck.id, load.id)) {
        logDispatch(w, company, { kind: "passed", via: "tender", t: w.t, round: w.round, truckId: refused.truck.id, loadId: load.id, limit: refused.limit, ...(refused.limit === "floor" ? { floorRate: refused.least } : { region: regionMeasure(w, company, load.destPlace) }), ...figures(rate, refused.be, load.miles, pricedAt(w, refused.truck, rate, refused.be, load.miles, load)), ...laneOf(load) });
      }
      continue;
    }
    taken.add(best.truck.id);
    if (best.mark) risk.set(company.id, (risk.get(company.id) ?? 0) + backhaulRiskFd(best.mark));
    out.push(lim ? { company, load, truck: best.truck, rate, dh: best.dh, breakEven: best.be, ...(best.mark ? { backhaul: best.mark } : {}) } : { company, load, truck: best.truck, rate, dh: best.dh });
  }
  return out;
}
