/**
 * The live levers: what the batches settled on, applied to the base config for the live world and for the
 * sim's default profile (`--profile base` runs the bare config, as the tests do). `economyConfig` stays the
 * base the tests and the design notes are written against.
 *
 * Locked 2026-10-30 after the v27–v35 batches (TOKENOMICS.md "The locked levers"): every 0.18.0 switch on and
 * the sizes the ten-seed runs settled on. Switched on 2026-11-01 (Jeff: "Go"; ruleset 0.19.0-phase0.29;
 * TOKENOMICS.md "The package switched on"): the trucks at mid prices with the used lot and the deposit credit,
 * every sink, the staff ladder, the robbers and the Back Lot, the supply path, the airdrop paid locked at the
 * TGE, the bridge, the opening auction, the pool's decaying fee, the beta's dollar window, the team allocation
 * and its real-time vest. Tested as v47-b (the sinks and the trucks), v51-b (the launch rules against the bad
 * actors) and v52-a (that exact profile). Beta one (2026-11-01, ruleset 0.19.1-phase0.30; Jeff: "configure beta
 * one"): the ladder runs from the world's first day, so new players meet hauling first and businesses, then
 * re-brokering, on published days; the crews are off until the Back Lot v2 leaves the simulator (v53).
 * Sprint 1 (2026-11-02, ruleset 0.19.2-phase0.31; Jeff: yes to the dispatcher idle until the first hand-booked
 * load): a one-truck company's dispatcher waits for its owner's first bid or booking by hand, sized as v55-a
 * (studio/reviews/economy-first-board.md).
 *
 * Paths are config paths, as the sim's `--set` takes them, so a batch and the live world read alike.
 */
import { economyConfig, type EconomyConfig } from "./economy.config.js";

export const LIVE_LEVERS: Record<string, unknown> = {
  // The owner's draw stays with the company (2026-11-04, ruleset 0.22.0-phase0.37; Jeff: "pay it to myself").
  "labor.owner.drawStays": true,
  // The token and the circular economy (reserve, staking, pools, payment terms, the catalogue).
  "token.enabled": true,
  "token.circular.enabled": true,
  "token.circular.taxBurnShare": 1,
  "token.circular.reserveFactor.exponent": 2,
  // The company fees (2026-12-26, ruleset 0.32.0-phase0.59; Jeff: "every company should be paying"): the authority
  // filing and the weekly fee of a person's company (token.fees), the allowance on FD sold, with the charge on what is
  // sold beyond it paid to people's carriers by the loaded mile (token.exchange.allowance), and the team's share of the
  // supply held by the Reserve, with nothing vesting (token.circular.teamToReserve).
  "token.fees.enabled": true,
  "token.exchange.allowance.enabled": true,
  "token.circular.teamToReserve": true,
  // The week-one boom (2026-11-04, studio/reviews/economy-boom.md; Jeff: "fix them all now"): the reserve's lift on NPC
  // rates tops out at 0.8 instead of 2, so the beta doesn't open at genesis rates. It binds only while the reserve is
  // within ~11% of genesis (the first 60–90 days); what it holds back stays in the reserve and pays later.
  "token.circular.reserveFactor.clamp": [0.5, 0.8],
  "token.circular.volumeStabilizer": true,
  "token.staking.enabled": true,
  "token.pools.enabled": true,
  "token.payment.enabled": true,
  "token.catalogue.enabled": true,
  // Launch without capital: the window's dollars seed the pool, the pool as deep as the float.
  "token.launch.seedUsd": 0,
  "token.airdrop.atLaunch": 0.1,
  "token.exchange.dailySellShareOfPool": 0.01,
  "token.exchange.sellFeePct": 0.07,
  // The balance dial: NPC rates toward the sink-to-faucet target, read over a season's quarter.
  "token.circular.rateStabilizer.enabled": true,
  // The emission cap (studio/reviews/economy-emission.md), switched on 2026-11-09 (ruleset 0.24.0-phase0.40; Jeff:
  // "Approved on all 3. Go"): the NPC shippers' pay draws on a monthly budget that refills from the trailing 90 days'
  // sinks net of the other faucets, plus a flat subsidy of 5M a month, the published supply curve (36M to open; 271M by
  // year 4; the 600M spent in month 114). The levers cut posted volume (to 0.5) before rates (to 0.8); the balance dial
  // moved one way under the cap until 2026-12-25 (dialOneWay, below) and the volume dial follows the rules while the cap is
  // slack (§16.2). Sized in §15–16 and passed by the ten-seed gate (killCriteria.gate, calibrated in §16.7: band 0.84–1.00 from year 4, carriers 72%
  // of the twin's at year 3 and 75% at year 4, cleared 75%, market debt 7.5%) ten of ten. The first sizing (30M a month,
  // 0.95 decline, the multiplier floored at 0.5) starved the bots; its record is §1–5.
  "token.emission.enabled": true,
  "token.emission.firstMonthFd": 36_000_000,
  "token.emission.multRange": [0.8, 1],
  "token.emission.volRange": [0.5, 1],
  "token.emission.pacing.horizonDays": 30,
  "token.emission.pacing.windowDays": 14,
  "token.emission.pacing.lagDays": 5,
  "token.emission.pacing.stepPerDay": 0.03,
  "token.emission.pacing.warmStart": 0.5,
  "token.emission.pacing.holdAfterLagDays": 2,
  "token.emission.refill": 1,
  "token.emission.refillNet": true,
  "token.emission.refillWindowDays": 90,
  "token.emission.subsidy.firstMonthFd": 5_000_000,
  "token.emission.subsidy.flat": true,
  // The balance dial held (2026-12-25): at false, with the cap on, the dial moves nowhere (engine emission.ts dialMayMoveTo)
  // and the cap's own levers are the control. At true, from 2026-11-09 until then, it could lower NPC rates, never raise them.
  "token.emission.dialOneWay": false,
  "token.emission.volumeDialOneWay": false,
  "token.circular.rateStabilizer.stepPerMonth": 0.05,
  "token.circular.rateStabilizer.windowDays": 90,
  // Two switches from the sprint-3 batches, on with 0.24.0 as their batches recommended: Send home on a moving truck
  // sets its drivers' standing intent and leaves the truck on its job, the home-time rules taking it home once idle
  // (R9, player2-ux.md section 3); the board's "usually clears near" is a time-weighted mean, each clear's weight
  // halving every game day, so it follows the first weeks' rising board instead of lagging it (item 5 of the
  // 2026-11-07 itinerary).
  "labor.sendHomeWhileMoving": true,
  "freight.clearsNear.halfLifeDays": 1,
  // The sinks: fuel tax, sales tax, businesses on hubs and interstates, managers.
  "costs.fuelTax.enabled": true,
  "costs.salesTax.enabled": true,
  "costs.salesTax.pct": 0.07,
  "businesses.enabled": true,
  "labor.managers.enabled": true,
  // Terrain and weather on the route.
  "roads.terrain.enabled": true,
  // The trailer pass and the risk corridors.
  "equipmentOps.enabled": true,
  "docks.enabled": true,
  "theft.enabled": true,
  // The skill edge: wider ranges for drivers and dispatchers, stronger managers.
  "labor.dispatcher.noise": [0.08, 0.005],
  "labor.driver.mpgRange": 0.3,
  "labor.driver.maintRange": 0.5,

  // ---- The package, switched on 2026-11-01 (ruleset 0.19.0-phase0.29). ----
  // The trucks (the EVE plan's step 4; Jeff, 2026-10-31: mid prices, the realistic list × 0.62): tractors and
  // trailers as assets with wear, life and write-offs; the NPC used lot as the free path's way in; the lease
  // deposit counting toward the first truck; purchase loans; leases priced by the truck's value.
  "assets.enabled": true,
  "usedMarket.npcLot.enabled": true,
  "freeEntry.leases.byValue.enabled": true,
  "freeEntry.leases.byValue.depositToPurchase": true,
  "equipmentFinance.purchase.enabled": true,
  "dealerFd.tractor.workhorse": 140_000,
  "dealerFd.tractor.highwayPro": 177_000,
  "dealerFd.tractor.flagship": 214_000,
  "dealerFd.trailer.van": 42_000,
  "dealerFd.trailer.reefer": 79_000,
  "dealerFd.trailer.flatbed": 47_000,
  // wear.rebuildFd: 31,500 / 40,000 / 48,000 from 0.19.0 to 0.25.6; three quarters of that since 0.26.0 (below).
  "assets.trailer.refurbFd.van": 4_800,
  "assets.trailer.refurbFd.reefer": 9_000,
  "assets.trailer.refurbFd.flatbed": 5_300,
  // Staff, sales and direct freight (Jeff, 2026-10-31: "make it difficult, expensive and risky to grow"): the
  // owner runs two trucks, a dispatcher ten; a maintenance manager from the fifth truck at fifteen each, an
  // operations manager from the eighth at twenty; the optional roles; direct contracts behind a sales rep and a
  // performance stake; the scale discounts; a labor pool sized for them.
  "labor.ladder.enabled": true,
  "labor.owner.span": 2,
  "labor.dispatcher.span": [10, 10],
  "labor.managers.roles": true,
  "labor.managers.ops.requiredAbove": 7,
  "labor.managers.ops.span": 20,
  "labor.managers.maint.requiredAbove": 4,
  "labor.managers.maint.span": 15,
  "labor.pool.startDispatchers": 300,
  "labor.pool.startOpsManagers": 60,
  "labor.pool.startMaintManagers": 90,
  "contracts.direct.enabled": true,
  "scaleDiscounts.enabled": true,
  // The theft gaps; contract theft removed (cargo theft is NPC thieves and hired crews only); the robbers and
  // the Back Lot v1, on in the beta (Jeff, 2026-11-01); the unlock ladder from launch.
  "theft.claimsMoveMarket": true,
  "theft.dockWaits": true,
  "fraud.theft.byCarrier": false,
  // Beta one: no crews of any kind until the Back Lot v2 (robbery.lot) is tuned on real players; the v1 switches below stay
  // for the batches that compare against them.
  "robbery.enabled": false,
  "robbery.logbookMinVictimTrucks": 3,
  "robbery.npcFenceShare": 0.6,
  "robbery.realStake": true,
  "robbery.oneCrewPerVictim": true,
  "robbery.takeLocked": true,
  "robbery.fenceByCommodityOn": true,
  "robbery.backLot.enabled": true,
  "robbery.bounty.enabled": true,
  "unlockLadder.enabled": true,
  "unlockLadder.beta.enabled": true,
  // Sprint 1: the first bid by hand (the dispatcher idle until the owner has bid or booked once; v55-a).
  "freeEntry.firstBidByHand": true,
  // Republish (2026-11-02, ruleset 0.20.0-phase0.33; Jeff: "go with your recommendation"): the factoring contract
  // (three game months, the whole fleet, 6% → 2.5% by fleet size, brokers flat 5%, the fee to the reserve, the pools
  // standing down) and the population dial (loads posted per truck in service held inside its band from day 112, the
  // cycles kept) switched on, sized as v56 and v57 (studio/reviews/economy-factoring.md, economy-population-dial.md);
  // demand no longer scales with the carrier count (the dial moves carriers instead). The lock discounts wait for a
  // four-year batch.
  "token.payment.factoring.contract.enabled": true,
  // The population dial stands down in a world of people's companies (2026-12-23; population.humansOnly, below).
  "population.dial.enabled": false,
  "token.demandScalesWithCarriers": false,
  // The used lot (2026-11-03, ruleset 0.20.2-phase0.35; Jeff: "restart once later" with the lot): sixty rigs a week and
  // a lot of a hundred and twenty, so a lessor at step 9 finds a rig on arrival and a good owner-operator owns one by
  // day 21 instead of 42 (studio/reviews/economy-reserve.md §1; the four-year check v59-lot2 passed: liquidations,
  // rates, the dial, the sinks and supply unchanged within noise).
  "usedMarket.npcLot.perWeek": 60,
  "usedMarket.npcLot.stock": 120,
  // The supply path (+10% over four years, the dial never under the launch rates) and the whale rules on sales.
  "token.supplyCeiling.enabled": true,
  "token.supplyCeiling.growth": 0.1,
  "token.supplyCeiling.rateFloor": 1,
  "token.exchange.frequency.enabled": true,
  "token.exchange.fallingLimit.enabled": true,
  // The airdrop inside the game: the logbook, the whole allocation paid at the TGE, 1% free and the rest
  // spend-only until the milestones, with the shop items; the farmed-FD tax and the bridge, where every
  // withdrawal is a sale with a timer and a daily cap.
  "token.airdrop.logbook.enabled": true,
  "token.airdrop.logbook.paidLocked": true,
  "token.airdrop.logbook.boost.enabled": true,
  "token.exchange.launchTax.enabled": true,
  "token.exchange.launchTax.boughtExempt": true,
  "token.bridge.enabled": true,
  // The launch: the opening auction (a 40M tranche at one clearing price, $1,000 a person, every dollar into the
  // pool), the pool's own decaying fee, and the beta's dollar window for rigs, trailers, facilities and
  // businesses (every dollar to the pool at the TGE, no cap: Jeff, 2026-11-01).
  "token.launch.auction.enabled": true,
  "token.launch.auction.trancheFd": 40_000_000,
  "token.exchange.launchFee.enabled": true,
  "token.catalogue.usdWindow.assets.enabled": true,
  // The team allocation and its vest: 15% of the cap, nothing for six real months after the TGE, then 1/208 of
  // it a real week for four years, sold into the pool on the clock whatever the price (Jeff, 2026-11-01: no
  // price condition; the share and the years are his to change, one restart while there are no players).
  "token.circular.shares.dev": 0.15,
  "token.treasury.vest.priceFloor": false,
  "token.treasury.vest.realTime": true,
  "token.treasury.vest.linear": true,
  "token.treasury.vest.cliffWeeks": 26,
  "token.treasury.vest.perWeekShare": 1 / 208,

  // ---- The diary 3/4 bump, switched on 2026-11-03 (ruleset 0.21.0-phase0.36; studio/reviews/economy-player34.md, "The bump"). ----
  "board.overCeilingMax": 1, // row 1
  "board.refuseOverCeiling": true, // row 2
  "labor.payFloorShareOfMarket": 0.85, // row 3
  "labor.unhappyNoticeDays": 7, // row 4
  "labor.underpayMemory.days": 56, // row 5
  "labor.underpayMemory.askPremium": 0.1, // row 6
  "rates.npcCeilingMarkup": 1.2, // row 7
  "rates.exitDeadheadMaxShareOfMiles": 0.5, // row 8
  "rates.seasons.volumeGain": 1, // row 9
  "hos.restHours": 10, // row 10
  "hos.breakMinutes": 30, // row 11
  "fuel.stopEveryMi": 400, // row 12
  "fuel.stopMinutes": 15, // row 13
  "hos.cycleHours": 70, // row 14
  "safety.enforcement.fineEarnedMult": 3, // row 15
  "safety.review.auditDays": 14, // row 16
  "safety.enforcement.oosHours.hos": 34, // row 17
  "safety.enforcement.oosHours.defect": [24, 48], // row 18
  "safety.review.hiddenDetect": 0.6, // row 19
  "contracts.closedToBadRating": true, // row 20
  "guard.dispatcherDefaultOn": false, // row 21
  "guard.autoStaffDefault": false, // row 22
  "guard.hireCoverWeeks": 4, // row 23
  "equipmentFinance.netOfPurchaseLoans": true, // row 24
  "equipmentFinance.closedWithPools": true, // row 25
  "usedMarket.npcLot.deliveryDays": 7, // row 26
  "safety.review.probationDays": 365, // row 27
  "labor.hiring.settleAtStop": true, // row 28
  "brokerage.enabled": true, // row 29
  "permits.suretyPctPerYear": [0.01, 0.06], // row 30
  "token.credit.premiumMax": 0.1, // row 31
  "cashReserve.enabled": true, // row 32
  "token.payment.cashNow.enabled": true, // row 33
  // The five diaries (Jeff, 2026-11-04: "fix them all now"): lateness from the truck's arrival at the receiver, and
  // detention at a closed dock (sizes the economy sets later).
  "docks.lateFromArrival": true,
  "detention.enabled": true,
  // 0.24.1 (Jeff, 2026-11-12: "Do it all"): the nine rules built and paired on 2026-11-09/10 (studio/DECISIONS.md).
  // Send home back to work and turning an empty truck (the diaries); a bid's reach measured from the town a truck
  // sleeps in; parking in town; a hand bid during a local hold (the locals-first change); the purchase loan's down
  // payment keyed to the truck's age and miles and the company's authority age; a starter's lot rig from stock; an
  // ordered truck handed over at the leased truck's next idle moment; capital not counted as weekly spending.
  "labor.sendHomeToWork": true,
  "labor.turnWhileEmpty": true,
  "board.bidReachFromTown": true,
  "businesses.parking.stopInTown": true,
  "leverage.localHoldHandBids": true,
  "equipmentFinance.purchase.collateral.enabled": true,
  "usedMarket.npcLot.startersFromStock": true,
  "assets.swapAtNextIdle": true,
  "ledger.capitalNotSpending": true,
  // 0.25.0 (Jeff, 2026-11-12: "this bundle"; 2026-11-13: windows in, the brokers' charge at 10%): one ruleset, gone live
  // once. Delivery windows (a pickup window and a delivery deadline on every load, claims for late, no-show and
  // cancelled loads, a lost load lost); the 1% settlement fee; the expedite; the director's three rules (C, H, I); a
  // night in town mid-leg; the clears-near figure as a ratio to the reference; a hired driver's days off kept whole; and
  // a broker's fall-off charge at 10% under windows. The gate: studio/reviews/economy-bundle-0250-gate.md (10 of 10),
  // with the days-off and the brokers' pairs (economy-days-off-pair.md, economy-broker-viability.md).
  "windows.enabled": true,
  "token.settlementFee.enabled": true,
  "assets.expedite.enabled": true,
  "labor.homeTimeHolds": true,
  "labor.pastDueRefuses": true,
  "labor.seatPaidDrivers": true,
  "businesses.parking.stopInTownMidLeg": true,
  "freight.clearsNear.ratio": true,
  "labor.daysOffFull": true,
  // brokerRisk.fallOffShare: 0.1 from 0.25.0 to 0.25.6; 0.07 since 0.26.0 (below).
  // 0.25.1 (Jeff, 2026-11-14: "push everything"): the director's three rulings from the 0.25.0 replays
  // (studio/reviews/director-0250-rulings.md), paired within the spread (economy-rulings-0251-pair.md): one deadline, on
  // time means by "Deliver by"; a driver due home inside the home market starts the days off at once; with the dispatcher
  // off, the game never drives a truck home.
  "windows.oneDeadline": true,
  "labor.homeAtOnce": true,
  "labor.homeNeedsDispatcher": true,
  // 0.25.2 (the red team's sprint pass; the director's sprint ruling §10): every windows claim posted in full from the
  // carrier, a player poster's part held to what the carrier had; a perishable's spoil clock run from "Deliver by"; and a
  // hot load's kept premium read from the arrival. Paired within the spread (economy-ruleset-0252-pair-2026-11-15.md).
  "windows.claimsInFull": true,
  "windows.spoilAfterDeadline": true,
  "safety.hotLoads.premiumFromArrival": true,
  // 0.25.3 (the director's sprint rulings, studio/reviews/director-sprint-2026-11-15.md once filed): standing with a
  // shipper (ten tiers, with §13 and §14); the bus home for a driver with no truck, with the truckless driver home only
  // inside the home market; releasing the current load before pickup (§1); the dispatcher bringing a due driver home,
  // a load booked ahead first (§5, §17); a bought truck handed over where it stands (§6); and the home rules reading
  // a co-driver too. Paired within the spread (economy-ruleset-0253-pair-2026-11-15.md).
  "standing.enabled": true,
  "labor.busHome.enabled": true,
  "labor.truckLessHomeByHub": true,
  "windows.releaseCurrent": true,
  "labor.dueHomePlan.enabled": true,
  "assets.handOverAtTruck": true,
  "labor.coDriversCount": true,
  // 0.25.4 (the director's reputation ruling of 2026-11-14 and the red team's L3): reputation in three parts (the safety
  // record, service failures and experience, with the red team's R1 to R3), and the logbook's service milestones (the
  // on-time milestone reads service failures, and a clean quarter counts windows claims). Paired within the spread
  // (economy-reputation-pair-2026-11-15.md).
  "reputation.threeParts.enabled": true,
  "token.airdrop.logbook.serviceMilestones": true,
  // 0.25.5 (the director's sprint §15, §18, §19 and §20): the weekly insolvency check reads cash plus the Reserve (§15);
  // "Deliver by" at a quarter of every commodity's hours (§18); and the bus to a truck, a driver with no truck riding to
  // an empty seat at another hub, with a driver let go kept at their hub in the pool (§19, §20). Passed as one ruleset,
  // the gate ten of ten and the newcomer's month better on 24 seeds (economy-ruleset-0255-gate-2026-11-15.md).
  "insolvency.countReserve": true,
  "windows.windowScale": 0.25,
  "labor.busToTruck.enabled": true,
  // 0.25.6 (Jeff's call of 2026-11-15 on broker entry, "ideally we want players to open brokerages", and the director's
  // §3, §16, §21–26 and players-first ruling): new AI brokerages enter by conditions, a carrier's own new brokerage
  // takes a pending entrant's place, players see the brokers' market and the way in, dormant AI brokers and failed NPC
  // fleets are wound up and counted once, a retired company's books settle in full, the credit score sets an overdraft
  // against the Reserve, and detention counts from the dock's opening. Ruling 21 (windows.fullOpenDay) stays off: its
  // pair raised bankruptcies and lost loads, and it goes back to the director.
  // Passed as one ruleset, the gate ten of ten and the newcomer's month held at day 45
  // (economy-ruleset-0256-gate-2026-11-16.md).
  "brokerRisk.windUpDormant": true,
  "brokerRisk.entry.enabled": true,
  "brokerRisk.entry.playersFirst.yields": true,
  "brokerRisk.entry.playersFirst.signal": true,
  "brokerRisk.entry.playersFirst.hint": true,
  "brokerRisk.entry.playersFirst.path": true,
  "insolvency.windUpNpcFleets": true,
  "insolvency.retireSettlesFully": true,
  "token.credit.coverageNetsReserve": true,
  "detention.fromOpening": true,
  // 0.26.0 (Jeff, 2026-12-06: "Yes, both", on the economy's money measurements; sized by the economy the same day,
  // economy-sizing-2026-12-06.md): a lease costs more and an owned truck costs less to keep (the decision: owning should pay a
  // careful operator more than leasing; the sizing measured the two about level over a first year), and a brokerage's
  // fall-off charge is cut with the cover rule holding every broker.
  // The lessor's share of a leased truck's gross: 25% (the base config's 15% until now; live had no line for it).
  "costs.npcLeaseShareOfGross": 0.25,
  // A tractor's rebuild at three quarters of 0.19.0's prices (31,500 / 40,000 / 48,000 until now).
  "wear.rebuildFd.workhorse": 23_625,
  "wear.rebuildFd.highwayPro": 30_000,
  "wear.rebuildFd.flagship": 36_000,
  // A broker's fall-off charge: 7% of the shipper's contract (10% since 0.25.0). The AI brokers' walk line reads it too.
  "brokerRisk.fallOffShare": 0.07,
  // The cover rule holds every broker: at a hub whose AI brokers lose a quarter of what they take, a shipper's tender is
  // offered to no broker, a person's brokerage and a carrier's own included; the tally stays the AI brokers'.
  "windows.coverEveryBroker": true,
  // 0.26.0 (Jeff's ruleset of 2026-12-06, the red team's pass): a carrier takes its own brokerage's load, by any path, only
  // at or over the lane band's floor, and never a load it passed to that brokerage.
  "brokerage.ownCarrierFloor": true,
  // 0.27.0, the dispatcher's ruleset (Jeff's word of 2026-12-06 to start the dispatcher version): a player's dispatcher works
  // inside limits the owner sets (item 1 of 2026-12-01), with the two faults the 0.26.0 gate's traces showed in a truck
  // that sits (the decisions log, 2026-12-06, point 5).
  // Every company's dispatcher reads the loads within its empty miles of the town the truck stands in, whichever market
  // they file under (fault one: a truck at an outlying place bid on nothing).
  "board.scanFromTruck": true,
  // A human company's dispatcher prices on the card's break-even, never under the owner's floor, keeps to the home
  // region, logs what it did, and gives notice before it runs a truck empty.
  "dispatcher.limits.enabled": true,
  // A leased truck's floor counts the lessor's share only past what is still unpaid of the week's lease minimum (fault
  // two: the truck was priced out of a weak market and sat).
  "dispatcher.limits.rentCredit.enabled": true,
  // A truck with no load for a day is looked for farther each day, to five times the owner's empty miles and never past
  // 800 mi (the producer, 2026-12-08: the base's doubling left a truck at an outlying town with nothing).
  "dispatcher.limits.reach.enabled": true,
  "dispatcher.limits.reach.capMult": 5,
  "dispatcher.limits.reach.capMi": 800,
  // An empty run of the dispatcher's own goes only to a town where a load pays the truck, is announced one bidding round
  // ahead, takes at most a fifth of the company's cash and runs at most 800 mi. The page's first rules give a new
  // dispatcher no such order (the producer, 2026-12-08: on the newcomer's month the runs on spec cost more than they
  // brought), so it runs a truck empty only for an owner who ticks the order.
  "dispatcher.limits.repositionPays": true,
  // A truck the dispatcher bid on several loads for gets, of those it would win, the one its dispatcher ranked first, not
  // the one that pays it least (the sixth preview: a truck won a load at +117 FD while one at +1,784 it bid on went to nobody).
  "dispatcher.limits.bestWin": true,
  "dispatcher.limits.repositionNoticeRounds": 1,
  "dispatcher.limits.emptyRun.paysShare": 0,
  "dispatcher.limits.emptyRun.cashShare": 0.2,
  "dispatcher.limits.emptyRun.maxMi": 800,
  // A human company's empty miles to a pickup are road miles everywhere: the board, the dispatcher's reach, its price
  // and its log.
  "board.roadMilesHuman": true,
  // A new dispatcher's empty miles, sized on road miles (150 estimated miles cover about what 180 road miles do).
  "dispatcher.limits.defaultEmptyMi": 180,
  // A new dispatcher's home region: anywhere, until the owner picks one (in road miles between towns, the delivery
  // town to the home town by the road). The base's 600 was sized on market miles; a region in miles pens a truck at an
  // outlying start (the measurements below).
  "dispatcher.limits.defaultRegionMi": null,
  // Measured on the newcomer's month at each of the ten starter hubs, 24 seeds, at these values on the engine as it
  // ships (the producer's runs of 2026-12-09), against 0.26.0's live values: FD kept 7,080 against 4,426 over the 240
  // months, ahead at every hub (the least at Atlanta, +1,989, t +2.2, and Memphis, +2,022, t +3.2; the most at Houston,
  // +3,967, t +6.0), and a month of three loads or fewer in 4 of the 240 against 34, never more than one at a hub.
  // Dallas: 6,526 (median 6,388) against 3,817, with one such month in 24 (six before). The first year, ten seeds:
  // Dallas 113,298 against 87,046 (t +6.2) and Miami 98,212 against 65,876 (t +5.4), ahead on every seed. The bar of
  // 2026-12-06 (at most one seed at three loads or fewer, and a mean within the lessor's ten points of 0.25.6's) is
  // met at all ten hubs. With a home region in miles Dallas kept 5,990 at 700 mi and 6,151 at 1,000 mi with no such
  // month, and Miami 1,600 and 2,417 with five and two, against Miami's 3,173 at 0.26.0's values: a region in miles
  // pens a truck at an outlying start, so the default is anywhere.
  // 0.28.0 (2026-12-12, the director's rulings of 2026-12-11), for a person's company the dispatcher's limits bind:
  // the dispatcher never bids under a load's Book now, and with the order to book between rounds it books the best
  // load whose Book now pays the owner's floor, looking before a round's bids too; an idle truck also reads the loads
  // ready by the end of the next day, the wait at the pickup counted against them; a truck on a job is planned from
  // its usual free time and held to what it can make from its latest; a new company starts with the night's stop in
  // a town; an order for days off can be called off until the days off start, the lead days take a load that ends no
  // farther from home, and the home rule's run home is posted a round ahead and logged; and the engine keeps the
  // dispatcher's record (every round with no bid, what each entry was judged against, a stopped truck's cause, the
  // shoulder tickets). labor.homeRun.noIdleFuelOnDaysOff stays off.
  // Measured on the newcomer's month at the ten starter hubs, 24 seeds (the economy's runs of 2026-12-11, with the
  // first three of these on and the order to book between rounds at the owner's floor): FD kept 9,936 against 7,080
  // over the 240 months (t +11.0), ahead at every hub (the least at Houston, +1,688; the most at Columbus, +3,975),
  // 9.30 loads a month against 8.14, and a month of three loads or fewer in none of the 240 against 4.
  "dispatcher.limits.bookNowFirst.enabled": true,
  "dispatcher.limits.readyAheadDays": 1,
  "windows.planFromUsual": true,
  "businesses.parking.townByDefault": true,
  "labor.homeRun.callOff": true,
  "labor.homeRun.leadNoFarther": true,
  "labor.homeRun.noticeRounds": 1,
  "dispatcher.limits.record.enabled": true,
  // The engine's readers for a sitting truck judge a load by the dispatcher's own floor, the cheap way out included
  // when the owner ticks it (truckSits.ts truckFloor), so the empty-run order and the cards read the floor the
  // dispatcher bids and books at.
  "dispatcher.limits.readersFloor.enabled": true,
  // A load ready on a later day must clear the floor with the wait for it priced in, in the look, the bids and the
  // readers alike (standingOrders.ts readyWaitPerMile).
  "dispatcher.limits.readyWaitFloor.enabled": true,
  // At a round's hour the look for Book now also runs after the round's new freight is posted (board.ts autoBook).
  "dispatcher.limits.lookAfterRound.enabled": true,
  // In each look for Book now the human companies' trucks take their turns in one line, the longest wait for a load first;
  // the AI companies keep their places (dispatcherLimits.ts lookLine).
  "dispatcher.limits.fairTurn.enabled": true,
  // canMake's clock knows a resting truck's duty reset, so its free times stand still through the rest (windows.ts Run.start).
  "windows.restUntilReset": true,
  // A night in a town is taken once for a stay: a truck that has not driven since stays in that town, its leg's miles
  // not added to again (trips.ts moveTrucks, Truck.townStay).
  "businesses.parking.townOncePerStay": true,
  // An owner-operator on days off whose truck sets out on a job is no longer on days off (labor.ts ownerBackOut).
  "labor.homeRun.ownerOutEndsDaysOff": true,
  // An action's records are kept with their known fields only: standing orders stored as rebuilt from their checked fields,
  // one floor, home region, home-time and contracts rule a list, a reposition target in one form (world.ts invalidOrders,
  // knownOrders).
  "board.knownFieldsOnly": true,
  // A company pays another what it holds, up to the bill, where either is a person's company; the rest is held back for the
  // payee and paid as the payer's cash climbs back above zero (solvency.ts payCompany, releaseOwed).
  "insolvency.paysFromHoldings": true,
  // A person's company offers a tractor for lease at a weekly rent of at most 3% of its value, takes a lease only while it
  // holds two weeks' rent, and hands one back inside its minimum term only while it holds the rest of the term
  // (playerLeases.ts).
  "assets.playerLeases.cashBacked": true,
  // A tractor a person's company leases in from another company is not owned by it (playerLeases.ts ownsTruck).
  "assets.leasedInNotOwned": true,
  // For a person's company: the NPC lease's deposit counts in the wind-up check; at the wind-up's start it is handed back
  // into cash and the paper it holds from the world or the same person's other company is settled, both paying its debts,
  // while paper another company owes it keeps its due day; at the restart that same kind of paper is settled, what other
  // companies still owe it goes to the NPC factor (paid by the payer at its due day, nothing to the company), and after
  // what it held back is settled and the rest written off, the deposit starts again from nothing (solvency.ts windUpFd,
  // startLiquidation, restart).
  "insolvency.windUpSettlesFully": true,
  // A person's company being wound up cannot set standing orders; its orders come back at the restart (actions.ts).
  "insolvency.blocksStandingOrders": true,
  // For a person's company: a hand bid is at least half of the load's Book now when it is placed (actions.ts place_bid);
  // a hand bid that clears under 85% of Book now teaches "clears near" and the lane and hub rates 85% of Book now (board.ts
  // assign); a load its hand bid wins under Book now is claimed on Book now (windows.ts claimOn); and a load another
  // person's brokerage posted pays its carrier at least the lane's floor (brokerage.ts ownLoadBlock).
  "board.handBidFloor": 0.5,
  "board.handBidLearnFloor": 0.85,
  "windows.claimsOnBookNow": true,
  "brokerage.playerCarrierFloor": true,
  // For a person's company: the pay floor, the unhappy and floor notices and the underpay premium read every kind of staff
  // (labor.ts payFloor, dailyLabor, askOf); a poach offer needs its sign-on bonus held with those of the poacher's other
  // open offers, and lapses at the move when the poacher no longer holds it (offerStaff, settleOffer); severance within the
  // first weeks is of the most the person was paid since being hired (severance).
  "labor.payFloorAllStaff": true,
  "labor.hiring.bonusHeld": true,
  "labor.hiring.severanceFromPeak": true,
  // For a person's company: a tender is accepted when its booking is made, and a booking refused leaves it open (actions.ts
  // accept_tender, board.ts autoBook and bookLoad); a day closed on deferred maintenance, or a switch to it, puts the week's skipped maintenance
  // on the records at the weekly check (safety.ts dailySafety, weeklySafety); a defaulted loan's truck is taken when it
  // delivers, after the delivery is paid, and a load booked ahead for a truck the lender takes goes back on the board with
  // no claim (purchaseLoans.ts loanToSeizeAtDelivery, seize).
  "contracts.acceptAfterBooking": true,
  "safety.maintenance.deferredAnyDay": true,
  "equipmentFinance.purchase.seizeAtDelivery": true,
  // For a person's company: a loan in default is restored by paying what its missed payments left unpaid and a late fee
  // by the next weekly check, with a late mark on the credit record; until that check the lender takes no truck
  // (purchaseLoans.ts weeklyPurchaseLoans, cureLoan).
  "equipmentFinance.purchase.cure.enabled": true,
  // For a person's company: a truck with a loan on it is the lender's until the loan is paid off: not leased out, not
  // scrapped by its owner, not sold or traded in for less than its loans owe, and a truck on lease is not borrowed against;
  // what the truck brings pays its loan first, and a purchase loan may be paid off early (purchaseLoans.ts payOffLoan);
  // the lender takes a leased-out truck in default back from its lessee (finance.ts loanHoldBlock, purchaseLoans.ts seize).
  "equipmentFinance.lenderHoldsTruck": true,
  // For a person's company: an accepted tender released before pickup, or not shown for, counts as the tender refused,
  // the stake slashed as for a refusal less the claim (contracts.ts tenderReleased).
  "contracts.releaseCountsRefused": true,
  // For a person's company: at the restart after a wind-up, capital moved to the owner's other company in the 84 days
  // before the wind-up began is called back first, up to what the company owes (brokerage.ts callBackCapital).
  "insolvency.capitalCallBack.enabled": true,
  // The tax on new trucks and trailers (Jeff, 2026-12-17), for every company, with its two ways not to owe it: a company's
  // first new truck, and a credit for a truck or trailer held 84 days and scrapped (newEquipmentTax.ts).
  "costs.newEquipmentTax.enabled": true,
  "costs.newEquipmentTax.financed": true,
  "costs.newEquipmentTax.firstNewFree": true,
  "costs.newEquipmentTax.scrapCredit.enabled": true,
  // A world of people's companies (2026-12-23), for new worlds. The shared world opens with no company run by the game. A
  // test world opens with 60 one-truck stand-ins over the open starter cities, and 10 more arrive as each game month begins
  // while fewer than 400 have a truck; its map opens the next city at 15 trucks a city, not the shared world's 25. A
  // stand-in's first bid by hand is priced on the floor its dispatcher would use, eased with its hours without a load. Each
  // stand-in takes the trailer whose share of the trucks in service is furthest under its share of the freight posted, on
  // the NPC lease with that trailer, and keeps it on its first owned truck. With the cash floor on, a stand-in's dispatcher
  // puts its truck on the cash basis as a person's company's does. A stand-in left with no truck takes the NPC lease again
  // on its trailer, or winds down where the engine refuses it (population.humansOnly).
  "population.humansOnly.enabled": true,
  "population.humansOnly.standIns": 60,
  "population.humansOnly.standInsPerMonth": 10,
  "population.humansOnly.standInsCap": 400,
  "population.humansOnly.testTrucksPerHub": 15,
  "population.humansOnly.firstBidEases": true,
  "population.humansOnly.standInTrailers": "mix",
  "population.humansOnly.standInCashFloor": true,
  "population.humansOnly.standInLeasesAgain": true,
  // A truck counts as capacity by its work (2026-12-23; freight.workingTrucks).
  "freight.workingTrucks.enabled": true,
  // NPC shippers' loads follow the trucks counted (2026-12-23; freight.followTrucks; these sizes since 2026-12-25): 0.8
  // loads a day for each counted truck, the target held between 0.36667 and 0.83333 and at 20 loads a day or more, and
  // growing by as much as its own size in a month. In a new world's first 30 days every company truck in service counts 1
  // and the multiplier climbs to the wanted one at once (the opening). The loads are split by trailer, each trailer's
  // loads following its own trucks (freight.followTrucks.byTrailer), and each hub's NPC capacity in the load-to-truck
  // ratio follows the loads posted (freight.followTrucks.capacityFollows).
  "freight.followTrucks.enabled": true,
  "freight.followTrucks.opening.enabled": true,
  "freight.followTrucks.perTruckDay": 0.8,
  "freight.followTrucks.band": [0.36667, 0.83333],
  "freight.followTrucks.minLoadsDay": 20,
  "freight.followTrucks.growthCapPerMonth": 1,
  "freight.followTrucks.byTrailer.enabled": true,
  "freight.followTrucks.capacityFollows": true,
  // Every city is open, and each city's NPC loads follow the trucks counted there (2026-12-30; freight.localFreight; the
  // figures are economy.config.ts's): a floor of 5 loads a day for a city of the average size, by size for the others, with
  // the loads its counted trucks call for on top, up to the city's share of a full world. The map that opened at four cities
  // and added one at a time (2026-12-23; freight.openMap) is off with it. followTrucks above still sets the loads a day a
  // truck calls for, the slow wave and the split by trailer.
  "freight.openMap.enabled": false,
  "freight.localFreight.enabled": true,
  "freight.localFreight.homeShare": 0.5,
  "freight.localFreight.floorLoadsDay": 5,
  "freight.localFreight.floorAdds": true,
  "freight.localFreight.fullWorld": 1,
  "freight.localFreight.growthCapPerMonth": 1,
  "freight.localFreight.fallCapPerMonth": 0.25,
  "freight.localFreight.stepLoadsDay": 1,
  "freight.localFreight.openingDays": 30,
  "freight.localFreight.leastPlaces": 5,
  "freight.localFreight.steadyTrucks": 5,
  "freight.localFreight.stock": "called",
  // The dispatcher on cash (2026-12-23). A truck its owner drives that has had no load for the desperation's idle hours is
  // priced on the load's cash cost, not the card's break-even (dispatcher.limits.cashFloor). That cash cost is read as the
  // ledger posts it, the nights' idling and a reefer's unit included (dispatcher.limits.legCash).
  "dispatcher.limits.cashFloor.enabled": true,
  "dispatcher.limits.legCash.enabled": true,
  // The backhaul rule (2026-12-23; dispatcher.backhaul): a truck with no load takes a cheap load toward a market where it
  // waits less rather than sit or run there empty. It binds every AI company, the stand-ins too, and a person's company
  // whose floor order has the cheap way out ticked. The days a load saves weigh twice the desperation's figure for a day.
  "dispatcher.backhaul.enabled": true,
  "dispatcher.backhaul.waitWeight": 2,
  // With the owner in one seat of a team, the owner's draw is the owner's own share of the team's pay, and the other
  // driver's share leaves the company as wages (2026-12-23; labor.owner.drawOwnShare).
  "labor.owner.drawOwnShare.enabled": true,
  // The price level (2026-12-25). A load lost at a hub takes no part in the load-to-truck ratio that prices the next loads
  // (windows.lostMemoryWeight 0), the ratio is held to 2.5 at the top (windows.ratioClampTop), and the base rate is 3.675 FD
  // a mile with a short-haul bonus of 180 FD (rates.baseRatePerMile, rates.shortHaulBonus).
  "windows.lostMemoryWeight": 0,
  "windows.ratioClampTop": 2.5,
  "rates.baseRatePerMile": 3.675,
  "rates.shortHaulBonus": 180,
  // Brokered loads and the lane's floor (2026-12-25). A dispatcher's bid that the lane's floor holds bids at that floor
  // (brokerage.bidAtLaneFloor), the lane's and the market's cleared rates take no clear on a load a person's brokerage
  // posted (brokerage.laneRateSkipsPlayerLoads), and a person's brokerage's post by hand under the lane's floor is refused
  // (brokerage.refusePostUnderFloor).
  "brokerage.bidAtLaneFloor": true,
  "brokerage.laneRateSkipsPlayerLoads": true,
  "brokerage.refusePostUnderFloor": true,
  // Brokered freight where the freight follows each city's trucks (2026-12-30; the figures are economy.config.ts's). Shippers
  // tender a load to a person's brokerage only where a truck its vetting lets take it stands, or comes free, within 150
  // miles of the pickup, one open brokered load for each such truck (brokerage.tenderReach). A brokered load no carrier
  // takes costs its broker brokerRisk.fallOffShare times the part of its pickup city's freight carriers hauled in the past
  // week, 1% of the shipper's pay at the least, and one whose carrier didn't show the whole share (brokerage.fallOffByCity).
  // Standard vetting passes a carrier in its first 30 days once it has delivered three loads, with none it booked and didn't
  // haul (fraud.vetting.standard.orCleanLoads). brokerage.tenderAtSpotLevel stays off.
  "brokerage.tenderReach.enabled": true,
  "brokerage.tenderReach.miles": 150,
  "brokerage.tenderReach.loadsPerTruck": 1,
  "brokerage.fallOffByCity.enabled": true,
  "brokerage.fallOffByCity.leanLoads": 4,
  "brokerage.fallOffByCity.floorShare": 0.01,
  "fraud.vetting.standard.orCleanLoads": 3,
  // A brokered load's pay as its pickup closes (2026-12-30). In the last rounds before its pickup closes (windows.urgencyRounds),
  // a load a shipper tendered to a person's brokerage walks: Book now goes up to the ceiling, and where that ceiling is at
  // least 85% of what the shipper's own load would pay by that round (minPassOn), the shipper pays the brokerage
  // board.rolloverCeilingStep more each round and the ceiling goes up by the same part, with no other limit (overOwn null).
  // A carrier of the same person is paid no more than the ceiling the load was posted at (brokerage.tenderWalk).
  "brokerage.tenderWalk.enabled": true,
  "brokerage.tenderWalk.overOwn": null,
  "brokerage.tenderWalk.minPassOn": 0.85,
  // The dispatcher's clocks and the backhaul run (2026-12-25). The leg reader gives the day's and the week's hours back
  // after a rest (dispatcher.limits.legCash.offDutyClock), the idle clock stops when a truck takes a load
  // (dispatcher.limits.noLoadClockStopsAtTake), and a backhaul run takes a pickup only at its last market and ends when the
  // truck changes fleet (dispatcher.backhaulRunLastHub, dispatcher.backhaulRunEndsOnFleetChange).
  "dispatcher.limits.legCash.offDutyClock": true,
  "dispatcher.limits.noLoadClockStopsAtTake": true,
  "dispatcher.backhaulRunLastHub": true,
  "dispatcher.backhaulRunEndsOnFleetChange": true,
  // A test world's stand-ins (2026-12-25): one that restarts holds its new lease's deposit back from pay
  // (standInRestartDeposit), the month's arrivals count every company that may have a truck again (standInsCapStrict), and
  // their hours without a load run on the no-load clock (standInNoLoadClock, with noLoadClockStopsAtTake above).
  "population.humansOnly.standInRestartDeposit": true,
  "population.humansOnly.standInsCapStrict": true,
  "population.humansOnly.standInNoLoadClock": true,
  // Freight districts (2026-12-25): a market's freight starts and ends where the businesses that ship and receive it
  // stand: a city's sections and its districts by direction, its suburbs and the towns around it, 8,600 places in all
  // (freight.districts; data districts.ts). What a market ships and receives is unchanged.
  "freight.districts.enabled": true,
};

/**
 * 20 levers the live set changed on 2026-12-25, each at its value before that day. 19 the live set first took that day, so
 * their values here are the base config's: the follow rule's least loads and growth cap, its split by trailer and the
 * capacity in the ratio; the price level; the brokered loads' floor rules; the dispatcher's clocks and backhaul run; the
 * stand-ins' rules; the places freight runs between. The 20th, the balance dial's one way under the emission cap, the live
 * set had at true since 2026-11-09, where the base config has false.
 */
export const LEVERS_BEFORE_2026_12_25: Record<string, unknown> = {
  "freight.followTrucks.minLoadsDay": 40,
  "freight.followTrucks.growthCapPerMonth": 0.25,
  "freight.followTrucks.byTrailer.enabled": false,
  "freight.followTrucks.capacityFollows": false,
  "windows.lostMemoryWeight": 1,
  "windows.ratioClampTop": 6,
  "rates.baseRatePerMile": 2.45,
  "rates.shortHaulBonus": 120,
  "brokerage.bidAtLaneFloor": false,
  "brokerage.laneRateSkipsPlayerLoads": false,
  "brokerage.refusePostUnderFloor": false,
  "dispatcher.limits.legCash.offDutyClock": false,
  "dispatcher.limits.noLoadClockStopsAtTake": false,
  "dispatcher.backhaulRunLastHub": false,
  "dispatcher.backhaulRunEndsOnFleetChange": false,
  "population.humansOnly.standInRestartDeposit": false,
  "population.humansOnly.standInsCapStrict": false,
  "population.humansOnly.standInNoLoadClock": false,
  "freight.districts.enabled": false,
  "token.emission.dialOneWay": true,
};

/**
 * 3 levers the live set first took on 2026-12-26, each at its value before that day, the base config's: the company fees,
 * the allowance on FD sold and the team's share held by the Reserve.
 */
export const LEVERS_BEFORE_2026_12_26: Record<string, unknown> = {
  "token.fees.enabled": false,
  "token.exchange.allowance.enabled": false,
  "token.circular.teamToReserve": false,
};

/**
 * 6 levers the live set first took on 2026-12-30, each at its value before that day, the base config's: which loads are
 * tendered to a person's brokerage, what a lost load costs a broker, the clean loads that pass a new carrier, and the walk
 * of a brokered load's pay as its pickup closes, with its two numbers (brokerage.tenderWalk). That
 * day's freight rule (freight.localFreight, with freight.openMap off) is not among them: GAME_RUN_LEVERS and the engine's
 * freight-ways.ts set it.
 */
export const LEVERS_BEFORE_2026_12_30: Record<string, unknown> = {
  "brokerage.tenderReach.enabled": false,
  "brokerage.fallOffByCity.enabled": false,
  "fraud.vetting.standard.orCleanLoads": 0,
  "brokerage.tenderWalk.enabled": false,
  "brokerage.tenderWalk.overOwn": 1,
  "brokerage.tenderWalk.minPassOn": 0,
};

/**
 * A world of the game's companies, as the live levers ran before the world of people's companies (2026-12-23): each lever
 * that switch set, at its value before it (the population dial on, population.humansOnly, freight.workingTrucks,
 * freight.followTrucks, freight.openMap and freight.localFreight off at their base sizes, the dispatcher's cash floor, leg cash and backhaul rule
 * off, the owner's draw in a team as before), and the levers the live set took on 2026-12-25, 2026-12-26 and 2026-12-30 at
 * their values before those days (LEVERS_BEFORE_2026_12_25, LEVERS_BEFORE_2026_12_26, LEVERS_BEFORE_2026_12_30). Applied
 * over the live levers it gives the rules exactly as they were, for the tests and
 * the sim tools of a world of rule bots spread over every hub (the engine's game-run-world.ts, the page's gamerun.ts, the
 * sim's `bots` profile). No world the page runs reads it.
 */
export const GAME_RUN_LEVERS: Record<string, unknown> = {
  "population.dial.enabled": true,
  "population.humansOnly.enabled": false,
  "population.humansOnly.standIns": 20,
  "population.humansOnly.standInsPerMonth": 0,
  "population.humansOnly.standInsCap": 20,
  "population.humansOnly.testTrucksPerHub": null,
  "population.humansOnly.firstBidEases": false,
  "population.humansOnly.standInTrailers": "van",
  "population.humansOnly.standInCashFloor": false,
  "population.humansOnly.standInLeasesAgain": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.followTrucks.opening.enabled": false,
  "freight.followTrucks.perTruckDay": 1.2,
  "freight.followTrucks.band": [0.55, 1.25],
  "freight.openMap.enabled": false,
  "freight.localFreight.enabled": false,
  "dispatcher.limits.cashFloor.enabled": false,
  "dispatcher.limits.legCash.enabled": false,
  "dispatcher.backhaul.enabled": false,
  "dispatcher.backhaul.waitWeight": 1,
  "labor.owner.drawOwnShare.enabled": false,
  ...LEVERS_BEFORE_2026_12_25,
  ...LEVERS_BEFORE_2026_12_26,
  ...LEVERS_BEFORE_2026_12_30,
};

/** A config with the levers applied by path; throws on a path the config doesn't have. */
export function applyLevers(base: EconomyConfig, levers: Record<string, unknown>): EconomyConfig {
  const out = structuredClone(base) as Record<string, unknown>;
  for (const [path, value] of Object.entries(levers)) {
    const keys = path.split(".");
    let node: Record<string, unknown> = out;
    for (const k of keys.slice(0, -1)) {
      if (typeof node[k] !== "object" || node[k] === null) throw new Error(`lever ${path}: no such config path`);
      node = node[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1]!;
    if (!(last in node)) throw new Error(`lever ${path}: no such config value`);
    node[last] = value;
  }
  return out as unknown as EconomyConfig;
}

export const withLiveLevers = (base: EconomyConfig = economyConfig): EconomyConfig => applyLevers(base, LIVE_LEVERS);

/** A config (the live set by default) with a world of the game's companies (GAME_RUN_LEVERS). */
export const gameRunConfig = (cfg: EconomyConfig = withLiveLevers()): EconomyConfig => applyLevers(cfg, GAME_RUN_LEVERS);
