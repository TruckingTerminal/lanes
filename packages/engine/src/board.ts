import { acceptAfterBookingOn, acceptTender, autoTenders, expireTenders, mayTake, settleTender, type RoundView } from "./contracts.js";
import { clearsAt, holdsAtEnd, onAssign, onFallOff, ownLoadBlock, ownLoadBlockOn } from "./brokerage.js";
import { fallOffShareOf, tenderedRate } from "./tenderCover.js";
import { fmtInt, fuelPrice } from "./economics.js";
import { econCleared } from "./econMonth.js";
import { seasonality, EQUIPMENT } from "./demand.js";
import { dayOf, isRoundBoundary, MINUTES_PER_HOUR } from "./clock.js";
import { generateRoundFreight, bestExitHub, noteClear } from "./freight.js";
import { rebrokerLoad, vettingBlock } from "./fraud.js";
import { homeEdge, updateHomeCrowding } from "./home.js";
import { creditDispatch, dispatchProfile, startHomeTime } from "./labor.js";
import { companyAccount } from "./ledger.js";
import { payCompany } from "./solvency.js";
import { answerClocks, bidsFromStandingOrders, heldPass, boardKey, readyKey, canMakeHot, dispatcherMayTake, dockWaitCost, indexOpenLoads, scoreBid, desperation, estimateBreakEven, resting, needsHome, handOverWaiting, homePlan, homeTakes, hardCap, basisFloor, cashBreakEven, cashFloorOn, lookaheadValue, ordersWaitForHand, planWaitCost, planReadyWait, pricedAt, scanMarkets, trueBreakEven, vetAllowed, backhaulFloorOf, backhaulHolds, backhaulMarkOf, backhaulOn, backhaulRank, backhaulRiskFd, bidReachOf, freeOfLoads, noteBackhaulTaken, type BoardIndex } from "./standingOrders.js";
import { tapRule } from "./ruleTap.js";
import { bookNowFirstOn, cashLimitsOn, clockStopsAtTakeOn, lookAfterRoundOn, lookLine, waitLine, waitSinceAt, fairTurnOn, cheapOutBelow, dropNotice, figures, homeRunNoticeRounds, laneOf, limitsOn, logDispatch, logRecord, noLoadClockOn, noLoadFor, noticeFigures, orderEmptyMi, reachMi, reachMult, readyAheadDaysOf, recordOn, repositionPaysOn, settleLoggedBids, withdrawNotice, type Judged, type LostBidWhy, type NoRunWhy, type NoticeCause } from "./dispatcherLimits.js";
import { cardBreakEvenAt, payingMoves, sitsAtNextRound, sitsAtRoundInHand, teamOf, type PayingMoves, type SitsAt } from "./truckSits.js";
import { firstCallLost, firstCallRound, firstCallTaken, roundT } from "./standing.js";
import type { DispatchProfile } from "./labor.js";
import { emptyRunCost, startEmptyRun, startJob } from "./trips.js";
import { bookingCapBlock, bookingCapWouldBlock, brokerBooks, contractOn, type BrokerBook } from "./receivables.js";
import { AHEAD_STATUSES, aiBroker, brokerKey, canMake, daysOffHold, dispatchPlan, facilityKey, fallOffLineOn, noteLost, noShow, pickupClosed, planLoads, planMakes, posterKind, readyToday, tally, urgencyStep, urgent, windowsOn } from "./windows.js";
import type { BackhaulMark, Bid, Company, Load, StandingOrder, Truck } from "./types.js";
import { companyById, crewed, hubHours, hubMiles, roadMilesOn, truckById, type World, placeMiles, placeOfHub, placeLegMiles, placeToll } from "./world.js";
import { placeEndsInRegion } from "./region.js";
import { feeCeased } from "./fees.js";
import { truckWeight } from "./workingTrucks.js";
import { hubOpen, openMapOn } from "./openMap.js";

export interface RoundResult {
  round: number;
  bids: number;
  cleared: number;
  rolled: number;
  /** Loads whose shipper gave up this round: nobody hauled them (0.17.0: no NPC carrier ever does). */
  expired: number;
  posted: number;
  facilityPosted: number;
  clearedRateSum: number;
}

/**
 * One board round at a round boundary (§Load board — a round, step by step):
 * collect sealed bids from standing orders, clear each load to its best-scoring
 * bid, roll what's left (or let its shipper give up), reposition idle trucks,
 * then post the next round's freight.
 */
export function runBoardRound(w: World): RoundResult {
  w.round++;
  updateHomeCrowding(w);
  expireTenders(w);
  holdsAtEnd(w); // tenders held for player brokerages whose window has ended (brokerage.ts)
  // Delivery windows (windows.ts): a load still open when its pickup closed is lost before the round clears. No slide, no
  // re-post. A booked one whose truck never reached the shipper is a no-show (batch 2): claimed, and lost the same way.
  let expired = 0;
  if (windowsOn(w)) {
    for (const load of [...w.loads.values()]) {
      if (!pickupClosed(w, load)) continue;
      if (load.status === "open") giveUp(w, load);
      else if (load.status === "assigned") noShow(w, load);
      else continue;
      expired++;
    }
  }
  // dispatcher.limits.bookNowFirst (the director's ruling 1 of 2026-12-11): a human company's look for Book now runs
  // before the round's bids (and autoBook leaves its look out at this hour, or with dispatcher.limits.lookAfterRound runs
  // it again after the round).
  // dispatcher.backhaul: the look's bookings by the rule are loads in hand when the round's bids are read, so the rule's
  // cash bound counts them there (standingOrders.ts backhaulHeldFd).
  const lookBooked = lookBeforeRound(w);
  const idx = indexOpenLoads(w);
  const openByEq = { van: 0, reefer: 0, flatbed: 0 };
  for (const load of w.loads.values()) if (load.status === "open" && readyToday(w, load)) openByEq[load.equipment]++;
  const clearedByEq = { van: 0, reefer: 0, flatbed: 0 };
  const bids: Bid[] = [];
  // dispatcher.limits, rule 4: every truck with a hand bid in for this round, kept before the hand bids are read and cleared.
  const limits = w.cfg.dispatcher.limits.enabled;
  const handTrucks = limits ? new Set(w.manualBids.keys()) : undefined;
  const manual = manualRoundBids(w);
  const byHand = new Set(manual.map((b) => b.truckId));
  for (const c of w.companies) {
    if (c.role !== "carrier") continue;
    if (c.human && feeCeased(w, c)) continue; // token.fees: a stopped company's trucks take no load
    // A truck bid by hand this round doesn't also bid through standing orders.
    const own = bidsFromStandingOrders(w, c, idx, handTrucks).filter((b) => !byHand.has(b.truckId));
    if (own.length === 0) continue;
    c.bidStats.truckRounds += new Set(own.map((b) => b.truckId)).size;
    for (const b of own) bids.push(b);
  }
  for (const b of manual) {
    companyById(w, b.companyId).bidStats.truckRounds++;
    bids.push(b);
  }

  // Ties break by a seeded random draw, assigned in a stable order.
  for (const b of bids) b.tiebreak = w.rng.board.next();
  bids.sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak);

  const { truckTaken, rebrokered, cleared: won, clearedRateSum: wonRateSum } = clearRound(w, bids, byHand, clearedByEq);
  // dispatcher.limits.lookAfterRound: the trucks that booked at the round's look or won at its clearing, which autoBook's
  // look after the round leaves alone (heldAtRound).
  if (w.cfg.dispatcher.limits.lookAfterRound?.enabled === true && w.cfg.dispatcher.limits.enabled) heldAtRound.set(w, { t: w.t, trucks: new Set([...lookBooked, ...truckTaken]) });
  let cleared = won;
  let clearedRateSum = wonRateSum;

  // dispatcher.limits, rule 6: a human company's logged bids take their result.
  if (limits) for (const c of w.companies) if (c.human) settleLoggedBids(w, c, (load, truckId, rate) => lostBidWhy(w, load, { truckId, rate }));

  // Tell hand bidders who lost, and what the load went for.
  if (w.listener) {
    for (const b of manual) {
      if (truckTaken.has(b.truckId)) continue;
      const load = w.loads.get(b.loadId);
      if (!load) continue;
      w.listener({ kind: "lostBid", companyId: b.companyId, truckId: b.truckId, loadId: load.id, origin: load.origin, dest: load.dest, rate: b.rate, winningRate: load.status === "open" ? null : load.clearedRate });
    }
  }

  // A rebroker standing order re-posts some of what the dispatcher won, once clearing is done.
  for (const [company, load, rb] of rebrokered) {
    if (load.status === "assigned" && w.rng.fraud.next() < rb.share) rebrokerLoad(w, company, load, load.clearedRate * (1 - rb.keepPct), rb.pays);
  }

  for (const eq of ["van", "reefer", "flatbed"] as const) {
    if (openByEq[eq] > 0) w.fillRate[eq] = 0.95 * w.fillRate[eq] + 0.05 * (clearedByEq[eq] / openByEq[eq]);
  }

  let rolled = 0;
  const win = windowsOn(w);
  for (const load of [...w.loads.values()]) {
    if (load.status !== "open" || load.postedRound >= w.round || load.hold) continue;
    load.roundsUnfilled++;
    // Delivery windows: the price holds while the load has slack, and walks in its last rounds; the deadline, not a count of
    // rounds, ends it (above).
    if (win && load.latestPickupT !== undefined) {
      if (urgent(w, load) && urgencyStep(w, load, raiseCeiling)) rolled++;
      continue;
    }
    if (load.roundsUnfilled >= w.cfg.board.giveUpAfterRounds + (load.localUntilRound > 0 ? w.cfg.leverage.localRounds : 0)) {
      giveUp(w, load);
      expired++;
    } else {
      rollover(w, load);
      rolled++;
    }
  }

  // Repositioning sees what's still on the board. Trucks take turns in a rotating
  // order so low ids don't always get first pick of the open freight.
  const surplus = openLoadSurplus(w);
  const n = w.trucks.length;
  const start = n ? (w.round * 7919) % n : 0;
  for (let k = 0; k < n; k++) {
    const truck = w.trucks[(start + k) % n]!;
    if (truck.status !== "idle" || truckTaken.has(truck.id)) continue;
    truck.idleRounds++;
    maybeReposition(w, truck, surplus);
  }

  const freight = generateRoundFreight(w);
  firstCallRound(w, freight.loads); // standing.ts: last round's first calls settle; the market's new direct loads go to its first-call carriers
  // Loads booked at their book-now price since the last round count as cleared, at what they paid.
  cleared += w.booked.n;
  clearedRateSum += w.booked.rateSum;
  w.booked = { n: 0, rateSum: 0 };
  const result: RoundResult = {
    round: w.round,
    bids: bids.length,
    cleared,
    rolled,
    expired,
    posted: freight.loads.length,
    facilityPosted: freight.facilityLoads,
    clearedRateSum,
  };
  w.metrics.onRound(result);
  return result;
}

/**
 * Hand-placed bids still valid this round (truck idle, load open, same trailer), capped at the ceiling. Delivery windows
 * (batch 2): a busy truck's bid stands for the load after its job (one ahead, never two), and any bid on a windowed load
 * only while canMake says the truck can still make it; the deadhead is from where the truck will be free.
 */
function manualRoundBids(w: World): Bid[] {
  const out: Bid[] = [];
  const win = windowsOn(w);
  for (const [truckId, mb] of w.manualBids) {
    const truck = truckById(w, truckId);
    const load = w.loads.get(mb.loadId);
    const ahead = win && truck.status !== "idle" && AHEAD_STATUSES.has(truck.status) && truck.nextLoadId === undefined;
    if (!load || load.status !== "open" || (truck.status !== "idle" && !ahead) || truck.trailer !== load.equipment || truck.companyId === 0 || !crewed(truck)) continue;
    const company = companyById(w, truck.companyId);
    if (company.authority.status !== "active" || vettingBlock(w, company, load) !== null || load.doubleBroker?.companyId === company.id) continue;
    if (company.human && feeCeased(w, company)) continue; // token.fees: stopped
    if (!mayTake(w, company, load)) continue;
    if (load.hot > 0 && !canMakeHot(company, truck)) continue;
    const reach = win && (ahead || load.latestPickupT !== undefined) ? canMake(w, truck, load) : null;
    if (reach && !reach.ok) continue;
    // The clearing's deadhead score reads the quick estimate for every bidder (board.roadMilesHuman leaves it alone).
    const deadheadMi = placeMiles(w, reach ? reach.freePlace : truck.place, load.originPlace);
    // A counter can go past the ceiling (taken only if nobody offers within it), up to the hard cap.
    // Standing's first call (the red team's 0.25.3 pass, finding 1): while the call is open only its holder may bid, and a
    // lone bid clears at its own rate, so the holder's bid clears at no more than Book now ("a fresh posting's price").
    const held = load.firstCall?.state === "open" && load.firstCall.companyId === company.id;
    const rate = clearsAt(w, load, company.id, Math.min(mb.rate, hardCap(w, load), held ? load.bookNow : Infinity)); // its own brokerage's load: as tendered
    if (ownLoadBlock(w, company, load, rate) !== null) continue; // brokerage.ownCarrierFloor
    // dispatcher.backhaul: a stand-in's first bid by hand that the rule priced carries its mark (markHandBidByRule).
    out.push({ loadId: load.id, truckId, companyId: company.id, rate, deadheadMi, score: scoreBid(w, load.ceiling, rate, company.reputation, deadheadMi, homeEdge(w, company, load.origin)), tiebreak: 0, ...(mb.backhaul ? { backhaul: mb.backhaul } : {}) });
  }
  w.manualBids.clear();
  return out;
}

/**
 * Assigns `load` to `truck` at `bid.rate`. `handBid`: a hand bid cleared in the round (clearRound, from manualRoundBids).
 * For a person's company's hand bid, with a Book now on the load: board.handBidLearnFloor, "clears near" and the lane and
 * hub rates learn at least that share of Book now as the clear; windows.claimsOnBookNow, under Book now, the load's claims
 * are priced on Book now (Load.claimRate), on its own brokerage's load on what a booking there clears at (clearsAt). The
 * pay (clearedRate) is the rate won either way.
 */
function assign(w: World, load: Load, truck: Truck, bid: Bid, byHand = false, handBid = false): void {
  const { cfg } = w;
  // dispatcher.limits, rule 5: a truck with a load has no move pending (the owner's booking, or the dispatcher's).
  if (truck.moveNotice !== undefined) withdrawNotice(w, companyById(w, truck.companyId), truck, byHand ? "owner" : "booked");
  if (truck.sitSinceT !== undefined) delete truck.sitSinceT; // the idle clock stops: the truck has a load
  // dispatcher.limits, rule 6: the owner's own booking, priced on the card's break-even from where the truck will be free
  // (windows.ts dispatchPlan's `at`, as the dispatcher prices it; the truck where it stands when it has no plan).
  if (byHand && cfg.dispatcher.limits.enabled) {
    const c = companyById(w, bid.companyId);
    if (limitsOn(w, c)) {
      const be = cardBreakEvenAt(w, dispatchPlan(w, truck)?.at ?? truck, load, teamOf(w, c));
      logDispatch(w, c, { kind: "hand", t: w.t, truckId: truck.id, loadId: load.id, ...figures(bid.rate, be, load.miles, pricedAt(w, truck, bid.rate, be, load.miles, load)), ...laneOf(load) });
    }
  }
  load.status = "assigned";
  load.carrierId = bid.companyId;
  load.truckId = truck.id;
  noteBackhaulTaken(w, truck, load, bid.rate, bid.backhaul); // dispatcher.backhaul: the truck's run of loads taken by the rule
  if (windowsOn(w) || fallOffLineOn(w)) load.booked = true; // the red team's bundle pass, finding 4 (giveUp)
  load.clearedRate = bid.rate;
  const personsHand = handBid && load.bookNow > 0 && companyById(w, bid.companyId).human;
  const learnShare = cfg.board.handBidLearnFloor ?? 0;
  const learned = personsHand && learnShare > 0 ? Math.max(bid.rate, learnShare * load.bookNow) : bid.rate;
  const claimed = clearsAt(w, load, bid.companyId, load.bookNow); // Book now, or less on its own brokerage's load (brokerage.tenderWalk)
  if (personsHand && cfg.windows?.claimsOnBookNow === true && bid.rate < claimed) load.claimRate = claimed;
  else if (load.claimRate !== undefined) delete load.claimRate;
  if (load.firstCall) firstCallTaken(w, load, bid.companyId); // standing.ts: a first call booked or won by its carrier
  noteClear(w, load, learned, bid.companyId); // what loads really clear at (freight.ts clearsNear)
  econCleared(w, load, bid.rate, bid.companyId); // the monthly report's rate index by trailer (econMonth.ts)
  if (cfg.brokerage.enabled) onAssign(w, load, bid.companyId, learned); // player brokerages: the rate flag, a passed load covered
  // Delivery windows (batch 2): won for a truck still on a job, it's booked ahead: nothing moves on it until the truck takes
  // it (trips.ts takeNextLoad), which sets its due time and slot from then. Rule H (labor.homeTimeHolds; the red team's
  // bundle pass, finding 3): a hired driver home on days off keeps them, so a load booked past them is held the same way,
  // and the truck sets out when they end, timed for the pickup (trips.ts departHeld).
  if (byHand && cfg.windows?.releaseCurrent === true) load.byHand = true; // a breakdown on the way to it asks the player first
  const heldHome = daysOffHold(w, truck) !== null;
  if ((truck.status !== "idle" && windowsOn(w)) || heldHome) {
    load.ahead = true;
    if (byHand) load.aheadByHand = true; // batch 4: a breakdown asks the player first about a load they booked themselves
    truck.nextLoadId = load.id;
    return;
  }
  startJob(w, truck, load, bid.deadheadMi);
}

export function rollover(w: World, load: Load): void {
  raiseCeiling(w, load);
  // Nobody took it at the book-now: the poster raises it toward the ceiling. R11 (bookNow.towardCeilingRounds): from where it
  // opened to the ceiling over that many rounds, so only a waited load books at the ceiling.
  const toward = w.cfg.bookNow.towardCeilingRounds;
  if (toward > 0) {
    const open = (load.bookNowOpen ??= load.bookNow);
    load.bookNow = Math.min(load.ceiling, open + (load.ceiling - open) * Math.min(1, (load.roundsUnfilled) / toward));
  } else load.bookNow = Math.min(load.ceiling, load.bookNow * (1 + w.cfg.bookNow.stepPerRound));
  // The shipper still wants it moved, just later: the appointment slides back a round.
  load.appointmentT += w.cfg.time.gameMinutesPerDay / w.cfg.time.boardRoundHours.length;
}

/** A rollover's ceiling step: an NPC shipper raises it (and pays it); a broker eats the raise up to its fall-off reach. */
export function raiseCeiling(w: World, load: Load): void {
  const raised = load.ceiling * (1 + w.cfg.board.rolloverCeilingStep);
  if (load.brokerId === null) {
    load.ceiling = raised;
    load.shipperRate = raised;
  } else {
    // The broker eats the raise. To keep its contract it will pay carriers up to the spot rate,
    // or up to the fall-off charge over what the contract brings in, whichever is more: past
    // that, losing the load is the cheaper way out.
    // brokerRisk.fallOffLine (the economy, economy-ai-brokers-2026-11-13.md §1): never past the fall-off line, where hauling
    // the load costs as much as losing it; the spot branch only inside it.
    const line = load.shipperRate * (1 + fallOffShareOf(w, load)); // brokerRisk.fallOffShare, or with brokerage.fallOffByCity what this city's charge is
    const most = fallOffLineOn(w) ? line : Math.max(line, load.spotShipperRate);
    // A player's brokerage (QA's S4): the round never re-prices its load over what the shipper pays it. The owner sets
    // the pay; the AI brokers go on eating the raise.
    const broker = w.companies[load.brokerId - 1];
    const own = w.cfg.brokerage.enabled && broker !== undefined && broker.partnerId !== undefined;
    load.ceiling = Math.max(load.ceiling, Math.min(raised, own ? Math.max(load.ceiling, load.shipperRate) : most));
  }
}

/**
 * Takes an open load at its book-now price for an idle truck, now (§Load board —
 * book-now). The caller has checked ownership, vetting and the hot-load rule;
 * this checks what can change under it and assigns.
 */
export function bookLoad(w: World, company: Company, truck: Truck, load: Load, deadheadMi: number, manual: boolean, rate = load.bookNow, books?: Map<number, BrokerBook>, backhaul?: BackhaulMark): string | null {
  if (load.status !== "open") return "that load is gone";
  if (pickupClosed(w, load)) return "that load's pickup has closed";
  // Delivery windows (batch 2): a truck on a job books one load ahead (the caller has checked canMake), never a second.
  const ahead = truck.status !== "idle" && windowsOn(w) && AHEAD_STATUSES.has(truck.status);
  if ((truck.status !== "idle" && !ahead) || !crewed(truck)) return "the truck isn't idle with a driver";
  // Rule H's hold (the red team's finding 3): an idle truck holding a load past its driver's days off has its next load too.
  if (truck.nextLoadId !== undefined) return "this truck already has its next load booked";
  if (truck.trailer !== load.equipment) return "wrong trailer";
  if (company.authority.status !== "active") return "your authority isn't active";
  if (company.human && feeCeased(w, company)) return "a fee is due: pay it to book loads again"; // token.fees
  if (load.releasedBy?.includes(company.id)) return "you released that load: it's another carrier's now";
  if (!mayTake(w, company, load)) return load.tenderedTo ? "that load is tendered to another carrier" : "local carriers go first for now";
  rate = clearsAt(w, load, company.id, rate); // brokerage.tenderWalk: its own brokerage's load clears at no more than its ceiling as tendered
  const own = ownLoadBlock(w, company, load, rate); // brokerage.ownCarrierFloor
  if (own) return own;
  // contracts.acceptAfterBooking: for a person's company a tender held for it settles once every check below has passed.
  const settleLast = acceptAfterBookingOn(w, company);
  if (!settleLast) settleTender(w, company, load);
  if (!(rate > 0)) return "that load has no Book now price";
  // The AP cap: a booking that would push the load's broker past its bond is refused.
  const capped = bookingCapBlock(w, load, rate, books);
  if (capped) return capped;
  if (settleLast) settleTender(w, company, load);
  w.manualBids.delete(truck.id);
  assign(w, load, truck, { loadId: load.id, truckId: truck.id, companyId: company.id, rate, deadheadMi, score: 0, tiebreak: 0, ...(backhaul ? { backhaul } : {}) }, manual);
  company.bidStats.truckRounds++;
  company.bidStats.wins++;
  w.booked.n++;
  w.booked.rateSum += rate;
  w.listener?.({ kind: "won", companyId: company.id, truckId: truck.id, loadId: load.id, origin: load.origin, dest: load.dest, miles: load.miles, rate, manual });
  return null;
}

/**
 * dispatcher.limits.lookAfterRound: for the round run at minute `t`, the trucks that booked at its look before the bids
 * (lookBeforeRound) or won at its clearing (runBoardRound). Kept beside the world, not in it, for autoBook in the same
 * minute; nothing reads it at any other minute.
 */
const heldAtRound = new WeakMap<World, { t: number; trucks: ReadonlySet<number> }>();

/**
 * Between rounds, dispatchers with a book-now standing order take loads whose
 * book-now price clears their threshold, lowered by how badly the truck needs to
 * move (desperation). Same reach and rules as sealed bidding. dispatcher.limits.bookNowFirst: at a round's hour, a
 * company the switch binds is left out here; its look ran before the round's bids (lookBeforeRound). With
 * dispatcher.limits.lookAfterRound for the company (lookAfterRoundOn), its look runs here too, after the round, on the
 * board as it stands once the round's new freight is posted, in the companies' order with the others (its draws for a
 * dispatch team that covers under all its trucks fall there, from the same stream); a truck that booked at the round's
 * look or won at its clearing holds its load and is not looked for (heldAtRound). dispatcher.limits.fairTurn: the trucks
 * take their turns in the look's line (dispatcherLimits.ts lookLine; lookInLine), the human companies' trucks dealt out
 * again among their own places.
 */
export function autoBook(w: World): void {
  // Contract tenders first: honoured at the contract rate. contracts.acceptAfterBooking: for a person's company the tender
  // settles in the booking, and a booking refused leaves it open (contracts.ts acceptTender, bookLoad).
  const books = contractOn(w) ? brokerBooks(w) : undefined;
  // dispatcher.backhaul: the tenders the rule takes here are loads in hand when the look reads, and each booking the look
  // makes is one when its next truck is read, so the rule's cash bound counts them (standingOrders.ts backhaulHeldFd).
  for (const t of autoTenders(w)) {
    if (acceptTender(w, t.company, t.load, t.truck) === null && bookLoad(w, t.company, t.truck, t.load, t.dh, false, t.rate, books, t.backhaul) === null) {
      creditDispatch(w, t.company);
      if (t.breakEven !== undefined) logDispatch(w, t.company, { kind: "book", t: w.t, truckId: t.truck.id, loadId: t.load.id, via: "tender", ...(t.backhaul ? { backhaul: t.backhaul } : {}), ...figures(t.rate, t.breakEven, t.load.miles, pricedAt(w, t.truck, t.rate, t.breakEven, t.load.miles, t.load)), ...laneOf(t.load) }); // dispatcher.limits, rule 6
    }
  }
  const idx = indexOpenLoads(w);
  if (idx.size === 0) return;
  const fuel = fuelPrice(w);
  const atRound = isRoundBoundary(w.t, w.cfg);
  const held = atRound ? heldAtRound.get(w) : undefined;
  const skipsLook = (company: Company): boolean => atRound && bookNowFirstOn(w, company) && !lookAfterRoundOn(w, company); // its look ran before the round's bids
  // dispatcher.limits.lookAfterRound: the look again, after the round; the trucks that took a load at it are left alone.
  const heldOf = (company: Company): ReadonlySet<number> | undefined => (atRound && bookNowFirstOn(w, company) && held?.t === w.t ? held.trucks : undefined);
  // dispatcher.limits.fairTurn: the trucks take their turns in the look's line (dispatcherLimits.ts lookLine).
  const line = lookLine(w);
  if (line) {
    lookInLine(w, line, idx, fuel, books, (company) => !skipsLook(company), heldOf);
    return;
  }
  for (const company of w.companies) {
    if (skipsLook(company)) continue;
    lookFor(w, company, idx, fuel, books, heldOf(company));
  }
}

/**
 * dispatcher.limits.fairTurn: a look for Book now taken truck by truck in the look's line (lookLine), each truck as its
 * company's look takes it (lookTruck), the company's look read once (lookCtx) and its dispatch team's draws from the same
 * stream; a company `takes` leaves out is passed over.
 */
function lookInLine(w: World, line: readonly { c: Company; truck: Truck }[], idx: BoardIndex, fuel: number, books: Map<number, BrokerBook> | undefined, takes: (c: Company) => boolean, heldOf: (c: Company) => ReadonlySet<number> | undefined, booked?: Set<number>): void {
  const ctxs = new Map<number, LookCtx | null>();
  for (const { c, truck } of line) {
    if (!takes(c)) continue;
    let ctx = ctxs.get(c.id);
    if (ctx === undefined) ctxs.set(c.id, (ctx = lookCtx(w, c, idx, fuel)));
    if (ctx) lookTruck(w, c, ctx, truck, books, heldOf(c), booked);
  }
}

/**
 * dispatcher.limits.bookNowFirst (ruling 1 rule 2): at a round, before its bids (runBoardRound), the look for Book now of
 * each company the switch binds, as autoBook's look and with the same tests. Does nothing, and reads nothing, with the
 * switch off or for any other company. The trucks it booked a load for. dispatcher.limits.fairTurn: truck by truck in the
 * look's line (dispatcherLimits.ts lookLine; lookInLine).
 */
export function lookBeforeRound(w: World): Set<number> {
  const booked = new Set<number>();
  if (w.cfg.dispatcher.limits.bookNowFirst?.enabled !== true || !w.cfg.dispatcher.limits.enabled) return booked;
  let ready: { idx: BoardIndex; fuel: number; books: Map<number, BrokerBook> | undefined } | null = null;
  // dispatcher.limits.fairTurn: the trucks take their turns in the look's line (dispatcherLimits.ts lookLine).
  const line = lookLine(w);
  if (line) {
    if (!w.companies.some((c) => bookNowFirstOn(w, c))) return booked;
    const idx = indexOpenLoads(w);
    if (idx.size === 0) return booked;
    lookInLine(w, line, idx, fuelPrice(w), contractOn(w) ? brokerBooks(w) : undefined, (c) => bookNowFirstOn(w, c), () => undefined, booked);
    return booked;
  }
  for (const company of w.companies) {
    if (!bookNowFirstOn(w, company)) continue;
    ready ??= { idx: indexOpenLoads(w), fuel: fuelPrice(w), books: contractOn(w) ? brokerBooks(w) : undefined };
    if (ready.idx.size === 0) return booked;
    lookFor(w, company, ready.idx, ready.fuel, ready.books, undefined, booked);
  }
  return booked;
}

/** What a company's look for Book now reads once (autoBook, lookBeforeRound, dispatcherWouldBook). */
interface LookCtx {
  order: Extract<StandingOrder, { kind: "bookNow" }>;
  floor: Extract<StandingOrder, { kind: "floor" }> | undefined;
  team: DispatchProfile;
  allowed: boolean[];
  lim: boolean;
  below: number | undefined;
  fuel: number;
  idx: BoardIndex;
  /** dispatcher.limits.bookNowFirst for the company: the test is the floor × (1 + the order's own margin). */
  first: boolean;
  /** dispatcher.limits.readyAheadDays for the company, and the day the index was built for. */
  readyDays: number;
  day: number;
  /** dispatcherWouldBook: the round the look reads (absent between rounds), and the minute its pickups close by. */
  ahead?: { view?: RoundView; closeT: number };
  /**
   * Loads the look leaves for others: with dispatcher.limits.bookNowFirst for the company, the loads its own trucks have a
   * hand bid on (World.manualBids), left for the round to clear; for fleetWouldBook, also the loads an earlier truck's or
   * an earlier look's answer took.
   */
  skip?: ReadonlySet<number>;
  /**
   * dispatcher.backhaul, for fleetWouldBook's reading (nothing booked): what its answers by the rule for the trucks before
   * this one would take from the company's cash (standingOrders.ts backhaulRiskFd), which the rule's cash bound takes off
   * the share it allows (backhaulFloorOf `usedFd`) after the rule's loads in hand (backhaulHeldFd). 0 for a look that
   * books: what each booking takes is then a load in hand.
   */
  riskFd: number;
}

/** The loads the company's trucks have a hand bid on for the next round (World.manualBids). */
function handBidLoads(w: World, company: Company): Set<number> {
  const out = new Set<number>();
  for (const [truckId, mb] of w.manualBids) if (w.trucks[truckId - 1]?.companyId === company.id) out.add(mb.loadId);
  return out;
}

/** The company's look, or null when it has none: not an active carrier, no bookNow order, or the first bid by hand to come. */
function lookCtx(w: World, company: Company, idx: BoardIndex, fuel: number, ahead?: LookCtx["ahead"]): LookCtx | null {
  if (company.role !== "carrier" || company.authority.status !== "active") return null;
  const order = company.orders.find((o): o is Extract<StandingOrder, { kind: "bookNow" }> => o.kind === "bookNow");
  if (!order || ordersWaitForHand(w, company)) return null; // the first bid by hand: no booking for the owner either
  const floor = company.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const fleet = w.trucksByCompany.get(company.id)!;
  const team = dispatchProfile(w, company, fleet.filter((t) => t.status !== "parked" && t.status !== "listed").length);
  const allowed = vetAllowed(w, company);
  // dispatcher.limits (a human company): the card's break-even, the cheap way out only with the floor's flag, the region.
  const lim = limitsOn(w, company);
  const below = lim ? cheapOutBelow(w, floor) : undefined;
  const day = dayOf(ahead ? ahead.closeT : w.t, w.cfg);
  const first = bookNowFirstOn(w, company);
  const ctx: LookCtx = { order, floor, team, allowed, lim, below, fuel, idx, first, readyDays: readyAheadDaysOf(w, company), day, riskFd: 0 };
  if (ahead) ctx.ahead = ahead;
  // dispatcher.limits.bookNowFirst: a load one of the company's trucks has a hand bid on stays for the round's clearing,
  // where the hand bid wins or loses as it would have.
  if (first) {
    const hand = handBidLoads(w, company);
    if (hand.size > 0) ctx.skip = hand;
  }
  return ctx;
}

/**
 * The load a look books for a truck: its empty miles, its ranking, the break-even and the truck's floor it cleared; and
 * (dispatcher.limits.record, the log's Judged) the reach the look read, the order's own figure, desperation and the plan.
 */
interface LookPick {
  load: Load;
  dh: number;
  profit: number;
  be: number;
  floorRate: number;
  /** dispatcher.limits.readyWaitFloor: the wait added to the test for a load ready on a later day (readyWaitPerMile; 0 when none). */
  wait: number;
  maxDh: number;
  ownMi: number;
  desperate: number;
  plan: NonNullable<ReturnType<typeof dispatchPlan>>;
  /** dispatcher.backhaul: the mark of a load the rule takes under the truck's ordinary floor (standingOrders.ts backhaulMarkOf). Absent otherwise. */
  backhaul?: BackhaulMark;
}

/**
 * One truck's look, in autoBook's own order of tests: the best load whose Book now clears the truck's threshold, or
 * null. `draw` is the look's draw for a dispatch team that covers under all its trucks (true: the truck is passed over);
 * null draws nothing. It writes nothing.
 */
function lookPick(w: World, company: Company, ctx: LookCtx, truck: Truck, draw: (() => boolean) | null): LookPick | null {
  return heldPass(w, () => lookPickOf(w, company, ctx, truck, draw)); // the held sum read once for the truck's look (standingOrders.ts heldPass)
}

function lookPickOf(w: World, company: Company, ctx: LookCtx, truck: Truck, draw: (() => boolean) | null): LookPick | null {
  const { order, floor, team, allowed, lim, below, fuel, idx } = ctx;
  // Delivery windows (batch 3, windows.ts dispatchPlan): a truck on a job books its next load as it will stand when free.
  const plan = dispatchPlan(w, truck);
  if (!plan || !crewed(truck) || resting(w, truck) || w.manualBids.has(truck.id)) return null;
  const at = plan.at;
  if (draw !== null && draw()) return null;
  const desperate = desperation(w, company, at);
  // dispatcher.backhaul: where the rule binds the company the cheap way out is not read (`low`). With
  // dispatcher.limits.bookNowFirst for the company, a truck with no load in hand and none booked ahead keeps the best load
  // under its ordinary floor that saves it waiting and whose Book now clears the rule's least (`cheap`), and books it only
  // when no load the round's bids would reach clears that floor at the most a bid may be (`ordinaryHere`): the bids would
  // take that one. The bids' reach (standingOrders.ts bidReachOf) is read for that alone: a load past the look's own
  // reach is never booked here.
  const rule = backhaulOn(w, company);
  const low = rule ? 0 : below;
  const cheapOk = rule && ctx.first && freeOfLoads(w, truck);
  const runs = cheapOk ? new Map<number, number>() : undefined;
  let cheap: LookPick | null = null;
  let ordinaryHere = false;
  const cash = cashLimitsOn(w, company) && cashFloorOn(w, company, truck); // dispatcher.limits.cashFloor (and population.humansOnly.standInCashFloor)
  const want = order.breakEvenPlusPct * (1 - desperate);
  const home = homePlan(w, company, truck, plan);
  if (home.none) return null; // labor.dueHomePlan: due, and home: nothing leaves home
  if (handOverWaiting(w, company, truck)) return null; // §6: its replacement is ready elsewhere; it goes there next
  const goHome = home.homewardOnly;
  const road = roadMilesOn(w, company); // board.roadMilesHuman (world.ts emptyMiles)
  let best: LookPick | null = null;
  // dispatcher.limits.reach: a human company's truck that has sat looks farther for pickups (exactly 1 otherwise), never
  // past reach.capMi (dispatcherLimits.ts reachMi); the order's own figure read at most capMi (orderEmptyMi).
  const mult = reachMult(w, company, truck);
  const ownMi = orderEmptyMi(w, company, order.maxDeadheadMi);
  const maxDh = mult === 1 ? ownMi : reachMi(w, ownMi, mult);
  // dispatcher.limits.readyAheadDays (ruling 1 rule 5): an idle truck also reads the loads ready by the end of that many
  // days past the index's day; with it, or a truck planned from its usual free time, the wait to a load's ready time
  // counts against it (standingOrders.ts planWaitCost).
  const idleAhead = !plan.ahead && ctx.readyDays > 0 ? { day: ctx.day, days: ctx.readyDays } : undefined;
  const readyWait = idleAhead !== undefined || plan.usualT !== undefined;
  const bids = cheapOk ? bidReachOf(w, company, truck) : null;
  const scanMi = bids ? Math.max(maxDh, bids.reachMi) : maxDh;
  for (const hub of scanMarkets(w, at, scanMi)) {
    const loads = planLoads(w, plan, idx, hub, truck.trailer, boardKey, readyKey, idleAhead);
    if (!loads) continue;
    for (const load of loads) {
      if (load.status !== "open") continue; // booked a moment ago by another truck
      if (ctx.skip?.has(load.id)) continue; // a hand bid's load (bookNowFirst), or taken in fleetWouldBook's answer
      // The scan's bound: the quick estimate; then, for a human company with board.roadMilesHuman, the road's miles,
      // which the load is held to the reach on and priced and ranked by.
      const est = placeMiles(w, at.place, load.originPlace);
      if (est > scanMi) continue;
      const dh = road ? placeLegMiles(w, at.place, load.originPlace) : est;
      if (dh > scanMi) continue;
      const looked = est <= maxDh && dh <= maxDh; // in the look's own reach
      const bidOn = bids !== null && est <= bids.reachMi && dh <= bids.reachMi && bids.covers(load, dh); // in a bid order's
      if (!looked && !bidOn) continue;
      // dispatcherWouldBook: a load whose pickup closes by the look's minute is gone by then.
      if (ctx.ahead && load.latestPickupT !== undefined && windowsOn(w) && ctx.ahead.closeT >= load.latestPickupT) continue;
      if (!dispatcherMayTake(w, company, truck, load, allowed, ctx.ahead?.view)) continue;
      if (goHome && !homeTakes(w, company, home, at.hub, load)) continue;
      if (!planMakes(w, truck, plan, load)) continue; // never what the truck can't make (canMake)
      if (lim && !placeEndsInRegion(w, company, at.place, load.destPlace)) continue; // dispatcher.limits, rule 3 (on towns), after the home rules
      // dispatcher.limits, rule 1: the card's break-even, no noise; off, the dispatcher's noisy read.
      const card = lim ? trueBreakEven(w, at, load, dh, placeToll(w, at.place, load.originPlace), team.foresightDays, team.reloadWeight, fuel) : estimateBreakEven(w, at, load, dh, fuel, team);
      // dispatcher.limits.cashFloor: a truck on the cash basis prices on the load's cash cost (standingOrders.ts basisFloor).
      const cashBe = cash ? cashBreakEven(w, at, load, dh, placeToll(w, at.place, load.originPlace), fuel) : undefined;
      const be = cashBe ?? card;
      const fl = basisFloor(w, load, card, cashBe, floor, desperate, low);
      // dispatcher.limits.bookNowFirst (ruling 1 rules 2 and 3): the truck's floor, eased as the bids' floor is, times
      // (1 + the order's own margin); off, the order's margin over break-even (eased) or the floor, the larger.
      // dispatcher.limits.readyWaitFloor: plus the wait for a load ready on a later day (standingOrders.ts
      // readyWaitPerMile; 0 otherwise).
      const wait = lim ? planReadyWait(w, company, load, dh, team, plan, ctx.day) : 0;
      const min = (ctx.first ? fl * (1 + order.breakEvenPlusPct) : Math.max(be * (1 + want), fl)) + wait;
      if (bidOn && clearsAt(w, load, company.id, Math.min(load.ceiling, hardCap(w, load))) >= fl + wait) ordinaryHere = true;
      if (!looked) continue;
      const pays = clearsAt(w, load, company.id, load.bookNow); // Book now, or less on its own brokerage's load (brokerage.tenderWalk)
      if (pays < min) {
        // dispatcher.backhaul: a load under the ordinary floor that saves the truck waiting, at its Book now.
        if (cheapOk && !ordinaryHere && ownLoadBlock(w, company, load, pays) === null) {
          const tolls = placeToll(w, at.place, load.originPlace);
          const bh = backhaulFloorOf(w, company, at, load, dh, tolls, fuel, runs, ctx.riskFd);
          const least = bh ? Math.min(fl, bh.floorRate) : Infinity;
          if (bh && pays >= least + wait) {
            const rank = backhaulRank(w, at, load, pays, bh.cashBe, bh.savedDays, planWaitCost(w, at, load, dh, team, plan, readyWait));
            if (!cheap || rank > cheap.profit || (rank === cheap.profit && load.id < cheap.load.id)) {
              cheap = { load, dh, profit: rank, be, floorRate: least, wait, maxDh, ownMi, desperate, plan, backhaul: backhaulMarkOf(w, at, load, pays, card, fl, bh) };
            }
          }
        }
        continue;
      }
      if (ownLoadBlock(w, company, load, pays) !== null) continue; // brokerage.ownCarrierFloor
      const profit = (pays - be) * load.miles + lookaheadValue(w, team, load.dest, load.equipment) - planWaitCost(w, at, load, dh, team, plan, readyWait);
      if (!best || profit > best.profit || (profit === best.profit && load.id < best.load.id)) best = { load, dh, profit, be, floorRate: fl, wait, maxDh, ownMi, desperate, plan };
    }
  }
  return best ?? (ordinaryHere ? null : cheap);
}

/**
 * A company's look over its fleet (autoBook, lookBeforeRound): each truck's best load booked at its Book now, and logged.
 * `held` (dispatcher.limits.lookAfterRound): trucks left alone, before any test or draw; `booked`: gathers the trucks it
 * booked a load for.
 */
function lookFor(w: World, company: Company, idx: BoardIndex, fuel: number, books: Map<number, BrokerBook> | undefined, held?: ReadonlySet<number>, booked?: Set<number>): void {
  const ctx = lookCtx(w, company, idx, fuel);
  if (!ctx) return;
  for (const truck of w.trucksByCompany.get(company.id)!) lookTruck(w, company, ctx, truck, books, held, booked);
}

/**
 * One truck's turn in a look for Book now (lookFor, lookInLine): its best load booked (lookPick, with the company's dispatch
 * team's draw), logged, and added to `booked`; a truck in `held` is left alone.
 */
function lookTruck(w: World, company: Company, ctx: LookCtx, truck: Truck, books: Map<number, BrokerBook> | undefined, held?: ReadonlySet<number>, booked?: Set<number>): void {
  if (held?.has(truck.id)) return; // it took a load at the round and holds it
  const team = ctx.team;
  const rng = w.rng.dispatch;
  const draw = () => team.coverage < 1 && rng.next() >= team.coverage;
  const best = lookPick(w, company, ctx, truck, draw);
  // dispatcher.limits.record: the hours with no load as the look read them, before a booking stops the clock.
  const rec = best !== null && ctx.lim && recordOn(w, company);
  const noLoadHours = rec ? (noLoadFor(w, truck)?.hours ?? 0) : 0;
  const mark = best?.backhaul; // dispatcher.backhaul: a load the rule takes carries its mark
  if (best && bookLoad(w, company, truck, best.load, best.dh, false, undefined, books, mark) === null) {
    booked?.add(truck.id);
    creditDispatch(w, company);
    // Rule 6; dispatcher.limits.bookNowFirst, rule 8: the Book now booked at and the truck's floor it cleared.
    // dispatcher.limits.record (ruling 5 rule 2): those whatever bookNowFirst, and what the look was judged against.
    const vs = ctx.first || rec ? { bookNow: best.load.clearedRate, floorRate: best.floorRate } : {};
    const wait = best.wait > 0 ? { readyWaitPerMile: best.wait } : {}; // dispatcher.limits.readyWaitFloor
    const judged = rec ? lookJudged(ctx, best, noLoadHours) : {};
    if (ctx.lim) logDispatch(w, company, { kind: "book", t: w.t, truckId: truck.id, loadId: best.load.id, via: "bookNow", ...vs, ...wait, ...judged, ...(mark ? { backhaul: mark } : {}), ...figures(best.load.clearedRate, best.be, best.load.miles, pricedAt(w, truck, best.load.clearedRate, best.be, best.load.miles, best.load)), ...laneOf(best.load) });
  }
}

/**
 * dispatcher.limits.record (ruling 5 rule 2): what a look's booking was judged against (dispatcherLimits.ts Judged): the
 * reach it read, the bookNow order's own figure, the truck's hours with no load (read before the booking stopped the
 * clock, as the look read them), the floor's margin as desperation left it, the order's own margin (`mode` "bookNow") and
 * the plan ahead.
 */
function lookJudged(ctx: LookCtx, pick: LookPick, noLoadHours: number): Judged {
  const out: Judged = { reachMi: pick.maxDh, ownerMi: pick.ownMi, noLoadHours, floorPct: (ctx.floor?.breakEvenPlusPct ?? 0) * (1 - pick.desperate), price: { mode: "bookNow", pct: ctx.order.breakEvenPlusPct } };
  if (pick.plan.ahead) {
    out.ahead = true;
    out.freeT = pick.plan.startT;
  }
  return out;
}

/**
 * The game minute of a company's next look for Book now after now: the next multiple of bookNow.autoEveryHours (step.ts
 * runs autoBook then), or, for a company dispatcher.limits.bookNowFirst binds, the next round's minute when that comes
 * first (its look runs before the round's bids). With dispatcher.limits.lookAfterRound a look also runs after that round's
 * posting, in the same minute (autoBook); no reader answers it ahead, since the freight it reads is not yet posted.
 */
export function nextLookT(w: World, c: Company): number {
  const step = w.cfg.bookNow.autoEveryHours * MINUTES_PER_HOUR;
  const grid = (Math.floor(w.t / step) + 1) * step;
  return bookNowFirstOn(w, c) ? Math.min(grid, roundT(w, w.round + 1)) : grid;
}

/**
 * dispatcherWouldBook's answer: the minute of the look (`lookT`, nextLookT), the load it would book for the truck, its
 * Book now, the truck's floor the Book now clears (before the order's own margin), the empty miles, the card's
 * break-even and the profit at Book now (pricedAt); `mayBeSkipped`: the company's dispatch team covers under all its
 * trucks, so the look draws for the truck and may pass it over (the answer draws nothing). dispatcher.limits.readyWaitFloor:
 * `readyWaitPerMile`, over 0 for a load ready on a later day, the wait the Book now clears over the floor times one plus
 * the order's margin (standingOrders.ts readyWaitPerMile, FD per loaded mile); `floorRate` is the floor without it.
 * Absent where nothing is added.
 */
export interface WouldBook {
  lookT: number;
  loadId: number;
  bookNow: number;
  floorRate: number;
  dhMi: number;
  breakEven: number;
  profitFd: number;
  mayBeSkipped: boolean;
  readyWaitPerMile?: number;
  /** dispatcher.backhaul: a load under the truck's ordinary floor that the rule lets it book, and what it was measured against (`floorRate` is the rule's least). */
  backhaul?: BackhaulMark;
}

/**
 * For the page (ruling 1): the load the company's next look for Book now would book for the truck, with the world as
 * it stands now: the look's own tests and ranking (lookPick, which the look itself calls), the truck's clocks as now,
 * with nothing booked, logged or drawn. It reads the truck alone: a load another of the company's trucks would take
 * first in the same look, or an earlier look, is still offered to it (fleetWouldBook reads the fleet together). Read for the look's minute (nextLookT): the loads ready by that minute's day, the
 * loads whose pickup closes by it left out, and at a round's minute that round's local-first window and lapsing tenders.
 * Null when the look would book nothing for the truck, and for a company the limits do not bind (an AI company's look
 * prices with noise) or a truck not of the company.
 * dispatcher.limits.record (the director's ruling 5 of 2026-12-11, rule 5): an idle truck is read with its clocks at the
 * look's minute (standingOrders.ts clocksAt: its hours with no load, the reach, the floor's ease, the days away and the
 * rent week); a truck on a job is read as it stands, since its free time runs from now.
 * `at` (page batch P21): the look at that minute in place of the next, one of lookTimesToRound's (else null), read the same
 * way: the truck's clocks at that minute, the board as it stands, the loads ready by that minute's day, and the round's
 * own reading at the next round's minute. Nothing earlier looks are taken to book is taken off the board.
 */
export function dispatcherWouldBook(w: World, c: Company, truck: Truck, at?: number): WouldBook | null {
  if (!limitsOn(w, c) || truck.companyId !== c.id) return null;
  // With `at` (page batch P21): the company's look at that minute, one of lookTimesToRound's, read as the next look's is
  // read; any other minute, null.
  if (at !== undefined && !lookTimesToRound(w, c).includes(at)) return null;
  const lookT = at ?? nextLookT(w, c);
  const atRound = lookAtRound(w, lookT);
  const view = answerClocks(w, c, truck, lookT);
  return view ? wouldBookOn(view.w, c, view.truck, lookT, atRound) : wouldBookOn(w, c, truck, lookT, atRound);
}

/**
 * For the page (page batch P21): the minutes of the company's looks for Book now from the next (nextLookT) through the next
 * round's own, ascending, that dispatcherWouldBook may be asked for. With dispatcher.limits.bookNowFirst for the company:
 * each multiple of bookNow.autoEveryHours after the next look and before the next round's minute (step.ts runs autoBook
 * then), and the next round's minute (lookBeforeRound; autoBook leaves the company out at a round's hour). Without it, the
 * next look only. With dispatcher.limits.lookAfterRound a look also runs after the round's posting, in that minute
 * (autoBook); it is not among these, since no reader answers it ahead: the freight it reads is not yet posted. Reads only.
 */
export function lookTimesToRound(w: World, c: Company): number[] {
  const first = nextLookT(w, c);
  if (!bookNowFirstOn(w, c)) return [first];
  const step = w.cfg.bookNow.autoEveryHours * MINUTES_PER_HOUR;
  const end = roundT(w, w.round + 1);
  const out = [first];
  for (let t = (Math.floor(first / step) + 1) * step; t < end; t += step) out.push(t);
  if (out[out.length - 1]! < end) out.push(end);
  return out;
}

/** Whether a look at `lookT` (nextLookT) is the next round's own, run before its bids (lookBeforeRound). */
const lookAtRound = (w: World, lookT: number): boolean => isRoundBoundary(lookT, w.cfg) && lookT === roundT(w, w.round + 1);

/**
 * For the page and the engine's tests: the reading truckSits.ts's selectors take (SitsAt) for the company's next look for
 * Book now (nextLookT), as dispatcherWouldBook reads the board and the truck. At the next round's minute, that round's
 * (sitsAtNextRound); between rounds, the round in hand's local-first window with tenders as they stand, the loads whose
 * pickup closes by the look's minute given up, the loads ready by its day, and an idle truck's clocks at its minute.
 */
export function sitsAtNextLook(w: World, c: Company): SitsAt {
  const lookT = nextLookT(w, c);
  if (lookAtRound(w, lookT)) return sitsAtNextRound(w);
  return { view: { round: w.round, lapseT: null }, closeT: lookT, day: dayOf(lookT, w.cfg), t: lookT };
}

/**
 * For the page: each truck's first look for Book now that books it a load, from the next look through the next round's
 * own (lookTimesToRound), with the world as it stands now, as the company's looks run in turn: the looks in time order,
 * and at each look the company's trucks in the look's own order (lookFor's; with dispatcher.limits.fairTurn, the line at
 * that look's minute, dispatcherLimits.ts waitLine, as lookLine deals it); a load one truck's answer takes is not
 * offered to a later truck or a later look, and a truck once answered is not read again. Each truck is read as
 * dispatcherWouldBook reads it at that look's minute (an idle truck's clocks at the minute with
 * dispatcher.limits.record, the loads ready by that minute's day, those whose pickup closes by it left out, and at the
 * next round's minute that round's own reading). `mayBeSkipped` as dispatcherWouldBook gives it: a truck the dispatch
 * team may pass over is still taken as booked, its load kept from the trucks and looks after it. Nothing is drawn,
 * booked or logged; the open loads are indexed once for each day read. A map from truck id to its answer, with no entry
 * for a truck no look books; empty for a company the limits do not bind. With dispatcher.limits.lookAfterRound a look
 * also runs after the next round's posting, in its minute (autoBook); it is not read here, since no reader answers it
 * ahead: the freight it reads is not yet posted.
 */
export function fleetWouldBook(w: World, c: Company): Map<number, WouldBook> {
  const out = new Map<number, WouldBook>();
  if (!limitsOn(w, c)) return out;
  const fleet = w.trucksByCompany.get(c.id) ?? [];
  const taken = new Set<number>();
  const idxByDay = new Map<number, BoardIndex>();
  // dispatcher.backhaul: what the answers take by the rule counts against its cash bound for the trucks after, at the same
  // look and the later ones, as a booking is a load in hand until it is delivered.
  const risk = { fd: 0 };
  for (const lookT of lookTimesToRound(w, c)) {
    const atRound = lookAtRound(w, lookT);
    const day = dayOf(lookT, w.cfg);
    let idx = idxByDay.get(day);
    if (!idx) idxByDay.set(day, (idx = indexOpenLoads(w, day)));
    // dispatcher.limits.fairTurn: the company's trucks in the look's line as it stands at that look's minute (waitLine).
    for (const truck of fairTurnOn(w) ? waitLine(w, fleet, lookT) : fleet) {
      if (out.has(truck.id)) continue;
      const view = answerClocks(w, c, truck, lookT);
      const ans = view ? wouldBookOn(view.w, c, view.truck, lookT, atRound, idx, taken, risk.fd) : wouldBookOn(w, c, truck, lookT, atRound, idx, taken, risk.fd);
      if (!ans) continue;
      out.set(truck.id, ans);
      taken.add(ans.loadId);
      risk.fd += backhaulRiskFd(ans.backhaul);
    }
  }
  return out;
}

/**
 * For the page: with dispatcher.limits.fairTurn, the truck's place in the look's line (dispatcherLimits.ts waitLine, now)
 * among the human companies' trucks waiting for a load (waitSinceAt) with the same trailer, standing within
 * map.nearbyRadiusMi of it: `place` 1 is first, of `of` such trucks, the truck itself counted. Null with the switch off, and
 * for a truck not waiting or not a human company's.
 */
export function fairTurnPlace(w: World, truck: Truck): { place: number; of: number } | null {
  if (!fairTurnOn(w) || !w.companies[truck.companyId - 1]?.human || waitSinceAt(w, truck, w.t) === null) return null;
  const near: Truck[] = [];
  for (const c of w.companies) {
    if (!c.human) continue;
    for (const x of w.trucksByCompany.get(c.id) ?? []) {
      if (x.trailer !== truck.trailer || waitSinceAt(w, x, w.t) === null) continue;
      if (x === truck || placeMiles(w, truck.place, x.place) <= w.cfg.map.nearbyRadiusMi) near.push(x);
    }
  }
  return { place: waitLine(w, near, w.t).indexOf(truck) + 1, of: near.length };
}

/**
 * dispatcherWouldBook's answer on the world given (the world itself, or clocksAt's view of it), for the look at `lookT`;
 * `atRound`, that minute is the next round's (read on the world itself: a view's clock stands at `lookT`). fleetWouldBook
 * passes the index of open loads for the look's day (built once a day read) and the loads its earlier answers took.
 */
function wouldBookOn(w: World, c: Company, truck: Truck, lookT: number, atRound: boolean, idx?: BoardIndex, taken?: ReadonlySet<number>, riskFd = 0): WouldBook | null {
  const ahead: NonNullable<LookCtx["ahead"]> = atRound ? { view: { round: w.round + 1, lapseT: lookT }, closeT: lookT } : { closeT: lookT };
  const ctx = lookCtx(w, c, idx ?? indexOpenLoads(w, dayOf(lookT, w.cfg)), fuelPrice(w), ahead);
  if (!ctx) return null;
  ctx.riskFd = riskFd;
  if (taken && taken.size > 0) ctx.skip = ctx.skip ? new Set([...ctx.skip, ...taken]) : taken;
  const best = lookPick(w, c, ctx, truck, null);
  if (!best) return null;
  const l = best.load;
  const pays = clearsAt(w, l, c.id, l.bookNow);
  const out: WouldBook = { lookT, loadId: l.id, bookNow: pays, floorRate: best.floorRate, dhMi: best.dh, breakEven: best.be, profitFd: pricedAt(w, truck, pays, best.be, l.miles, l).profitFd, mayBeSkipped: ctx.team.coverage < 1 };
  if (best.wait > 0) out.readyWaitPerMile = best.wait; // dispatcher.limits.readyWaitFloor
  if (best.backhaul) out.backhaul = best.backhaul; // dispatcher.backhaul
  return out;
}

/**
 * Nobody hauled it before the shipper gave up, so the freight is lost: no NPC carrier covers it
 * (Jeff, 2026-10-29: freight moves only on AI and player trucks). A broker holding the contract
 * pays the shipper a fall-off charge; a carrier that re-posted the load pays that broker the
 * same on the rate it took it at; a facility's goods go unsold. The load leaves the board.
 */
export function giveUp(w: World, load: Load, noShow = false): void {
  const fallOffShare = fallOffShareOf(w, load, noShow); // brokerRisk.fallOffShare, by the city's freight with brokerage.fallOffByCity on (tenderCover.ts)
  const ref = `load:${load.id}`;
  const rounds = load.roundsUnfilled;
  // Delivery windows: lost when its pickup closed, counted by who posted it, at what its shipper would have paid. A no-show
  // (windows.ts noShow) is lost the same way: its carrier never reached the shipper.
  const closed = noShow || pickupClosed(w, load);
  if (closed) w.metrics.onLost(posterKind(w, load), load.shipperRate * load.miles);
  // Batch 4: unserved NPC demand prices the hub's next postings (freight.ts). The red team's bundle pass, finding 4: only
  // freight nobody took; a load ever booked (a no-show, a release lost after) joins neither the memory nor the brokers' tally.
  if (closed && !load.booked) noteLost(w, load);
  // Batch 6: lost at the close, against what was taken: the AI brokers' at the hub (batch 7: all of them together), a
  // facility's at its hub (windows.ts tally).
  // brokerRisk.fallOffLine: with windows off, a brokered load given up is the AI brokers' loss at its hub (windows.ts tally).
  if ((closed || (!windowsOn(w) && fallOffLineOn(w))) && !load.booked && load.brokerId !== null && aiBroker(w, load.brokerId)) tally(w, brokerKey(load.origin), "lost");
  if (closed && load.facilityId !== null) tally(w, facilityKey(load.origin), "lost");
  const unhauled = noShow ? "after its carrier didn't show up for the pickup" : closed ? "before its pickup closed" : `in ${rounds} rounds`;
  if (load.firstCall) firstCallLost(w, load); // standing.ts: lost after its first call was turned down
  load.status = "expired";
  if (w.cfg.brokerage.enabled) onFallOff(w, load);
  if (load.brokerId !== null) {
    const broker = companyById(w, load.brokerId);
    const charge = fallOffShare * tenderedRate(load) * load.miles;
    w.ledger.post(w.t, companyAccount(broker.id), "sink:broker_falloff", charge, ref);
    broker.operating.costFd += charge;
    broker.openBrokerLoads--;
    w.listener?.({ kind: "notice", companyId: broker.id, topic: "board", text: `${noShow ? `Load #${load.id} was lost` : `No carrier took load #${load.id}`} ${unhauled}, and the shipper gave up. The fall-off charge is ${fmtInt(charge)} FD.`, tone: "bad" });
  }
  if (load.doubleBroker) {
    const db = companyById(w, load.doubleBroker.companyId);
    const charge = fallOffShare * load.doubleBroker.upstreamRate * load.miles;
    // insolvency.paysFromHoldings: to the poster, what the re-poster holds pays and the rest is held back; the poster's books
    // count what it is paid, the rest when it is released (solvency.ts releaseOwed).
    if (load.brokerId !== null) companyById(w, load.brokerId).operating.revenueFd += payCompany(w, db, load.brokerId, charge, ref, { revenue: true });
    else w.ledger.post(w.t, companyAccount(db.id), "sink:broker_falloff", charge, ref);
    db.operating.costFd += charge;
    w.listener?.({ kind: "notice", companyId: db.id, topic: "board", text: `No carrier took load #${load.id} from your repost, and the shipper gave up. The fall-off charge is ${fmtInt(charge)} FD.`, tone: "bad" });
  }
  if (load.shipperId !== null) {
    w.listener?.({ kind: "notice", companyId: load.shipperId, topic: "board", text: `Nobody hauled load #${load.id} ${unhauled}, so the goods went unsold.`, tone: "bad" });
  }
  w.loads.delete(load.id);
}

/** Open loads minus idle trucks (each by its weight, workingTrucks.ts), per hub and equipment (boardKey), after clearing. */
export function openLoadSurplus(w: World): Map<string, number> {
  const surplus = new Map<string, number>();
  const bump = (key: string, d: number) => surplus.set(key, (surplus.get(key) ?? 0) + d);
  for (const load of w.loads.values()) if (load.status === "open" && readyToday(w, load)) bump(boardKey(load.origin, load.equipment), 1);
  for (const truck of w.trucks) if (truck.status === "idle") bump(boardKey(truck.hub, truck.trailer), -truckWeight(w, truck)); // freight.workingTrucks: 1 when off
  return surplus;
}

function maybeReposition(w: World, truck: Truck, surplus: Map<string, number>): void {
  const company = companyById(w, truck.companyId);
  // dispatcher.limits: a notice is taken away when the truck is not the reposition order's to move now (logged with
  // repositionPays). Bots carry no notice, so for them this only returns.
  const held = (): void => withdrawNotice(w, company, truck, "held");
  if (!crewed(truck) || company.authority.status !== "active") return held();
  if (resting(w, truck)) return held();
  if (truck.nextLoadId !== undefined) return held(); // rule H's hold: it waits for the load it holds (trips.ts departHeld)
  if (ordersWaitForHand(w, company)) return held(); // the first bid by hand: the truck waits at home
  // Home time first: a driver due days off starts them if the truck is home. Otherwise the
  // truck keeps taking loads that head home (bids and book-now only consider those) and
  // runs empty only once it's near, or after a couple of days without a homeward load.
  if (needsHome(w, company, truck)) {
    // labor.homeRun.noticeRounds: the home rule's own posted run home (via "home") stays while the rule still runs it.
    const posted = truck.moveNotice?.via === "home";
    if (!posted) held(); // dispatcher.limits: the home rule goes first, and its empty run home is not the reposition order's
    const miles = hubMiles(w, truck.hub, company.homeHub);
    // labor.homeNeedsDispatcher (the director's ruling 3): with the dispatcher off (no bidding order), the home rule moves no
    // truck. Inside the radius the days off start, as they would; outside, nothing: the player's Send home runs it (a
    // driver it was given to wants home already), rule C keeps a hired driver's loads toward home, an owner's fatigue
    // builds. Every bot bids, so this is a player's company.
    const crew = [truck.driverId, truck.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
    if (w.cfg.labor.homeNeedsDispatcher && !company.orders.some((o) => o.kind === "bid") && !crew.some((d) => d.wantsHome)) {
      if (posted) held();
      if (miles <= w.cfg.map.nearbyRadiusMi) startHomeTime(w, company, truck);
      return;
    }
    for (const d of crew) d.wantsHome = true;
    const hw = w.cfg.fatigue.homeward;
    if (miles <= w.cfg.map.nearbyRadiusMi) {
      if (posted) held();
      startHomeTime(w, company, truck);
      return;
    }
    if (miles <= hw.deadheadWithinMi || truck.idleRounds >= hw.deadheadAfterRounds) {
      // labor.homeRun.noticeRounds (the director's ruling 3 of 2026-12-11, rule 3; a company the limits bind): at the round
      // the run would go, it is posted that many rounds ahead instead, and goes at its round. 0: at once, as before.
      const ahead = homeRunNoticeRounds(w, company);
      if (ahead > 0) {
        const n = truck.moveNotice;
        if (n === undefined) return postHomeRun(w, company, truck, ahead);
        if (w.round < n.round) return; // posted, not yet due
        dropNotice(truck);
        const run = emptyRunCost(w, truck, truck.hub, company.homeHub); // read before the truck sets out
        runHome(w, company, truck);
        logDispatch(w, company, { kind: "reposition", t: w.t, truckId: truck.id, hub: company.homeHub, via: "home", emptyMi: run.mi, costFd: run.costFd, cashFd: run.cashFd });
        return;
      }
      // dispatcher.limits.record (ruling 5 rule 3): the run home that goes at once is logged as it sets out, as a posted one is.
      const run = recordOn(w, company) ? emptyRunCost(w, truck, truck.hub, company.homeHub) : null;
      runHome(w, company, truck);
      if (run) logDispatch(w, company, { kind: "reposition", t: w.t, truckId: truck.id, hub: company.homeHub, via: "home", emptyMi: run.mi, costFd: run.costFd, cashFd: run.cashFd });
    } else if (posted) held();
    return;
  }
  // labor.homeRun.noticeRounds: a run home posted for a driver no longer due is taken away (logged).
  if (truck.moveNotice?.via === "home") held();
  // assets.handOverAtTruck (the director's sprint §6): a leased truck whose replacement is ready elsewhere runs there
  // empty, for a company whose dispatcher bids (every bot); with the dispatcher off the game never moves it.
  // token.fees: a stopped company's trucks run empty to nothing new (the home rule above still takes drivers home).
  if (company.human && feeCeased(w, company)) return held();
  const ho = handOverWaiting(w, company, truck);
  if (ho && company.orders.some((o) => o.kind === "bid")) {
    held(); // the hand-over's run is the owner's order, not the reposition order's: no notice, no region
    startEmptyRun(w, truck, ho.hub);
    return;
  }
  const lim = limitsOn(w, company);
  // dispatcher.limits.repositionPays: only the reposition order moves the truck, under a notice that names one hub.
  if (lim && repositionPaysOn(w, company)) return repositionPaid(w, company, truck, surplus);
  const target = repositionTarget(w, company, truck, surplus, lim);
  // dispatcher.backhaul: no empty run while a load the rule would take goes to that hub or to a market with a shorter wait.
  const move = target && backhaulHolds(w, company, truck, target.hub) ? null : target;
  if (!lim) {
    if (move) moveEmpty(w, company, truck, move.hub);
    return;
  }
  // dispatcher.limits, rule 5: the move is posted on the truck first and comes at that round at the earliest, and only if
  // it would still be made then; one no longer made takes its notice away. Once posted, the notice's round stands: a move
  // to another hub brings the notice's hub up to date (logged) and goes at the same round.
  if (!move) return dropNotice(truck);
  const ahead = w.cfg.dispatcher.limits.repositionNoticeRounds;
  const n = truck.moveNotice;
  if (ahead > 0) {
    if (!n) {
      truck.moveNotice = { round: w.round + ahead, hub: move.hub, postedRound: w.round };
      logDispatch(w, company, { kind: "notice", t: w.t, truckId: truck.id, hub: move.hub, round: w.round + ahead, via: move.via });
      return;
    }
    if (n.hub !== move.hub) {
      n.hub = move.hub;
      logDispatch(w, company, { kind: "notice", t: w.t, truckId: truck.id, hub: move.hub, round: n.round, via: move.via, updated: true });
    }
    if (w.round < n.round) return; // posted, not yet due
  }
  dropNotice(truck);
  moveEmpty(w, company, truck, move.hub);
  logDispatch(w, company, { kind: "reposition", t: w.t, truckId: truck.id, hub: move.hub, via: move.via });
}

/** The home rule's run home empty for days off (maybeReposition): the truck sets out for its home hub's town. */
function runHome(w: World, company: Company, truck: Truck): void {
  truck.status = "repositioning";
  truck.targetHub = company.homeHub;
  truck.targetPlace = placeOfHub(company.homeHub);
  truck.remainingMi = placeLegMiles(w, truck.place, truck.targetPlace);
  truck.idleRounds = 0;
}

/**
 * labor.homeRun.noticeRounds (ruling 3 rule 3): posts the home rule's run home `ahead` rounds on (Truck.moveNotice via
 * "home": the home hub, the minute it is due, and the run's empty miles, cost and cash as trips.ts emptyRunCost reads
 * them now), and logs it. Its figures are not changed after.
 */
function postHomeRun(w: World, company: Company, truck: Truck, ahead: number): void {
  const round = w.round + ahead;
  const hub = company.homeHub;
  const run = emptyRunCost(w, truck, truck.hub, hub);
  const n: NonNullable<Truck["moveNotice"]> = { round, hub, postedRound: w.round, emptyMi: run.mi, dueT: roundT(w, round), costFd: run.costFd, cashFd: run.cashFd, via: "home" };
  truck.moveNotice = n;
  logDispatch(w, company, { kind: "notice", step: "post", t: w.t, truckId: truck.id, hub, round, via: "home", ...noticeFigures(n), fromPlace: truck.place });
}

/**
 * dispatcher.limits.repositionPays (a human company with the limits on): the reposition order's empty run, the only empty
 * move the dispatcher makes for such a company (the stuck run moves none of its trucks; the home rule's and a
 * hand-over's runs are not the order's). A load within the truck's reach that pays it where it stands holds the truck
 * there and takes any notice away. A target passes the run test (truckSits.ts payingMoves.fails: inside the home region,
 * a load there that pays the truck with the run counted, the run within its share of cash). A notice names one hub, and
 * its hub, miles, cost, count and time never change: re-checked each round, it runs there at its round while the hub
 * passes; once the hub fails it is withdrawn, and if the order finds another hub that passes a new notice is posted
 * repositionNoticeRounds ahead and nothing moves that round. The round's surplus map is marked only when the truck moves.
 */
function repositionPaid(w: World, company: Company, truck: Truck, surplus: Map<string, number>): void {
  const n = truck.moveNotice;
  const eligible = company.orders.some((o) => o.kind === "reposition" && truck.idleRounds >= o.afterIdleRounds);
  if (!n && !eligible) return; // nothing posted, and no order's idle rounds up: nothing to work out
  // The board as the rule has always read it at the round's minute (the round in hand), not the page's next round.
  const pays = payingMoves(w, company, truck, sitsAtRoundInHand(w));
  // dispatcher.limits.record (the director's ruling 5 of 2026-12-11, rule 3): the order is due, nothing is posted, and a
  // load in reach pays the truck where it stands: no run this round, and why.
  const rec = recordOn(w, company);
  if (n === undefined && rec && pays.here()) return logNoRun(w, company, truck, { why: "paysHere", order: firstDue(company, truck) });
  if (pays.here()) return withdrawNotice(w, company, truck, "paysHere");
  const ahead = w.cfg.dispatcher.limits.repositionNoticeRounds;
  if (n) {
    const cause = pays.fails(n.hub);
    if (cause === null) {
      if (w.round >= n.round) movePaid(w, company, truck, n.hub, surplus);
      return;
    }
    delete truck.moveNotice;
    const next = orderTarget(w, company, truck, pays);
    if (next === null || ahead <= 0) {
      logDispatch(w, company, { kind: "notice", step: "withdraw", cause, t: w.t, truckId: truck.id, hub: n.hub, round: n.round, via: n.via ?? "order", ...noticeFigures(n), fromPlace: truck.place });
      if (next !== null) movePaid(w, company, truck, next, surplus);
      else if (rec && eligible) logNoRun(w, company, truck, orderMiss(w, company, truck, pays)); // record: no run this round, and why
      return;
    }
    postNotice(w, company, truck, pays, next, { hub: n.hub, cause });
    return;
  }
  const target = orderTarget(w, company, truck, pays);
  if (target === null) {
    if (rec) logNoRun(w, company, truck, orderMiss(w, company, truck, pays)); // record: no run this round, and why
    return;
  }
  if (ahead <= 0) return movePaid(w, company, truck, target, surplus);
  postNotice(w, company, truck, pays, target, null);
}

/** dispatcher.limits.record: why the empty-run order plans no run (dispatcherLimits.ts NoRunWhy), the order's index, and the hub and miles read. */
type NoRun = { why: NoRunWhy; order: number; hub?: number; withinMi?: number };

/** The index of the first reposition order whose idle rounds are up for the truck (-1 with none). */
const firstDue = (company: Company, truck: Truck): number => company.orders.findIndex((o) => o.kind === "reposition" && truck.idleRounds >= o.afterIdleRounds);

/** The starter hubs a reposition order may name: with freight.openMap on, the open ones (every starter with it off). */
function starterTargets(w: World): readonly number[] {
  return openMapOn(w) ? w.net.starterIdx.filter((i) => hubOpen(w, i)) : w.net.starterIdx;
}

/**
 * dispatcher.limits.record (ruling 5 rule 3): why the first reposition order whose idle rounds are up names no hub that
 * passes the run test, read as orderTarget reads it: at a starter hub already ("atStarter"); its named hub is where the
 * truck stands ("atHub"), names none ("noHub") or is not open yet ("closed", freight.openMap); for the open-loads order,
 * no hub within its miles ("nothing") or the nearest of them (hub miles, the lowest index on a tie) and the test it
 * failed; else its hub and the test it failed (truckSits.ts payingMoves.fails). Reads only.
 */
function orderMiss(w: World, company: Company, truck: Truck, pays: PayingMoves): NoRun {
  const order = firstDue(company, truck);
  const o = company.orders[order];
  if (!o || o.kind !== "reposition") return { why: "nothing", order };
  const failed = (hub: number): NoRun => ({ why: hub === truck.hub ? "atHub" : (pays.fails(hub) ?? "loads"), order, hub });
  if (o.to === "nearestStarterHub") {
    const starters = starterTargets(w);
    if (starters.includes(truck.hub) || starters.length === 0) return { why: "atStarter", order };
    return failed(starters.reduce((best, s) => (hubMiles(w, truck.hub, s) < hubMiles(w, truck.hub, best) ? s : best)));
  }
  if ("openLoadsWithinMi" in o.to) {
    const withinMi = o.to.openLoadsWithinMi;
    let near = -1;
    for (let j = 0; j < w.net.hubs.length; j++) {
      if (j === truck.hub || hubMiles(w, truck.hub, j) > withinMi) continue;
      if (near < 0 || hubMiles(w, truck.hub, j) < hubMiles(w, truck.hub, near)) near = j;
    }
    return near < 0 ? { why: "nothing", order, withinMi } : { ...failed(near), withinMi };
  }
  const hubId = o.to.hubId;
  const target = w.net.hubs.findIndex((h) => h.id === hubId);
  if (target < 0) return { why: "noHub", order };
  return target !== truck.hub && !hubOpen(w, target) ? { why: "closed", order, hub: target } : failed(target);
}

/** dispatcher.limits.record: a round the empty-run order was due and planned no run, kept in the company's record. */
function logNoRun(w: World, company: Company, truck: Truck, x: NoRun): void {
  logRecord(w, company, { kind: "noRun", t: w.t, round: w.round, truckId: truck.id, order: x.order, why: x.why, ...(x.hub !== undefined ? { hub: x.hub } : {}), ...(x.withinMi !== undefined ? { withinMi: x.withinMi } : {}) });
}

/** repositionPays: posts a notice repositionNoticeRounds ahead with its frozen figures, and logs it (a re-post names the hub it replaces and why). */
function postNotice(w: World, company: Company, truck: Truck, pays: PayingMoves, hub: number, was: { hub: number; cause: NoticeCause } | null): void {
  const round = w.round + w.cfg.dispatcher.limits.repositionNoticeRounds;
  const run = pays.run(hub);
  const n: NonNullable<Truck["moveNotice"]> = { round, hub, postedRound: w.round, emptyMi: run.mi, payingLoads: pays.count(hub), dueT: roundT(w, round), costFd: run.costFd, cashFd: run.cashFd, via: "order" };
  truck.moveNotice = n;
  logDispatch(w, company, { kind: "notice", step: was ? "repost" : "post", ...(was ? { was } : {}), t: w.t, truckId: truck.id, hub, round, via: "order", ...noticeFigures(n), fromPlace: truck.place });
}

/** repositionPays: the move made, logged with its empty miles, cost and cash (trips.ts emptyRunCost); the round's surplus map marked for it. */
function movePaid(w: World, company: Company, truck: Truck, hub: number, surplus: Map<string, number>): void {
  dropNotice(truck);
  const emptyMi = placeLegMiles(w, truck.place, placeOfHub(hub));
  const run = emptyRunCost(w, truck, truck.hub, hub); // read before the truck sets out
  surplus.set(boardKey(hub, truck.trailer), (surplus.get(boardKey(hub, truck.trailer)) ?? 0) - 1);
  surplus.set(boardKey(truck.hub, truck.trailer), (surplus.get(boardKey(truck.hub, truck.trailer)) ?? 0) + 1);
  moveEmpty(w, company, truck, hub);
  logDispatch(w, company, { kind: "reposition", t: w.t, truckId: truck.id, hub, via: "order", emptyMi, costFd: run.costFd, cashFd: run.cashFd });
}

/**
 * repositionPays: the hub the reposition order would run the truck to now, or null: the first order whose idle rounds are
 * up and that names a hub passing the run test (truckSits.ts payingMoves.fails): its named hub, the nearest starter hub,
 * or for the open-loads order the best hub within its miles (payingMoves.best).
 */
function orderTarget(w: World, company: Company, truck: Truck, pays: PayingMoves): number | null {
  for (const o of company.orders) {
    if (o.kind !== "reposition" || truck.idleRounds < o.afterIdleRounds) continue;
    let target: number | null;
    if (o.to === "nearestStarterHub") {
      const starters = starterTargets(w);
      if (starters.includes(truck.hub) || starters.length === 0) continue;
      target = starters.reduce((best, s) => (hubMiles(w, truck.hub, s) < hubMiles(w, truck.hub, best) ? s : best));
    } else if ("openLoadsWithinMi" in o.to) target = pays.best(o.to.openLoadsWithinMi);
    else {
      const hubId = o.to.hubId;
      target = w.net.hubs.findIndex((h) => h.id === hubId);
    }
    if (target === null || target < 0 || target === truck.hub || !hubOpen(w, target) || pays.fails(target) !== null) continue; // freight.openMap: never to a closed hub
    return target;
  }
  return null;
}

/** The dispatcher's empty run to a hub: the reposition order's, or the stuck run's. */
function moveEmpty(w: World, company: Company, truck: Truck, target: number): void {
  // The idle clock runs on over the empty move (its idle clock starts again on arrival; dispatcherLimits.ts noLoadFor).
  // The test on a load booked ahead is carryNoLoadClock's own (maybeReposition holds such a truck before any move).
  if (truck.sitSinceT === undefined && noLoadClockOn(w, company) && !(truck.nextLoadId !== undefined && clockStopsAtTakeOn(w))) {
    truck.sitSinceT = truck.idleSinceT;
    if (!company.human) tapRule(w, { rule: "standInClock", t: w.t, companyId: company.id, truckId: truck.id });
  }
  truck.status = "repositioning";
  truck.targetHub = target;
  truck.targetPlace = placeOfHub(target);
  truck.remainingMi = placeLegMiles(w, truck.place, truck.targetPlace);
  truck.idleRounds = 0;
}

/**
 * Where the dispatcher would run an idle truck empty this round, or null: the first reposition order whose idle rounds are
 * up and that names a hub other than where it stands, else the stuck run. With dispatcher.limits on for the company
 * (`lim`, rule 3), only a hub that ends inside the home region or nearer home is a target. (With repositionPays on for
 * the company, repositionPaid decides instead.)
 */
function repositionTarget(w: World, company: Company, truck: Truck, surplus: Map<string, number>, lim: boolean): { hub: number; via: "order" | "stuck" } | null {
  const inRegion = (j: number) => !lim || placeEndsInRegion(w, company, truck.place, placeOfHub(j));
  const foresight = company.orders.some((o) => o.kind === "reposition" && typeof o.to === "object" && "openLoadsWithinMi" in o.to)
    ? dispatchProfile(w, company, w.trucksByCompany.get(company.id)!.length).foresightDays
    : 0;
  const day = dayOf(w.t, w.cfg);
  for (const o of company.orders) {
    if (o.kind !== "reposition" || truck.idleRounds < o.afterIdleRounds) continue;
    let target = truck.hub;
    if (o.to === "nearestStarterHub") {
      const starters = starterTargets(w);
      if (starters.includes(truck.hub) || starters.length === 0) continue;
      target = starters.reduce((best, s) => (hubMiles(w, truck.hub, s) < hubMiles(w, truck.hub, best) ? s : best));
    } else if ("openLoadsWithinMi" in o.to) {
      // Head for the hub with the most uncovered freight for this trailer, net of
      // idle trucks already there, discounted by the empty miles to reach it.
      let best = 0;
      for (let j = 0; j < w.net.hubs.length; j++) {
        const miles = hubMiles(w, truck.hub, j);
        if (j === truck.hub || miles > o.to.openLoadsWithinMi) continue;
        if (!inRegion(j) || !hubOpen(w, j)) continue; // freight.openMap: never to a closed hub, a season coming or not
        const open = surplus.get(boardKey(j, truck.trailer)) ?? 0;
        // A dispatcher who sees the season coming moves trucks toward markets about to heat up.
        let rising = 0;
        if (foresight > 0) {
          const now = seasonality(w, j, truck.trailer, day).volume;
          rising = 4 * Math.max(0, seasonality(w, j, truck.trailer, day + foresight).volume / Math.max(0.01, now) - 1);
        }
        const value = open + rising - miles / 200;
        if ((open >= 1 || rising >= 0.6) && value > best) {
          best = value;
          target = j;
        }
      }
      if (target !== truck.hub) {
        surplus.set(boardKey(target, truck.trailer), (surplus.get(boardKey(target, truck.trailer)) ?? 0) - 1);
        surplus.set(boardKey(truck.hub, truck.trailer), (surplus.get(boardKey(truck.hub, truck.trailer)) ?? 0) + 1);
      }
    } else {
      const hubId = o.to.hubId;
      target = w.net.hubs.findIndex((h) => h.id === hubId);
    }
    if (target < 0 || target === truck.hub) continue;
    if (!inRegion(target) || !hubOpen(w, target)) continue; // freight.openMap: never to a closed hub
    return { hub: target, via: "order" };
  }
  // Stuck: nothing bookable for a day. Run empty to the best market in reach by its load-to-truck
  // ratio, deadhead and all; sitting is the dearer choice (Jeff, 2026-10-29). A human company's dispatcher with
  // dispatcher.limits.repositionPays on (live since 0.27.0) never gets here: repositionPaid decides its empty runs.
  const k = w.cfg.bookNow.desperation;
  if (truck.idleRounds < k.repositionAfterRounds) return null;
  if (!company.orders.some((o) => o.kind === "bid" || o.kind === "bookNow" || o.kind === "reposition")) return null; // no dispatcher at all
  const exit = bestExitHub(w, truck.hub, truck.trailer, company, lim ? inRegion : undefined);
  if (!exit) return null;
  return { hub: exit.hub, via: "stuck" };
}

/**
 * The round's clearing: `bids` in their sorted order (by score, then the seeded tiebreak), each load to the first bid the
 * loop reaches whose load is still open and whose truck is not taken, within the broker's AP cap and the own-carrier
 * floor. `byHand` names the trucks bid by hand; `clearedByEq` takes each award's equipment.
 *
 * dispatcher.limits.bestWin, for the bids that carry a rank (Bid.rank: the dispatcher's own order among its truck's bids):
 * when the loop is about to award such a bid, it first reads that truck's better-ranked bids of the round, best first,
 * for one sure to be awarded at its own turn: its load open, no bid on that load sorting ahead of it whose truck is free
 * (a free truck's bid counts whether or not a check would refuse it), and passing the two checks itself. The truck is
 * awarded the first such bid in place of the one reached, and the reached bid's load stays open for the bids after it.
 * A bid that sorts ahead of the bid reached was already read by the loop with the truck free, so only bids the loop has
 * not reached are read. The cap is read on the round's books with nothing added (receivables.ts bookingCapWouldBlock),
 * then booked once for the bid awarded (bookingCapBlock), so the books hold what was awarded and a capped booking is
 * counted only for a bid the loop itself reached and refused. Without a ranked bid the loop is the one before the rule.
 */
export function clearRound(
  w: World,
  bids: readonly Bid[],
  byHand: ReadonlySet<number>,
  clearedByEq: Record<Load["equipment"], number> = { van: 0, reefer: 0, flatbed: 0 },
): { truckTaken: Set<number>; rebrokered: [Company, Load, Extract<StandingOrder, { kind: "rebroker" }>][]; cleared: number; clearedRateSum: number } {
  const truckTaken = new Set<number>();
  const rebrokered: [Company, Load, Extract<StandingOrder, { kind: "rebroker" }>][] = [];
  let cleared = 0;
  let clearedRateSum = 0;
  // The AP cap (token.payment.factoring.contract): a broker's load clears only within what its bond covers.
  const books = contractOn(w) ? brokerBooks(w) : undefined;
  const ownFloorOn = ownLoadBlockOn(w); // brokerage.ownCarrierFloor, brokerage.playerCarrierFloor
  const best = w.cfg.dispatcher.limits.enabled && w.cfg.dispatcher.limits.bestWin === true ? rankedBids(bids) : null;
  for (let i = 0; i < bids.length; i++) {
    let bid = bids[i]!;
    let load = w.loads.get(bid.loadId)!;
    if (load.status !== "open" || truckTaken.has(bid.truckId)) continue;
    if (best && bid.rank !== undefined) {
      // dispatcher.limits.bestWin: both checks first with nothing booked; a cap refusal is counted as the loop counts it.
      if (books && bookingCapWouldBlock(w, load, bid.rate, books)) {
        bookingCapBlock(w, load, bid.rate, books);
        continue;
      }
      if (ownFloorOn && ownLoadBlock(w, companyById(w, bid.companyId), load, bid.rate) !== null) continue; // brokerage.ownCarrierFloor
      const k = bid.rank > 0 ? sureBetter(w, bids, i, best, truckTaken, books, ownFloorOn) : -1;
      if (k >= 0) {
        bid = bids[k]!;
        load = w.loads.get(bid.loadId)!;
      }
      if (books) bookingCapBlock(w, load, bid.rate, books); // passes (checked above): books the award
    } else {
      if (books && bookingCapBlock(w, load, bid.rate, books)) continue;
      if (ownFloorOn && ownLoadBlock(w, companyById(w, bid.companyId), load, bid.rate) !== null) continue; // brokerage.ownCarrierFloor: the lane's rate may have moved this round
    }
    truckTaken.add(bid.truckId);
    assign(w, load, truckById(w, bid.truckId), bid, byHand.has(bid.truckId), byHand.has(bid.truckId));
    companyById(w, bid.companyId).bidStats.wins++;
    if (!byHand.has(bid.truckId)) {
      const company = companyById(w, bid.companyId);
      creditDispatch(w, company);
      const rb = company.orders.find((o): o is Extract<StandingOrder, { kind: "rebroker" }> => o.kind === "rebroker");
      if (rb) rebrokered.push([company, load, rb]);
    }
    w.listener?.({ kind: "won", companyId: bid.companyId, truckId: bid.truckId, loadId: load.id, origin: load.origin, dest: load.dest, miles: load.miles, rate: bid.rate, manual: byHand.has(bid.truckId) });
    clearedByEq[load.equipment]++;
    cleared++;
    clearedRateSum += bid.rate;
  }
  return { truckTaken, rebrokered, cleared, clearedRateSum };
}

/**
 * dispatcher.limits.bestWin: for each truck with ranked bids, their places in the sorted list, best rank first; and for
 * each load such a bid names, the places of every bid on it, in sorted order. Null when no bid carries a rank.
 */
function rankedBids(bids: readonly Bid[]): { byTruck: Map<number, number[]>; onLoad: Map<number, number[]> } | null {
  const byTruck = new Map<number, number[]>();
  const loads = new Set<number>();
  for (let i = 0; i < bids.length; i++) {
    const b = bids[i]!;
    if (b.rank === undefined) continue;
    let l = byTruck.get(b.truckId);
    if (!l) byTruck.set(b.truckId, (l = []));
    l.push(i);
    loads.add(b.loadId);
  }
  if (byTruck.size === 0) return null;
  for (const l of byTruck.values()) l.sort((a, b) => bids[a]!.rank! - bids[b]!.rank! || a - b);
  const onLoad = new Map<number, number[]>();
  for (let i = 0; i < bids.length; i++) {
    const id = bids[i]!.loadId;
    if (!loads.has(id)) continue;
    let l = onLoad.get(id);
    if (!l) onLoad.set(id, (l = []));
    l.push(i);
  }
  return { byTruck, onLoad };
}

/**
 * dispatcher.limits.bestWin: the place of the truck's best-ranked bid, ranked over the bid at `i`, that is sure to be
 * awarded at its own turn (clearRound), or -1. Reads only bids after `i`; adds to no book and counts nothing.
 */
function sureBetter(
  w: World,
  bids: readonly Bid[],
  i: number,
  best: { byTruck: Map<number, number[]>; onLoad: Map<number, number[]> },
  truckTaken: ReadonlySet<number>,
  books: Map<number, BrokerBook> | undefined,
  ownFloorOn: boolean,
): number {
  const reached = bids[i]!;
  for (const k of best.byTruck.get(reached.truckId) ?? []) {
    const b = bids[k]!;
    if (b.rank! >= reached.rank!) break;
    if (k < i) continue; // read by the loop already, with the truck free: refused then, or its load gone
    const load = w.loads.get(b.loadId)!;
    if (load.status !== "open") continue;
    let contested = false;
    for (const j of best.onLoad.get(b.loadId) ?? []) {
      if (j >= k) break;
      if (j <= i) continue;
      const r = bids[j]!;
      if (r.truckId !== reached.truckId && !truckTaken.has(r.truckId)) {
        contested = true;
        break;
      }
    }
    if (contested) continue;
    if (books && bookingCapWouldBlock(w, load, b.rate, books)) continue;
    if (ownFloorOn && ownLoadBlock(w, companyById(w, b.companyId), load, b.rate) !== null) continue;
    return k;
  }
  return -1;
}

/**
 * What beat a bid in the round (the clearing's own score, standingOrders.ts scoreBid): when a higher bid won, the term that
 * gave the winner the most over this bid: its record, its truck nearer the pickup, or its home there. Null when the
 * winner bid the same or lower, or no term gave it more.
 */
export function lostBidWhy(w: World, load: Load, mine: { truckId: number; rate: number }): LostBidWhy | null {
  if (load.carrierId === null || load.truckId === null || load.clearedRate <= mine.rate + 1e-9) return null;
  const myTruck = w.trucks[mine.truckId - 1];
  const theirTruck = w.trucks[load.truckId - 1];
  if (!myTruck || !theirTruck) return null;
  const me = companyById(w, myTruck.companyId);
  const them = companyById(w, load.carrierId);
  const k = w.cfg.board;
  // The score's own measure, the estimate, from where each truck stands when the round has cleared (a bid made for a truck
  // on a job was scored from where it would be free, which is not kept).
  const dh = (t: Truck) => placeMiles(w, t.place, load.originPlace);
  const terms: [LostBidWhy, number][] = [
    ["record", k.scoreWeights.reputation * (them.reputation - me.reputation)],
    ["nearer", (k.scoreWeights.deadhead * (dh(myTruck) - dh(theirTruck))) / k.deadheadScaleMi],
    ["home", homeEdge(w, them, load.origin) - homeEdge(w, me, load.origin)],
  ];
  const best = terms.sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 1e-9 ? best[0] : null;
}
