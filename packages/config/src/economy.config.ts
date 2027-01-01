// Every tunable number in LANES lives here. Each value cites the spec section it
// comes from ("§Section"). Values marked "PoC assumption" are not in the spec and
// were chosen to make Phase 0 runnable; tune them in simulation.
//
// Bump `version` whenever any value changes; every sim run records it.

export type Equipment = "van" | "reefer" | "flatbed";
export type TractorTier = "workhorse" | "highwayPro" | "flagship";
export type FacilityType = "warehouse" | "coldStorage" | "factory";

export const economyConfig = {
  version: "0.33.0-phase0.61", // 2026-12-17 (the producer, on Jeff's words of the day: "7% sales + 5% new equipment tax", and his go to continue): 0.30.0, two rules, in the live levers (live.ts): in each look for Book now the human companies' trucks take their turns in one line, the truck that has waited longest for a load first, in place of the order their companies were formed in (dispatcher.limits.fairTurn); and a 5% tax on every new tractor and new trailer, on top of the 7% sales tax, for every company, written into a purchase loan with the price, a company's first new truck free of it and a tractor or trailer owned 84 days and scrapped giving a credit for the next new one (costs.newEquipmentTax); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.29.0-phase0.53 // 2026-12-15 (the producer, on the director's rulings of 2026-12-14 and Jeff's word of the same day to build them): 0.29.0, what companies owe each other, in the live levers (live.ts), for a person's company: a payment between companies is paid from what the payer holds and the rest is held back for the payee (insolvency.paysFromHoldings); a wind-up settles its paper and its lease deposit first, its standing orders wait for the restart, and capital moved to the owner's other company in the 84 days before it is called back (insolvency.windUpSettlesFully, blocksStandingOrders, capitalCallBack); a player's lease is at most 3% of the tractor's value a week and is taken with two weeks' rent held, and a tractor leased in isn't owned (assets.playerLeases.cashBacked, assets.leasedInNotOwned); a hand bid is at least half of the load's Book now, and claims, "clears near" and another person's brokerage read it too (board.handBidFloor, board.handBidLearnFloor, windows.claimsOnBookNow, brokerage.playerCarrierFloor); the pay floor and the notices are every kind of staff's, a poach offer's bonus is held, and severance reads the most paid (labor.payFloorAllStaff, labor.hiring bonusHeld, severanceFromPeak); a tender is accepted when its booking is made, and one released counts as refused (contracts.acceptAfterBooking, releaseCountsRefused); any day on deferred maintenance marks its week (safety.maintenance.deferredAnyDay); a loan in default has a week to be restored at a 5% late fee, the lender holds a truck with a loan on it and takes a defaulted one at its delivery, and a purchase loan can be paid off early (equipmentFinance.purchase.cure, seizeAtDelivery, equipmentFinance.lenderHoldsTruck); and an order's records keep their known fields only (board.knownFieldsOnly, every company's); a bots-only world is the same; a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.28.0-phase0.52 // 2026-12-12 (the producer, on the director's rulings of 2026-12-11; sized on the newcomer's month the same day, economy-0280-first-measure-2026-12-11.md): 0.28.0, the dispatcher books first, in the live levers (live.ts), for a person's company the dispatcher's limits bind: the dispatcher never bids under a load's Book now, and with the order to book between rounds, which the page's first rules now carry at the owner's floor, it books the best load whose Book now pays that floor, every two hours and before a round's bids (dispatcher.limits.bookNowFirst); an idle truck also reads the loads ready by the end of the next day (dispatcher.limits.readyAheadDays 1); a truck on a job is planned from its usual free time and held to what it can make from its latest (windows.planFromUsual); a new company starts with the night's stop in a town (businesses.parking.townByDefault); an order for days off can be called off until the days off start, the lead days take a load that ends no farther from home, and the home rule's run home is posted a round ahead and logged (labor.homeRun callOff, leadNoFarther, noticeRounds 1); and the engine keeps the dispatcher's record (dispatcher.limits.record); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.27.0-phase0.51 // 2026-12-08 (the producer, on Jeff's word of 2026-12-06 to start the dispatcher version at once; sized on the newcomer's month the same week, economy-dispatcher-runs-2026-12-08.md): 0.27.0, the dispatcher's ruleset, in the live levers (live.ts): every company's dispatcher reads the loads within its empty miles of the town the truck stands in (board.scanFromTruck); a player's dispatcher works inside limits the owner sets, pricing on the card's break-even, never under the owner's floor, inside the home region, logging what it did and giving notice before an empty run (dispatcher.limits, with the reach growing to five times the owner's empty miles and never past 800 mi, a human company's empty miles by the road, an owner's own empty-mile figure read at most 800 mi, a new dispatcher's empty miles at 180 and its home region anywhere until the owner picks one, a region measured in road miles between towns); and a leased truck's floor counts the lessor's share only past what is still unpaid of the week's lease minimum (dispatcher.limits.rentCredit); a truck the dispatcher bid on several loads for is awarded, of those it would win, the one its dispatcher ranked first (dispatcher.limits.bestWin). The page's first rules run no truck empty on spec: the dispatcher runs a truck empty only for an owner who ticks the reposition order, and then only to a town where a load pays the truck; a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.26.0-phase0.50 // 2026-12-06 (the producer, on Jeff's call of 2026-12-06 on the economy's money measurements, "Yes, both", sized by the economy the same day, economy-sizing-2026-12-06.md): 0.26.0, a lease costs more and an owned truck costs less to keep (the decision: owning should pay a careful operator more than leasing; the sizing measured the two about level over a first year) and a brokerage's fall-off charge is cut, in the live levers (live.ts): costs.npcLeaseShareOfGross 0.25 (the lessor's share of a leased truck's gross, the base's 0.15 until now), wear.rebuildFd at three quarters (23,625 / 30,000 / 36,000 for 31,500 / 40,000 / 48,000), brokerRisk.fallOffShare 0.07 (0.1 since 0.25.0; the AI brokers' walk line reads it too), windows.coverEveryBroker (the cover rule holds every broker: at a hub whose AI brokers lose a quarter of what they take, a shipper's tender is offered to no broker, a person's brokerage and a carrier's own included, the tally the AI brokers' alone; the brokerage's book names the closed hubs) and brokerage.ownCarrierFloor (a carrier takes a load its own brokerage posted, by Book now, a bid or its dispatcher, only at a pay at or over the lane band's floor, and never a load it passed to that brokerage; the red team's pass); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.6-phase0.49 // 2026-11-16 (the producer, on Jeff's call of 2026-11-15 on broker entry and the director's §3, §16, §21–26 and players-first ruling): 0.25.6, the market renews itself, switched on in the live levers (live.ts): brokerRisk.entry (new AI brokerages enter where brokered freight per trading broker runs over 1.5× the opening's and the AI brokers' margin over 5%, one a week at most, opening 120 days later, from the cap's budget) with its playersFirst parts (a carrier's own new brokerage takes the newest pending entrant's place; the brokers' market on the brokerage screen and in the monthly report; What now?'s hint to open one; the way in shown before it is affordable), brokerRisk.windUpDormant and insolvency.windUpNpcFleets (a dormant AI broker or a failed NPC fleet is wound up and counted once, not restarted), insolvency.retireSettlesFully (a retired company's books settle in full), token.credit.coverageNetsReserve (the credit score sets an overdraft against the Reserve) and detention.fromOpening (detention counts from when the dock could serve the truck), with windows.fullOpenDay held off (its pair raised bankruptcies and lost loads); passed as one ruleset, the gate ten of ten and the newcomer's month held at a day-45 opening (economy-ruleset-0256-gate-2026-11-16.md); a rule change, so the test page's worlds start afresh and the empty live world restarts on it, opening at day 45 (the director's §23). 0.25.5-phase0.48 // 2026-11-15 (the producer, on the director's sprint rulings §15, §18, §19 and §20): 0.25.5, three rules switched on in the live levers (live.ts): insolvency.countReserve (the weekly insolvency check reads cash plus the Reserve and what is settling out of it, so a company with the money in its other drawer is not wound up), windows.windowScale 0.25 ("Deliver by" at a quarter of every commodity's hours, read where the hours are read: the deadline, the appointment inside it and the guide's table) and labor.busToTruck (a driver with no truck rides the bus to an empty seat on a company truck at another hub, sent by the player or by auto-staff before it hires, and a driver let go keeps their hub in the pool for four weeks); passed as one ruleset, the gate ten of ten and the newcomer's month better on 24 seeds (economy-ruleset-0255-gate-2026-11-15.md); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.4-phase0.47 // 2026-11-15 (the producer, on the director's reputation ruling of 2026-11-14 and the red team's L3): 0.25.4, two rules switched on in the live levers (live.ts): reputation.threeParts (reputation in three parts: the safety record, service failures and experience, at the economy's sizes, with the red team's R1 to R3) and token.airdrop.logbook.serviceMilestones (the logbook's on-time milestone reads service failures, and a clean quarter counts windows claims); paired within the spread, the gate ten of ten and the newcomer's month held on 24 seeds (economy-reputation-pair-2026-11-15.md); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.3-phase0.46 // 2026-11-15 (the producer, on the director's sprint rulings): 0.25.3, seven rules switched on in the live levers (live.ts): standing.enabled (standing with a shipper: ten tiers per origin market, perks, first calls, a step down only after two reviews below the floor, a free pass), labor.busHome with labor.truckLessHomeByHub (a driver with no truck away from home rides the bus home and is home only inside the home market), windows.releaseCurrent (the current load may be released before pickup), labor.dueHomePlan (the dispatcher brings a due driver home; a load booked ahead goes first), assets.handOverAtTruck (a bought truck is handed over where it stands) and labor.coDriversCount (the home rules read a co-driver too); paired within the spread; a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.2-phase0.45 // 2026-11-15 (the producer, on the red team's sprint pass and the director's sprint ruling §10): 0.25.2, three fixes switched on in the live levers (live.ts): windows.claimsInFull (every windows claim posts in full from the carrier, like any bill; only the part paid to a player poster is held to what the carrier had, cash and Reserve and what is settling, and the rest goes to the sink), windows.spoilAfterDeadline (a perishable spoils only a day or two past "Deliver by": produce and dairy 24 h, meat 36, frozen and pharmaceuticals 48) and safety.hotLoads.premiumFromArrival (a hot load's kept premium reads the arrival at the receiver); paired within the spread; a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.1-phase0.44 // 2026-11-14 (Jeff: "push everything"): 0.25.1, the director's three rulings from the 0.25.0 replays switched on in the live levers (live.ts): windows.oneDeadline (the reputation mark, the late Miles factor and a hot load's kept premium read "Deliver by", the old due time and the early Miles bonus retire), labor.homeAtOnce (a driver due home inside the 150-mile home market starts the days off at once) and labor.homeNeedsDispatcher (with the dispatcher off the game never drives a truck home); paired within the spread, the gate ten of ten (studio/reviews/economy-rulings-0251-pair.md); a rule change, so the test page's worlds start afresh and the empty live world restarts on it. 0.25.0-phase0.43 // 2026-11-13 (Jeff, 2026-11-12: "this bundle"; 2026-11-13: "Let's go with 1", windows in and the brokers' fall-off charge at 10%): 0.25.0, one bundled ruleset switched on in the live levers (live.ts): delivery windows (windows.enabled: a pickup window and a delivery deadline on every load, the urgency walk, the lost-load memory, claims for late, no-show and cancelled loads), the 1% settlement fee (token.settlementFee.enabled), the expedite (assets.expedite.enabled), the director's three rules (labor.homeTimeHolds, labor.pastDueRefuses, labor.seatPaidDrivers), a night in town mid-leg (businesses.parking.stopInTownMidLeg), the clears-near figure as a ratio to the reference (freight.clearsNear.ratio), a hired driver's days off kept whole (labor.daysOffFull) and a broker's fall-off charge at 10% (brokerRisk.fallOffShare 0.1); passed by the ten-seed gate ten of ten (studio/reviews/economy-bundle-0250-gate.md, economy-days-off-pair.md, economy-broker-viability.md) and by the red team's bundle pass; a rule change, so the test page's worlds start afresh; the live world keeps 0.24.0-phase0.40 until its restart on this ruleset. 0.24.1-phase0.42 // 2026-11-12 (Jeff: "Do it all"): 0.24.1, nine rules switched on in the live levers (live.ts): labor.sendHomeToWork, labor.turnWhileEmpty, board.bidReachFromTown, businesses.parking.stopInTown, leverage.localHoldHandBids, equipmentFinance.purchase.collateral.enabled, usedMarket.npcLot.startersFromStock, assets.swapAtNextIdle, ledger.capitalNotSpending; each built behind its switch, paired by the economy and passed by the red team (studio/DECISIONS.md, 2026-11-09 to 2026-11-10); a rule change, so the test page's worlds start afresh; the live world keeps 0.24.0-phase0.40 until its restart on this ruleset. 0.24.0-phase0.41 // 2026-11-09 (the producer): cross-engine determinism (backlog item 11): the road network is built with dmath's dcos, so Chrome and Safari replay one world; the lanes move in the last bit (Cincinnati–Louisville 97 → 98 miles), so a world started before it replays differently and the test page's worlds start afresh; no rule changes; the live world keeps 0.24.0-phase0.40 (its page pinned at 6f1a397) until its next restart, which carries the fix. 0.24.0-phase0.40 // 2026-11-09 (Jeff: "Approved on all 3. Go"): the emission cap switched on in the live levers (token.emission; studio/reviews/economy-emission.md §16): the NPC shippers' pay on a monthly budget refilled from the trailing 90 days' sinks net of the other faucets plus a flat subsidy of 5M a month (the published supply curve, 271M by year 4), volume cut before rates, the balance dial one-way under the cap; passed by the ten-seed gate at its calibration from the first ten seeds (band 0.84–1.00 from year 4; carriers 72% of the twin's at year 3 and 75% at year 4) ten of ten. Also on: a driver sent home while the truck is moving (labor.sendHomeWhileMoving) and the board's "usually clears near" weighted by time (freight.clearsNear.halfLifeDays 1). The live world restarts on it. 0.23.0-phase0.39 // 2026-11-08 (the producer): a bot the population dial retires leaves the market for good (solvency.ts settleRetired, population.ts retireCompany; the red team's leak): settled, written off and never restarted; a rule change on the live levers (the dial is on), so the test page's worlds start afresh; the cap stays off and the live world keeps 0.23.0-phase0.38 until its next restart. 0.23.0-phase0.38 // 2026-11-04 (Jeff: "fix them all now"): the five diaries' batch: the reserve's lift on NPC rates capped at 0.8 (the week-one boom, studio/reviews/economy-boom.md), detention at a closed dock past 2 free hours (60 FD/h, 8 h a stop), lateness from arrival at the receiver (docks.lateFromArrival); the owner's draw stays (0.22.0); the live world restarts on it. 0.22.0-phase0.37 // 2026-11-04 (Jeff: "pay it to myself"): the owner's draw stays with the company (labor.owner.drawStays, on in live.ts); the live world keeps 0.21.0 until its next restart. 0.21.0-phase0.36, Restart (2026-11-03): the diary 3/4 bump (studio/reviews/economy-player34.md, live.ts): a ceiling is a ceiling (R17), the pay floor and drivers who quit (R16), the board at a 1.2 ceiling with a short-load cap and the season table on rates (R11), R12's hours with the 70-hour clock and the 34-hour restart, compliance with teeth and a year's probation (R18), the dispatcher and auto-staff off until the player chooses (R1, R8), the double pledge closed and Equipment Finance shut with the pools, a fleet's lot rig in a week; the brokerage on, both premiums halved, the Reserve at thirteen weeks, cash now at 8% plus 0.1% a day to 3%; levels as 0.20.2

  // §World, map and time
  time: {
    gameMinutesPerDay: 1440,
    weekdayOfDay0: 0, // the calendar's day 0 is a Monday (docks' business hours)
    realHoursPerGameDayLive: 6,
    daysPerSeason: 365,
    daysPerMonth: 30,
    boardRoundHours: [6, 18] as const, // two rounds per in-game day
    simRealMsPerGameDay: 60_000, // sim mode pacing: 1 in-game day per real minute
  },

  // §Summary — hours of service
  hos: {
    drivingHoursPerDay: 11,
    avgMph: 50, // the nominal pace; on the road each route's own speed applies (roads.routing.mph), ≈ 550–630 miles a day
    // "Automatic reset": the duty day opens when a truck first rolls and resets
    // 24 in-game hours later. No 14-hour window or 70-hour rule (spec: no other rules).
    dutyDayHours: 24,
    // R12 (the director, diary 3): the 11 hours reset only after restHours off duty, a break of breakMinutes after
    // breakAfterHours of driving, both on duty and not driving. 0 keeps today's rule (the 24-hour reset, no break);
    // the economy sets 10, 30 and 8 in the bump with the ruleset change.
    restHours: 0,
    breakMinutes: 0,
    breakAfterHours: 8,
    // R12's weekly clock (economy-player34.md stage 2): a driver may drive cycleHours since their last restart of restartHours
    // off duty in a row (a team truck twice that), the 70-hour rule with its 34-hour restart, counted in driving hours. On
    // falsified logs a company drives through it, and each day past it goes on the hidden log. 0: no weekly clock (today).
    cycleHours: 0,
    restartHours: 34,
  },

  // PoC assumption (from Jeff): dock time at each end, on duty but not driving
  dwell: {
    loadMinutes: [60, 120] as const,
    unloadMinutes: [60, 120] as const,
  },

  // The trailer pass (Jeff, 2026-10-30): what pulling each trailer is like from the cab.
  equipmentOps: {
    enabled: false,
    // A reefer's unit burns diesel while it is loaded: on the road (its gallons an hour at this pace, per
    // loaded mile), through the night, and while it waits at a dock.
    reeferUnitGalPerHour: 0.8,
    reeferUnitMph: 50,
    nightHours: 10,
    // Flatbed: chains, straps and tarps at the shipper, untarping at the receiver, and an open deck in the
    // weather: a damage claim at these odds, more in a northern winter, less with a skilled driver.
    flatbedSecureMinutes: [60, 120] as const,
    flatbedUntarpMinutes: [30, 60] as const,
    flatbedDamageOdds: 0.03,
    flatbedDamageWinterGain: 2,
    flatbedDamageShare: 0.1,
    // Weight: a loaded trailer burns more per mile than an empty one, and climbs harder.
    loadedFuelMult: 1.05,
    emptyFuelMult: 0.8,
    loadedClimbMult: 1.3,
    emptyClimbMult: 0.6,
    // Drivers earn more per mile on the harder freight.
    driverPayMult: { van: 1, reefer: 1.05, flatbed: 1.12 } satisfies Record<Equipment, number>,
  },

  // Receiving and shipping hours (Jeff, 2026-10-30): cold chain, and the dry food that goes to the same
  // distribution centers, by appointment at any hour; other dry van first come, first served in weekday
  // business hours; flatbed in daylight. A truck early for its slot, at a closed dock, or past its slot
  // (the next one comes hours later) waits at the gate, on the clock. The receiver's hours move the due
  // time; a missed slot does not. Weekdays count from time.weekdayOfDay0.
  docks: {
    enabled: false,
    appointmentCommodities: ["grocery", "beverages", "parcels"] as string[],
    byEquipment: { reefer: "appointment", van: "fcfs", flatbed: "daylight" } satisfies Record<Equipment, string>,
    appointment: { leadMinutes: 180, earlyMinutes: 120, graceMinutes: 120, nextSlotHours: [4, 10] as const },
    // Dry van first come, first served (Jeff, 2026-10-31): the bigger docks, the distribution centers,
    // ship and receive around the clock; the rest keep weekday business hours, 7am to 7pm. The places
    // whose dry-van docks never close are the biggest by dry-van freight, until they cover this share
    // of all dry-van stops.
    hours: {
      fcfs: { open: 7, close: 19, days: [0, 1, 2, 3, 4] as number[] },
      daylight: { open: 6, close: 18, days: [0, 1, 2, 3, 4, 5] as number[] },
    },
    fcfsAroundTheClockShare: 0.5,
    // The trucker's diary (2026-11-04): a truck that reached the receiver before its appointment and was held by a
    // closed dock is on time. true: lateness counts from the truck's arrival at the receiver; false: from the end of
    // its unloading, dock wait included, as before.
    lateFromArrival: false,
  },
  // Detention (the trucker's diary, 2026-11-04): past `freeHours` waiting at a closed dock (docks.ts pickupWait, and the
  // receiver's own hours in deliveryWait; never an early arrival or a missed slot, which are the carrier's), the poster
  // pays the carrier `fdPerHour` an hour, at most `maxHours` a stop, settled with the load. An NPC shipper's or broker's
  // comes from where its freight pay does; a player's brokerage or shipper pays it. Sizes for the economy to set.
  // `fromOpening` (the red team's 0.25.6 figures, outside the pass): the free and the paid hours count from the later of
  // the arrival and the dock's opening, so a night at a shut first-come dock pays nothing ("never an early arrival"). Every
  // detention wait the engine has is a shut first-come dock's, so on, detention pays only past an opening. Off: from the
  // arrival, as before.
  detention: { enabled: false, freeHours: 2, fdPerHour: 60, maxHours: 8, fromOpening: false },

  // Cargo theft (Jeff, 2026-10-30; the EVE plan's risk for reward). A loaded truck asleep is the target:
  // the night's odds, times where it sleeps (`parking`: the shoulder worst, a public rest area, a truck
  // stop's security best), times the hotspot it is near (CargoNet's: Southern California, Texas,
  // Georgia, Florida, Illinois, Tennessee, New Jersey; `mult` at the hub, fading to 1 at `radiusMi`),
  // times what is aboard (the commodity's value over `attractBaseFd`, within `attractRange`). A theft
  // loses the load: the carrier pays the cargo deductible and is not paid; a pool-written policy pays the
  // rest of the cargo's value, a sink; the truck goes on empty after the police report. Shippers pay for
  // the risk in the rate (a lane premium per point of risk, a premium on high-value loads), and insurers
  // price a fleet by where it sleeps (the average exposure of its nights against `insuranceRefExposure`).
  theft: {
    enabled: false,
    // Two gaps (Lanes Graphics' review, 2026-10-31), off until the next rules bundle: a cargo theft counts toward
    // the insurance market's loss ratio, as crash claims do (so theft raises everyone's premiums), and a loaded
    // truck that waits out a night at a closed dock is exposed to thieves (and a hired crew) at the receiver's
    // risk, at `dockWaitParking` (a rest area's 1: in the open, near the gate).
    claimsMoveMarket: false,
    dockWaits: false,
    dockWaitParking: 1,
    oddsPerLoadedNight: 0.001,
    parking: { shoulder: 3, restArea: 1, truckStop: 0.35 },
    hotspots: [
      { hub: "ONT", mult: 3, radiusMi: 120 },
      { hub: "LAX", mult: 3, radiusMi: 80 },
      { hub: "DAL", mult: 2, radiusMi: 100 },
      { hub: "HOU", mult: 2, radiusMi: 90 },
      { hub: "LRD", mult: 2, radiusMi: 60 },
      { hub: "ATL", mult: 2.2, radiusMi: 100 },
      { hub: "MIA", mult: 2.5, radiusMi: 90 },
      { hub: "JAX", mult: 1.6, radiusMi: 60 },
      { hub: "CHI", mult: 2, radiusMi: 100 },
      { hub: "MEM", mult: 2, radiusMi: 80 },
      { hub: "EWR", mult: 1.8, radiusMi: 80 },
    ],
    attractBaseFd: 60_000,
    attractRange: [0.4, 4] as const,
    reportHours: 6,
    ratePremiumPerRisk: 0.03,
    highValuePremium: 0.02,
    exposurePerNight: 0.02,
    insuranceWeight: 0.3,
    insuranceRefExposure: 1.3,
    insuranceClamp: [0.85, 1.5] as const,
  },

  // Adversaries (sim only; TODO.md step 2, the degen and bear-case batches): the crowd the rational bots
  // never were. Farmers are this share of the bot owner-operators and newcomers: they haul to keep their
  // airdrop slices, cut corners, claim early, sell everything they can every week whatever the price,
  // never grow, and quit some months after launch (selling their trucks and their FD). Sybil clusters
  // are one actor across many free-path wallets, farming like the rest and then selling every wallet at
  // its daily limit every day. Speculators are wallets outside the game (role "holder": no trucks, no
  // costs): momentum traders buy a week's rise and sell a week's fall; a listing-day crowd buys in the
  // launch week and sells on a stop-loss or after a few weeks; a whale buys big the day after launch and
  // sells at its daily limit once it has doubled, or after a while.
  adversaries: {
    enabled: false,
    farmerShare: 0,
    farmerQuitDays: [180, 360] as const,
    sybil: { clusters: 0, wallets: 8 },
    momentum: { wallets: 0, usdMedian: 2_000, lookbackDays: 7, buyAfterRise: 0.15, sellAfterFall: 0.1, buyShare: 0.5 },
    crowd: { wallets: 0, usdMedian: 200, holdDays: [14, 60] as const, stopLoss: 0.25 },
    whale: { usd: 0, sellAfterGain: 1, sellAfterDays: 90 },
    // The speculators hold FD in wallets, never in the game (2026-11-01): their buys and sales meet the pool alone
    // (its own fees, the launch fee), none of the bridge's rules. Off: they trade as game accounts, as the batches
    // before v51 had them.
    onChain: false,
  },

  // Design proposal (Jeff, 2026-10-28): the real road network (packages/data/src/roads.ts, from
  // Natural Earth). Lanes are routed along interstates and US highways; tolls are charged where
  // the road is a toll road (priced by state at real per-mile truck rates); two-lane highways are
  // slower and riskier, more so in winter up north.
  roads: {
    routing: { mph: [58, 42] as const, highwayStopHours: 0.05, timeValueFdPerHour: 120 },
    crashHighwayMult: 1.6, // crash odds on a two-lane highway vs an interstate
    // Winter weather: from December to February, risk rises with latitude north of 36° (×1 at 36°, up to the gain at 49°).
    winter: { months: [11, 0, 1] as const, fromLat: 36, toLat: 49, gain: { interstate: 0.35, highway: 0.9 } },
    tollsInRates: true, // shippers pay tolls in the reference rate, like a fuel surcharge
    // Terrain (Jeff, 2026-10-29/30, Phase A): elevation along the road (data/elevation.ts, a 0.1° grid) gives
    // every route its climb, its miles on grades over `mountainGrade`, and its miles above `passElevM`.
    // Climbing burns `fuelGalPerClimbM` gallons a meter (~7 per thousand meters; shippers pay it in the
    // rate like tolls when `inRates`), grades slow trucks to `mountainMph`, the share of a leg on grades
    // raises breakdowns and crashes, and in winter a pass can close for a few hours (a chain law).
    terrain: { enabled: false, fuelGalPerClimbM: 0.007, mountainGrade: 0.03, mountainMph: 30, breakdownPerMountainShare: 0.5, crashPerMountainShare: 0.3, passElevM: 2000, closureOddsPerPassMi: 0.001, closureHours: [4, 12] as const, inRates: true },
  },

  // §World, map and time — lanes
  map: {
    maxLaneMiles: 1500,
    minLaneMiles: 60, // PoC assumption: skip trivial same-metro pairs
    circuity: 1.2, // only for a hub pair the road network doesn't connect (none today); lanes run on real road miles
    nearbyRadiusMi: 150, // §Rates — load-to-truck ratio radius
  },

  // §Load board
  board: {
    scoreWeights: { price: 0.55, reputation: 0.25, deadhead: 0.2 },
    deadheadScaleMi: 150,
    // Standing orders price in the empty miles expected after delivery: reloadDeadheadMi ÷ the
    // destination's reload odds, clamped, at this weight.
    reloadDeadheadMi: 60,
    // When a market can't reload a truck, the expected empty run is the way out of it: up to the
    // distance to the best market in reach (Miami → Atlanta ≈ 690 mi), not a token 250 (Jeff, 2026-10-29).
    reloadDeadheadClamp: [20, 800] as const,
    // Dispatchers look a few loads ahead: a destination whose load-to-truck ratio beats the national
    // average is worth this much per load of ratio, discounted per load out.
    lookaheadFdPerRatio: 300,
    lookaheadDiscount: 0.6,
    reloadWeight: 1, // the whole expected empty run (0.35–0.5 led to more failures in the 10-seed runs)
    // Design decision (Jeff, 2026-10-29): freight is hauled only by AI and player carriers; no NPC
    // carrier ever takes a load off the board. A load nobody takes rolls with its ceiling up this
    // much a round (was 5%: shippers get desperate sooner), its appointment moved back a round,
    // until a carrier takes it or the shipper gives up after giveUpAfterRounds (five days) and the
    // freight is lost: no haul, no pay. Open loads pile up where trucks are scarce, which lifts the
    // load-to-truck ratio and so every new posting there: the market, not a fallback, sets the price.
    rolloverCeilingStep: 0.1,
    giveUpAfterRounds: 10,
    // Design decision (Jeff, 2026-10-28): a counter above the poster's ceiling is still taken, up to
    // ceiling × this, but only when nobody offers within the ceiling — so a hot market still covers.
    overCeilingMax: 1.5,
    // R17 (the director's triage of diary 4; economy-player34.md stage 1): a ceiling is a ceiling. With this on, the engine refuses
    // a bid above the load's ceiling ("above the ceiling, {rate}") instead of letting it win when nobody bids under. The R17
    // package is this on and overCeilingMax at 1 (the dispatcher then bids at the ceiling when its margin would go over).
    refuseOverCeiling: false,
    // One reach for a load taken by hand (the gamer's diary, 2026-11-09: a bid refused "more than 300 miles empty" on a
    // 243-mile pickup that Book now took). Off: a bid by hand measures market to market (hubMiles), Book now from the
    // truck's own town to the pickup (placeMiles). On: both from the truck's town to the pickup, the miles the card shows
    // and the dispatcher prices by (actions.ts place_bid, book_load).
    bidReachFromTown: false,
    // The dispatcher's scan from where the truck stands (the dispatcher's ruleset, item A). On: a truck's sealed bids and
    // book-now read every open load of its trailer whose pickup is within the order's empty-mile limit of the town the
    // truck stands in (or will be free in), whichever market the load files under (standingOrders.ts scanMarkets). Off: the
    // markets within the nearby radius of the truck's market, cut at the limit plus commodities.placeSlackMi, as before.
    // Every company's dispatcher, the AI's too.
    scanFromTruck: false,
    // A human company's empty miles to a pickup by the road (the dispatcher's batch F). On: wherever a human company's
    // truck-to-pickup miles are read to price, refuse or show (its dispatcher's bids and book-now, the card's break-even,
    // its hand bookings, bids and tenders, the sitting truck's tests), they are the road's (world.ts emptyMiles,
    // placeLegMiles), the miles the truck then drives and pays for. The dispatcher's scan keeps the quick estimate as its
    // bound, and the clearing scores every bid's deadhead on the estimate, a human's as a bot's. Off, and for every AI
    // company: the estimate (great circle × 1.2), as before.
    roadMilesHuman: false,
    maxBidsPerTruckPerRound: 12, // PoC assumption: performance bound
    freeStandingOrders: 5,
    // knownFieldsOnly (the producer's brief of 2026-12-14, engineering part 1 of the next ruleset): an action's records are
    // kept with their known fields only. set_standing_orders stores each rule built afresh from its checked fields, nested
    // records and lists included (world.ts knownOrders), sharing no object with the action; world.ts invalidOrders takes a
    // reposition rule's target in exactly one of its forms, its hub id a hub of the network, and refuses a second floor,
    // home region, home-time or contracts rule in a list; stake_fd's roll is a boolean or left out (actions.ts badInput).
    // Every company's, the AI's too. Off: the list is stored as sent and checked as before. Optional in the type, so a
    // config written before it reads as off.
    ...({ knownFieldsOnly: false } as { knownFieldsOnly?: boolean }),
    // handBidFloor (the director's ruling 4 of 2026-12-14), for a person's company: a hand bid (actions.ts place_bid) is at
    // least this share of the load's Book now when it is placed; a load with no Book now price takes no floor. Book now
    // only rises through the rounds, so a bid placed at or over it stays over it. 0 (and absent): no floor.
    ...({ handBidFloor: 0 } as { handBidFloor?: number }),
    // handBidLearnFloor (the director's ruling 4 of 2026-12-14), for a person's company: when its hand bid clears in the
    // round (board.ts clearRound) under this share of the load's Book now, "clears near" (freight.ts noteClear) and the
    // brokerages' lane and hub rates (brokerage.ts onAssign) learn this share of Book now as the clear; the load's pay is
    // the rate won. 0 (and absent): they learn the rate won.
    ...({ handBidLearnFloor: 0 } as { handBidLearnFloor?: number }),
    // PoC assumption: board fee paid by players who post freight (brokers and player
    // shippers), on what the freight pays them (§Circular economy — sinks)
    posterFeePct: 0.03,
  },

  // Design decision (Jeff, 2026-10-28): every load carries a book-now price the poster sets
  // next to the sealed-bid round. Take it and the load is yours at once; bid below it and wait
  // for the round (a bid never pays more than the book-now). Brokers fish: in a truck-heavy
  // market the price opens low and steps up each round the load sits; in a tight one it opens
  // near the ceiling. Who blinks is desperation: idle time and a driver's days from home.
  bookNow: {
    // Opening price as a share of the reference rate, by the origin's load-to-truck ratio
    // (piecewise linear between the points; never above the ceiling).
    openAtRatio: [
      [0.5, 0.88],
      [1, 0.98],
      [2, 1.1],
    ] as const,
    stepPerRound: 0.12, // unfilled: the poster raises it 12% a round (the ceiling moves 10%)
    // R11 (economy-player34.md stage 2): with a number here, an unfilled load's book-now walks from where it opened to the
    // ceiling over this many rounds instead of the 12% step, so it reaches the ceiling only on a load that has waited.
    // 0: the step, as today.
    towardCeilingRounds: 0,
    autoEveryHours: 2, // dispatchers look for book-now loads this often
    desperation: {
      idleHours: 24, // idle this long and a dispatcher takes anything that covers costs (Jeff, 2026-10-29: never let a truck sit past a day); for a human company with the dispatcher's limits or reach on, on its no-load clock
      awayAfterDays: 14, // a driver this long from home starts to count…
      awayDays: 14, // …and is fully desperate this many days later
      atHomeMult: 0.5, // sitting at home is half as pressing: no per diem, the driver is home
      // A desperate truck takes a backhaul below break-even to reach a better market: up to this share
      // below, when the destination's load-to-truck ratio beats where it sits by betterBy.
      belowBreakEven: 0.12,
      betterBy: 1.1,
      // Nothing bookable for this many rounds: run empty to the market where the days saved waiting are
      // worth more than the empty miles. A carrier's wait at a market is 1 ÷ its effective load-to-truck
      // ratio (a visitor sees only the share not held for locals), days; sitting costs opportunityFdPerDay.
      repositionAfterRounds: 2,
      repositionWithinMi: 800,
      opportunityFdPerDay: 400,
      maxWaitDays: 10,
    },
  },

  // Design decision (Jeff, 2026-10-28): shipper leverage. The more trucks a market has per load,
  // the more its shippers work exclusively with carriers based nearby: a share of each market's
  // loads is tendered to local carriers only for their first round. Carriers that turn down
  // contract tenders lose that access for a while.
  leverage: {
    localShareAtBalance: 0.5, // share of loads tendered local-first when loads and trucks balance…
    localShareSlope: 0.35, // …minus this × log2(load-to-truck ratio): Miami (0.5) ≈ 85%, a tight market (2) ≈ 15%
    localShareClamp: [0.1, 0.9] as const,
    localRounds: 1, // rounds a local-first load is held for local carriers
    // The hand bidder's round (the economy's locals-first look, 2026-11-09; Jeff's yes, the director's line): a locals-first
    // load opens to every dispatcher and bot at the clearing after its hold, but a visitor's bid by hand was refused in the
    // interval before it, so a player's first clearing came a round after the bots'. On, place_bid accepts a hand bid on
    // it in the last round of its hold and holds it for the opening clearing (manualRoundBids re-checks mayTake there, so a
    // local who books it first still takes it). Earlier in the hold, refused as before. The bots' paths don't change.
    localHoldHandBids: false,
    unreliableDays: 30, // a carrier that turns down tenders is passed over by local shippers this long
  },
  // Contracts: local shippers offer local carriers a weekly volume on a lane at a fixed rate for a term.
  contracts: {
    // Direct shipper freight (Jeff, 2026-10-31): no contract offers without a sales rep on staff, who carries
    // `labor.managers.sales.contractsEach` of them; a carrier holds contract volume only up to what its own
    // trucks can haul (`loadsPerTruckWeek` each); each contract locks a performance stake of `stakeWeeks` of
    // its freight, slashed to make the shipper whole when a tender is turned down (what moving it at spot cost
    // over the contract, plus `failFee` of the load), and back at the end of the term. Off: the 0.18 contracts.
    direct: { enabled: false, loadsPerTruckWeek: 2, stakeWeeks: 2, failFee: 0.1 },
    termDays: 91,
    offerDays: 7, // an offer stands this long
    tenderHours: 12, // a tender waits for the carrier until the next round
    maxPerCompany: 2,
    offerShareOfLocals: 0.3, // at a balanced market this share of local carriers gets an offer a week (× 2 × local share)
    loadsPerWeek: [1, 3] as const,
    rateVsIndex: 1.0, // contract rate against the market's trailing contract level (what brokers get)
    acceptanceAdjust: 0.2, // acceptance is a moving average with this weight on each tender
    afterTenders: 4, // no judgment before this many tenders
    cutBelow: 0.85, // below this acceptance the shipper cuts a load a week and talks to the other shippers
    renewAbove: 0.9, // at least this to be offered a new term
    newcomerBoost: 1.3, // a local carrier holding no contract ranks this much higher for the next offer
    // R18 (economy-player34.md stage 3): a carrier rated Conditional or Unsatisfactory gets no new offer and no
    // renewal, and can't take an offer it holds; a contract already running runs out its term. false: a rating doesn't
    // touch contracts, as today.
    closedToBadRating: false,
    // acceptAfterBooking (the director's ruling 6b of 2026-12-14), for a person's company: a tender is accepted when its
    // booking is made. The accept_tender order (actions.ts) and the dispatcher's tenders (board.ts autoBook) run the
    // tender's checks (contracts.ts acceptTender, closing nothing), then the booking (board.ts bookLoad), which records the
    // acceptance and closes the tender only once its own checks pass. A booking refused leaves the tender open as it was,
    // nothing recorded. A bot's tenders are unchanged. Off: the acceptance is recorded and the tender closed before the
    // booking, as before. Optional in the type, so a config written before it reads as off.
    ...({ acceptAfterBooking: false } as { acceptAfterBooking?: boolean }),
    // releaseCountsRefused, for a person's company: a load its contract's carrier accepted as a tender and then released
    // before pickup, or did not show for, counts as that tender refused (contracts.ts tenderReleased, from windows.ts
    // releaseLoad and noShow): one acceptance less, the tenders as they were, the contract's and the carrier's acceptance each
    // down by the weight the acceptance added (acceptanceAdjust), never under 0; and the stake slashed as for a refusal
    // (rejectTender), less the claim charged for the release or the no-show, never under 0, the contract ending as for a
    // refusal when the stake is spent. Once per load. A release a breakdown forced, one answering the breakdown's ask, or a
    // no-show with that ask unanswered is not counted. A bot's tenders are unchanged. Off: the claim alone, the acceptance kept. Optional in the type, so a
    // config written before it reads as off.
    ...({ releaseCountsRefused: false } as { releaseCountsRefused?: boolean }),
  },

  // Standing with a shipper (the director's ten tiers, studio/reviews/director-standing-10.md and director-standing-final.md;
  // the economy's sizes, economy-standing.md; standing.ts). One scorecard per carrier and origin market ("Standing with
  // Dallas shippers"), from that market's NPC direct and contract loads only (a broker's, a player shipper's or a re-post
  // build none). Reviewed weekly, one tier at most; decay after `decayWeeks` without a load. Off: no scorecard, no perk,
  // the board and the docks as before.
  standing: {
    enabled: false,
    windowDays: 180, // the scorecard's trailing window
    // Loads in the window (each by its miles, min(1, miles / fullLoadMi), so a 50-mile hop counts a tenth: the red team's
    // S2; a contract load `contractWeight` times that; net of the hits below) and the on-time share (as the game counts it:
    // by onTimeBy) each tier needs, tiers 1 to 10; 0, none.
    loadFloors: [0, 1, 2, 3, 5, 7, 10, 14, 20, 30] as const,
    onTimeFloors: [0, 0, 0.7, 0.7, 0.75, 0.75, 0.8, 0.8, 0.85, 0.9] as const,
    contractWeight: 2,
    fullLoadMi: 500,
    // Fixed hits in the window, in loads: a cargo claim (spoiled or damaged), a no-show and a release two, a late
    // delivery one. A first call passed or let lapse is none (the director's sprint §14: shippers call first the carriers
    // who take their calls, by the share they took, instead); a figure here would net it again.
    hits: { claim: 2, noShow: 2, release: 2, late: 1, declinedFirstCall: 0 },
    // The director's sprint §13 (the flicker): a review that finds a scorecard below its tier's floors puts it on notice
    // for this many reviews before the step down; back at the floors, it comes off. 0: a step down at once. A step up
    // still comes at the first review that meets the next floor, and the eight-week decay keeps its own rule.
    noticeReviews: 1,
    decayWeeks: 8, // this long without a load costs a tier, and again each time after, down to tier 1
    decayWarnWeeks: 7, // the warning a week before
    trendReviews: 4, // rising, steady or slipping, from this many reviews
    // The milestones (the tier each perk opens at) and their sizes.
    perks: {
      dockTier: 3,
      dockMinutes: 30, // off the dwell at each of the market's docks
      netTier: 5,
      netDays: 15, // the market's direct paper falls due in this many days (the factor's discount scales with it)
      firstCallTier: 7,
      firstCallLifeHours: 24, // only loads with this much life left after the first call's round
      firstCallReachMi: 150, // a truck within this of the market (and, under windows, one that can make the load)
      // The most of a market's direct loads posted in a round that go to first call (the red team's S3: the locals-first
      // hold protects newcomers; the pair reads a newcomer's month and turns this down if it falls). 1: every eligible one.
      firstCallMaxShare: 1,
      contractTier: 9, // contract offers at the market go to these carriers first
      dedicatedTier: 10,
      // The dedicated-lane offer: a contract on the carrier's busiest lane from the market, with the direct freight's
      // stake and failure fee (contracts.direct) whether or not direct freight is on. Unsized by the economy: placeholders.
      dedicated: { loadsPerWeek: 3, termDays: 182, reofferDays: 28 },
    },
  },

  // Places and commodities (DESIGN-PLACES.md): every load is a commodity between two places,
  // with a delivery appointment; perishables delivered past their spoil time are a total loss.
  commodities: {
    spoilClaimShare: 0.5, // the carrier's cargo claim on a spoiled load, as a share of cargo value
    placeSlackMi: 150, // markets this far beyond a dispatcher's empty-mile limit are still scanned (a place can be nearer than its hub)
  },

  // Design decision (Jeff, 2026-10-28): driver fatigue. More than three weeks on the road
  // builds fatigue that touches everything; five days off at home resets it, and extra days
  // off bank a small buffer. A day over ten driving hours builds it too, more for every
  // consecutive long day. Fatigue raises crash odds, slows the truck, and wears morale.
  fatigue: {
    roadDays: 21,
    roadPerDay: 0.03, // per day past roadDays, growing by the weeks out
    longDayHours: 10,
    perHourOver: 0.01, // per driving hour past longDayHours: a legal 11-hour day barely registers, a 15-hour one does…
    consecutiveMult: 0.25, // …×(1 + this × consecutive long days before today, up to consecutiveCap)
    consecutiveCap: 6,
    recoverPerDay: 0.01, // every day, before the day's build-up: steady legal driving holds near zero
    restDayOnRoad: 0.05, // a day off away from home
    recoverAtHome: 0.1, // a day off at home short of a full reset
    resetDays: 5, // off at home this long: fatigue 0
    bufferPerExtraDay: 0.5, // each day off past the reset banks this much fatigue absorbed later
    bufferMax: 3,
    crashMult: 2, // crash odds × (1 + this × fatigue)
    paceLoss: 0.1, // speed × (1 − this × fatigue)
    moralePerDay: 0.02, // morale lost per day at fatigue 1 (scaled from 0.5 up)
    tiredAt: 0.5, // the client and the notices call a driver tired from here
    // Home time routing: a driver due home takes loads that get the truck closer, and runs empty only when near.
    homeward: { closerByMi: 100, deadheadWithinMi: 400, deadheadAfterRounds: 4 },
  },

  // §Load board — freight sources
  freight: {
    npcBrokerOnlyShare: 0.5,
    // PoC assumption: national freight demand per round, sized so the default sim
    // population (~1,500 trucks at ~0.5 loads/day after HOS and dock time) can haul
    // most of it, with NPC carriers covering thin hubs.
    baseLoadsPerRound: 420,
    equipmentShare: { van: 0.6, reefer: 0.22, flatbed: 0.18 } satisfies Record<Equipment, number>,
    destDistanceDecayMi: 900, // PoC assumption: destination weight ∝ exp(-miles/decay)
    inboundPull: 0.5, // PoC assumption: how strongly weak-outbound hubs attract inbound freight
    deliverySlackMinutes: 720, // PoC assumption: due = HOS transit + dock time + 12h
    earlyThresholdMinutes: 720, // §Points — early by half a day or more
    // "Usually clears near" (freight.ts clearsNear; item 5 of the 2026-11-07 itinerary): halfLifeDays 0 keeps a lane's
    // trailing clearing rate as a plain mean of its first 40 clears, then trailing by count, which lags a rising board in
    // the first weeks. > 0: a mean weighted by time, each clear's weight halving every halfLifeDays. Only players'
    // dispatchers (the clearsNear price mode) and the board's figure read it; no bot does.
    // ratio (the economy's rule, economy-clears-near-2026-11-09.md; off): each clear kept as its ratio to the load's
    // reference (rate ÷ refRate × hot) under the same keys and half-life, and read with a prior decayed at read time: the
    // hub's ratio leans on the reference (1) with priorClears' weight, the lane's on the hub's, and the figure is the lane's
    // ratio × this load's reference, capped at its ceiling. A long and a short load out of one hub then each read their own
    // reference, and a quiet lane fades to its hub, a quiet hub to the reference. priorClears replaces the five-clear gate.
    // The table changes meaning, so it resets when the switch turns.
    clearsNear: { halfLifeDays: 0, priorClears: 5, ratio: false },
    // A truck counts as capacity by its work (engine workingTrucks.ts; off: every truck counts 1). Where the engine counts
    // trucks as capacity (trucks in service, the idle trucks in a hub's load-to-truck ratio, the open-load surplus, contract
    // room and the carriers fit for an offer, the idle trucks by hub), a company's truck counts 1 with a load in hand, else
    // its loaded miles delivered in the last `days` days over `barMiles`, at most 1. Set once a day, before the day's
    // metrics close; a truck new to its company counts from its first load in hand.
    workingTrucks: { enabled: false, days: 30, barMiles: 2000 },
    // NPC shippers post in step with the trucks at work (engine followTrucks.ts; off: as before). Once a game day, at the
    // day's end, one national multiplier on NPC shippers' expected loads is set; before the first day's end it is 1. The
    // target is perTruckDay loads a day for each counted truck (every company truck in service, by its working-truck
    // weight), swung by a cycle of cycleDays days and cycleAmp either side, then held inside `band` (with these values the
    // band's top clips the swing: the target sits at 1.25 for about 46% of the cycle, averages about 1.11 and runs from
    // 0.84 to 1.25). The wanted multiplier is the target's loads over `base`, the NPC loads a day the open hubs would post
    // at multiplier 1 before seasons, the sector, weather, the cycle feed and the emission's volume lever, which multiply
    // on top in planFreight. The floor and the caps act on the multiplier, not on the loads posted: each day it moves
    // toward the wanted one by at most growthCapPerMonth or fallCapPerMonth over daysPerMonth (compounded over a 30-day
    // month, at most about +28% or -22%), takes it at once on its first day, and is never under minLoadsDay / base. So
    // the loads posted can be under minLoadsDay when those later factors are under 1; a city that opens adds its share to
    // `base` and its loads at once, the multiplier unchanged; and a move of the stabilizer's volume dial or the
    // player-base scale (both inside `base`) reaches the loads at once and is worked back at the caps' pace.
    // opening (a new world's first `days` game days): the multiplier for each of those days counts every company truck in
    // service as 1, from its first day, in place of its working weight, and climbs to the wanted multiplier at once (no
    // growth cap; the fall cap and the floor as above). On the first day after them it counts the working weights again
    // and falls at once to the wanted multiplier where that is lower, so a truck that never hauls lifts nothing past
    // them; from then on the caps hold it as above. `days` is workingTrucks.days, so the trucks of the world's first day
    // have a full record of their work when it ends. Only this multiplier reads the count: the working weights and every
    // other reader of them (the hubs' load-to-truck ratio, the map's window, contracts) are as without it. Optional in the
    // type, so a config written before it reads as off.
    // opening.idleAfterDays (0, and absent: off): over 0, a truck this rule counts for being in service alone (as 1 in the
    // opening, or with no working weight yet) counts only while it has a load in hand, or delivered one for its company
    // within this many game days, or its company is younger than this many; else it counts 0 there. Reads the deliveries
    // workingTrucks records, so with workingTrucks off it changes nothing, and it looks back at most workingTrucks.days.
    followTrucks: {
      enabled: false,
      perTruckDay: 1.2,
      band: [0.55, 1.25] as readonly [number, number],
      cycleAmp: 0.3,
      cycleDays: 180,
      minLoadsDay: 40,
      growthCapPerMonth: 0.25,
      fallCapPerMonth: 0.25,
      ...({ opening: { enabled: false, days: 30, idleAfterDays: 0 } } as { opening?: { enabled: boolean; days: number; idleAfterDays?: number } }),
      // byTrailer (off by default): the day's NPC loads at the multiplier, split between the trailers by the trucks each
      // pulls (the same count as the multiplier's: the opening's or the working weights), each trailer's share at least
      // `standingShare` (the others share the rest by their trucks), so a trailer nobody runs keeps that share of the
      // freight. Each trailer's multiplier is the day's multiplier times its share of the loads over its share at
      // multiplier 1; the day's total is unchanged in the reference measure (each trailer's loads at multiplier 1, engine
      // followTrucks.ts loadsAtOneFor), while the loads planned can differ a little, as each trailer's seasons and the
      // factors after the multiplier differ (engine followTrailers reads each trailer's figures). Optional in the type, so
      // a config written before it reads as off.
      ...({ byTrailer: { enabled: false, standingShare: 0.05 } } as { byTrailer?: { enabled: boolean; standingShare: number } }),
      // capacityFollows (optional in the type; false): the NPC capacity each hub adds to the load-to-truck ratio
      // (npc.trucksPerHubWeight x the hub's weight x the trailer's share; engine freight.ts loadTruckRatios), and the
      // ratio's floor in place of one truck near a hub, are multiplied by s = the multiplier the NPC loads take (engine
      // followTrucks.ts followMult: the trailer's own with byTrailer; the day's for the hub's all-trailer ratio) x the
      // stabilizer's volume dial x the player-base scale x perTruckDay / the target the round's loads follow (engine
      // followTrucks.ts npcCapacityScale). This round's NPC loads (the counts planFreight draws, the tenders handed to a
      // broker among them) are the loads at multiplier 1 (dial and scale at 1) times those same factors but the last, so
      // this round's NPC loads near a hub over the scaled capacity read the loads at multiplier 1 over the capacity, times
      // the target over perTruckDay: the designed level, with the cycle's swing and the band on it, whatever the count of
      // trucks, the multiplier's caps and floor (minLoadsDay), the opening, the open map, the dial, the scale or a
      // trailer's standing share. The rest of the ratio's loads are not scaled: the open loads on the board from earlier
      // rounds, the lost-freight memory (times windows.lostMemoryWeight), a facility's loads (its share of demand is taken
      // before the multiplier) and contract tenders; nor are idle company trucks. Wherever freight goes unhauled (more
      // loads posted near a hub than its trucks take, as on the minLoadsDay floor or on a trailer's standing share) the
      // board's stock and the memory hold the ratio above the designed level, up to the clamp's top. Where s is 0 (the
      // multiplier at 0, so no NPC loads there) the floor is one truck, as off. Every reader of the ratio reads the
      // changed one (the reference, book-now's opening, the reload index and the waits, the contract index). False: the
      // capacity and the floor of one truck as they are, whatever the multiplier.
      ...({ capacityFollows: false } as { capacityFollows?: boolean }),
    },
    // The map opens city by city (engine openMap.ts; off: every hub is open). The `start` hubs are open from the world's
    // first day. A closed hub posts and receives no NPC or facility freight; no company is based there; nothing is bought
    // there, nor a truck stop built on a site nearest it; no truck runs empty there; no contract or dedicated lane from or
    // to it is offered, taken, tendered or renewed. Once a game day the counted trucks over the open hubs join a window; when the window holds windowDays days
    // and its mean is over trucksPerHub, the closed hub nearest by road to an open one opens and the window starts again.
    // A hub never closes.
    openMap: { enabled: false, start: ["DAL", "HOU", "MEM", "ATL"] as readonly string[], trucksPerHub: 25, windowDays: 28 },
    // Every city open, and each city's freight follows the trucks there (engine localFreight.ts; off: as above). Read only
    // with followTrucks on, whose target loads a truck a day, cycle, band and trailer split it keeps; followTrucks' own
    // floor, caps and opening, and openMap, are not read while it is on. Once a game day each city gets a multiplier of its
    // own on its NPC shippers' expected loads: the target x the trucks counted for the city / the loads a day the city
    // would post at multiplier 1.
    // The part of a city's loads its counted trucks call for goes to the trailers by those trucks and the rest by the
    // nation's. Shippers tender to brokers from that part alone, and a broker takes a tender as often as the city's trucks
    // call for a load there: npcBrokerOnlyShare x the part x the part.
    // homeShare: a counted truck's weight (its working weight, workingTrucks) goes by this share to its company's home city
    // and the rest to the city where it is or will next be free, so the cities' counts add up to the nation's.
    // floorLoadsDay: the least a city of the average size posts a day; the others by size (hub weight). floorAdds: a city's
    // counted trucks call for loads on top of its floor; false, its loads are the larger of the two. fullWorld: the most a
    // city posts, as a multiple of its loads at multiplier 1 (its share of baseLoadsPerRound x the rounds a day). Below 0,
    // either reads as 0.
    // growthCapPerMonth, fallCapPerMonth: as followTrucks', on each city's multiplier; stepLoadsDay: a city's loads a day may
    // move by this much a day, up or down, where the caps allow less. The floor, the ceiling, the caps and the step hold the
    // multiplier; the seasons, the sector, weather, the cycle feed and the emission's volume lever multiply on top.
    // openingDays: for this many days from the day a city's first truck is based there, each truck based there counts 1 from
    // its first day and the city's multiplier has no growth cap; on the day after, it falls at once to the wanted one where
    // that is lower. A city with no truck based there for as many days opens again with its next first one. Whole days
    // (rounded); 0, no city has an opening.
    // idleAfterDays: as followTrucks.opening's, for the trucks a city's opening counts as 1; 0 (and absent), off.
    // leastPlaces: docks open in step. A city's places open in one fixed order, its own point first and then the largest by
    // freight, as many as its multiplier's share of fullWorld and at least this many; NPC loads and contract offers run
    // between open places, a contract in its term between its own two.
    // steadyTrucks: each city's NPC capacity in the load-to-truck ratio takes its own multiplier (as capacityFollows does for
    // the nation, whatever that is set to), and the ratio near a city leans on the designed one with this many trucks'
    // weight, so a city's volume does not move its rates. stock: how a city's open loads from earlier rounds count in that
    // ratio: "called", by the part of the city's loads its counted trucks call for (none in a city with no truck, all of
    // them once its trucks call for more than it posts); "all", in full, as with the switch off; "none", not at all.
    // Optional in the type, so a config written before it reads as off.
    ...({
      localFreight: { enabled: false, homeShare: 0.5, floorLoadsDay: 5, floorAdds: true, fullWorld: 1, growthCapPerMonth: 1, fallCapPerMonth: 0.25, stepLoadsDay: 1, openingDays: 30, idleAfterDays: 0, leastPlaces: 5, steadyTrucks: 5, stock: "called" },
    } as {
      localFreight?: {
        enabled: boolean;
        homeShare: number;
        floorLoadsDay: number;
        floorAdds: boolean;
        fullWorld: number;
        growthCapPerMonth: number;
        fallCapPerMonth: number;
        stepLoadsDay: number;
        openingDays: number;
        idleAfterDays?: number;
        leastPlaces: number;
        steadyTrucks: number;
        stock: "called" | "all" | "none";
      };
    }),
    // Where inside a market a load starts and ends (data flows.ts buildDistrictEconomy; off: the 4,786 towns of places.ts,
    // a suburb folded into the bigger town beside it and a city one point). On, the network is built over the second places
    // dataset (data districts.ts): the same towns at the same indices, then the suburbs, the cities' sections, the small
    // towns with plants and warehouses and the big cities' districts by direction, each a place of its own; a market's
    // freight starts where the businesses that ship it stand and ends where the people and the businesses that receive it
    // are (data freightBusinesses.ts). What a market ships and receives, by commodity and month, is the same on and off. Read once, where the network is built
    // (data lanes.ts buildNetwork): a world keeps the places of the network it was made with. Optional in the type, so a
    // config written before it reads as off. aroundTheClockShare, where set, stands in for docks.fcfsAroundTheClockShare
    // while it is on (engine docks.ts aroundTheClock); unset, as here, the docks' own share holds on and off.
    ...({ districts: { enabled: false } } as { districts?: { enabled: boolean; aroundTheClockShare?: number } }),
  },

  // §Rates, demand and the scaled fuel engine
  rates: {
    baseRatePerMile: 2.45, // PoC assumption, dry van linehaul
    shortHaulBonus: 120, // PoC assumption: + bonus/miles per mile
    ratioExponent: 0.35,
    ratioClamp: [0.5, 2.5] as const, // PoC assumption: keeps ratio^0.35 within ≈0.78–1.38
    equipmentPremium: { van: 1.0, reefer: 1.18, flatbed: 1.12 } satisfies Record<Equipment, number>,
    npcCeilingMarkup: 1.15, // PoC assumption: NPC ceiling = ref × markup
    // Places (0.14.0): a shipper far from its market pays more per mile, since the truck runs empty to get there.
    remotePremiumPer100Mi: 0.08,
    remotePremiumCap: 0.25,
    // Freight into a market trucks can't reload in pays part of the empty run out of it, per loaded mile
    // (Jeff, 2026-10-29: loads into Florida must pay much more, the exit deadhead included).
    exitDeadheadShare: 0.6,
    // R11, short loads (economy-player34.md stage 2): the exit charge counts at most this share of the loaded miles in empty
    // miles, so a 70-mile hop doesn't bill a 200-mile run out of its town. null: uncapped, as today. With the short-haul
    // bonus as the minimum charge, a short load is a minimum charge plus a mile rate.
    exitDeadheadMaxShareOfMiles: null as number | null,
    // R11, booms and slumps announced (economy-player34.md stage 2): the market reads "booming" when the last shortDays' cleared
    // rate runs boomAt over the longDays' before it, "slumping" at slumpAt under (freight.ts marketMood). For the ticker,
    // the milestone and the hub cards' words; no rule reads it.
    news: { shortDays: 7, longDays: 28, boomAt: 0.15, slumpAt: -0.15 },
    deadheadFdPerMile: 1.2,
    // Regional seasons (packages/data/src/seasons.ts): each hub's weekly $/mi swing ÷ a typical
    // rate is its relative swing, which moves both freight volume and the posted rate. More
    // freight also tightens the market, so the realized rate swing is larger than rateGain alone.
    seasons: {
      refRpm: { van: 2.3, reefer: 2.6 },
      flatbedFromVan: 0.8, // no flatbed series: flatbed follows the van curve
      volumeGain: 3,
      rateGain: 2.5,
      volumeClamp: [0.5, 2.5] as const,
      rateClamp: [0.7, 1.6] as const,
      lateDecVolume: 0.8, // holiday shutdowns
    },
    // Destination reload odds = the hub's production/consumption balance for that trailer
    // (hubs.ts imbalance; Miami van 0.55) × its live load-to-truck ratio against the national
    // average. Freight into poor-reload markets pays more (the carrier prices in the empty miles
    // out); freight into strong outbound markets pays less. Price factor = odds^-exponent.
    reloadExponent: 0.2,
    reloadClamp: [0.8, 1.3] as const,
    reloadSmoothingRounds: 14,
    sectorClamp: [0.85, 1.15] as const,
  },

  // §Rates — scaled fuel
  fuel: {
    baseFd: 4.0,
    realStrength: 0.5,
    clamp: [0.75, 1.25] as const,
    surchargePassThrough: 0.8,
    surchargeMpg: 6.5,
    // R12: a fuel stop every stopEveryMi driven, stopMinutes on duty, not driving. 0 keeps today's (no stops); the
    // economy sets 400 and 15 in the bump.
    stopEveryMi: 0,
    stopMinutes: 0,
  },

  // §Rates — worked example
  costs: {
    driverWagePerMile: 0.75,
    npcLeaseShareOfGross: 0.15,
    idleFeeAfterDays: 7,
    idleFeePerDay: 20, // was 50: on 10 seeds × 4 years it was the single biggest cause of honest single-truck owners failing
    // Design decision (Jeff, 2026-10-29): a truck that sits costs money from the first day. A crewed
    // truck idle at day's end burns this much diesel idling for the cab (heat, air, the driver's rest),
    // at the day's pump price; per diem (labor.perDiemFd) covers the driver from the second day.
    idleFuelGalPerDay: 8,
    // An IFTA-style fuel tax (Jeff, 2026-10-29): filed monthly on every gallon burned that month, on
    // the road and idling, at a flat rate per gallon (no per-state rates until routes carry states).
    // A sink in the player's own month: the bill lands with the month's close.
    fuelTax: { enabled: false, perGal: 0.5 },
    // A national sales tax (Jeff, 2026-10-29) on every purchase of goods and services: trucks and
    // trailers, used trucks, facilities, businesses, catalogue items, repairs, rebuilds, maintenance,
    // a night at a truck stop. Not on fuel (the fuel tax), freight, wages, premiums or stakes. A sink.
    salesTax: { enabled: false, pct: 0.05 },
    // A tax on new trucks and trailers (Jeff, 2026-12-17: "Keep it at 7% sales + 5% new equipment tax", 12% in all), as the
    // federal excise tax on new heavy trucks and trailers is charged at the first retail sale: `pct` of the price before
    // tax, on a new tractor and on a new trailer, each part of a rig on its own, from the NPC dealer or a player
    // dealership's stock (its owner's own stock on the wholesale price), on top of the sales tax. Every company pays it.
    // Nothing used, leased, rented or traded owes it, nor a purchase in dollars. A sink.
    // `financed`: on a purchase loan the tax is written into the loan with the price, as dealers do, so a buyer pays its down
    // payment and stake on both and the rest by the week; off, it is all cash at signing (purchaseLoans.ts financedBase).
    // Two ways not to owe it (newEquipmentTax.ts): `firstNewFree`, a company's first new tractor, with the trailer bought
    // in the same order (once per person, kept through a wind-up and shared by a person's two companies; once per
    // company for an AI); and `scrapCredit`, a tractor (or trailer) its owner held `heldDays` or more and scrapped, by
    // hand or at the end of its life, gives one credit for the next new tractor (or trailer), good for `goodForDays`.
    newEquipmentTax: { enabled: false, pct: 0.05, financed: false, firstNewFree: false, scrapCredit: { enabled: false, heldDays: 84, goodForDays: 84 } },
  },

  // The unlock ladder (Jeff, 2026-10-31; ladder.ts): after launch the game opens in layers, each on the first day
  // both its published day (`afterDays` from launch) and its metrics are reached: operating companies (a stand-in
  // for verified players) and dollars in the pool. The beta stays fully open. Off until tested.
  unlockLadder: {
    enabled: false,
    // beta one (Jeff, 2026-11-01): the same schedule from the world's first day, so the beta opens in layers too;
    // a layer opened in the beta stays open through the launch.
    beta: { enabled: false },
    layers: {
      businesses: { afterDays: 28, minActive: 0, minPoolUsd: 0 },
      brokerage: { afterDays: 91, minActive: 0, minPoolUsd: 0 },
      robbery: { afterDays: 182, minActive: 0, minPoolUsd: 0 },
    },
  },
  // Hired robbers (Jeff, 2026-10-31: player against player, everything can be stolen, in the open, no police;
  // robbery.ts). A company hires a crew against one truck (`feeShareOfValue` of its value, at least `minFeeFd`, a
  // sink). The crew strikes the next night, within `windowDays`, that the truck sleeps outside a truck stop where
  // theft risk is at least `minPlaceRisk` (the corridors), at `odds` × risk ÷ `riskNorm` (at most `maxOdds`), cut
  // by the victim's fittings and security manager. A hit takes the load, and the rig at `rigShare` odds (chopped).
  // The hirer is paid `fenceShare` of the cargo and `rigFenceShare` of the rig, less `washFee`, from the reserve.
  // New companies are off limits for `protectDays`; a victim can't be targeted again for `cooldownDays`; a hirer
  // needs equity of `stakeCover` × the most the crew could take. Off until the batches size it.
  robbery: {
    enabled: false, feeShareOfValue: 0.02, minFeeFd: 2_000, windowDays: 7, minPlaceRisk: 1.5, odds: 0.5, riskNorm: 2, maxOdds: 0.8, rigShare: 0.3,
    fenceShare: 0.3, rigFenceShare: 0.2, washFee: 0.25, protectDays: 120, cooldownDays: 28, stakeCover: 1,
    // The Back Lot (2026-11-01; the bad-actor spec §8, Jeff: "including the back lot"), every piece behind its switch:
    // logbookMinVictimTrucks: a hit counts toward the logbook's criminal milestones only when the victim runs at least this
    // many trucks (0: any), so two wallets can't rob each other to unlock their airdrops.
    logbookMinVictimTrucks: 0,
    // fenceByCommodityOn: the fence's share of stolen cargo by what it is (easy to sell, serialized, bulky), else the flat share.
    fenceByCommodityOn: false,
    fenceByCommodity: { electronics: 0.3, autoParts: 0.3, retail: 0.35, grocery: 0.35, parcels: 0.35, textiles: 0.35, furniture: 0.35, imports: 0.35, beverages: 0.4, meat: 0.35, frozen: 0.35, dairy: 0.35, produce: 0.35, pharma: 0.15, machinery: 0.1, oilfield: 0.1, steel: 0.2, lumber: 0.2, building: 0.2, chemicals: 0.2, paper: 0.2, feed: 0.2, hay: 0.2, potatoes: 0.2, trees: 0.2 } as Record<string, number>,
    // realStake: `stakeCover` × the most the crew could take is locked behind the hire for the crew's window, counting every open
    // crew; on a hit it pays the victim's uninsured loss first (the cargo and physical-damage deductibles), the rest comes back.
    // Off: the equity check alone, as before.
    realStake: false,
    // oneCrewPerVictim: one open crew on a company at a time, so a fleet isn't raided on every truck in the same week.
    oneCrewPerVictim: false,
    // takeLocked: the hirer's take is spend-only (ledger.ts locks): "dirty FD is never directly cashable".
    takeLocked: false,
    // npcFenceShare: with no player's fence or chop shop to buy what a crew took, the reserve pays this share of the take (1:
    // the whole take, as before the Back Lot).
    npcFenceShare: 1,
    // The Back Lot proper: fences and chop shops as player businesses (businesses.kinds.fence / chopShop), behind the crews'
    // ladder layer. A fence buys stolen cargo at the fence's share and resells it `resaleDays` later for the share plus
    // `fenceMarkup` of the cargo's value (half of that for perishables); a chop shop buys a chopped rig at `rigFenceShare` of its
    // value and sells the parts for `chopPartsYield` of it. The wash fee comes off the hirer's end, to the reserve.
    backLot: { enabled: false, fenceMarkup: 0.15, chopPartsYield: 0.45, resaleDays: 7, perishableHalf: true },
    // Bounties (payback, Channel 19): FD put up on a company, held in escrow for `days`, paid to whoever's crew hits it.
    bounty: { enabled: false, days: 90, minFd: 1_000 },
    // Notoriety (the spec's Heat for robbery): crews hired in the last this many game days, on the scorecard; no penalty.
    notorietyDays: 56,
    // The Back Lot v2 (Jeff, 2026-11-01, the morning after the switch-on): crews hired on the lot's own board, the fee
    // prepaid and burned, the victim a victim, a bare truck an easy mark and a fitted one a hard one, the law's interest as
    // heat, the NPC fence and chop shop the only buyers with a public demand board, yards with security of their own, and
    // Channel 19 a forum that hears of hits and caught crews after the fact. On, it replaces the stake, the cooldown, the
    // one-crew rule, the newcomer shield, the advance warning and the player fences.
    lot: {
      enabled: false,
      // The crew board: `count` NPC crews for hire at a time, refreshed every `refreshDays` from the seed, each with a skill
      // (its odds), a discretion (whether it talks when caught) and a price (its multiplier on the fee).
      crews: { count: 6, refreshDays: 7, skill: [0.6, 1] as const, discretion: [0.3, 0.95] as const, priceMult: [0.7, 1.6] as const },
      // The fee, prepaid and burned: `feeShareOfBoard` of what the boards would pay for the truck as it stands (the fence
      // board's price for the load aboard, the chop board's for the rig at `rigShare` odds), never under `feeMinFd`, times the
      // crew's price. Low-value cargo never pays; high-value cargo pays when the truck is bare.
      feeShareOfBoard: 0.5, feeMinFd: 4_000,
      // The crew's odds the night the truck sleeps outside a truck stop or its secured yard: `baseOdds` for a bare truck, each
      // fitting cutting them (these replace security.items' cuts), a security manager on top (labor.managers.roles), the crew's
      // skill moving them by up to `skillSpan`.
      baseOdds: 0.88, cuts: { tracker: 0.45, locks: 0.3, camera: 0.25 }, skillSpan: 0.3, maxOdds: 0.95,
      // A miss: the crew is caught at these odds (a skilled crew half as often); a hit, at these. A caught crew talks unless
      // its discretion holds, and a crew that talks is the biggest heat event for its hirer. Channel 19 hears of a caught crew.
      catchOnMiss: 0.25, catchOnHit: 0.05,
      // Heat: the law's interest in a company, private to it. Per hire, per crew that talked; decays daily, `quietMult` as
      // fast after `quietDays` without a hire. At 100 it adds `pullInAtMax` to the weigh-station pull-in odds and
      // `reviewAtMax` to the weekly odds of a compliance review; a review of a company at `investigateAt` or more becomes an
      // investigation that finds the lot's books at `findAtMax` × heat/100 odds: a conviction forfeits the criminal unlocks,
      // fines `fineMultOfFees` × the fees of the last 90 days, suspends the authority `suspendDays`, and halves the heat.
      heat: { perHire: 4, perTalk: 30, decayPerDay: 0.4, quietDays: 28, quietMult: 2, pullInAtMax: 0.4, reviewAtMax: 0.5, investigateAt: 40, findAtMax: 0.9, fineMultOfFees: 3, suspendDays: 28 },
      // The boards: the NPC fence pays the commodity's share (fenceByCommodity) of a load's value and the chop shop the tier's
      // share of a rig's, each sagging as stolen supply of that kind comes in (`sagPerFd` per FD of the last `recoverDays`)
      // down to `minMult`, with `hotCount` commodities, and sometimes a tier, at `hotMult` each refresh. Published on the lot.
      board: { chopShareByTier: { workhorse: 0.15, highwayPro: 0.2, flagship: 0.25 }, sagPerFd: 1 / 1_500_000, minMult: 0.4, recoverDays: 56, hotCount: 4, hotMult: 1.5 },
      // Yard security (catalogue items, sinks; the guard paid weekly): each cuts a crew's odds at the yard, and NPC thieves'
      // odds on trailers dropped there; all of them and nothing at home is within reach.
      yard: { yardGate: { cut: 0.4, weeklyFd: 0 }, yardCameras: { cut: 0.3, weeklyFd: 0 }, yardLighting: { cut: 0.15, weeklyFd: 0 }, yardGuard: { cut: 0.4, weeklyFd: 1_500 } },
      // The free path: the lessor's rigs carry the lessor's tracker, and its policy carries the cargo deductible.
      lessorTracker: true, lessorDeductible: true,
    },
  },
  // Security fittings (robbery): up to `slots` a truck, each bought once (a sink) and cutting a crew's odds.
  security: { slots: 3, items: { tracker: { fd: 3_000, cut: 0.25 }, locks: { fd: 1_500, cut: 0.15 }, camera: { fd: 1_000, cut: 0.1 } } },

  // Economies of scale (Jeff, 2026-10-31: one big company, not many small ones; scale.ts): fleet fuel at the
  // NPC pumps, fleet insurance rating with a clean record, and fleet pricing at the NPC dealer. Nothing up to
  // `from` trucks, 1% at ten, a straight line to 10% at fifty, flat after. Off: no discounts.
  scaleDiscounts: { enabled: false, from: 5, at10: 0.01, at50: 0.1 },

  // §Assets and supply caps
  tractors: {
    workhorse: { mpg: 6.5, maintPerMile: 0.15, breakdownMult: 1.0, pocCap: 1200 },
    highwayPro: { mpg: 7.2, maintPerMile: 0.14, breakdownMult: 0.7, pocCap: 500 },
    flagship: { mpg: 7.8, maintPerMile: 0.13, breakdownMult: 0.5, pocCap: 100 },
  } satisfies Record<TractorTier, { mpg: number; maintPerMile: number; breakdownMult: number; pocCap: number }>,
  trailers: {
    van: { maintPerMile: 0.03, pocCap: 1000 },
    reefer: { maintPerMile: 0.06, pocCap: 400 },
    flatbed: { maintPerMile: 0.03, pocCap: 300 },
  } satisfies Record<Equipment, { maintPerMile: number; pocCap: number }>,

  // PoC assumption: an NPC equipment dealer sells PoC supply for FD (a sink), so the
  // free-path kill criterion ("buys a first owned truck") has something to buy.
  // The spec only prices assets in USDC; these FD prices are open for tuning. On
  // the NPC lease a free owner-operator nets ≈200–250 FD/day (the worked example's
  // 24% margin at ~0.5 loads/day), so an 18k Workhorse + dry van takes ≈50–70
  // in-game days to save for, inside the 84-day kill criterion.
  dealerFd: {
    tractor: { workhorse: 14_000, highwayPro: 32_000, flagship: 70_000 } satisfies Record<TractorTier, number>,
    trailer: { van: 4_000, reefer: 10_000, flatbed: 7_000 } satisfies Record<Equipment, number>,
  },

  // PoC assumption: dealer lead time. New trucks are paid for at order and arrive
  // 30 in-game days later in a quiet market (≈7.5 real days); every truck already
  // on order nationally adds to the wait, like an OEM backlog. Orders placed into
  // a boom land as it turns, which is what lets capacity overshoot.
  dealerDelivery: {
    baseDays: 30,
    daysPerPendingOrder: 0.25,
    maxDays: 150,
  },

  // PoC assumption: what a truck is worth used — by mileage and age ("year"), then
  // condition. A new Workhorse + van is 18k; at 500k miles and 3 years old it's
  // worth about 37% of that before condition.
  depreciation: {
    lifetimeMiles: 1_000_000, // value falls linearly with odometer to the floor at 1M miles…
    perYear: 0.05, // …and 5 points a season with age
    floorPct: 0.12,
    conditionWeight: 0.4, // a fully worn truck is worth 40% less than a fresh one of the same age
  },

  // Assets and destruction (the EVE plan, step 4; Jeff 2026-10-30): tractors and trailers are separate
  // assets with their own wear and their own life, nothing lasts forever and nothing is recycled. New
  // supply arrives as a monthly factory allocation, sold through player dealerships with the NPC dealer
  // as a dearer, slower backstop. Off in the base config; on in the live levers.
  assets: {
    enabled: false,
    // `swapAtNextIdle` (the producer, 2026-11-10, from engineering's probe: a due lease-replacing truck waited at the
    // dealer while its leased truck was out at every day's close, 7 of 13 late and 15 waiting past due by day 60): on,
    // once such an order is due, the truck is handed over the moment the leased truck next goes idle (trips.ts setIdle,
    // before a dispatcher or a hand booking takes it), and at the day's close as today if it's idle then. The driver's
    // duty clocks carry over that swap. Off (and absent), only at the day's close (dealer.ts deliverOrders).
    swapAtNextIdle: false,
    // The director's sprint §6 (the driver moved 143 miles with no run): every bought truck has a place, the dealer at
    // the company's home hub (the NPC dealer and the used lot) or a player dealership's own hub, and the hand-over happens
    // there. A leased truck it replaces is turned in there: the lease runs, and its lessor's cut with it, until the leased
    // truck stands idle at that hub; a truck that adds to the fleet waits there for a driver. Bots and the dispatcher book
    // a leased truck no new load once its replacement is ready elsewhere, and run it there empty when it's idle; with the
    // dispatcher off the game never moves it (What now? offers the run). Off: handed over wherever the leased truck is.
    handOverAtTruck: false,
    // Early delivery for a fee (Jeff's sink; the director's design, studio/reviews/director-early-delivery.md; the
    // economy's sizes, economy-early-delivery.md): a new rig, tractor or trailer on order in the NPC dealer's queue (not the
    // used lot's, not a player dealership's) may have its ready day brought forward, at the order or later, to the
    // earliest open expedite slot. The fee is feePerWeekSaved of the price paid per week saved, read to the day, at least
    // minFeeFd and at most maxFeeShare of the price; paid at once and never refunded, a burn (sink:expedite, outside the
    // cap's refill). Slots a week: slotsShareOfDeliveries of the trailing four weeks' deliveries (trucks and trailers) a
    // week, rounded up, never under minSlotsPerWeek, apart from the ordinary queue, so nobody else's date moves. Never
    // sooner than floorDays from the payment. The bots expedite only past botMinWaitDays of wait and with
    // botCushionWeeks of payments kept after the fee (expedite.ts). Off (and absent), nothing is offered.
    expedite: {
      enabled: false,
      feePerWeekSaved: 0.015,
      minFeeFd: 300,
      maxFeeShare: 0.09,
      slotsShareOfDeliveries: 0.5,
      minSlotsPerWeek: 2,
      floorDays: 7,
      botMinWaitDays: 21,
      botCushionWeeks: 60 / 7,
      // The bots expedite when the fee is under what the wait costs over the days saved (expedite.ts expediteWaitParts):
      // the loan payments running on the order, plus, for an order replacing the lease, the lessor's share at the
      // company's weekly gross. countsKeptPerTruck (the director, 2026-11-10: C, with guards; director-expedite-wait-
      // cost-2026-11-10.md): for an order that adds a truck to a fleet (never a lease replacement, whose leased truck still
      // earns; never a trailer alone), and only when the company staffs what it owns (the director's re-ruling, rule 1:
      // no truck on the road stands without a driver today and at least one is seated; the hire comes the day the truck
      // does), also what the company's trucks have each kept a week from its books (revenue less operating
      // costs: the driver's pay and the truck's costs) over the last keptSpanWeeks, floored at zero, and nothing with
      // under keptMinHistoryWeeks of books. Off counts the payments and the lessor's share alone (the economy's pair reads both).
      countsKeptPerTruck: true,
      keptSpanWeeks: 8,
      keptMinHistoryWeeks: 4,
    },
    tractor: {
      lifeMi: 1_000_000, // no rebuild past this odometer…
      maxRebuilds: 2, // …or past two rebuilds: then it runs until it is worn out and goes for scrap
      scrapAtCondition: 0.05, // a tractor that can't be rebuilt is scrapped once worn this far (its owner may scrap it any time)
      scrapShare: 0.03, // scrap value: this share of the tractor's list price, paid by the scrapyard (a small faucet)
    },
    trailer: {
      wearMi: { van: 400_000, reefer: 250_000, flatbed: 500_000 } satisfies Record<Equipment, number>, // condition 1 → 0 since the last refurbishment
      lifeMi: { van: 1_200_000, reefer: 750_000, flatbed: 1_500_000 } satisfies Record<Equipment, number>, // a reefer's unit goes sooner
      maintRiseWorn: 1.0, // fully worn, the trailer's maintenance × 2
      refurbFd: { van: 2_000, reefer: 5_000, flatbed: 2_500 } satisfies Record<Equipment, number>,
      refurbMaxCondition: 0.85, // a refurbishment must restore real wear
      refurbDays: 1,
      maxRefurbs: 1,
      scrapAtCondition: 0.05,
      scrapShare: 0.03,
    },
    // The yard holds tractors and trailers. Without a yard: five of each, and no spare bought to drop.
    yard: {
      none: { tractors: 5, trailers: 5 },
      small: { tractors: 10, trailers: 15 },
      large: { tractors: 30, trailers: 45 },
      spacePerPurchase: 5, // more trailer space, bought through the catalogue (trailerSpace)
      maxExtraSpace: 30,
    },
    // NPC trailer rental at any hub, by the week (a sink): for a tractor whose own trailer is gone, or
    // one that drops its own at the yard to pull another type for a while.
    rental: {
      weeklyFd: { van: 300, reefer: 800, flatbed: 450 } satisfies Record<Equipment, number>,
      minWeeks: 2,
      condition: 0.85, // the lessor maintains its trailers
    },
    // Total losses: a crash writes off the rig at these odds. Physical-damage cover pays its value less
    // the deductible: a pool-written policy from the pool, the NPC insurer's from the reserve (a faucet).
    totalLoss: { pdo: 0.04, injury: 0.35, fatal: 1 },
    physicalDamage: { annualShareOfValue: 0.012, deductibleFd: 2_500 },
    // A trailer dropped in a yard overnight can be stolen, at the hub's theft risk (risk.ts).
    trailerTheftPerNight: 0.00003,
    // New supply is a monthly factory allocation, a policy number (tight allocation, dearer trucks): a
    // share of the tractors on the road, at least a floor, by tier and type in these mixes. Player
    // dealerships take their share wholesale first; the rest stocks the NPC dealer, which holds at most
    // `stockMonths` of it (the rest isn't built). While a player dealership is open the NPC dealer is
    // the backstop: `npcPremium` over list and `npcExtraDays` more to wait.
    factory: {
      monthlyShareOfFleet: 0.025,
      minTractorsPerMonth: 40,
      trailersPerTractor: 1.15,
      tractorMix: { workhorse: 0.6, highwayPro: 0.32, flagship: 0.08 } satisfies Record<TractorTier, number>,
      trailerMix: { van: 0.55, reefer: 0.27, flatbed: 0.18 } satisfies Record<Equipment, number>,
      stockMonths: 3,
      dealershipShare: 0.8,
      npcPremium: 1.1,
      npcExtraDays: 21,
      priceRange: [0.85, 2] as const, // the dealer price index moves within this, not dealerPrices.range
    },
    // Player lessors: an owner leases a tractor to another carrier by the week, for a minimum term it
    // sets. The tractor runs under the lessee (its costs, its trailer, its insurance); the title, the
    // rebuilds and the scrap stay the lessor's. The free path keeps its NPC lease.
    // `cashBacked` (the director's ruling 2 of 2026-12-14; playerLeases.ts), for a person's company: an offer's weekly rent
    // is at most `maxWeeklyShareOfValue` of the tractor's value when it is offered (dealer.ts truckValue, the tractor
    // alone); a lease is taken only while the lessee holds `takeWeeks` weeks' rent (cash and the Reserve, solvency.ts
    // holdsFd, the figure payCompany pays from); a hand-back inside the minimum term is refused unless the lessee holds
    // the rest of the term. Nothing moves at the take. A bot's offers, takes and hand-backs are unchanged. Off (and
    // absent): as before.
    playerLeases: {
      weeklyFdRange: [50, 10_000] as const,
      maxMinWeeks: 52,
      takeWeeks: 2,
      maxWeeklyShareOfValue: 0.03,
      ...({ cashBacked: false } as { cashBacked?: boolean }),
    },
    // `leasedInNotOwned` (the director's ruling 6a of 2026-12-14; playerLeases.ts ownsTruck): a tractor a person's company
    // leases in from another company is not owned by it: the logbook's owned-truck count (truck1, truck5), the NPC extra
    // lease's owned truck first (capacity.ts leaseTruck), the first truck's dealer supply and the spare-trailer count
    // (actions.ts buy_asset, buy_trailer) and the factoring log's owned count at a liquidation (solvency.ts). Off (and
    // absent): any tractor bought outright counts as owned by the company that runs it.
    ...({ leasedInNotOwned: false } as { leasedInNotOwned?: boolean }),
  },

  // §Circular economy — two ledgers: secondary sales pay the seller 95% and the
  // protocol 5%. In FD the 5% is a sink.
  usedMarket: {
    feePct: 0.05,
    // The NPC used lot (Jeff, 2026-10-31: "Used trucks can be as cheap as $50k but are older and have more risks,
    // the game should follow this ratio"; dealer.ts): with it on, the NPC dealer also sells worn rigs, `ageYears`
    // old with `odometer` miles, `milesSinceRebuild` since the last of `rebuilds` rebuilds (condition 0.4: more
    // fuel, more maintenance, more breakdowns), at their used value (about a quarter of new with the asset rules),
    // delivered like a new truck. `perWeek` come in each week, up to `stock`; a sale is a sink, as at the dealer.
    // A free starter's way in when new trucks cost what real ones do. Off until tested.
    // `daily` (studio/reviews/economy-reserve.md, the lot's cadence): the week's `perWeek` rigs arrive a seventh a day
    // instead of all at the week's end, so the lot isn't emptied on restock day and bare for the six after.
    // `deliveryDays` and `inBacklog` (studio/reviews/economy-player2.md §2, waiting for Jeff): today (null, true) a lot rig
    // waits in the new-truck queue and every one on order adds to that queue (dealerDelivery.daysPerPendingOrder), so the
    // free path's first-month rush on the lot is what took the new-truck wait from 30 days to 61 by day 11 and to 128 by
    // day 42. A number delivers a lot rig that adds to a fleet from the lot's stock in that many days (a free starter's
    // first truck, replacing the lessor's, keeps the queue: step 9's pace); `inBacklog: false` leaves lot rigs out of the
    // count that sets the new-truck wait (and the dealer's price index, dealer.ts monthlyDealerPrices).
    // `startersFromStock` (the economy, economy-worn-truck-loans-gate.md §5: the starters' queue peaks at ten weeks in the
    // first quarter's rush, a brake the worn-truck loan rule now applies at its cause): on, a free starter's lot rig, the
    // one that replaces the lessor's truck, comes from the lot's stock in `deliveryDays` as a fleet's does; off (and
    // absent), it keeps the NPC dealer's queue. With `deliveryDays` null every lot rig queues either way. A rule change
    // for Jeff; the economy runs its ten-seed pair on it (dealerships.ts lotDeliveryDays).
    npcLot: { enabled: false, ageYears: 4, odometer: 450_000, milesSinceRebuild: 120_000, rebuilds: 1, perWeek: 15, stock: 30, daily: false, deliveryDays: null as number | null, inBacklog: true, startersFromStock: false },
  },

  // §DeFi buildings — Equipment Finance, in FD for Season 1. Depositors fund the
  // pool; borrowers pay 1% a week on loans of up to 35% of a truck's market value;
  // two missed payments mean repossession and sale (the repo man).
  equipmentFinance: {
    weeklyRate: 0.01,
    maxLoanToValue: 0.35,
    // The pledge hole (economy-player2.md §1d; economy-player34.md stage 5): with this on, a truck still on a purchase loan
    // pledges only its value over what it still owes, 0.35 × value − the loan's principal, so a freshly financed rig
    // borrows nothing. false: the whole 35%, as today.
    netOfPurchaseLoans: false,
    // Pools off covers Equipment Finance too (DECISIONS.md, 2026-11-03; economy-player34.md §5a): with this on, while the
    // lending pools are stood down (pools.ts poolsOn) Equipment Finance takes no deposit and writes no loan, for players
    // and bots alike. Withdrawals and repayments go on. false: it lends and takes deposits whatever the pools, as today.
    closedWithPools: false,
    // lenderHoldsTruck, for a person's company: a truck with an open loan on it (a purchase loan or an Equipment Finance
    // loan, active or in default) is the lender's security until the loan is paid off. It is not offered for lease nor
    // taken on lease (playerLeases.ts offerLease, takeLease; an open offer on it is closed), nor scrapped by its owner
    // (actions.ts scrap_truck); a truck on an open lease offer, leased out or listed for sale is not borrowed against
    // (finance.ts borrow, lendNowFd); a sale's floor, net of the market's fee, and a trade-in's offer cover what its loans owe (market.ts
    // loanFloorBlock, dealerships.ts tradeIn); a scrapped tractor's scrap value is paid in before its loans close, and an
    // Equipment Finance loan on a tractor sold, scrapped or written off is paid from the owner's cash, the proceeds in it,
    // before any of it is written off (assets.ts scrapTractor, scrapOwnedTractor, writeOffRig; market.ts buyListing,
    // stepListings); what the truck brought (its sale, trade-in or scrap, the insurer's payout) pays its purchase loan before
    // anything else its owner owes (world.ts closePurchaseLoan); a purchase loan may be paid off before its term ends, its
    // balance and a week's interest, from cash (pay_off_loan; purchaseLoans.ts payOffLoan); a leased-out tractor that leaves
    // the game closes its owner's purchase loan (world.ts detachTruck); and the lender takes a defaulted loan's truck that is leased out back from the
    // lessee when it is idle at a hub, never closing the loan as lost while the truck runs in another fleet
    // (purchaseLoans.ts seize). A bot's trucks and loans are unchanged. Off: as before. Optional in the type, so a config
    // written before it reads as off.
    ...({ lenderHoldsTruck: false } as { lenderHoldsTruck?: boolean }),
    termWeeks: 26, // PoC assumption: loans amortize over half a season
    missedPaymentsToRepossess: 2,
    // PoC assumption: repossessed trucks list at 85% of market value, drop 10
    // points of value a week, and go back to dealer supply unsold below 40%; the
    // pool's depositors absorb whatever the sale doesn't cover.
    repoStartPctOfValue: 0.85,
    repoWeeklyStepPctOfValue: 0.1,
    repoFloorPctOfValue: 0.4,
    // Purchase loans (Jeff, 2026-10-31: real equipment finance, secured by the truck being bought; the v40
    // calibration found a first truck could only be bought for cash). The NPC lender pays what the buyer
    // doesn't put down; the buyer locks an FD stake of `stakeShare` of the loan until it's paid (Jeff:
    // test 10% and 25%) and repays weekly with interest over `termWeeks`. Down payment, rate and how many
    // loans a company may carry follow its credit score (credit.ts), strong … weak. Two missed payments
    // default the loan: the lender takes the truck at its market value, the stake covers what that
    // doesn't, and the rest is written off. Off until the batches size it.
    purchase: {
      enabled: false,
      downShare: [0.1, 0.2] as const,
      weeklyRate: [0.002, 0.004] as const,
      stakeShare: 0.1,
      termWeeks: 104,
      maxLoans: [5, 1] as const,
      missedToDefault: 2,
      // The lender reads the truck (the economy's worn-truck loans, economy-worn-truck-loans-2026-11-09.md; Jeff's yes,
      // DECISIONS.md 2026-11-09). Off: the loan reads the borrower's credit alone, as before. On, over the free lines: the
      // down payment rises downPerYear a year of age and downPer100kMi per 100k miles, plus newBusiness.downAdd for a company
      // under newBusiness.years of authority (a company under a year old, whatever it owns), capped at maxDownShare; past declineOverYears or
      // declineOverMiles the lender declines (cash only); the term ends by the truck's payoffYears birthday, never under
      // minTermWeeks; the rate rises weeklyRatePerYear a week per year of age. Condition stays out of it (the director): a
      // lender reads age and miles.
      collateral: {
        enabled: false,
        freeYears: 3,
        downPerYear: 0.03,
        freeMiles: 300_000,
        downPer100kMi: 0.03,
        maxDownShare: 0.5,
        declineOverYears: 10,
        declineOverMiles: 700_000,
        payoffYears: 7,
        minTermWeeks: 26,
        weeklyRatePerYear: 0.0003,
        newBusiness: { years: 1, downAdd: 0.1 },
      },
      // Risk pricing (Jeff, 2026-11-02: "prudent businessmen must win in the long run"; option B of
      // studio/reviews/economy-prudence.md). Off: the switch waits for Jeff. Each week every open loan pays its
      // credit rate plus `perDebtToEquity` for each unit of the borrower's debt-to-equity over `freeDebtToEquity`,
      // up to `maxPremium`, so leverage costs most when equity is thin. The bust covenant: while the freight cycle
      // reads under `bustBelow`, a borrower holding less cash than `coverWeeks` of its loan payments pays `premium`
      // more and defaults on its first missed payment. A company that borrows little pays nothing more.
      risk: {
        enabled: false,
        freeDebtToEquity: 1,
        perDebtToEquity: 0.001,
        maxPremium: 0.004,
        covenant: { enabled: true, bustBelow: 0.9, coverWeeks: 8, premium: 0.002, missedToDefault: 1 },
      },
      // seizeAtDelivery (the director's ruling 6d of 2026-12-14; Jeff, 2026-12-01, item 6), for a person's company: a
      // defaulted loan's truck is also taken when it delivers (trips.ts deliver, purchaseLoans.ts loanToSeizeAtDelivery),
      // the delivery paid and settled first, as the weekly check takes an idle one (seize); at either, a load booked ahead
      // for the truck goes back on the board with no claim. A bot's loans are unchanged. Off: the truck is taken only once
      // it stands idle or parked at the weekly check, and a load booked ahead stays as it is, as before. Optional in the
      // type, so a config written before it reads as off.
      ...({ seizeAtDelivery: false } as { seizeAtDelivery?: boolean }),
      // cure (Jeff, 2026-12-01, item 6), for a person's company: the weekly check that defaults a loan does not take the
      // truck; the company is told what the missed payments left unpaid, the late fee (lateFeeShare of it) and the day of
      // the next weekly check. Paid by that day (cure_loan, from cash), the loan is active again with no misses and the
      // credit record takes the payment as late; not paid, the lender takes the truck from that check on as before
      // (purchaseLoans.ts weeklyPurchaseLoans, cureLoan). A bot's loans are unchanged. Off: the truck is taken from the
      // check that defaults the loan. Optional in the type, so a config written before it reads as off.
      ...({ cure: { enabled: false, lateFeeShare: 0.05 } } as { cure?: { enabled: boolean; lateFeeShare: number } }),
      // What a loan is written on (purchaseLoans.ts lentOnFd). loanOnValue: a listed truck's loan, and a new unit's from a
      // person's dealership, is written on the lower of the price and the value of exactly what is sold times 1 +
      // valueSlack: the tractor with its trailer when both go, the tractor alone when not, and for a new unit the game
      // dealer's list price. The buyer brings the rest in cash, and the sales tax is on the full price. The slack is there
      // because a truck's value falls a little with age after it is listed. At the game's own dealer and used lot a loan is
      // written on the price.
      // loanKeepsLock (purchaseLoans.ts keepLoanLocked), wherever a truck can be financed: once the purchase is paid, the
      // free FD the buyer holds over what it held just before the loan landed is spend-only. The free FD it already had
      // stays free, and a purchase that falls through leaves its cash as it was, free and spend-only. The truck's spend-only
      // basis starts at no more than the price less the loan, and spend-only FD that repays the loan's principal adds to it:
      // that of a loan made with the key on, or open at a token launch that ran with betaLocks.assets and the key on.
      // When the truck leaves its owner with the loan open (a sale, a trade-in, scrap, an insurer's payout), what it brought
      // pays the loan free FD first.
      // All three are optional in the type.
      ...({ loanOnValue: false, valueSlack: 0.02, loanKeepsLock: false } as { loanOnValue?: boolean; valueSlack?: number; loanKeepsLock?: boolean }),
    },
  },

  // §Assets — wear and rebuild; million-mile trucks. Wear is what owners pay for
  // instead of a depreciation reserve (§Rates — worked example: ≈0.20 FD/mi).
  wear: {
    lifeMiles: 200_000, // PoC assumption: condition falls 1 → 0 over this many miles since the last rebuild
    mpgLossWorn: 0.2, // PoC assumption: fully worn, mpg × 0.8 (25% more fuel)
    maintRiseWorn: 1.0, // PoC assumption: fully worn, maintenance × 2
    npcLeaseCondition: 0.85, // the NPC lessor services leased trucks ("Lessor pays" major repairs)
    // PoC assumption: rebuild cost, below a new truck's price. With the curves
    // above the cheapest point to rebuild is near condition 0.6 (~80k miles),
    // ≈0.19 FD/mi all-in: about the worked example's depreciation reserve.
    rebuildFd: { workhorse: 10_000, highwayPro: 14_000, flagship: 19_000 } satisfies Record<TractorTier, number>,
    // …and a rebuild costs more the older the truck: ×2 at 500k miles, ×3 at 1M.
    // Restoring an old truck stays possible (assets are never destroyed) but gets
    // expensive, so replacing it eventually pays.
    rebuildAgeMi: 500_000,
    rebuildDays: 2,
    rebuildMaxCondition: 0.85, // a rebuild must restore real wear, so FD can't be parked in fresh condition
    milesPerLevel: 50_000,
    maxLevel: 20,
    fuelBonusPerFiveLevels: 0.01,
    maxFuelBonus: 0.04,
  },

  // §Events and drama — breakdown: mileage and maintenance weighted; delay, tow, repair bill
  breakdowns: {
    per1000MiNew: 0.015, // PoC assumption: a new Workhorse breaks down about every 67,000 miles
    wornMultiplier: 8, // rate × (1 + 8·wear²): fully worn, about every 7,400 miles
    ageMi: 800_000, // …and × (1 + odometer / 800k): old trucks break down more even when freshly rebuilt
    delayHours: [6, 18] as const,
    repairFd: [1_500, 4_500] as const, // tow + repair; on NPC-leased trucks the lessor pays
  },

  // §Assets and supply caps — facilities. Caps and weekly upkeep are the spec's;
  // prices, output and sale value are PoC assumptions. A facility originates freight
  // at its hub, taking over part of the hub's NPC demand rather than adding to it,
  // and earns its owner the goods margin (sale value − freight) plus shipper Miles.
  facilities: {
    types: {
      warehouse: { pocCap: 80, priceFd: 45_000, upkeepPerWeekFd: 2_000, loadsPerRound: 1.0, equipment: "van", saleValueOfRef: 1.18 },
      coldStorage: { pocCap: 30, priceFd: 90_000, upkeepPerWeekFd: 4_000, loadsPerRound: 1.5, equipment: "reefer", saleValueOfRef: 1.2 },
      factory: { pocCap: 50, priceFd: 120_000, upkeepPerWeekFd: 3_500, loadsPerRound: 2.0, equipment: "bySector", saleValueOfRef: 1.2 },
    } satisfies Record<
      FacilityType,
      { pocCap: number; priceFd: number; upkeepPerWeekFd: number; loadsPerRound: number; equipment: Equipment | "bySector"; saleValueOfRef: number }
    >,
    maxPerCompany: 6, // §Owned vs. leased — company caps
    maxPlayerShareOfHub: 0.6, // NPC shippers keep ≥40% of each hub's freight (§Load board — freight sources)
    shipperMilesPerMile: 0.15, // §Points — shippers
    // A facility's freight rolls like any other (board.rolloverCeilingStep, the owner paying the
    // rising ceiling) and is lost unsold when the owner gives up (board.giveUpAfterRounds): no NPC
    // expediter since 0.17.0.
  },

  // Player businesses (Jeff, 2026-10-29; TODO.md "the big sinks"): a shop, a truck stop or a fuel
  // station at a hub, bought for FD through the catalogue split (burn / treasury / reserve) plus a
  // staked bond, with weekly upkeep. A shop does the hub's maintenance, repairs and rebuilds at its
  // own price against the NPC shop's list (parts are a sink; the rest is the owner's); a truck stop
  // halves the idle fuel of trucks resting at the hub for a nightly fee; a fuel station keeps a margin
  // on the fuel bought at its hub. Owners use their own at cost. Prices scale with the catalogue index.
  businesses: {
    enabled: false,
    maxPerCompany: 3,
    // ownStockBasis (dealerships.ts sellFromStock): a unit an owner takes from its own dealership's stock takes its share of
    // the stock's spend-only basis with it, by wholesale value. Off, the basis stays with the stock. Optional in the type.
    ...({ ownStockBasis: false } as { ownStockBasis?: boolean }),
    kinds: {
      // Sized on the v29-a batch (2026-10-30): a shop at an average hub does ~1.1M FD of work a year and
      // a fuel station sees ~4.8M FD of fuel; each pays back in one to two years on its own, and an
      // owner's own fleet makes it better (parts at cost, wholesale fuel).
      shop: { priceFd: 80_000, bondFd: 40_000, upkeepPerWeekFd: 2_000, perHub: 2, partsShare: 0.7, markupRange: [0.85, 1.0] as const },
      fuelStation: { priceFd: 200_000, bondFd: 80_000, upkeepPerWeekFd: 1_200, perHub: 1, marginPct: 0.04 },
      // A truck stop (Jeff, 2026-10-30) is a site on an interstate (sites below), not a hub business: fuel
      // at a wider margin, a shop that charges over list (road service comes from here), and parking
      // that cuts a resting truck's idling to a quarter for a nightly fee. Its price scales with the
      // site's traffic (0.5× to 3× this), its bond doesn't.
      // Sized on v32–v35 (2026-10-30, Phase A): at 250k + 100k and 15 a night a stop cleared ~20k a year, a
      // ten-year payback, so bots stopped at ~25 and three quarters of breakdowns found nobody. A parked
      // truck saves 24 FD of idling, so 20 a night still leaves the driver better off.
      truckStop: { priceFd: 150_000, bondFd: 50_000, upkeepPerWeekFd: 1_500, fuelMarginPct: 0.06, partsShare: 0.7, markupRange: [1.1, 1.4] as const, idleFuelMult: 0.25 },
      // A dealership (assets; the EVE plan, step 4): it buys the factory allocation wholesale (through the
      // catalogue split: half burned) and sells new tractors and trailers at a markup over list it sets
      // within the range, delivered from stock in a week. It takes trade-ins at a share of their value and
      // sells them on from its used lot. The NPC dealer stays as the backstop, dearer and slower.
      dealership: { priceFd: 150_000, bondFd: 50_000, upkeepPerWeekFd: 3_000, perHub: 1, markupRange: [0.95, 1.2] as const, wholesaleShare: 0.85, maxStock: 24, tradeInShare: 0.8, lotMax: 10, deliveryDays: 7 },
      // The Back Lot (robbery.backLot): a fence buys what crews take and resells it; a chop shop buys chopped rigs for parts.
      fence: { priceFd: 90_000, bondFd: 30_000, upkeepPerWeekFd: 1_200, perHub: 1 },
      chopShop: { priceFd: 120_000, bondFd: 40_000, upkeepPerWeekFd: 1_500, perHub: 1 },
    },
    // Parking (Jeff, 2026-10-30): a truck sleeps at a site. Every site is a free public rest area with spaces
    // by its traffic (`spaces` at the quietest and the busiest); a player's truck stop on it adds shore
    // power (idling at a quarter), fuel, the shop and a nightly price the owner sets within `priceRange`
    // (new stops ask `defaultPriceFd`). Shutting down on the shoulder is illegal unless the truck broke
    // down: a patrol ticket of `shoulderFineFd` at `patrolOdds`, and the full idling. A driver stops at the
    // last site with room the day's hours still reach, early if the next is beyond them (trips.ts
    // planNight); a site found full sends them on. Owners add `spacesPerPurchase` spaces for
    // `spacePriceFd` each, through the catalogue split.
    // stopInTown (off): the parking choice the ticket assumes (the diaries, 2026-11-09: a 250 FD ticket with no choice
    // offered). On, a company may choose (set_night_stop "town") that a truck which has driven today and stands at a town
    // at a leg's start doesn't set out on a leg it can't finish without a shoulder night: when no site with room lies within
    // the hours left, it sleeps in that town (a legal stop, no ticket) and starts in the morning. A truck with a full day's
    // hours always sets out. Unchosen, or off: the shoulder, as today.
    // parking.stopInTownMidLeg (the director's night in town, option 1; the producer, 2026-11-13): with stopInTown and a
    // company that chose the town, a day whose hours run out mid-leg with no site with room ends at the town nearest the
    // truck's point (trips.ts nightInTown, the nearest place as a turn finds it), or the nearest one not ahead of it when
    // that one lies beyond the hours; the miles there and back count as driven. Off: such a night is on the shoulder.
    // stopInTownMaxMi (the red team's bundle pass, finding 2; engineering's placeholder for the economy): a town further
    // than this, one way, and the night stays on the shoulder as before.
    // townByDefault (the director's ruling 2 of 2026-12-11, rule 1; human companies the dispatcher's limits bind): with
    // stopInTown on, a company a person founds starts with "Stop in a town at night" chosen (Company.nightStop "town",
    // the state set_night_stop "town" leaves), which the owner may change as before (world.ts formCompany). A bot's
    // company is untouched. Off: a new company has nothing chosen, so the shoulder, as before. Optional in the type, so a
    // config written before it reads as off.
    // townOncePerStay (the producer's brief of 2026-12-12, engineering part 10): a truck that took its night in a town
    // (mid-leg, nightInTown's detour, or at a leg's start, Truck.townNight) and has not driven since stays in that town
    // for every further night of the stay (R12's restart opens a duty day every restHours without a mile driven): no
    // miles are added to its leg again, and the night is a night in that town (trips.ts moveTrucks, Truck.townStay).
    // Driving on ends the stay; the next night's town is found afresh. Off: each duty day's night takes the town again
    // (the mid-leg detour's miles added each time). Optional in the type, so a config written before it reads as off.
    parking: { spaces: [5, 40] as const, shoulderFineFd: 250, patrolOdds: 0.33, defaultPriceFd: 20, priceRange: [10, 40] as const, spacesPerPurchase: 25, spacePriceFd: 1_000, stopInTown: false, stopInTownMidLeg: false, stopInTownMaxMi: 30, ...({ townByDefault: false, townOncePerStay: false } as { townByDefault?: boolean; townOncePerStay?: boolean }) },
    // Truck-stop sites: one every so many interstate miles, ranked by the freight that passes (a gravity
    // model over the lanes), the busiest open for sale at the start, more opening as the fleet grows.
    // openPerBuilt: the open count follows coverage too — this many sites for sale per truck stop built.
    sites: { everyMi: 100, openAtStart: 100, openPerBuilt: 2, priceRange: [0.5, 3] as const },
    // Fuel on the road, without a tank model: a leg buys its first block of miles at the origin (its hub
    // station or the NPC pump) and each further block at the nearest truck stop to that mile, within reach.
    fuelRule: { blockMi: 400, stopRangeMi: 100 },
    // A breakdown happens where the truck is: the cheapest provider within reach comes out (a truck
    // stop's shop at its markup, a hub shop at its own), for a call-out fee plus the drive; with none in
    // reach, NPC road service at its markup and its wait. The drive out sets the delay.
    roadService: { rangeMi: 100, callOutFd: 400, callOutPerMi: 6, mph: 50, npcMarkup: 1.5, npcHours: 8 },
  },

  // A company's spending, as the ledger counts it (ledger.ts outflows; studio/reviews/economy-weekly-spend.md, QA's
  // finding the economy confirmed): every payment from a company to a sink, except burns and the NPC lease's deposit, so a
  // truck bought from the dealer or the lot counts in full in that week's spending (its price and sales tax, the whole
  // price on a loan, since the lender's share lands first), while a listing bought from another company is a transfer and
  // doesn't. Five readers size it as operating burn: the holding cost's working capital, the season's carryover, the
  // Reserve's cap, the prudent bots' two-week floor and lock sizing, the guide's cushion.
  // `capitalNotSpending`: on, the capital refs leave it too: `buy:` (the dealer's and the lot's orders, trailers, with
  // their sales tax), `facility:`, `business:` (a business bought, with its tax), and `listing:` (a listing's market fee
  // and tax, for evenness). Repairs, rebuilds, refurbishments, parts, loan payments, lease rent, the yard, insurance,
  // wages, fuel and tolls stay in. The readers are unchanged. Off (and absent), as today.
  ledger: {
    capitalNotSpending: false,
  },

  // §Circular economy — season close (the last 30 in-game days)
  seasonClose: {
    enabled: true, // the sim can run without seasons to compare
    lockDays: 30, // no permanent purchases (trucks, facilities) in the close window
    carryoverPct: 0.1, // "retained earnings after taxes": keep 10%…
    carryoverCapFd: 25_000, // …capped at 25,000 FD; the rest is burned…
    // …except that a company always keeps up to this many weeks of its own recent
    // spending (PoC assumption, design proposal), so a working-capital buffer —
    // the cash that carries a fleet through a bust — survives the reset.
    workingCapitalWeeks: 4,
    reputationDecay: 0.3, // the reputation record (and level) shrinks 30%
    // The year-end burn itself (studio/reviews/economy-reserve.md, the hoarding rule): false keeps the close's purchase
    // lock, reputation decay and Miles snapshot but burns nothing, for the weekly holding cost (holdingCost.withSeasons)
    // to do the job instead.
    burn: true,
  },

  // PoC assumption (design proposal, for running without seasons): a weekly
  // holding cost on cash above working capital — the season burn spread across the
  // year. Working capital is the larger of 25,000 FD and the company's own last
  // four weeks of spending, so a bust buffer is free to hold; hoards aren't.
  // Idle cash in the Equipment Finance pool pays it too; money lent out doesn't.
  holdingCost: {
    weeklyRate: 0.02, // ≈65% a year on excess cash
    minProtectedFd: 25_000,
    withSeasons: false, // with seasons on, the year-end burn does this job
  },

  // PoC assumption: insolvency. A company more than 2,000 FD in the red at four
  // weekly checks in a row is liquidated: it stops bidding, its trucks go to the
  // used market at fire-sale prices (back to dealer supply if nobody buys), its
  // facilities go back to supply, whatever it still owes is written off — shown as
  // its own faucet — and the owner restarts on the free path: an NPC lease, no grant.
  insolvency: {
    debtLimitFd: 2_000,
    weeksInDebt: 4,
    // The director's sprint §15 (solvency.ts windUpFd): the weekly check reads cash plus the Reserve and what's settling
    // out of it (the claims cap's own figure), so a company with the money in its other drawer isn't wound up. Bills
    // still post to cash, purchases and hires still need it, and receivables and pool deposits don't count. Off: cash.
    countReserve: false,
    restartAfterDays: 14, // a bankrupt sits out this long after its fleet is gone before the free-path restart
    // The director's §16 (Jeff, 2026-11-15, "for now"; the economy's study, economy-fleet-entry-2026-11-15.md): a failed
    // NPC fleet (a fleet the opening founded) is wound up once its liquidation is done, as a retired bot (population.ts
    // retireCompany: its paper paid, its debts written off), counted once in w.fleetsWoundUp, and never restarted. A
    // player's restart on the free path, and every other company's, is untouched. Off: it restarts on the free path.
    windUpNpcFleets: false,
    // The red team's 0.25.6 figures (redteam-0256-2026-11-16.md §4; older than 0.25.6): a retired bot (solvency.ts
    // settleRetired: the dial's, windUpDormant's, windUpNpcFleets') leaves money behind: the invoices owed to it keep
    // paying into the dead account, and its positive cash stays out of circulation. On: its receivables are settled at the
    // retirement, as at their due day, and the cash it then holds goes to sink:retired_cash (back to the reserve in
    // circular mode). Off: as before.
    retireSettlesFully: false,
    // paysFromHoldings (the director's ruling 1 of 2026-12-14): a payment from one company to another, either of them a
    // person's, pays what the payer holds (cash and the Reserve), up to the bill; the rest is charged to the payer all the
    // same and held back for the payee in the payer's own account co:owed:<payer id> (Company.owedTo), paid to the
    // creditors oldest bill first each week before the wind-up check as the payer climbs back above zero (solvency.ts
    // payCompany, releaseOwed). At a restart or a retirement what is still held back goes to sink:unpaid before the
    // write-off. Off: every payment posts in full. Optional in the type, so a config written before it reads as off.
    ...({ paysFromHoldings: false } as { paysFromHoldings?: boolean }),
    // windUpSettlesFully (the director's ruling 3 of 2026-12-14), for a person's company: the wind-up check counts the
    // deposit its NPC lease holds beside cash and the Reserve (solvency.ts windUpFd); at the wind-up's start the deposit is
    // handed back into cash and the paper it holds from the world or from the same person's other company is settled now,
    // as at its due day, so both pay its debts (startLiquidation); paper another company owes it keeps its due day and is
    // paid to it then. At the restart: the paper it holds from the world or the same person's other company is settled
    // now; the paper other companies still owe it goes to the NPC factor with no advance and no fee, paid by the payer at
    // its due day, the company paid nothing for it; then settleOwed, the write-off, and the NPC lease's deposit starting
    // again from nothing, held back from pay as for a newcomer (restart). A bot is untouched. Off: as before. Optional in
    // the type, so a config written before it reads as off.
    ...({ windUpSettlesFully: false } as { windUpSettlesFully?: boolean }),
    // countAllDeposits, with windUpSettlesFully on, for a person's company: the weekly check counts the deposit of every
    // truck it leases from the NPC lessor, the extra leases' (freeEntry.leases) beside the free path's (solvency.ts
    // windUpFd). False (and absent): the free path's alone.
    ...({ countAllDeposits: false } as { countAllDeposits?: boolean }),
    // blocksStandingOrders (the director's ruling 6e of 2026-12-14): a person's company being wound up cannot set standing
    // orders (actions.ts); its orders come back at the restart. Off: the action is taken as before. Optional in the type.
    ...({ blocksStandingOrders: false } as { blocksStandingOrders?: boolean }),
    // capitalCallBack, for a person's company: each transfer of capital out to the owner's other company (brokerage.ts
    // transferCapital, the formation's included) is kept on the sender (Company.capitalSent: its day and FD, the fee apart),
    // those older than `callBackDays` dropped. At the restart after a wind-up, once what it held back is settled
    // (settleOwed), what it still owes is first called back from the owner's other company: what it moved there within the
    // `callBackDays` days before the wind-up began, less what came back the other way from the window's start, up to what it
    // owes, so its cash never goes above zero; the call may take the other company under zero. Then the rest is written off
    // as before. None when the other company is being wound up, has retired, or there is none. Both companies are told
    // (GameEvent capitalCalledBack). A bot is untouched. Off: as before. Optional in the type, so a config written before it
    // reads as off.
    ...({ capitalCallBack: { enabled: false, callBackDays: 84 } } as { capitalCallBack?: { enabled: boolean; callBackDays: number } }),
    fireSaleStartPctOfValue: 0.7,
    fireSaleStepPctOfValue: 0.1,
    fireSaleFloorPctOfValue: 0.25,
  },

  // PoC assumption: broker risk. NPC shippers sometimes don't pay — more often in
  // a downturn — and the broker still owes its carrier. And brokers sell to
  // shippers on contract rates that trail the spot market by about a month: when
  // spot spikes in a boom the broker pays carriers more than the contract brings
  // in, and when spot falls in a bust the contract pads the margin.
  brokerRisk: {
    defaultRate: 0.02, // share of brokered loads the shipper doesn't pay, at a neutral cycle…
    downturnSensitivity: 3, // …× (1 + 3 × how far the demand dial is below 1)
    contractLagDays: 30,
    // A brokered load nobody hauled before the shipper gave up: the broker pays the shipper this share
    // of the contract as a fall-off charge, and will pay carriers up to that much over the contract
    // to avoid it (0.17.0: no NPC carrier covers it any more).
    fallOffShare: 0.15,
    // The AI brokers hold to the fall-off line (economy-ai-brokers-2026-11-13.md; off until a ruleset): windows' per-hub
    // cover rule runs with windows off too (windows.coverDays, coverMinLoads and brokerMaxLostShare, the same tally across
    // the AI brokers, a fall-off counted as lost), and the walk never pays a carrier past contract × (1 + fallOffShare),
    // the spot branch inside that cap. The 15% stays.
    fallOffLine: { enabled: false },
    // The AI brokers that can no longer trade (the economy's condition, economy-broker-windup-2026-11-15.md): weekly, an
    // AI broker under its licence stake, holding nothing open (no loads, no paper it owes) and with too little cash to
    // restore the licence, for dormantWeeks checks running, is wound up as a retired bot (population.ts retireCompany:
    // its paper paid, its stake back if no bond is held, its debts written off), and the surety premium stops. A
    // player's brokerage never is; it has its own lapse. Off: such a broker pays the premium until it is liquidated.
    windUpDormant: false,
    dormantWeeks: 8,
    // Entry by conditions (the director's §3; Jeff, 2026-11-15, "for now, but ideally we want players to open
    // brokerages"; the economy's sizes, studio/reviews/economy-broker-entry-2026-11-15.md; brokerEntry.ts). Weekly and
    // national: the flow signal, NPC tenders offered to brokers over the last flowWeeks per trading broker (licensed, not
    // wound up, not liquidating; players' brokerages and the founded-but-not-open counted), against the same measure over
    // the rule's own weeks refFromWeek to refToWeek; and the margin signal, the AI brokers' margin after costs over the last
    // marginWeeks. With the flow over flowRatio × the reference and the margin over marginMin, one AI brokerage (at most
    // maxPerWeek) is founded, to open lagDays later with the opening's kit (the starting grant and the licence stake, a
    // persona, new authority and a new name, no payment history), its capital drawn on the emission cap's budget under
    // faucet:broker_entry. Its loads and card say it's new for newLabelDays. Runs with windUpDormant. Off: no signal is
    // kept and nothing enters.
    entry: {
      enabled: false,
      flowWeeks: 8,
      refFromWeek: 5,
      refToWeek: 12,
      marginWeeks: 13,
      flowRatio: 1.5,
      marginMin: 0.05,
      maxPerWeek: 1,
      lagDays: 120,
      newLabelDays: 90,
      // The director's players-first ruling (director-broker-players-2026-11-15.md): the AI entrant is the backstop, so it
      // yields to a player. `yields` (§1): a brokerage formed by a carrier (brokerage.ts formBrokerage) withdraws the newest
      // brokerage founded and not yet open, one for one (brokerEntry.ts yieldEntrant); its capital was never drawn.
      // `signal` (§2): the two readings shown to players, on the brokerage screen before forming and in the monthly report
      // with players' and AI's brokerages counted apart. `hint` (§2): What now?'s opportunity, once, at the lowest tier,
      // only with the signal over its lines, the layer open, the carrier able to form today and keep its working cash;
      // off until the economy shows a player brokerage formed at the signal clearing its costs within 90 days. `path`
      // (§3): before the carrier can afford one, the brokerage screen says what it takes and what the carrier has (with
      // entry off too). All off until a ruleset.
      playersFirst: { yields: false, signal: false, hint: false, path: false },
    },
  },

  // Item 4, delivery windows (engineering's proposal engineering-item4-delivery-windows.md; the director's calls, DECISIONS.md
  // 2026-11-08; the economy's sizes, studio/reviews/economy-delivery-windows.md). A load is posted ahead, ready at its
  // shipper's dock on its lead day, with a pickup window and a hard delivery deadline. Unbooked when its pickup window
  // closes it is lost: no slide, no re-post (a broker pays its fall-off charge, brokerRisk.fallOffShare: one figure for
  // "the shipper gave up"). Its price holds while it has slack, and walks only in its last rounds. Off: the ten-round
  // rollover and give-up of board.ts, on every path.
  windows: {
    enabled: false,
    // NPC lead days, as [from, to, weight]: a bucket by weight, then a day inside it. 45% for today, 30% tomorrow, 15% the
    // day after, 10% three to five days out.
    leadDays: [
      [0, 0, 0.45],
      [1, 1, 0.3],
      [2, 2, 0.15],
      [3, 5, 0.1],
    ] as const,
    // Hours from readyT to the pickup's close: an appointment shipper's slot, a first-come (or daylight) dock's day. Batch 4
    // (the economy's sizing, the director's amendment): 24 / 48, from 12 / 24, which brought the loads back.
    pickupHours: { appointment: 24, firstCome: 48 },
    // The director's sprint §18 (economy-deadline-gate-2026-11-15.md, passed): "Deliver by" tightens by a multiplier on
    // every commodity's windowHours, read where the hours are read (windows.ts windowHoursOf: the deadline and appointment
    // in openWindow, freight.ts's appointment with windows off, the guide's table), to the hour. The table in
    // packages/data commodities.ts stays as it is. 1 reads as today; the gate's arm is 0.25, every commodity alike.
    windowScale: 1,
    // The director's ruling 21 (director-sprint-2026-11-15.md §21; QA's 0.25.5 replay, item 4): a pickup window always
    // holds the pickup dock's first full open day. Its close is the later of the ready time plus pickupHours and the end of
    // the dock's first whole open hours at or after the ready time (docks.hours, docks on), and "Deliver by" counts from
    // that close as before; a hot load's deadline counts from that day's opening when the close moved. A dock with no
    // hours (an appointment dock, a first-come dock round the clock) and a window that already holds a full open day don't
    // change. Off: the ready time plus pickupHours, as before.
    // The director's §28 (ruling 21 re-ruled narrow, for 0.25.7's gate): "move" makes only a window with less than a
    // loading's open hours (dwell.loadMinutes[1]) ready at the dock's next opening; its window, "Deliver by" and any hot
    // deadline then count from there, as for a load posted at that opening. No clip, no moved close. `true` is §24's
    // clip-and-move (withdrawn by §28, kept for comparison); false is neither.
    fullOpenDay: false as boolean | "move",
    // The urgency walk (the director's call 3): flat while more than this many rounds of slack remain before the pickup
    // closes; in these last rounds the ceiling steps as a rollover does (board.rolloverCeilingStep) and book-now walks to
    // it, one step a round, at most this many steps. A player poster's load stays as posted, but for a shipper's tender to
    // a person's brokerage with brokerage.tenderWalk on. Batch 4: 4 (from 2), the same walk over a 48-hour life's last two
    // days (about +46%), never over the walked ceiling.
    urgencyRounds: 4,
    // Batch 4, unserved demand prices the next posting (the economy's sizing, the director's amendment): loads lost at their
    // pickup's close are remembered per hub and trailer, decayed with this half-life, and join the open loads in the hub's
    // load-to-truck ratio (freight.ts), each counting as lostMemoryWeight open loads, so the reference rises where freight
    // goes unhauled. Only NPC shippers' freight counts (NPC direct and the AI brokers'), never a player's brokerage or a
    // facility's, so no player can post loads to be lost and raise a hub's rate.
    lostMemoryHalfLifeDays: 7,
    lostMemoryWeight: 1,
    // Batch 5 (studio/reviews/economy-delivery-windows-batch4.md §3; DECISIONS.md 2026-11-10): while windows are on, the
    // hub's load-to-truck ratio clamps at this top instead of rates.ratioClamp's (2.5), so the memory's lift on the
    // reference reaches about 6^0.35 ≈ ×1.87 instead of ×1.38. One clamp in posting (freight.ts), so every reader of the
    // ratio sees it: the reference and book-now's opening, the reload index (destination pricing, the expected wait, the
    // local-first share, the dispatcher's lookahead, the bots' choice of trailer), the contract index, w.lastRatio and
    // w.lastRatioEq. rates.ratioClamp stays as it is for everything else, and off this is never read. A facility's goods
    // are priced from the ratio without the memory, under rates.ratioClamp (freight.ts facilityRef).
    // Batch 7 (studio/reviews/economy-delivery-windows-batch6.md §3, option 1): what a shipper pays a broker never carries
    // the memory either. Every brokered tender, an AI broker's and a player's brokerage's alike (freight.ts tenderToBroker),
    // is priced from a second contract index, w.contractIndexBase: the same lag, read from the ratio without the memory
    // under rates.ratioClamp, from the contract index as it stood the round windows came on; its destination's reload terms
    // read the memory-free reload index, as a facility's goods do (freight.ts contractRef, withBaseReload). So the memory
    // lifts what the board pays a carrier for a load, not the broker's contract. A carrier's own shipper contract
    // (contracts.ts contractRate) still reads the market's contract index, memory and all.
    ratioClampTop: 6,
    // Batch 8 (economy-delivery-windows-batch7-2026-11-12.md §4.1; the producer, 2026-11-12): the memory's lift steeper,
    // not higher. While windows are on, this exponent takes the place of rates.ratioExponent (0.35) in all three of its
    // reads in freight.ts generateRoundFreight: the board's reference (refRateOf), the contract index (the carriers'
    // contract pay) and batch 7's memory-free contract index (every brokered tender), as the economy's two-seed check ran
    // it (rates.ratioExponent 0.5 in the windows-on arm: the rate 3.73 against the off arm's 3.77). The clamp's top is
    // unchanged. Off, rates.ratioExponent as before.
    ratioExponent: 0.5,
    // Batch 4, the same-day premium (Jeff, 2026-11-09, a market rule): an NPC load posted for pickup the same day (lead 0)
    // pays this on its reference at posting; the ceiling, book-now and a broker's contract follow from it. Not on a hot load
    // (its premium is its urgency); book-now never over the ceiling, the walk never over the walked ceiling.
    sameDayPremium: 1.1,
    // Batch 6 (studio/reviews/economy-delivery-windows-batch5.md §3; DECISIONS.md 2026-11-10), as batch 7 (§3–4 of
    // economy-delivery-windows-batch6.md) changed it: who covers what they take. A trailing week (coverDays) of loads taken
    // and loads lost at their pickup's close is kept per hub (windows.ts tally): the AI brokers' together (b:{hub}), the
    // hub's facility freight, and the hub's NPC shippers' freight, posted and lost (n:{hub}: NPC direct and the AI brokers',
    // as the lost-load memory counts it). A share counts once coverMinLoads were taken (or posted) in the week.
    // brokerMaxLostShare: at a hub whose AI brokers lost this share of what they took, every AI broker passes the tender up
    // and it goes to the board, as a capped tender does (freight.ts tenderToBroker). A player's brokerage is never tallied,
    // and is held by it only with coverEveryBroker on (below).
    // The bots' facility test reads the hub's facility lost share (ruleBots chooseFacility); with too few facility loads,
    // one less the hub's NPC shippers' lost share; with too few of those, 0 (nothing says freight moves there, so a bot
    // doesn't buy). A bot closes a facility that has run at a loss (its netFd under zero) facilityCloseWeeks after it
    // bought it (windows.ts closeFacility).
    // Batch 7, a tender held for a player's brokerage (brokerage.ts): while held it has no window; the lead drawn at
    // posting is kept on the hold and the window opens from it when the hold ends (endHold: posted, declined, or tendered
    // to its own carrier), so the hold never eats the window. Off, the window is drawn at posting as before.
    coverDays: 7,
    coverMinLoads: 4,
    brokerMaxLostShare: 0.25,
    facilityCloseWeeks: 8,
    // Batch 8 (§4.2): a bot facility closed at a loss blocks bot facilities at its hub for this many weeks (w.facilityBlocked,
    // windows.ts blockFacilityHub; ruleBots chooseFacility skips the hub), so the next bot doesn't rebuild where the last
    // one failed; the tally's week is too short to remember.
    facilityBlockWeeks: 26,
    // Booking ahead, the dispatcher (batch 3): a truck on a job is planned for its next load once it will be free within
    // this many hours (canMake's projection), priced from where and when it's free; one ahead, never a third.
    planAheadHours: 12,
    // The dispatcher's limits (dispatcher.limits.enabled, rule 4): a human company's truck on a job is planned for its next
    // load only once it will be free within this many hours; the AI's keep planAheadHours.
    planAheadHoursHuman: 12,
    // The director's ruling 4 of 2026-12-11 (human companies the dispatcher's limits bind): a truck on a load is planned
    // for its next load once its usual free time (windows.ts usualFreeOf: each dwell at the middle of its range, the
    // docks' hours as they fall, a set slot as set, no planning margin) is within planAheadHoursHuman, and it still
    // takes only the loads it can make from its latest free time (freeOf, canMake); the wait from the usual time to a
    // pickup counts against the load in its ranking (standingOrders.ts pickupWaitCost). Off: planned once the latest
    // free time is within planAheadHoursHuman, as before.
    planFromUsual: false,
    // The producer's part 8 (human companies the dispatcher's limits bind): canMake's clock (windows.ts Run.start) for a
    // truck standing off duty with its duty day's reset still ahead (trips.ts dutyResetAt) knows that reset, as
    // trips.ts moveTrucks does: where the run would take a rest for want of hours before it has driven, it stands until
    // the reset instead, and a stop that reaches the reset gives the day's hours back. So the free times (freeOf,
    // usualFreeOf) stand still through a rest. Off: such a run takes a whole hos.restHours rest from where its hours run
    // out, as before.
    restUntilReset: false,
    // canMake's margin at the planning's knife edges (batch 3): a dock that closes within this many minutes of the arrival
    // counts as closed (a Friday-night close costs a weekend); a day that can't finish its drive with this much of its hours
    // to spare ends this much early, as a truck stops at the last site within its hours (sites.ts planNight); and the pickup
    // and the deadline must be made with this much to spare.
    planMarginMinutes: 60,
    // QA's 0.25.6 pass, item 2: the margin at the shipper's dock counts from the truck's arrival, not from the ready time it
    // already waits for. A truck there before the ready time by the margin is sure to be at the dock when it's ready, so a
    // load ready Fri 18:00 at a dock that shuts at 19:00 plans its loading at 18:00, as trips.ts loads it, not on Monday.
    // An arrival within the margin of the close still counts it closed. Off: the margin counts from the ready time, as before
    // (the page's sheet reads it on either way for its "delivers about", windowsui.ts agreement).
    marginFromArrival: false,
    // Claims, as shares (the economy's sizes, 2026-11-09), read by the booking-ahead batch: a late delivery (after
    // latestDeliveryT) of the load's pay as booked; a no-show (booked, not picked up by latestPickupT); a cancellation
    // (release_load) before, and in, the urgency rounds. Kept in order: cancel early < late < no-show = cancel urgent.
    lateClaimShare: 0.2,
    noShowClaimShare: 0.25,
    cancelClaimShare: { early: 0.1, urgent: 0.25 },
    // The director's ruling 1 (director-0250-rulings-2026-11-13.md, "one deadline"): while windows are on, a load is on
    // time when delivered by its "Deliver by" (latestDeliveryT), the time the late claim already reads. The on-time mark,
    // the reputation, the standing's on-time share, the miles' late factor, a hot load's kept premium and the delivered
    // event's on-time flag all read it, so the old due time (the legal drive, the worst-case dock, 12 hours of slack) no
    // longer marks a load late. The miles' early tier is off while it's on (the producer's choice (c), 2026-11-13): on time
    // or late only; a visible early bonus, with its time on the card, is the director's to design if wanted. Off: the old
    // due time, with its early tier, as before.
    oneDeadline: false,
    // The red team's sprint pass (ruleset 0.25.2): claims in full. On, a claim posts in full from the carrier, as any bill,
    // and may take it below zero; only the part paid to a player poster (a broker, a shipper or a re-post that's a
    // company) is capped, at what the carrier held (cash, the Reserve and what's settling out of it); the rest goes to the
    // sink, which mints nothing. Off: capped at the cash account, as the bundle pass had it.
    claimsInFull: false,
    // claimsOnBookNow (the director's ruling 4 of 2026-12-14), for a person's company: a load its hand bid wins in the
    // round under the load's Book now (board.ts clearRound) keeps that Book now as its claim rate (Load.claimRate), and a
    // release, no-show or late claim on it is priced on it (claimOn); the pay stays the rate won. Off (and absent): every
    // claim is priced on the rate won.
    ...({ claimsOnBookNow: false } as { claimsOnBookNow?: boolean }),
    // The red team's sprint pass (ruleset 0.25.2): spoilage after the deadline. On, with windows on, a perishable's spoil
    // clock runs from its "Deliver by" (latestDeliveryT), the guide's "24 h after", read at arrival as the mark is; a
    // spoiled load is never on time. Off: from the appointment, at the end of unloading, as before.
    spoilAfterDeadline: false,
    // The director's sprint §1 (releasing the current load before pickup): the load a truck is heading to may be released
    // until it's picked up, at a load booked ahead's shares (cancelClaimShare: the early share outside the urgency rounds
    // and after a breakdown, the urgent share inside them; past the pickup's close a no-show), with the same mark, and it
    // goes back on the board, never to the releasing carrier. The truck stops at the town nearest its point on the leg (the
    // miles so far sunk), and a load booked ahead moves up, checked again. A breakdown's ask covers the current load too.
    // Once loaded, never. Off: only a load booked ahead can be released, as before.
    releaseCurrent: false,
    // Jeff, 2026-12-06 (ruleset 0.26.0): the cover rule holds every broker. On, at a hub whose AI brokers lost
    // brokerMaxLostShare of what they took over coverDays (coverMinLoads taken), a shipper's tender is offered to no
    // broker: a person's brokerage and a carrier's own brokerage pass it up too (windows.ts brokerUncovered), and it stays
    // on the open board as the shipper's spot freight. The tally is unchanged: the AI brokers' takes and losses only. A
    // tender a brokerage already holds when its hub closes stays as it is. Off: only the AI brokers are held, as before.
    coverEveryBroker: false,
  },

  // §Roles — carrier authority; broker license and bond. Renew each season.
  permits: {
    carrierAuthorityFd: 300, // MC filing fee
    brokerLicenseRenewalFd: 300,
    brokerBondFd: 75_000,
    suretyPctPerYear: [0.02, 0.12] as const, // Surety Desk premium by credit: best reputation 2%, worst 12%
  },

  // PoC assumption (design proposal): fleet overhead — dispatch, compliance,
  // terminals — charged weekly per truck in brackets, like a tax schedule: truck
  // number k pays the rate of the highest bracket it has reached. The first three
  // trucks are free, so owner-operators and small fleets never pay. It's a fixed
  // weekly cost, not a per-mile one, so it doesn't move anyone's break-even or
  // bids: it takes fleet rents (§Owned vs. leased: ownership buys scale, plus
  // risk) without pushing rates down onto leased owner-operators.
  //
  // Brackets sit below what a typical fleet truck earns (≈900–1,000 FD/week
  // before overhead), so most fleets pay rather than park. Fleets that respond by
  // parking or growing less hand capacity to smaller carriers, and the trucks
  // left earn more, so this shifts who owns capacity more than it raises the sink
  // ratio (see README).
  fleetOverhead: {
    brackets: [
      // Dispatch moved out to hired dispatchers' salaries (labor), so ~100 FD/truck-week less than before.
      // …and ~40 less again for yard rent, now charged by home hub (homeBase).
      { fromTruck: 4, weeklyFd: 210 },
      { fromTruck: 6, weeklyFd: 410 },
      { fromTruck: 11, weeklyFd: 560 },
      { fromTruck: 21, weeklyFd: 660 },
    ],
  },

  // PoC assumption (design proposal): free entry, so capacity can grow into a boom
  // instead of the PoC caps turning every boom into fleet rents.
  freeEntry: {
    // The free tier (Jeff, 2026-10-31; counsel decides which ships). "lease": a newcomer starts on the NPC
    // lease, as today. "spendOnly": the same, but after launch what the free path earns stays spend-only until
    // the company owns a truck (identity checks come with real money), so a farm can't cash it out. "none":
    // after launch a newcomer has no free path: it buys FD with its own dollars and buys a truck, on a
    // purchase loan when they're on.
    freePath: "lease" as "lease" | "spendOnly" | "none",
    // Sprint 1 (Jeff, 2026-11-02; studio/sprints/2026-11-02-first-ten-minutes.md): a one-truck company's standing
    // orders stay off until its owner has placed a bid (or booked a load) by hand, and the truck waits at home.
    // Sprint 0's playtests found the default dispatcher bid for a new player before they had read the board. Bots
    // place their first bid by hand too (ruleBots.ts firstBidByHand). Off in the base config; on live since
    // 0.19.2-phase0.31 (v55-a sized it: the free path loses nothing the batch can see).
    firstBidByHand: false,
    // Extra NPC leases (§Assets: "the NPC lease fleet is separate, unlimited"):
    // a carrier that owns a truck can lease more Workhorses, any trailer, on the
    // free path's terms — the lessor's share of gross (costs.npcLeaseShareOfGross: 15% here, 25% in the live levers
    // since 0.26.0), the lessor maintains them — with no
    // capital down. Leased trucks count toward fleet overhead and the company cap.
    // The lessor's fleet grows when nearly all of it is out and freight is going
    // uncovered, and shrinks as leases come back in a slack market, so there's a
    // lag both ways.
    leases: {
      enabled: true,
      startFleet: 150,
      maxFleet: 2_000,
      growthPerMonth: 0.15,
      shrinkPerMonth: 0.1,
      tightUtilization: 0.9,
      slackUtilization: 0.6,
      maxPerCompany: 10,
      minTermDays: 28,
      minWeeklyFd: 250, // minimum rent: a leased truck pays at least this a week, share or not
      // Leases priced by the truck's value (Jeff, 2026-10-31: "even leasing requires some type of token
      // stake", a deposit of at least 25%; the v40 calibration: dear trucks pushed everyone into a lease
      // at 15% of gross whatever the truck cost). An NPC lease pays at least `weeklyShareOfValue` of the
      // truck's value a week, and the lessor holds a refundable deposit of `depositShare` of it: paid up
      // front on an extra lease, held back from the free path's settlements (`escrowShareOfPay` of each)
      // until it's whole, and paid back when the truck goes back or is replaced. The free path's truck is
      // an older one, valued at `starterValueShare` of a new rig (lease-purchase programs run used trucks).
      // Off until the batches size it.
      // `depositToPurchase` (2026-10-31, after v45): the deposit a free starter's lease holds counts toward its first
      // truck, released into its account when it buys, so the deposit is savings, not a second pot to fill.
      byValue: { enabled: false, weeklyShareOfValue: 0.005, depositShare: 0.25, escrowShareOfPay: 0.3, starterValueShare: 0.35, depositToPurchase: false },
    },
    // OEM build slots: when the dealer's remaining supply of a tractor tier or
    // trailer type (outside the starter reserve) is under 10% of its cap while
    // freight goes uncovered, the dealer adds 5% of the cap that month. A change
    // from the spec's "caps never raised within a season". Off by default: on 10
    // seeds it added ~700 trucks that stayed through every bust, while leases
    // came and went with the cycle (README — free entry).
    dealerGrowth: {
      enabled: false,
      lowSupplyShare: 0.1,
      uncoveredFillRate: 0.8, // board fill rate (smoothed share of open loads clearing per round) below this
      growthPerMonth: 0.05,
    },
  },

  // PoC assumption (design proposal): a revenue-funded FD buyback before FD has a
  // market. Each in-game week the treasury spends a fixed dollar budget — a stand-in
  // for a share of real revenue — in a sealed reverse auction: companies offer FD
  // with a minimum price, the cheapest offers fill first, everyone filled is paid
  // the same clearing price, and the FD bought is burned. Unspent budget rolls over.
  // The only way FD becomes dollars in this mode; off unless a run turns it on.
  buyback: {
    enabled: false,
    usdPerWeek: 5_000,
  },

  // Design proposal (Jeff's direction, replacing the spec's separate Season 2
  // token): FD itself becomes buyable and sellable for dollars after a beta. Every
  // number here is an assumption to tune; see TOKENOMICS.md.
  token: {
    // The settlement fee (Jeff's yes, 2026-11-13; economy-settlement-fee-spec-2026-11-13.md; the director's name and words,
    // studio/reviews/director-eve.md §1): `share` of every cleared load (on the carrier's pay, from the carrier; a
    // double-broker's spread, from the re-poster) and every sale between companies (from the seller: a listing, a trade-in
    // to a player dealership, a dealership's new stock, a business or facility, a player lease's weekly rent), burned as
    // sink:trade_burn, outside the cap's refill (engine settlement.ts). Never on a purchase from the NPC, between one
    // owner's two companies, or on a company's own freight. The break-even counts it as a share of gross, like the lessor's.
    // Off: nothing posts to the tag, and every reading is as before.
    settlementFee: { enabled: false, share: 0.01 },
    enabled: false,
    betaYears: 2, // launch at the end of in-game year 2 (≈6 real months at the live clock)
    // Design decision (Jeff, 2026-10-29): during beta the AI fleet may not grow past this multiple
    // of its starting size (null: no cap). The market stays short of trucks until humans bring
    // them, so the airdrop season rewards early commitment; bots still replace and sell trucks.
    betaAiFleetCap: 1 as number | null,
    // Design decision (Jeff, 2026-10-29; TOKENOMICS.md "The circular economy"): a capped supply.
    // Nothing is minted after genesis. NPC shippers pay carriers out of a reserve that every sink
    // refills (fuel, wages, fees, the profit tax, the launch reset…); only dollars and forfeits burn
    // (buybacks, the sell fee, forfeited airdrop slices, the season-close burn when seasons run).
    // Reference rates follow the reserve against its genesis level: hoarding drains it and lowers
    // rates, spending refills it and raises them. Off by default so the sims can compare both.
    circular: {
      enabled: false,
      capFd: 1_000_000_000,
      // Genesis: the reserve, the launch pool (25M FD at $0.01) and four airdrop seasons (23M);
      // the rest is held by the treasury, unissued.
      // `dev` (2026-11-01, proposed to Jeff): the team's allocation, split from the protocol treasury (the auction tranche,
      // later seasons, liquidity, bounties) so the vest below is a bounded share with an end, not the whole treasury. 0:
      // the vest sells from the treasury allocation, as before.
      shares: { reserve: 0.6, pool: 0.025, airdrop: 0.023, dev: 0 },
      // The team's allocation goes to the reserve (engine ledger.ts genesisShares): on, `shares.dev` is part of the
      // reserve's share at genesis, there is no team allocation and nothing vests (token.ts weeklyVest). Off: as above.
      teamToReserve: false,
      // Where FD that burns goes (engine ledger.ts sinkCredit, CIRCULAR_BURNS: the season close, buybacks, the burned parts of
      // fees and forfeits, the exchange's and the bridge's fees, a forfeited airdrop, the haircut and the slash on a stake, the
      // burned share of the profit tax and of the catalogue's prices, the expedite fee and the settlement fee). "none" (and
      // absent): it is destroyed. "all": it goes to the reserve, so it is still supply and is not counted as burned.
      // "allButBuyback": the same, but the FD a buyback buys is still destroyed. Read when a world is made.
      ...({ burnsToReserve: "none" } as { burnsToReserve?: "none" | "all" | "allButBuyback" }),
      reserveFactor: { exponent: 1, clamp: [0.5, 2] as const }, // rates × (reserve ÷ genesis reserve)^exponent, clamped
      // How much of the profit tax still burns under the cap; the rest refills the reserve. With none
      // burning (runs/v25-a) the price ended $0.0044 against $0.0084 open: the dial Jeff weighs
      // against "deflation only from dollars".
      taxBurnShare: 0.5,
      // Whether the monthly sinks-over-faucets stabilizer may still cut NPC freight volume under the
      // cap (fewer loads in a slump) beside the reserve pricing them lower. runs/v25-d: with rates alone
      // (floor 0.5×) the reserve kept draining ~100M a year after launch.
      volumeStabilizer: false,
      // The balance dial (Jeff, 2026-10-30): what NPC shippers pay per mile moves each month toward the
      // sink-to-faucet target (token.sinkFaucetTargetLive after launch) — down while players as a
      // group take out more FD than the game takes back, up when the game takes too much. A balanced
      // economy pays out what it takes in; what a player earns then comes from other players and
      // from running a better company, not from the reserve.
      // windowDays: the dial reads the ratio over this many days, so a noisy month doesn't flip it.
      // `start` (R11, economy-player34.md stage 2): where the dial stands on day 0. Today 1, so the beta opens at the base
      // rates and the dial spends its first year walking them down to where the sinks balance.
      rateStabilizer: { enabled: false, stepPerMonth: 0.03, range: [0.5, 1.2] as const, windowDays: 30, start: 1 },
    },
    // The emission cap (2026-11-04, Jeff: "a capped FD supply from now"; retuned 2026-11-07; studio/reviews/economy-emission.md,
    // emission.ts): NPC freight stops being an elastic faucet. Every FD an NPC shipper commits to a company for freight draws
    // on a monthly budget at the invoice, whichever route pays it (net 30, the factor, the lessor, NPC detention), so the
    // lessor's pay is in and the payment terms' timing is out of the pacing. Two schedules behind `refill`. 0 (G): first ×
    // r^month with r = 1 − first ÷ (cap − genesis), summing to the cap less genesis (circular.capFd less what genesis holds
    // outside the reserve: the 600M reserve is all NPC freight would ever pay out gross). Above 0 (R): month 0 is
    // `firstMonthFd`; each month after re-emits `refill` of what the sinks returned over the last `refillWindowDays` (scaled
    // to a month) plus a published subsidy, subsidy.firstMonthFd × rs^month with rs = 1 − first ÷ total, so faucets ≈ sinks
    // + the subsidy by construction and the net emission is finite. Pacing, daily (dailyEmission): the budget left for a
    // rolling `horizonDays` horizon (this month's remainder, overspend carried, plus the next month's share) against the
    // recent spend per unit of lever (the last `windowDays`, each day read against the lever in force `lagDays` earlier, the
    // delivery lag) gives the lever product that lands the horizon on budget; it moves at most `stepPerDay` a day and
    // opens at `warmStart`, held there until the window holds lagDays + holdAfterLagDays closed days (before that nothing
    // has been delivered and the spend per lever would read near zero). The lever: NPC posted volume first (demand.ts
    // planFreight, down to volRange[0]), then the NPC reference rate (freight.ts, floored at multRange[0], about break-even
    // for a leased owner-operator), so the product never goes under volRange[0] × multRange[0]. While the cap is on, the
    // balance dial (step.ts monthlyStabilizers, ceiling.ts) holds both ways (dialOneWay false) or may lower NPC rates and
    // never raise them (true); the published volume dial follows the rules' dial while the cap is slack (the lever product
    // at 1 for pacing.lagDays + holdAfterLagDays closed days) and holds where it stands while it binds (the clause of
    // 2026-11-08, economy-emission.md §16: a dial held while the cap binds cannot ratchet, §14), both ways (volumeDialOneWay
    // false) or down only (true). Nothing moves NPC freight up against a binding cap. R's base is
    // the trailing sinks (refillNet false) or the trailing sinks less the trailing
    // faucets other than NPC freight pay — loans, deposits, payouts, what the freight faucet need not balance (true).
    // Sized 2026-11-07 (economy-emission.md "Retune"): the pacing 14 / 0.03 / 5 and the opening at 0.5 are the gate's.
    // Switched on only in LIVE_LEVERS at the bump.
    emission: {
      enabled: false,
      capFd: 1_000_000_000,
      genesisFd: 400_000_000,
      firstMonthFd: 36_000_000,
      multRange: [0.8, 1] as const,
      volRange: [0.5, 1] as const,
      pacing: { horizonDays: 30, windowDays: 14, lagDays: 5, stepPerDay: 0.03, warmStart: 0.5, holdAfterLagDays: 2 },
      refill: 0,
      refillNet: false,
      refillWindowDays: 90,
      // R's subsidy: firstMonthFd × (1 − firstMonthFd ÷ totalFd)^month, summing to totalFd; or, flat, firstMonthFd every
      // month until the reserve is spent (the schedule the gate ran its ten seeds on, 5M a month: economy-emission.md §16.7).
      subsidy: { firstMonthFd: 3_000_000, totalFd: 60_000_000, flat: false },
      dialOneWay: false,
      volumeDialOneWay: false,
    },
    launch: {
      // Beta FD is play money: above working capital it's burned at launch, and the
      // working capital kept is locked — it can be spent in the game, not sold.
      keepWorkingCapital: true,
      // The treasury opens an FD/USDC pool (protocol-owned liquidity, never withdrawn)
      // with its own dollars and FD minted at the opening price.
      seedUsd: 250_000, // the spec's placeholder; TODO.md "launch without capital": 0 with the one-sided range below
      // The launch price is what the dollars support (Jeff, 2026-10-29): with dollars on hand (the seed
      // plus the farming season's window), the pool opens two-sided with FD from the pool allocation
      // sized to the float that survives the reset — this share of it, never more than the allocation —
      // and the price is the quotient. A round number launched against thin dollars reads as a crash;
      // the gate is the price holding from launch, and pool dollars growing.
      poolDepthShareOfFloat: 1,
      // A reference price only: the one-sided range's floor when there are no dollars at all, and the
      // farming-season window's dollar pricing (catalogue.usdWindow.referencePriceUsd).
      priceUsd: 0.01,
      // With no dollars at all the treasury posts this much FD alone, and buys never go below the
      // reference price until buyers' dollars have lifted the pool above it (one-sided liquidity).
      liquidityFd: 25_000_000,
      // The opening auction (Jeff, 2026-10-31: verified people, a per-person cap, all its dollars into the pool;
      // 2026-11-01, option A: the sim's stand-in for a Metaplex Genesis auction or a Meteora Alpha Vault). Before
      // launch anyone may bid dollars, at most `capUsd` a person, held until launch. At launch the treasury sells
      // `trancheFd` of new FD at one clearing price, every dollar bid over the tranche (never under
      // `reservePriceUsd`: then fewer FD sell), each bidder paid in proportion to its dollars. `poolShare` of the
      // dollars opens the pool, with FD at the clearing price, and the rest is the treasury's. The opening demand
      // meets the market at once at one price, and the pool opens as deep as that demand instead of as deep as the
      // seed. The tranche is a launch issuance (its size is Jeff's call). Verified people need the server; the sim
      // counts a company as a person. Off until tested. `capPer`: what `capUsd` is counted over. "company" (and absent):
      // each company's own bids; "person": a carrier's bids and its owner's brokerage's together (engine token.ts
      // auctionBidUsd).
      auction: { enabled: false, trancheFd: 20_000_000, capUsd: 1_000, reservePriceUsd: 0, poolShare: 1, ...({ capPer: "company" } as { capPer?: "company" | "person" }) },
      // What a company holds besides cash on the launch day (betaLocks.ts): spend-only like the working capital it keeps, so
      // it comes back as FD for the game. Each is its own switch, and a switch changed after the launch changes nothing.
      // `deposits`: a lease's deposit still with its lessor comes back spend-only, however it comes back, and so does a direct
      // contract's performance stake, which stays with its contract until that ends.
      // `assets`: a truck, trailer, yard, facility and business a company owns, one it has on order included, gets a
      // spend-only basis of its value that day (a business: what it costs new, a truck stop's added spaces with it, or what
      // was paid for it, the higher; a truck: with what its upgrades cost new, and with a purchase loan open less what is
      // owed), a dealership's stock one of its wholesale value, and the stake behind each purchase loan is
      // spend-only. What such a thing then brings (a sale, a trade-in, scrap, an insurer's
      // payout) is spend-only up to its basis and free over it. A basis it already has is never lowered. From then on a basis
      // follows its thing: sold to another company for less than its worth, it keeps the part of its basis the price left, on
      // top of what its buyer paid in spend-only FD; and a unit of a dealership's stock has its share of the stock's one basis
      // by wholesale value, units added later with the rest. What is paid for a rig or a dealership sold whole is shared between
      // its two parts (the tractor and the trailer; the business and its stock) by what each is worth, and a rig sold whole
      // brings back both parts' bases. Spend-only FD a company pays for what it adds to a thing it owns adds to the
      // thing's basis: an upgrade or a security fitting on a truck, trailer spaces at a yard, parking spaces at a truck
      // stop. What it adds to a truck it leases adds nothing.
      // `paper`: an invoice one of the game's own payers owes a company is paid just before the reset, as cash of that day, and
      // so is what one person's company owes that person's other one. A company that owes others keeps that much of what it was
      // just paid, spend-only, over its working capital, and the weekly holding cost leaves it alone while those bills are open.
      // The bond a person's brokerage keeps behind its open paper is spend-only, and an invoice one company owed another from
      // before the launch brings spend-only FD through cash now.
      // Optional in the type, so a config without it reads as off.
      ...({ betaLocks: { deposits: false, assets: false, paper: false } } as { betaLocks?: { deposits?: boolean; assets?: boolean; paper?: boolean } }),
    },
    // §Points and airdrop: beta Miles convert pro rata; beta FD never does.
    airdrop: {
      fd: 10_000_000, // minted only as it unlocks
      capShare: 0.01, // no company gets more than 1%; the excess is never minted
      // The limit as a number of equal shares (engine token.ts airdropLimitFd). Over 0, the most a company gets of a pot is
      // the larger of capShare of it and this many equal shares, an equal share being the pot over the companies that have a
      // part in it. 0 (and absent): capShare alone.
      ...({ capOverEqual: 0 } as { capOverEqual?: number }),
      // Design decision (Jeff, 2026-10-29): the pot is split by two pro-rata shares, Miles (play as
      // much as possible) and beta operating profit (play to win: research, pricing, risk), at these
      // weights. Losses score zero. A company shut down (authority revoked) or in liquidation at
      // launch gets nothing: the risk a bad actor runs. The weighting is still to be tuned.
      weights: { miles: 0.6, profit: 0.4 },
      // Design proposal (2026-10-29, TOKENOMICS.md "Airdrop size and a season schedule"): later
      // seasons, one per in-game year after launch, each split by that season's Miles and profit,
      // scaled down by how far the season's average price ran below the launch price, never up.
      laterSeasons: [6_000_000, 4_000_000, 3_000_000],
      atLaunch: 0.25, // §Airdrop unlock: 25% claimable at launch…
      unlockWeeks: 26, // …75% unlocks over 6 months by playing: a 26th each week the company handles…
      loadsPerWeek: 3, // …at least this many loads; a missed week's slice is forfeited, never minted
      instantClaimHaircut: 0.5, // or claim the rest at once for half (the haircut is never minted)
      // The logbook (Jeff, 2026-10-31; logbook.ts), in place of the weekly vest and the early claim: `atLaunch` of
      // each allocation is paid when it's made, the rest only through milestones on the honest or the criminal
      // path, within `deadlineDays` (twelve real months), after which what's still locked is never minted. The
      // honest milestones open to a role unlock all of it between them; the criminal ones at most `criminalShare`
      // of it, only while the company has no open case; a conviction forfeits what's still locked (counsel to
      // confirm). Off until the combined test.
      // `paidLocked` (Jeff, 2026-11-01: "keep the entire airdrop unlocked inside the game"): the whole allocation is
      // paid when the book opens, `atLaunch` of it free and the rest spend-only (ledger.ts locks); a milestone then
      // unlocks its share for withdrawal instead of minting it, the supply path has nothing to queue, and at the
      // deadline whatever is still locked and unspent is burned. Off: the milestones mint their shares, as before.
      // `boost` (Jeff, 2026-10-31: milestones unlock "through achievements, items"): a shop item that brings a milestone
      // forward, bought once per milestone for `share` of the allocation (at least `minFd`, a sink), cutting what the
      // milestone asks (loads, profit, hits...) to `factor` of it.
      // serviceMilestones (the red team's L3): "100 loads at 95% on time" reads service failures (no-shows, releases,
      // late deliveries, claims) under 5% instead of the on-time share, automatic under one deadline; and "a clean
      // quarter" counts those failures too, not only fraud claims (logbook.ts). Off: as before.
      logbook: { enabled: false, atLaunch: 0.01, deadlineDays: 1460, criminalShare: 0.6, paidLocked: false, boost: { enabled: false, share: 0.03, minFd: 1_000, factor: 0.75 }, serviceMilestones: false },
    },
    // Buying pays 1% in dollars to the treasury; selling pays 5% in FD, burned (the
    // spec's 5% protocol cut on secondary sales, §Two ledgers).
    // The whale rules (Jeff, 2026-10-29; TOKENOMICS.md §3): the sell fee rises with the single
    // sale's price impact (fee = base + perImpact × impact, capped), and each company may sell at
    // most this share of the pool's FD a day.
    exchange: {
      buyFeePct: 0.01,
      sellFeePct: 0.05,
      sellFeePerImpact: 1,
      sellFeeMax: 0.25,
      dailySellShareOfPool: 0.02,
      // What the daily limit is counted over (engine token.ts soldTodayFd). "company" (and absent): each company's own
      // sales of the day; "person": a carrier's and its owner's brokerage's together, so the two share one day's room.
      ...({ sellLimitPer: "company" } as { sellLimitPer?: "company" | "person" }),
      // The daily limit by working trucks (engine token.ts sellLimitFd). With `sellLimitTrucks` over 0 the limit is
      // multiplied by the company's working trucks (workingTrucks.ts) over that number, never under the limit without it and
      // never raised past `sellLimitMaxShareOfPool` of the pool's FD; a limit already over that share stays as it is. With
      // sellLimitPer "person" the two companies' one limit goes by the trucks of both. 0 (and absent): the same for every size.
      ...({ sellLimitTrucks: 0, sellLimitMaxShareOfPool: 0.01 } as { sellLimitTrucks?: number; sellLimitMaxShareOfPool?: number }),
      // The bear-case fixes (the EVE plan, step 2; off until the batches size them). Selling often
      // costs more: each day with a sale in the trailing window beyond the free ones adds to the fee
      // (an operator selling profit twice a month pays the base; a wallet dumping daily pays the cap).
      frequency: { enabled: false, windowDays: 28, freeSellDays: 2, perSellDay: 0.01, maxExtra: 0.13 },
      // A falling price tightens the door: below its trailing average the daily limit shrinks by
      // (price ÷ average) to this power, never under the floor share of the limit.
      fallingLimit: { enabled: false, lookbackDays: 7, power: 3, minShare: 0.25 },
      // The early-sale tax (Jeff, 2026-10-31: "start at 75%, we want players to farm this, not farmers"): for
      // `days` game days after launch (six real months), selling pays at least `startPct`, falling in a
      // straight line to the normal fee; burned like the fee. Off until the combined test. `boughtExempt`
      // (proposal, 2026-10-31): FD a company bought on the exchange, up to what it bought and hasn't sold
      // back, pays only the normal fee, so the tax falls on farmed FD and buyers can still leave (a smoke: with
      // every buyer trapped, the band's limit-up climb never unwound).
      launchTax: { enabled: false, startPct: 0.75, days: 730, boughtExempt: false },
      // The daily price band (Jeff, 2026-10-31): for `days` game days after launch (three real months) no trade
      // moves the price more than `pct` from the day's open; an order that would fills to the edge of the band,
      // and the rest waits for another day. A pump can't compound faster than the band a day. Off until tested.
      priceBand: { enabled: false, pct: 0.15, days: 365 },
      // The decaying launch fee (2026-11-01, option A: a standard pool's own brake, Meteora's fee scheduler): for
      // `days` game days after launch the pool charges at least this fee on both sides, buys in dollars to the
      // treasury, sales in FD burned, falling from `startPct` to the normal fees in a straight line or by a constant
      // factor a day. The pool can't tell farmed FD from bought, so everyone pays it. Off until tested.
      launchFee: { enabled: false, startPct: 0.5, days: 14, curve: "exponential" as "linear" | "exponential" },
      // The size fee (Meteora's rate limiter): for `days` game days after launch a buy over `refUsd` pays
      // `perRefPct` more for every `refUsd` it is over, up to `maxPct` more. One big order pays for its size; the
      // orders it is split into pay the band's clock instead. Off until tested.
      sizeFee: { enabled: false, refUsd: 1_000, perRefPct: 0.05, maxPct: 0.5, days: 30 },
      // The selling allowance (engine allowance.ts; off: sales pay as before). Each loaded mile a company's truck
      // delivers adds `perMile` FD to what the company may sell at the normal fee, times the ramp (its haul odometer
      // before the load over `rampMiles`, at most 1; the odometer counts loaded miles over the company's trucks in
      // service) and, before the token launches, times `beforeLaunch`. A game company's sale through the bridge pays the
      // normal fee on the part inside its allowance and at least `penaltyPct` on the rest, in place of the calendar's
      // early-sale tax (bought FD included); what it sold inside the allowance comes off it. The penalty's part above the
      // normal fee goes to the haul pot, which pays people's carriers for each loaded mile they deliver, at the pot's
      // balance over the last period's loaded miles, the rate set every `payEveryDays` days. A brokerage sells on its
      // carrier's allowance.
      allowance: { enabled: false, perMile: 1, rampMiles: 100_000, beforeLaunch: 0, penaltyPct: 0.9, payEveryDays: 7 },
      // A pool with one side empty (engine token.ts emptySideOn). On: while the launch floor stands the treasury's daily
      // buyback gets the FD the pool's formula gives or its dollars over the floor, whichever is less, as a player's buy
      // does; a buy that would bring less than 0.01 FD is refused and moves no dollars; and an order to sell FD is refused
      // while the pool holds under a cent, a request already waiting at the bridge left as it is. Off (and absent):
      // none of the three, and the buyback goes by the formula alone.
      ...({ emptySide: { enabled: false } } as { emptySide?: { enabled: boolean } }),
    },
    // The bridge (Jeff, 2026-11-01: no selling in the game, FD is its only currency; every withdrawal is treated as
    // a sale and pays the taxes and limits on the way out, the one place they can be enforced). A withdrawal waits
    // `delayDays` game days (from `start` at launch to `end` after `overDays`: seven real days falling to two by six
    // real months) with the FD frozen, then leaves through the exchange's rules (the early-sale tax, the per-company
    // limit, the frequency and impact fees), and the whole game may withdraw at most `dailyOutflowShareOfPool` of
    // the pool's FD a day (a share s of a constant-product pool moves the price 1/(1+s)² − 1: 2% is about −4%);
    // what doesn't fit waits for the next day. Off: a sale is immediate, as before. The sim treats every withdrawal
    // as sold into the pool the day it clears.
    // `cancelBurn` (Jeff, 2026-11-01: cancellable, "in case people change their mind"): a withdrawal can be taken back
    // while it waits, for this share of it, burned, so a standing request isn't a free option.
    // `servedBy`: the order a day's due requests are served in, which decides who waits when the game's daily cap is used
    // up. "id" (and absent): company by company in the order they were founded. "age": by the day a request was made, those
    // of one day by company in that order, a company's own in the order it made them; a request served in part keeps its day.
    bridge: { enabled: false, delayDays: { start: 28, end: 8, overDays: 730 }, dailyOutflowShareOfPool: 0.02, cancelBurn: 0.02, ...({ servedBy: "id" } as { servedBy?: "id" | "age" }) },
    // Design decision (Jeff, 2026-10-29; TOKENOMICS.md §2): staking, the bond behind every licence.
    // Tiers gate company size and roles, never performance; the stake is slashed on revocation;
    // leaving takes the exit queue or an instant haircut, burned. Off until 0.18.0 ships.
    staking: {
      enabled: false,
      truckTiers: [
        [5, 0],
        [10, 20_000],
        [30, 100_000],
      ] as const, // [trucks allowed, stake FD]
      facilityTiers: [
        [1, 0],
        [3, 20_000],
        [6, 100_000],
      ] as const,
      roles: { broker: 75_000 }, // the broker licence stake (the surety premium is still paid on it)
      exitDays: 28, // an unstake waits this long in the queue (one real week at the live clock)…
      exitLimitPerDay: 0.02, // …and at most this share of all staked and exiting FD clears per day
      instantHaircut: 0.25, // or out at once for this much, burned
      graceDays: 14, // over a tier, or a broker under its stake: this long before trucks park and loads stop
      // Staking discounts (Jeff, 2026-10-29): locked FD earns this much off fuel, maintenance, rebuilds,
      // insurance premiums and board fees; [staked FD, discount], the highest tier reached applies.
      discounts: [
        [20_000, 0.05],
        [100_000, 0.1],
        [500_000, 0.15],
      ] as const,
      // Locks (Jeff, 2026-11-02: "Staked FD should give discounts on things purchased based on the time locked, for the
      // duration of the lock, with early withdrawal incurring a large slash penalty that is burned, the slash is a
      // multiple of discounts used and then some"; studio/reviews/economy-staking-locks.md). On: the truck and facility
      // tiers no longer gate size (truck prices are the entry fee; the broker licence stake and the stake's other uses
      // stay), and a stake may be locked for one of `terms`: [game months, discount, discount budget as a share of the
      // lock over the term]. The discount holds for the whole term on everything `discounts` covered (fuel,
      // maintenance, rebuilds, refurbishments, insurance, board fees) plus purchases from the NPC dealer, the used lot
      // and the catalogue, until the budget is spent. Leaving a lock early burns a slash of `slash.discountMultiple` × the
      // discounts it gave plus `slash.baseShare` of the lock (a forfeit, sink:lock_slash), the rest leaving as any
      // unstake does; at term end it rolls or is free. The tier discounts above don't apply while it is on.
      lockDiscounts: {
        enabled: false,
        terms: [
          [1, 0.03, 0.01],
          [3, 0.06, 0.04],
          [6, 0.09, 0.1],
          [12, 0.12, 0.24],
        ] as readonly (readonly [number, number, number])[],
        slash: { discountMultiple: 2, baseShare: 0.1 },
        minLockFd: 5_000,
      },
    },
    // The catalogue (Jeff, 2026-10-29; TOKENOMICS.md "FD only"): yards and truck upgrades priced in
    // FD at the launch reference and scaled by the freight rate index; purchase FD half burned, a
    // quarter to the treasury, a quarter to the reserve; yards post a bond. In the farming season
    // only, the same items sell for dollars at a premium, capped per MC, every dollar held for the
    // launch pool. Off until sized.
    catalogue: {
      enabled: false,
      trucksWithoutYard: 5,
      items: {
        yardSmall: { priceFd: 60_000, bondFd: 30_000, trucks: 10 },
        yardLarge: { priceFd: 250_000, bondFd: 100_000, trucks: 30 },
        apu: { priceFd: 12_000 }, // idle fuel halved
        aero: { priceFd: 8_000 }, // 5% less fuel
        tires: { priceFd: 6_000 }, // 20% less maintenance
        sleeper: { priceFd: 10_000 }, // per diem halved
        trailerSpace: { priceFd: 15_000 }, // assets: five more trailers in the yard (assets.yard.spacePerPurchase)
        // Yard security (robbery.lot.yard): the cuts live there; these are the prices, through the catalogue split.
        yardGate: { priceFd: 25_000 },
        yardCameras: { priceFd: 15_000 },
        yardLighting: { priceFd: 8_000 },
        yardGuard: { priceFd: 5_000 },
      },
      split: { burn: 0.5, treasury: 0.25, reserve: 0.25 },
      indexBaseRate: 3.0, // a normal market's cleared rate, FD/mi: the index is 1 there
      indexClamp: [0.5, 3] as const,
      // `assets` (Jeff, 2026-11-01: "any proceeds from items or assets purchased in game must go to the LP at TGE"; no
      // cap: "why would we cap it?"): in the farming season new rigs and trailers from the NPC dealer sell for dollars
      // too, at the same reference price and premium, every dollar held for the launch pool; `capUsdPerMc` null is no cap.
      usdWindow: { enabled: true, premium: 1.5, capUsdPerMc: 500, referencePriceUsd: 0.01, assets: { enabled: false, capUsdPerMc: null as number | null } },
    },
    // Design decision (Jeff, 2026-10-29; TOKENOMICS.md §4): player-funded pools, insurance first.
    // A capitalised pool writes policies cheaper than the NPC insurer and earns the premiums; it
    // pays the insured share of crash verdicts and a player shipper's lost cargo; a thin pool
    // charges more, and below the minimum capital the NPC backstop writes at its own markup.
    pools: {
      enabled: false,
      exitDays: 28,
      exitLimitPerDay: 0.05, // at most this share of a pool pays out a day
      insurance: {
        minCapitalRatio: 0.5, // capital ÷ annual premiums written: below this the pool writes nothing new
        thinMarkup: 1.3, // the pool's price against the NPC base at the minimum ratio, easing to 1 at twice it
        backstopMarkup: 1.25, // what the NPC insurer charges while a pool exists and is too thin
        priceOfBase: 0.8, // the pool aims at a 75% loss ratio where the NPC market aims at 60%: its base price is this much of the NPC's
        deductibleStake: true, // a pool-written policy locks the deductible per truck for the term; it pays the deductible on a claim
      },
      // Factoring: capital ÷ invoices outstanding; the discount is payment.factoring.discountPct × the markup.
      factoring: { minCapitalRatio: 0.2, thinMarkup: 1.5, backstopMarkup: 1.4 },
      // Surety: capital ÷ bonds written; the bond premium (permits.suretyPctPerYear) × the markup goes to the pool.
      surety: { minCapitalRatio: 0.1, thinMarkup: 1.3, backstopMarkup: 1.25 },
    },
    // Design decision (Jeff, 2026-10-29; TOKENOMICS.md §4): payment terms. Freight is paid net-30
    // game days; a payee may take quick pay for a fee or factor the invoice (the pool, or the NPC
    // factor as the dearer backstop). Carriers run on working capital, as real ones do. Off until
    // 0.18.0 ships: with it off every payment posts on delivery as before.
    // Jeff's numbers (2026-10-29): quick pay is an emergency tool at 10%; factoring is a one-year
    // contract with a stake behind it (two weeks of invoices by the fleet), priced by whose paper it
    // is, forfeited on an early exit; the NPC lessor pays its leased trucks on delivery so the free
    // path runs on no working capital; everyone else is capitalised or signs.
    payment: {
      enabled: false,
      termsDays: 30,
      quickPayPct: 0.1,
      // Cash now (Jeff, 2026-11-02: "If a carrier needs it now, he needs it NOW"; studio/reviews/economy-reserve.md). Off
      // until sized. Any open invoice a company holds on paper that always pays (an NPC shipper's) or that a bond
      // backs (a broker's, under the AP cap) can be sold to the NPC factor today: under a factoring contract at the
      // contract's rate, without one at `spotPct`, plus `agingPerDay` for each day since the invoice was raised, up to
      // `agingCap`. The fee is a sink (`factoring_fee`). Player shippers' paper (no bond) and paper between one
      // owner's two companies can't be cashed (receivables.ts cashInvoice).
      // `botsNetOnly` is a batch scenario, not a rule: owner-operator bots on their first trucks keep net terms (no
      // contract, no quick pay), as a player who declined them would, so the invoice gap is theirs to bridge.
      cashNow: { enabled: false, spotPct: 0.08, agingPerDay: 0.001, agingCap: 0.03, botsNetOnly: false },
      // advanceKeepsLock, after the token's launch: what an NPC (the factor, or a leased truck's lessor) advances on an invoice
      // a company owes is spend-only when it lands, and once the payer has paid the invoice, as much of it is free as the payer
      // paid in free FD, from its cash or its bond: what the payee would have had, less the factor's fee, had it waited for the
      // due day (receivables.ts lockAdvance, freeAdvance). An advance made before the launch stays free. Optional in the type;
      // off, every advance is free FD.
      ...({ advanceKeepsLock: false } as { advanceKeepsLock?: boolean }),
      factoring: {
        discountNpc: 0.04, // an NPC shipper's paper, per 30-day invoice (× the pool's markup, or × pools.factoring.backstopMarkup at the NPC factor)
        discountPlayer: 0.06, // a player broker's or shipper's paper
        termDays: 365,
        earlyExitForfeits: true,
        stakePerTruckFd: 15_000, // about two weeks of a truck's invoices
        stakeBrokerFd: 50_000,
        // The contract (Jeff, 2026-11-02; studio/reviews/economy-factoring.md). On, it replaces the one-year contract
        // above: factoring is a contract with the NPC factor that runs `months` full game months (time.daysPerMonth
        // each) from signing, cannot be left early, and lapses at its end unless renewed. `wholeFleet`: every
        // invoice of every truck the company runs while under contract goes to the factor, trucks added mid-term
        // too, and quick pay is closed; no cherry-picking (false: only the trucks it was signed for). No stake.
        // A carrier's discount per invoice is set by its fleet (operating trucks) at signing and re-read at each
        // renewal: straight lines between the [trucks, rate] points, flat past either end (Jeff: 6% at one truck
        // to a floor of 2.5% at fifty). A broker's is `brokerRate`, flat: brokers are capital depots and don't
        // scale with factoring. The factor pays on delivery and buys NPC shippers' paper (always paid) and bonded
        // brokers' (a carrier's invoice to its broker); a player shipper's waits net (no bond behind it yet). Every
        // discount is a sink that refills the reserve (sink:factoring_fee), as the lessor's share does.
        // The same switch: the pools stand down ("For now, let's not use the pools"): the NPC insurer and the NPC
        // surety write every policy and bond at their own price, premiums to their sinks; and a broker's accounts
        // payable (what it owes carriers on loads booked and not yet paid) never pass its posted bond (its stake),
        // checked on every tender it takes and every booking on its loads, its bond paying its paper when its cash
        // can't, the NPC factor's first. Off: as before.
        contract: {
          enabled: false,
          months: 3,
          wholeFleet: true,
          rateByTrucks: [
            [1, 0.06],
            [50, 0.025],
          ] as readonly (readonly [number, number])[],
          brokerRate: 0.05,
        },
      },
      lessorPaysOnDelivery: true,
    },
    // Credit ratings (Jeff, 2026-10-29; credit.ts): a 0–100 score the game computes from the ledger.
    // base + recordPoints × the share of invoices paid with cash in hand (a new licence is assumed
    // middling), + agePoints over ageYears of licence, − claimPoints per unpaid claim on record,
    // − bankruptcyPoints and − revocationPoints each, − coveragePoints when stake and cash cover
    // less than coverageMin of the invoices owed. Bands: A ≥ 80, B ≥ 65, C ≥ 50, D ≥ 35, E below.
    credit: {
      base: 40,
      recordPoints: 40,
      newRecord: 0.5,
      agePoints: 20,
      ageYears: 3,
      claimPoints: 10,
      bankruptcyPoints: 15,
      revocationPoints: 20,
      coverageMin: 0.5,
      coveragePoints: 10,
      // The red team's 0.25.5 low item (redteam-0255-2026-11-15.md): on, the coverage reads the stake plus cash and the
      // Reserve netted, max(0, cash + Reserve), so an overdraft is set against the Reserve; off, max(0, cash) + Reserve, as
      // before, and an overdrawn company is scored on its whole Reserve. Off until the economy pairs it.
      coverageNetsReserve: false,
      strongScore: 80, // no premium at or above this…
      premiumMax: 0.2, // …rising to this at zero: on a carrier's ask, on the factoring discount, on the surety premium
      minForCarriers: 35, // a carrier's default floor: no E paper
    },
    treasury: {
      // Stand-in for real revenue other than exchange fees: cosmetics, premium,
      // asset sales (§Two ledgers — primary sales go to the developer), per active company per week.
      productUsdPerCompanyWeek: 0, // Jeff (2026-10-29): no flat fee, no dollar sales at all after launch; the developer's revenue is the treasury's FD, vested below
      // The developer's FD, vested (TOKENOMICS.md "FD only"): after the cliff, at most this share of the
      // treasury's holdings sold into the pool a week, never in a week the price averaged below the launch
      // price, and never more than leaves the pool at or above it after the sale.
      // Jeff (2026-10-29): a quarter of a percent at most, only above the TGE price — as little sell
      // pressure as the game can carry, for as long as it can.
      // Jeff (2026-11-01): the price condition goes ("I don't like 'the treasury and airdrop recipients can only
      // sell if the price is over TGE'"): the vest is a published clock, a cliff and a weekly cap, nothing else.
      // `priceFloor` keeps the old rule in the base; the live levers set it false, the decided rule.
      // `realTime` (Jeff, 2026-11-01: agreed): the cliff and the weekly share count real weeks (28 game days at the live
      // clock), not game weeks. `linear`: the week's share is of the allocation at launch, so the vest ends (26 + 208 real
      // weeks at 1/208 a week: six months of nothing, then four years); off, it's of what's left, and never ends. The live
      // levers (2026-11-01): dev 0.15, realTime, linear, cliffWeeks 26, perWeekShare 1/208.
      vest: { cliffWeeks: 26, perWeekShare: 0.0025, priceFloor: true, realTime: false, linear: false },
      buybackShare: 0.5, // §Burn and buyback: half of revenue buys FD back (all of it burned here); half runs the company
    },
    lockGrants: true, // after launch, starting grants are spend-only (sybils can't cash them out)
    // Keep the holding cost after launch: it's the sink that falls on hoards rather
    // than on operators' margins. Without it, operations sank only ~93% of faucets
    // and the surplus was sold into the pool (TOKENOMICS.md — what the runs showed).
    holdingCostAfterLaunch: true,
    sinkFaucetTargetLive: [1.0, 1.04] as const, // operations net-deflationary after launch
    // The supply ceiling (Jeff, 2026-10-31: "complete supply control", every faucet, sink, metric and
    // schedule public). After launch the FD outstanding (everything outside the reserve, the genesis
    // allocations and the burns) may grow at most `growth` over `overDays` game days, then not at all: a
    // published path that never looks at the price. Weekly, the balance dial trims NPC freight rates to
    // stay `headroom` under it and relaxes them back to where they stood at launch (never above) when
    // there's room, down to `rateFloor` of that launch level, below which honest carriers can't cover fuel
    // and wages. (v42-a/b measured the floor from base rates: the beta's dial had already cut them to half,
    // so the floor raised them, and supply ran 45% over the path.) When the dial is at its floor and
    // the path is still crowded, or whenever the path itself is reached, the scheduled payouts wait: airdrop
    // slices queue on their companies (owed, never lost) and the developer's vest holds. Replaces the
    // sink-to-faucet target for the rate dial after launch. Off until the batches size it.
    supplyCeiling: { enabled: false, growth: 0.25, overDays: 1460, headroom: 0.02, stepPerWeek: 0.03, rateFloor: 0.8 },
    // How far the stabilizer may cut NPC freight after launch (beta keeps stabilizers.volumeRange).
    volumeRangeLive: [0.75, 1.5] as const,
    // The main deflation lever after launch: 40% of each company's positive weekly
    // operating result (freight and facilities) is burned; loss-making weeks pay
    // nothing. On test seeds it shrank supply as much as squeezing freight volume
    // did, with fewer liquidations (TOKENOMICS.md).
    // Jeff (2026-10-29): "those taxes are insane" — a corporate-tax band instead. 20% to start,
    // moved by the stabilizer only within 10–30%; the first 5,000 FD of a week's profit is exempt.
    // Deflation is to come from the capped economy's locks, stakes and sinks, not from the tax.
    profitTaxRate: 0.2,
    profitTaxAllowanceFd: 5_000,
    // Over 0, the week's exempt profit is the larger of the figure above and this for each working truck of the owner's
    // carrier and brokerage together (engine token.ts profitTaxFreeFd, workingTrucks.ts). 0 (and absent): the figure above.
    ...({ profitTaxAllowancePerTruckFd: 0 } as { profitTaxAllowancePerTruckFd?: number }),
    // The week's profit tax is paid from cash, as far as it goes. true: what cash lacks is paid from the company's Reserve
    // (cashReserve), as far as that goes, to the same accounts (engine token.ts chargeProfitTax). False (and absent): cash.
    ...({ profitTaxFromReserve: false } as { profitTaxFromReserve?: boolean }),
    // After launch the profit-tax rate is the first stabilizer: each month it moves
    // 5 points toward the sink target, within 20–70%. NPC freight volume moves only
    // once the rate is pinned at a limit — so the sink grows with the economy (more
    // players, more freight, more profit taxed) instead of starving operators of loads.
    taxStabilizer: { enabled: true, stepPerMonth: 0.05, range: [0.1, 0.3] as const }, // was 20–80%, pinned at 70–80% in every 4-year run
    // New players after launch: a base rate that rises when the price has been
    // rising and falls when it's been falling (a stand-in for hype).
    // usdWalletMult scales the dollars newcomers arrive with: the demand lever the runs sweep, since the
    // sim can't know how much real buying shows up (the report prints the buying that holds the price).
    newCompanies: { perWeek: 2, hypeSensitivity: 2, hypeRange: [0.25, 3] as const, lookbackDays: 28, usdWalletMult: 1 },
    // The fees a person's carrier pays (engine fees.ts; off: none). Free to start: a company hauls without authority to
    // cash out (it may not sell FD and runs at most `includedTrucks` trucks) until it files, which costs `authorityUsd`
    // grown by `interestPctMonth` a real month (`monthDays` game days) from its first day, with any week due. Every
    // `weekDays` game days from its first day it owes `weekUsd`, and `extraTruckUsd` for each truck over `includedTrucks`
    // at the most it had in service that week, idle and parked ones included; prepaid credit pays first, and with
    // `dueFromCash` what is left of what is due is taken from the company's cash in FD at the day's price (its owner may
    // switch that off for its own company), unless the cash can't cover all of it. A bill left unpaid is taken the same way
    // at the first day's end the cash covers all that is due. A bill due and unpaid stops the company and its brokerage:
    // they deliver what they have booked, pay and bring money in, and later weeks add to the bill. When
    // `liquidateAfterWeeks` bills in a row are unpaid its authority is revoked and it is
    // liquidated with its owner's brokerage, its contracts offered to other carriers (`repostContracts`) and what each
    // holds forfeited, `forfeitBurnShare` burned and the rest to the haul pot; once that is over it may come back, its
    // debts kept, by paying the weeks it left unpaid, with interest, and `comebackUsd`, from the FD it holds and the rest
    // from its wallet's dollars. FD from the opening auction that lands in a company closed for fees at the token's launch,
    // or in the brokerage wound up with it, is kept from the forfeit for `shutAuctionGraceDays` game days, from the shut
    // when that comes later. With `launchEndsBetaPaid`, what was paid ahead in FD before the launch ends at it: the credit,
    // Pro's weeks past the one then running, and the filing. A stop leaves the insolvency count (`insolvency.weeksInDebt`)
    // running, a closure holds it until the comeback, and a wind-up for its debts or a revoked authority leaves the
    // bill due: pay_fee then takes it, and weeks ahead, from the FD of its owner's brokerage and the wallet's dollars,
    // never from its own cash. A week or month under a day counts as one. Weeks may be paid ahead (`prepay`),
    // `discountPct` off when `discountFromWeeks` or more are paid at once (1: any payment ahead; 4: four weeks or
    // more). Paid in FD at the day's price or in dollars (`payIn`): `burnShare` of FD paid is burned and the rest held
    // by the studio, never sold; `burnShare` of dollars paid buys FD back to burn and the rest is the studio's revenue.
    // `cashOutFeePct` of a person's cash-out dollars is the studio's revenue too (0: none). `betaPriceUsd`: over 0, the
    // dollars an FD paid for a fee or for Pro counts for until the token launches (fees.ts feePriceUsd), whatever the auction's reserve
    // price; 0 (and absent): the auction's reserve price where there is one, else the catalogue's reference price. From the
    // launch on the pool's price rules, with it or without.
    fees: {
      enabled: false,
      authorityUsd: 25,
      interestPctMonth: 5,
      monthDays: 120,
      weekUsd: 5,
      weekDays: 28,
      includedTrucks: 3,
      extraTruckUsd: 0.5,
      liquidateAfterWeeks: 2,
      payIn: "fd" as "fd" | "usd" | "either",
      burnShare: 0.5,
      forfeitBurnShare: 0.5,
      repostContracts: true,
      prepay: { enabled: true, discountPct: 5, discountFromWeeks: 4, maxWeeks: 12 },
      cashOutFeePct: 0,
      comebackUsd: 0,
      dueFromCash: true,
      shutAuctionGraceDays: 28,
      launchEndsBetaPaid: true,
      ...({ betaPriceUsd: 0 } as { betaPriceUsd?: number }),
      // The least an FD paid for a fee or for Pro counts for once the token is live, in dollars (fees.ts feePriceUsd): over 0,
      // a fee is counted at the pool's price or at this, whichever is more. 0 (and absent): none. Before the launch it
      // changes nothing.
      ...({ floorPriceUsd: 0 } as { floorPriceUsd?: number }),
    },
    // Pro (pro.ts): who is Pro. A company a person founds is Pro on trial to the end of its first fee week, once per
    // account; Pro is paid with the weekly fee (pay_fee with `pro`), `weekUsd` a week in FD at the day's price, all held by
    // the studio and none burned, weeks paid ahead at the fee's prepay discount; it lapses at the end of the last week
    // paid. In a test world (createWorld's `test`) the order set_pro switches it on or off. Only who is Pro: no Pro feature.
    pro: {
      enabled: false,
      weekUsd: 5,
    },
    // NPC freight grows with the carrier base, so newcomers don't just crowd the same
    // loads. On its own it sank the price (more freight, more FD profit sold); with
    // the tax stabilizer below, the sink grows with it.
    demandScalesWithCarriers: true,
  },

  // PoC assumption (design proposal): a share of Workhorse tractors and dry vans is
  // held back for companies buying their first owned truck, so large fleets can't
  // absorb the whole capped supply and close the free path.
  starterReserveShare: 0.35,

  // §Owned vs. leased — company caps and truck ladder
  company: {
    maxTrucks: 30,
    maxTrailers: 36,
    startingGrantFd: 5_000, // §Circular economy — faucets
    // The Miles truck ladder (100/90/80/70/60%, then 50%) is gone (Jeff, 2026-10-29): every wallet is an
    // MC, and a ladder paid splitting a fleet across wallets. Miles are flat per loaded mile.
    // engineLimits (engine engineLimits.ts): the limits the page's buttons and forms hold are the engine's too, for a
    // company a person owns. An order that adds a truck, or puts a parked one back on the road, is refused past what the
    // operations managers on staff cover, a player's used truck counted with the trucks on order; dollars buy nothing but a
    // small yard in the company's first month, nor a truck before it has one of its own; a used trailer needs a yard past
    // one a tractor; the only truck is neither sold nor leased out; a sale of FD is `leastSaleFd` or more; a carrier picks its
    // pay terms once it has a truck of its own, and a brokerage takes no quick pay; a broker order holds `maxOpenLoads` at
    // most; a facility's sales tax is counted in the cash its price needs; and an account has one carrier. Off (and absent):
    // each order is checked as it was.
    ...({ engineLimits: { enabled: false, leastSaleFd: 100, maxOpenLoads: 200 } } as { engineLimits?: { enabled: boolean; leastSaleFd: number; maxOpenLoads: number } }),
  },

  // §Points and airdrop
  miles: {
    onTime: { late: 0.5, onTime: 1.0, early: 1.2 },
    marginTarget: 0.25,
    marginClamp: [0.5, 1.2] as const,
    reputationRange: [1.0, 1.5] as const,
    brokerPerMile: 0.15,
    dailyCapPerCompany: 3_000, // PoC assumption: spec says "daily cap" without a number; ≈10 ladder-weighted trucks
    // Over 0, a company's daily limit is the larger of the figure above and this for each of its working trucks (engine
    // trips.ts milesDayLimit, workingTrucks.ts). 0 (and absent): the figure above, whatever the company's size.
    ...({ dailyCapPerTruck: 0 } as { dailyCapPerTruck?: number }),
    maxLoadsPerLanePairPerDay: 3,
    rateOutlierPct: 0.4,
  },

  // PoC assumption: reputation model. Bid-scoring reputation is a smoothed
  // on-time rate; the Miles factor rises with level (§Points).
  reputation: {
    start: 0.85, // new companies start near the pack so the first bids are winnable
    priorLoads: 10, // a new company counts as 10 loads at `start`
    maxLevel: 20,
    loadsPerLevelSq: 5, // level = floor(sqrt(delivered / 5))
    // Reputation in three parts (the director's ruling of 2026-11-14; the economy's sizes, economy-reputation-2026-11-15.md;
    // the red team's R1–R3; reputation.ts): 1 − safety × s − service × f − experience × e, each part 0 (clean) to 1.
    // s: (hos + unsafe + maintenance) / safetyPoints + crash / crashPoints, at least `floors` for a conditional rating or
    // an open alert, 1 when unsatisfactory, and for refileLookbackDays after a refile no less than before it. f: failures
    // (no-shows, releases, deliveries past "Deliver by", cargo claims) over loads delivered plus priorLoads, both halving
    // in serviceHalfLifeDays, against serviceWorstShare; kept through a bankruptcy. e: 1 − loads delivered for an NPC
    // payer (by their miles, a run of fullLoadMi whole; never the company's own freight), halving in
    // experienceHalfLifeDays, over experienceCap. The page names the failures of the last displayDays. Off: the on-time
    // rate, as before.
    threeParts: {
      enabled: false,
      safety: 0.132,
      service: 0.066,
      experience: 0.055,
      safetyPoints: 1,
      crashPoints: 3,
      floors: { conditional: 0.5, alert: 0.75 },
      serviceHalfLifeDays: 45,
      serviceWorstShare: 0.1,
      experienceHalfLifeDays: 90,
      experienceCap: 30,
      fullLoadMi: 500,
      refileLookbackDays: 365,
      displayDays: 90,
    },
  },

  // §Circular economy — targets and stabilizers
  stabilizers: {
    sinkFaucetTarget: [0.9, 1.0] as const,
    // PoC assumption (design proposal): without seasons nothing resets the money
    // supply, so a target below 100% means it grows every year by whatever share
    // isn't sunk. Aim at 100%.
    sinkFaucetTargetWithoutSeasons: [0.97, 1.03] as const,
    volumeStepPerMonth: 0.1,
    // PoC assumption: bounds on the volume dial. Less freight works as a stabilizer
    // because carriers then compete on price, so less FD is created per load.
    volumeRange: [0.75, 1.5] as const,
    rackSpreadBand: 0.05,
    rackStepPerMonth: 0.01,
  },

  // §Proof of concept scope and kill criteria
  killCriteria: {
    sinkFaucetPerQuarter: [0.9, 1.0] as const,
    maxSupplyGrowthPerYear: 2.0,
    maxStrategyVsMedian: 3.0,
    freePathMaxDays: 84,
    // The launch gate (Jeff, 2026-11-08; studio/reviews/economy-emission.md, the gate's section): apps/sim/src/gate.ts reads
    // it over a cap run and its cap-off twin of the same seed on the same code. Its own key — the per-quarter band above and
    // the stabilizers' target keep their readings.
    gate: {
      // (a) the rules' check: the corrected sinks ÷ faucets (the NPC advance wash out of both sides) over the trailing
      //     four quarters, inside the band at every quarter end from the fourth year — approved from the third at 0.85 and
      //     calibrated on 2026-11-08 from the first ten seeds (economy-emission.md §16.4–16.7): the third year's readings
      //     lean on the launch quarter (S3Q1 at 100–103% corrected at the baseline, which the reset makes and no capped
      //     world shows), and a freed cap reads a point or two under its own twin because its fewer carriers each keep a
      //     little more — the floor's step to 0.84 is the subsidy's share, and it goes no lower
      band: { lo: 0.84, hi: 1.0, trailingQuarters: 4, fromYear: 4 },
      // (b) the cap's check, against the twin at the ends of these years: carriers in service at or above this share of the
      //     twin's (72% at the end of year 3, while the cap is still releasing; 75% at the end of year 4) and cleared loads a
      //     day (a mean over the window) at or above theirs; the companies' debt at or under this share of the FD held
      //     (scale-free: healthy runs read under 6%, starved ones from 9.7%; the absolute figure, the twin-relative figure
      //     and the in-debt count are reported, never gated)
      floors: { years: [{ year: 3, carriers: 0.72, cleared: 0.75 }, { year: 4, carriers: 0.75, cleared: 0.75 }] as const, windowDays: 30, debtShareOfHeld: 0.075 },
      // (c) the cold start's own line: month 1 committed at or under this share of its budget; Q1 corrected reported
      coldStart: { maxCommittedShare: 1.1 },
      // reported, never gated: npc_market's share of the faucets over the last year
      marketTripwire: 0.05,
    },
  },

  // NPC capacity that keeps thin hubs trading (§World — NPC freight and trucks)
  npc: {
    trucksPerHubWeight: 6, // PoC assumption
  },

  // Design proposal (Jeff, 2026-10-28): staff. Every truck needs a driver, and the
  // owner drives one truck and dispatches up to three; hired dispatchers take the
  // rest. Skill runs 0–1 (shown as 1–5 stars) and moves costs and risk around 0.5;
  // it comes from hiring (market pay rises with skill) and from experience. Staff
  // quit when underpaid or pushed to break the rules, and other companies can poach
  // them. Every number is an assumption to tune in simulation.
  labor: {
    driver: {
      payPerMile: [0.62, 0.92] as const, // market pay at skill 0 and 1; ≈0.75 (the old flat wage) at the pool's typical 0.43
      mpgRange: 0.2, // mpg × (1 + 0.2·(skill − 0.5)): ±10%
      maintRange: 0.4, // maintenance and breakdowns × (1 − 0.4·(skill − 0.5)): ±20%
      mphRange: 0.1, // speed ±5%
      crash: [1.6, 0.4] as const, // crash odds multiplier at skill 0 and 1
      learnMiles: 300_000, // skill closes (gap to potential) × miles / this
      teamPayShare: 0.6, // each driver of a team earns 60% of their rate on every mile the truck runs
      perDiemFd: 30, // a layover: what a driver costs the company for each full day a truck sits idle away from the home hub (the first day is a night in the cab; on the road, wages cover it)
    },
    dispatcher: {
      payPerWeek: [500, 1_900] as const, // quoted for a full span; billed for the trucks they actually run (labor.payDispatchers)
      span: [5, 18] as const, // trucks one dispatcher can run
      noise: [0.06, 0.01] as const, // σ of pricing mistakes: an inexperienced dispatcher misreads costs by ~6%
      reloadAware: [0.7, 1.2] as const, // × board.reloadWeight: how much of the empty run out of the destination they price in
      foresightDays: [0, 42] as const, // how far ahead on the season curves they position trucks
      lookaheadLoads: [1, 3] as const, // how many loads ahead they weigh a destination's market
      learnLoads: 1_500,
    },
    owner: {
      span: 3, // the first three trucks: the same three that pay no fleet overhead
      driverPayPerMile: 0.75, // the owner's draw when driving their own truck: fixed, never quits or gets poached
      // Jeff, 2026-11-04 ("pay it to myself"): true, and the draw stays with the company when the owner drives (it is the
      // owner's own pay), still priced into every break-even so one-truck carriers don't bid their labor away; false, and
      // it leaves the books like a hired driver's wage.
      drawStays: false,
      // With drawStays, a team with the owner in a seat: the owner's draw on a leg is the owner's own share of the team's
      // pay (the owner's pay × labor.driver.teamPayShare), and the other driver's share leaves the company as wages
      // (trips.ts payTripCosts). Off, the owner at the wheel keeps the whole team's pay and an owner as co-driver none.
      // Optional in the type, so a config written before it reads as off.
      ...({ drawOwnShare: { enabled: false } } as { drawOwnShare?: { enabled: boolean } }),
      botSkill: [0.3, 0.7] as const, // AI owners average a typical driver
      humanSkill: 0.3,
      potential: 0.9,
    },
    // Managers (Jeff, 2026-10-29; TODO.md 12, first form: a salaried post, not yet a person from the
    // pool). Past `requiredAbove` operating trucks a fleet needs them: without an operations manager
    // its dispatch prices worse (noise up, less lookahead); without a maintenance manager it breaks down
    // more. With them: tighter pricing, fewer breakdowns, leaner maintenance. Pay is weekly, a sink.
    // Jeff (2026-10-30, Phase A): managers are people from the labor pool, hired like dispatchers (skill,
    // asking pay, poaching, morale, learning by the week). An operations manager is a must past four
    // trucks — one runs up to `span` trucks beyond that, and trucks over the cap park after the grace
    // period (staking.ts), like a stake tier. The edge scales with the best manager's skill: at skill 1
    // the full `noiseWith` / `crashMult` / `pullInMult` / `pushedPenaltyMult` / `skillBonus`, at 0 none.
    // Hire one at any size. Pay is quoted per week at skill 0 and 1, like a dispatcher's.
    managers: {
      enabled: false,
      ops: { payPerWeek: [1_000, 2_500] as const, requiredAbove: 4, span: 25, learnWeeks: 150, noiseWithout: 1.5, noiseWith: 0.7, crashMult: 0.9, pullInMult: 0.9, pushedPenaltyMult: 0.5, skillBonus: 0.08 },
      maint: { payPerWeek: [800, 2_000] as const, requiredAbove: 10, span: 25, learnWeeks: 150, breakdownWithout: 1.3, breakdownWith: 0.8, maintenanceWith: 0.9 },
      // The optional roles (Jeff, 2026-10-31: "security/CEO and sales optional/expensive but extremely
      // beneficial"), hired from the pool like the others; on with `roles`. A CEO lifts every manager's edge
      // by up to `boost` (and the dispatch team's skill by `dispatchBonus`), at its skill. A security manager
      // covers `span` trucks and cuts cargo and yard theft by up to `theftCut` and the insurance premium by up
      // to `premiumCut`. A sales rep wins direct shipper freight (contracts.direct): it carries
      // `contractsEach` contracts and gets up to `ratePremium` on their rate.
      roles: false,
      ceo: { payPerWeek: [4_000, 10_000] as const, learnWeeks: 150, boost: 0.3, dispatchBonus: 0.05 },
      security: { payPerWeek: [1_500, 4_000] as const, learnWeeks: 150, span: 40, theftCut: 0.5, premiumCut: 0.1 },
      sales: { payPerWeek: [1_200, 3_000] as const, learnWeeks: 150, contractsEach: 3, ratePremium: 0.05 },
    },
    // The staff ladder (Jeff, 2026-10-31: "make it difficult, expensive and risky to grow"): a dispatcher or
    // manager covers the whole fleet against its span (one per `span` trucks once the fleet is past the
    // role's threshold, not the threshold plus a span), and works worse the fuller its span: full strength
    // up to `fullUpTo` of it, sliding to `atFull` at the span; a skilled hire falls less (its skill takes
    // back `skillCushion` of the slide). Jeff's spans go in with it: the owner runs 2 trucks, a dispatcher
    // 10, a maintenance manager 15 from 5 trucks, an operations manager 20 from 8. Off: the 0.18 rules.
    ladder: { enabled: false, fullUpTo: 0.5, atFull: 0.7, skillCushion: 0.5 },
    pool: {
      startDrivers: 450,
      startDispatchers: 120,
      startOpsManagers: 30,
      startMaintManagers: 30,
      startCeos: 12, // the optional roles (managers.roles): CEOs are rare
      startSecurity: 20,
      startSales: 40,
      targetShare: { driver: 0.1, dispatcher: 0.25, opsManager: 0.25, maintManager: 0.25, ceo: 0.25, securityManager: 0.25, salesRep: 0.25 }, // the pool aims at this share of employed staff…
      minTarget: { driver: 40, dispatcher: 10, opsManager: 5, maintManager: 5, ceo: 3, securityManager: 4, salesRep: 6 },
      fillShare: 0.5, // …closing this much of the gap (plus open seats) each week with new entrants
      baseEntrants: { driver: 3, dispatcher: 1, opsManager: 0.3, maintManager: 0.3, ceo: 0.1, securityManager: 0.2, salesRep: 0.4 },
      rookieSkill: [0.02, 0.3] as const,
      veteranShare: 0.3, // entrants coming back to the industry with experience
      veteranSkill: [0.3, 0.85] as const,
      potential: [0.35, 1.0] as const,
      retireWeekly: 0.0015,
      slackAttrition: 8, // × retireWeekly for people in the pool while it's slack: they leave the industry
      personal: [0.95, 1.08] as const, // what each person asks over market pay
    },
    // The market wage moves with the pool: a thin pool (a driver shortage) pushes pay up.
    wageIndex: { range: [0.92, 1.15] as const, stepPerMonth: 0.015, tightPool: 0.05, slackPool: 0.15 },
    morale: {
      start: 0.65,
      payWeight: 2.0, // target morale = 0.6 + 2 × (pay ÷ market − 1) …
      pushedPenalty: 0.35, // … − this when the company runs illegal hours or speed, × integrity
      wornTruckPenalty: 0.1,
      badRatingPenalty: 0.1,
      tenurePerYear: 0.05,
      tenureCap: 0.15,
      adjust: 0.35, // weekly step toward the target
      quitBase: 0.003, // weekly quit odds = base + slope × max(0, 0.5 − morale)
      quitSlope: 0.09,
      loyalty: [0.04, 0.2] as const, // the raise it takes to poach, from morale 0 to 1
      noticeDays: 2, // the employer has this long to match an offer
      unseatedWeeks: 2, // a driver left without a truck this long walks
      unhappyBelow: 0.3, // "unhappy" (the Staff page's word): the morale under which R16's notice runs
    },
    // R16 (the director's triage of diary 4; economy-player34.md stage 1): driver pay has a floor and a consequence. Today's values
    // turn it all off.
    // - payFloorShareOfMarket: no driver's pay may be set or offered below this share of their market rate (0: no floor).
    // - unhappyNoticeDays: an unhappy driver (morale under morale.unhappyBelow) gives notice and leaves this many days later
    //   unless their pay goes back to what they'd ask elsewhere; a rival can hire them away meanwhile at that ask (0: off,
    //   only the weekly quit odds, as today).
    // - underpayMemory: a company a driver left unhappy finds drivers asking askPremium more for `days` (0: none).
    payFloorShareOfMarket: 0,
    // payFloorAllStaff (the director's ruling 5 of 2026-12-14), for a person's company: payFloorShareOfMarket, the two
    // notices (unhappyNoticeDays, and the floor's when the market leaves pay under it) and underpayMemory's premium read
    // every kind of staff, not drivers alone (labor.ts payFloor, dailyLabor, askOf). A driver's floor binds every company,
    // as before. Off (and absent): the floor, the notices and the premium are a driver's only.
    ...({ payFloorAllStaff: false } as { payFloorAllStaff?: boolean }),
    unhappyNoticeDays: 0,
    underpayMemory: { days: 0, askPremium: 0 },
    // Hiring away costs a sign-on bonus up front; letting someone go soon after hiring costs severance;
    // a matched offer that's cut back within the hold period sends the person packing.
    // settleAtStop (QA's poach row, economy-player34.md §1b): an offer past its notice settles the hour the driver's
    // truck next stops at a hub. false: only at the day's close, and only if the truck is stopped then, as today.
    // bonusHeld (the director's ruling 5 of 2026-12-14), for a person's company: a poach offer is taken only while the
    // poacher holds (cash and the Reserve, solvency.ts holdsFd) its sign-on bonus plus those of its other open poach offers;
    // when the person is due to move, a poacher that holds less than the bonus loses the offer, the person stays on their
    // present pay, nothing is charged, and both companies are told (labor.ts offerStaff, settleOffer). Off (and absent): the
    // bonus is checked against cash alone at the offer, and posted at the move. severanceFromPeak (the same ruling), for a
    // person's company: severance is severanceWeeks of the most the person was paid since being hired (Staff.peakPay) or
    // their pay, whichever is more (labor.ts severance). Off (and absent): of their pay.
    hiring: {
      signOnWeeks: 2,
      severanceWeeks: 2,
      severanceWithinDays: 28,
      matchedPayHoldDays: 56,
      milesPerWeek: 1_000,
      settleAtStop: false,
      ...({ bonusHeld: false, severanceFromPeak: false } as { bonusHeld?: boolean; severanceFromPeak?: boolean }),
    },
    // R9's Send home when idle (player2-ux.md section 3): send_home on a moving truck sets its drivers' standing intent
    // (Staff.wantsHome) and leaves the truck on its job; the home-time rules take it home once it's idle. false: send_home
    // waits until the truck is idle, as today.
    sendHomeWhileMoving: false,
    // Send home "back to work" (the director, 2026-11-09: Send home never gives time off nobody asked for). On, send_home
    // takes `work: true`: an empty run home with no days off, at once on an idle truck, and on a truck at work queued for
    // the moment its delivery (or empty run) ends (Truck.homeAfter), so the load is never abandoned. Off: refused.
    sendHomeToWork: false,
    // Turning a truck that's running empty (the director, 2026-11-09). On, reposition_truck and send_home on a truck that
    // is repositioning turn it now, from the town nearest where it is (trips.ts turnTruck): the miles so far are paid, and
    // the new run starts there. Off: a truck running empty must arrive first; send_home queues for the run's end.
    turnWhileEmpty: false,
    // The director's rule H (director-playtest-rulings-2026-11-10.md): out there, a driver on home time isn't called out.
    // On, a booking, bid or tender taken by hand for a truck whose hired driver is home is refused unless the pickup comes
    // after the days off end (booking ahead past them is fine); an owner-operator may cut their own days off, warned first
    // on the page. Off: as today, a hand booking takes a resting truck out.
    homeTimeHolds: false,
    // The director's rule C: with the home rule (a homeTime order), a hired driver past its days out takes only loads toward
    // home by hand (standingOrders.ts homeward) until sent home. The dispatcher, on, already plans homeward loads. Off: any.
    pastDueRefuses: false,
    // The director's rule I: the day's staffing never leaves a paid driver without a truck while one stands empty at their
    // hub, the owner's included. On, for a company that staffs by hand (autoStaff, every bot's, already does it), a hired
    // driver with no truck takes an empty one where they stand each day, idle before in the shop; a parked truck is the
    // player's to restart, so it's left (What now? names it). Off: as today.
    seatPaidDrivers: false,
    // The days off kept whole (the economy's ruling, studio/reviews/economy-bundle-0250-gate.md): the daily check frees a
    // driver at home once the day the days off end has come (today >= homeUntilDay), as every other reader reads it, so a
    // 5-day order gives 5 days and fatigue resets at fatigue.resetDays. Off: as today, freed a day early (today + 1).
    daysOffFull: false,
    // The director's ruling 2 (director-0250-rulings-2026-11-13.md): home is the home market, at the radius that counts a
    // night at home (map.nearbyRadiusMi). On, a driver due home (the home rule's days out, or sent home) whose truck goes
    // idle inside the radius starts their days off at once (labor.ts homeArrival), not at the next round's look. Off: at
    // the next round, as before.
    homeAtOnce: false,
    // The director's ruling 3: the home rule is the driver's, moving the truck is the dispatcher's. On, for a company with
    // no bidding order (the dispatcher off), the home rule never runs a truck home empty (board.ts maybeReposition): inside
    // the radius the days off start; outside, the truck waits for the player's Send home, rule C (pastDueRefuses) refuses a
    // hired driver loads that lead away from home, and an owner-operator's fatigue builds. A Send home the player gave
    // still runs. Every bot bids, so none is moved. Off: the rule runs the truck home, as before.
    homeNeedsDispatcher: false,
    // The red team's sprint pass (ruleset 0.25.2): a driver off the truck is home only where they stepped off (Staff.lastHub)
    // is inside the home radius (map.nearbyRadiusMi); anywhere else the undriven day is a day away: road rest, and a
    // layover's per diem. Off: a driver with no truck is home wherever they stand, as before.
    truckLessHomeByHub: false,
    // The bus home (ruleset 0.25.3, the director's sprint §9; the economy's sizes, economy-bus-home-2026-11-15.md): with
    // truckLessHomeByHub on, a driver with no truck outside the home radius rides home at miPerDay, hub to hub, for a fare
    // of fareDays of per diem plus the per diem for each day on the bus. Bots and an auto-staffed company send them at once,
    // unless an empty truck of theirs at that hub needs a driver; a company that staffs by hand, after waitDays without a
    // truck. On the bus: days away, no rest, no layover besides the fare. Arriving: home, the last hub the home hub, the
    // days off started if due. Off (or with truckLessHomeByHub off): nothing here runs.
    busHome: { enabled: false, miPerDay: 800, fareDays: 1, waitDays: 1 },
    // The bus to a truck (the director's sprint §19 and §20; it mirrors the bus home and runs only with it): a driver with no
    // truck, hired or the owner, unless on days off or past due, rides to an empty seat on a company truck at another hub,
    // at the bus home's fare and miles a day, days away with no rest, the seat held while they ride and taken on arrival.
    // The player sends them (the truck's card, Staff); auto-staff sends one before it hires, the nearest within maxDays of
    // riding. §20: a driver let go keeps the hub where they were let go for poolWeeks in the pool, and a hire for a truck
    // at another hub in that time rides there first, at the hirer's cost. Off: nothing here runs.
    busToTruck: { enabled: false, maxDays: 2, poolWeeks: 4 },
    // The director's sprint §5 (the dispatcher working a due driver through home; it clarifies ruling C and 0.25.1 ruling
    // 2): from leadDays before the home rule's days out, read at the plan's start (booked-ahead loads included), the
    // dispatcher books only loads that end nearer home; at or past due inside the home radius it books nothing out of
    // home; and the days off start at the first moment the driver is inside the home radius with no load on (after a
    // delivery there, or arriving empty), a load booked ahead held for them (rule H's hold). A loaded truck passing
    // through home doesn't stop. Bots and an owner with the dispatcher on alike. Off: as 0.25.1 left it.
    dueHomePlan: { enabled: false, leadDays: 5 },
    // The way home (the director's ruling 3 of 2026-12-11; human companies the dispatcher's limits bind), each part apart:
    // - callOff (rule 1): the owner may call off an order for days off (the call_off_home action) until the days off
    //   start: the truck's seated drivers no longer want home; a truck on its run home runs on as the owner's own empty
    //   move. A driver past the home rule's days out stays due.
    // - leadNoFarther (rule 2): in the lead days of dueHomePlan (before the home rule's days out), the dispatcher takes a
    //   load that ends inside the home radius or no farther from home than where the truck will be free (standingOrders.ts
    //   homeTakes). From the due day, only loads toward home, as before.
    // - noticeRounds (rule 3): the home rule's run home empty (board.ts maybeReposition) is posted on the truck this many
    //   rounds ahead with its miles and cost (Truck.moveNotice, via "home") and logged; at its round it goes and is
    //   logged, unless a load was booked or won for the truck first or the owner acted on it, which withdraws the notice
    //   (logged). 0: the run goes at once, unposted and unlogged, as before.
    // - noIdleFuelOnDaysOff (rule 5): no idle fuel at the day's end for an idle truck standing within the home radius
    //   whose drivers spent the day on their days off (step.ts endOfDay, labor.ts offAtHomeTrucks).
    // - ownerOutEndsDaysOff (the producer's brief of 2026-12-12, engineering part 11): an owner-operator on days off whose
    //   truck sets out on a job (the owner books it by hand; trips.ts startJob) is no longer on days off from that minute
    //   (labor.ts ownerBackOut: Staff.homeUntilDay and daysOffFromT cleared for the owner). A hired driver's days off are
    //   unchanged.
    // Off (or 0): as before. Optional in the type, so a config written before it reads as off.
    ...({ homeRun: { callOff: false, leadNoFarther: false, noticeRounds: 0, noIdleFuelOnDaysOff: false, ownerOutEndsDaysOff: false } } as { homeRun?: { callOff: boolean; leadNoFarther: boolean; noticeRounds: number; noIdleFuelOnDaysOff: boolean; ownerOutEndsDaysOff?: boolean } }),
    // The red team's L5 (team trucks): the home rules read every seated driver, not the lead alone (world.ts crewOf). A
    // co-driver on days off holds the truck as the lead's would (resting, rule H, a load held for the days off), and one
    // past due turns it for home (rule C, the dispatcher's home rule, home time at once). Off: the lead driver only.
    coDriversCount: false,
  },

  // The guards (the director's triage of the player's second diary, studio/reviews/director-player2.md): limits on what
  // the engine spends for a player unasked. Engineering's UI keys (confirmShareOfCash, newsFd) belong in this block too.
  // R8, sized in studio/reviews/economy-player2.md §3 and waiting for Jeff with R1's ruleset bump; today's values here:
  // - hireCoverWeeks: auto-staff never hires while cash covers less than this many weeks of the new wage (a driver's
  //   week is labor.hiring.milesPerWeek at their asking rate, a dispatcher's the quoted weekly pay), summed over the
  //   hires of one pass. 0: no guard (today); R8: 4.
  // - hireCoverHumansOnly: the guard binds players' companies only. Bots always auto-staff, and on them the guard cost the
  //   greedy fleets a ninth of their year-one net worth (economy-player2.md §3), so the bots' world is left as it is.
  // - autoStaffDefault: a human company's auto-staff at formation (bots always auto-staff). true today; R8: false.
  guard: { hireCoverWeeks: 0, hireCoverHumansOnly: true, autoStaffDefault: true, confirmShareOfCash: 0.25, dispatcherDefaultOn: true, newsFd: 500 }, // dispatcherDefaultOn: a human company joins with the dispatcher on (false in the bump: R1, it waits for the player's choice); confirmShareOfCash: any spend over this share of cash gets R6's confirm card (screens only); newsFd: a breakdown, fine or claim at or over this is a money event in the money style, not the grey log (R9; screens only)

  // The dispatcher's limits (the dispatcher's ruleset, the director's Q1; dispatcherLimits.ts). On, the standing orders of
  // every human company work inside the owner's limits; the AI companies' are untouched. The dispatcher prices on the load
  // card's break-even (standingOrders.ts trueBreakEven, no noise) and never goes under it, except a desperate truck by at
  // most `cheapOutShare` when the floor order carries cheapOut; it books, bids and repositions only to end inside the home
  // region, measured on towns (engine region.ts): the delivery town (for a reposition, the target hub's own place) within
  // a region order's radius of the home town, the home hub's own place (`defaultRegionMi` without one, null anywhere), or
  // nearer the home town than the town the truck stands in or will be free in, by the company's own empty-mile measure
  // (road miles with board.roadMilesHuman); it leaves a truck with a hand bid pending alone, plans a truck on a job only once it is free within
  // windows.planAheadHoursHuman, and posts a notice `repositionNoticeRounds` rounds before the reposition order moves an
  // idle truck. Its log is read by no rule: the page reads `logDays` game days of it; what is stored is pruned to
  // `logDays` once a game day for every company (and dropped for a company that has left the market), and kept to at most
  // min(`logCap`, `logPerTruck` × the company's trucks) entries, the oldest dropped first. The owner's own bookings and
  // hand bids are never limited.
  // A truck that sits (dispatcherLimits.ts), each rule behind its own switch, human companies only:
  // - rentCredit: a leased truck that the weekly minimum rent bills (capacity.ts chargeMinimumRent) counts the lessor's
  //   share in its break-even only above `share` × the least left of the minimum over the weeks the load's share can post
  //   in (from the week of its earliest possible delivery to the week of its "Deliver by").
  // - reach: once a truck has sat bookNow.desperation.idleHours, its bid and bookNow orders' empty-mile limit grows by
  //   `perDay` of the owner's figure a day, to `capMult` × it at most, read on the idle clock below. `capMi` (null: no cap
  //   in miles): the widened limit never grows past this many miles (the limit is min(figure × the multiple, max(figure,
  //   capMi))), and with `enabled` an owner's own figure over it is read as capMi wherever the dispatcher or the hand reach
  //   reads it (engine dispatcherLimits.ts orderEmptyMi).
  // - repositionPays (with `enabled`): the dispatcher's empty move goes only when no load in reach pays the truck, and to
  //   the hub with the most loads that pay it, net of idle trucks there and the empty miles. Only the reposition order
  //   moves the truck (the stuck run moves none of these trucks), and only to a hub where a load pays the truck with the
  //   run counted: its pickup within the truck's empty-mile limit of the hub's town (with no bid or bookNow order, the
  //   owner's hand limit of 300 miles, actions.ts MANUAL_BID_MAX_DEADHEAD_MI), and its ceiling covers the truck's
  //   floor for it at the owner's own pick (the idle part of desperation 0, the driver's days as on arrival) with
  //   `emptyRun.paysShare` × the run's miles added to the empty miles to its pickup; for a truck whose home rules say go
  //   home, only its home hub or a hub whose own place is nearer the home town than the truck's town counts loads; and
  //   what the run takes from the company's cash (trips.ts emptyRunCost cashFd, the figure
  //   the notice and the page give) is at most `emptyRun.cashShare` of that cash (null: no cap). A
  //   posted notice names one hub: re-checked each round by that test, it runs there at its round or is withdrawn, and
  //   another hub that passes is posted afresh. `emptyRun.maxMi` is the hub miles the page writes into a new order.
  // - The idle clock ("no load for", with the limits or the reach on): from the latest of the last delivery, the end of
  //   the last home time and the truck's first day in the fleet, run on across every empty move, stopped by a booking.
  //   For these companies the reach widens and the floor eases on it alike: desperation's idle part
  //   (bookNow.desperation.idleHours) reads this clock in place of the truck's idle time.
  dispatcher: {
    limits: {
      enabled: false,
      cheapOutShare: 0.12,
      // 600 is sized on market miles. The live levers give null (anywhere) since 0.27.0: a region in miles, measured on
      // road miles between towns, pens a truck at an outlying start (live.ts).
      defaultRegionMi: 600 as number | null,
      // The empty miles the page's switch-on sheet gives a new dispatcher's bid, book-now and contracts orders (the page
      // reads it; nothing in the engine does). Optional in the type, so a config written before it reads as 150. 150 is
      // sized on estimated miles; the live levers give 180 since 0.27.0, sized on road miles (board.roadMilesHuman).
      ...({ defaultEmptyMi: 150 } as { defaultEmptyMi?: number }),
      repositionNoticeRounds: 1,
      logDays: 14,
      // 600: a 30-truck fleet logs at most about 510 entries a round (12 bids and a pass a truck, and a booking, a notice,
      // a move and a hand booking each); the cap keeps a whole round, which is what the round's results and the page's
      // hourly read of the log need. About 160 KB at the largest entry.
      logCap: 600,
      // 40 entries a truck (at least one truck's worth): a one-truck company's log then holds about three board rounds of
      // its dispatcher's bids (12 bids and a pass a round, and its bookings, notices and moves). What reads it: the last
      // lines the page shows, a booking's entry until its load delivers (the pay card's "booked by"), and the truck's
      // last lost bid. A booking's entry (a book, a hand booking or a won bid) whose load is still on one of the company's
      // trucks is never dropped for the cap or for its age; the oldest of the others go instead. Optional in the type: a
      // config written before it keeps only `logCap`.
      ...({ logPerTruck: 40 } as { logPerTruck?: number }),
      rentCredit: { enabled: false, share: 1 },
      // capMi is optional in the type, so a config written before it reads as no cap in miles. The live levers differ since
      // 0.27.0: capMult 5 and capMi 800 (the doubling here left a truck at an outlying town with nothing).
      reach: { enabled: false, perDay: 1, capMult: 2, capMi: null } as { enabled: boolean; perDay: number; capMult: number; capMi?: number | null },
      repositionPays: false,
      // bestWin: a truck the dispatcher bid on several loads for is awarded, of the loads it would win this round, the one
      // its dispatcher ranked first (by profit), not the one whose bid the shipper scores highest: when the clearing is
      // about to award one of its bids, a bid it ranked higher that is sure to win at its own turn (its load open, no free
      // truck's bid on that load ahead of it, within the broker's AP cap and the own-carrier floor) is awarded in its place,
      // and the other load stays open for the next bid on it (board.ts clearRound). The dispatcher's bids only, never a
      // hand bid.
      bestWin: false,
      // bookNowFirst (the director's ruling 1 of 2026-12-11, rules 1 to 4 and 6 to 8; human companies the limits bind):
      // the dispatcher's ask on a load is at least the load's Book now at the round, after the floor's easing
      // (standingOrders.ts priceLoad); the bookNow order books the best load whose Book now is at or over the truck's
      // floor × (1 + the order's own margin), the floor eased as the bids' floor is (standingOrders.ts floorRate), with no
      // other test of the order's margin; and at a round the look runs before that round's bids (board.ts
      // lookBeforeRound), and again after it only with lookAfterRound (below). A booking's log entry gives its Book now and the floor it cleared, and a
      // bid's gives the load's Book now and the floor, and whether the ask was raised to the Book now. Optional in the
      // type, so a config written before it reads as off.
      ...({ bookNowFirst: { enabled: false } } as { bookNowFirst?: { enabled: boolean } }),
      // lookAfterRound (human companies bookNowFirst binds): at a round's hour the look for Book now also runs after the
      // round, on the board as it stands once the round's new freight is posted (step.ts runs autoBook after the round;
      // board.ts autoBook), with the look's own tests; a truck that booked or won at the round holds its load and is not
      // looked for. Off: such a company's next look after the round is the next one on the bookNow.autoEveryHours grid.
      // Optional in the type, so a config written before it reads as off.
      ...({ lookAfterRound: { enabled: false } } as { lookAfterRound?: { enabled: boolean } }),
      // fairTurn (human companies; with the limits on): in each look for Book now, between rounds and at a round (board.ts
      // autoBook, lookBeforeRound), the human companies' trucks take their turns in one line: those waiting for a load the
      // longest wait first (dispatcherLimits.ts noLoadFor's start), equal waits by a hash of the world's seed, the minute and
      // the truck, then every other such truck as it comes; each truck takes its own best load as its company's look gives
      // it. The line is dealt into the places the human companies' trucks hold in the order companies were formed; every AI
      // company keeps its places (dispatcherLimits.ts lookLine). Off, or fewer than two human companies' trucks: each company
      // in the order it was formed, its trucks in their own order. Optional in the type, so a config written before it reads
      // as off.
      ...({ fairTurn: { enabled: false } } as { fairTurn?: { enabled: boolean } }),
      // readyAheadDays (ruling 1 rule 5; human companies the limits bind): an idle truck's dispatcher also reads the loads
      // ready by the end of this many game days past the round's (or the look's) day, for bids and for bookings, and the
      // hours the truck would wait at the pickup for the ready time count against the load in its ranking at the dock
      // wait's price (standingOrders.ts pickupWaitCost). 0: only the loads ready that day, as before. Optional in the
      // type, so a config written before it reads as 0.
      ...({ readyAheadDays: 0 } as { readyAheadDays?: number }),
      // readyWaitFloor (the producer's amendment to the director's ruling 1 rule 5; human companies the limits bind): for a
      // load whose ready time falls on a later day than the day the truck's plan reads from (an idle truck: the day the look
      // or the round reads; a truck planned ahead: its usual free time's day, or the day it is free), the hours from the
      // truck's arrival at the shipper to the ready time, priced as standingOrders.ts pickupWaitCost prices them (the
      // routing time value times the team's skill), per loaded mile, are added to what the load must clear: the look's
      // test of Book now, the bid's least, and the readers' test of the ceiling (truckSits.ts), from one function
      // (standingOrders.ts readyWaitPerMile). Off: the wait only ranks such a load. Optional in the type, so a config
      // written before it reads as off.
      ...({ readyWaitFloor: { enabled: false } } as { readyWaitFloor?: { enabled: boolean } }),
      // record (the director's ruling 5 of 2026-12-11; human companies the limits bind): the engine keeps what the page's
      // log and cards read after a reload. Every round the dispatcher reads a truck, idle or planned ahead, and places no
      // bid gets its own no-bid entry (none dropped for a newer one); each entry the dispatcher writes (a bid, a booking,
      // a pass, a no-bid entry) keeps what it was judged against (the reach used and the owner's figure, the floor, the
      // price rule, the load it names and when a held load opens); a round the empty-run order is due and plans no run
      // keeps its reason, and the home rule's run home is logged as it sets out; a stopped truck keeps its cause and its
      // expected end (Truck.stop) and the log keeps the stop; each shoulder ticket is kept (the time, the truck, the
      // place, the sum); and the dispatcher's answers for a later minute (standingOrders.ts dispatcherWouldBid, board.ts
      // dispatcherWouldBook) read an idle truck's clocks at that minute. Optional in the type, so a config written
      // before it reads as off.
      ...({ record: { enabled: false } } as { record?: { enabled: boolean } }),
      // readersFloor (human companies the limits bind): the floor the engine's readers for a sitting truck judge a load
      // by (truckSits.ts truckFloor: payingMoves's here, count, fails and best, whySits, nearestPayingLoad, bestRunFor, and
      // so the empty-run order, board.ts repositionPaid) is the dispatcher's own: with the floor order's cheapOut ticked,
      // eased under break-even by cheapOutShare × desperation toward a better market, as the bid loop
      // (standingOrders.ts priceLoad), the look (board.ts lookPick) and the tenders (contracts.ts) ease it
      // (dispatcherLimits.ts cheapOutBelow). Off: the readers' floor never goes under break-even. Optional in the type, so
      // a config written before it reads as off.
      ...({ readersFloor: { enabled: false } } as { readersFloor?: { enabled: boolean } }),
      // cashFloor (human companies the limits bind): a truck its owner drives, whose pay stays with the company
      // (labor.owner.drawStays), once it has had no load for bookNow.desperation.idleHours on its no-load clock, is priced
      // by its dispatcher on the load's cash cost in place of the card's break-even: what leaves the company for that load
      // (fuel and its climb, the fuel tax on those gallons, upkeep and expected repairs by the mile, tolls, a hired
      // co-driver's pay where any leaves, the lessor's share over the rent credit and the settlement fee), not the
      // owner's own pay, the weekly insurance bill or the empty run out of the destination (standingOrders.ts
      // cashBreakEven). Its asks are anchored there, its loads ranked by what they add to cash, and its floor is the lower
      // of the ordinary floor and the floor on the cash cost, never eased under it (the bid loop, the look, the tenders
      // and the readers' truckFloor alike). A booking stops the clock, so it is back on the card's break-even once the
      // truck takes a load. A hired driver's truck and every AI company's are unchanged. The page reads which floor a
      // truck is on and why (dispatcherFloorBasis) and what a load adds to cash (loadCash). Optional in the type, so a
      // config written before it reads as off.
      ...({ cashFloor: { enabled: false } } as { cashFloor?: { enabled: boolean } }),
      // The cash a leg takes, read as the ledger posts it (engine trips.ts legCash): for a load, the empty run to the pickup
      // and the loaded miles settled together at delivery (trips.ts payTripCosts), and for an empty run its one leg; the
      // fuel with the climb weighted as the ledger weighs it, less the fleet, stake and lock discounts; the fuel tax on those
      // gallons (costs.fuelTax, charged at the month's close); maintenance billed at the shop where it is settled
      // (businesses.ts billService: the company's own shop, another's markup, the maintenance manager's cut) with its sales
      // tax; expected repairs at road service's price with their sales tax; the tolls the ledger posts; the drivers' pay
      // that leaves the company; and the idling at the leg's nights and a loaded reefer's unit at those nights and at the
      // receiver's gate, with their fuel tax (trips.ts loadStops, emptyRunStops: the truck's hours run forward as windows.ts
      // Run plans them). With it, cashCostsFd (so cashBreakEven, loadCash and the backhaul rule) and
      // trips.ts emptyRunCost's cashFd read it; off, as before. Optional in the type, so a config written before it reads
      // as off. `offDutyClock` (optional in the type; false): the reader's run of the truck's hours gives the day's hours back
      // once hos.restHours have passed since the truck last drove, across every stop and wait together (a dock's wait and the
      // loading), as trips.ts dutyResetAt does, and the week's once hos.restartHours have; and a night already charged in the
      // truck's shift holds for the whole shift, as sites.ts parkForTheNight charges one night a shift (windows.ts Run.start's
      // `ledger`). False: a single stop as long as a rest gives the hours back, and a drive starts a new shift's night.
      ...({ legCash: { enabled: false, offDutyClock: false } } as { legCash?: { enabled: boolean; offDutyClock?: boolean } }),
      // noLoadClockStopsAtTake (optional in the type; false): the idle clock ("no load for", for the companies it runs for)
      // stops whenever the truck takes a load as its job (engine trips.ts startJob: a booking or a won bid that starts at
      // once, and a load booked ahead that the truck takes as a delivery, an empty run, a repair, a release or a no-show
      // ends, or as its days off end), and is not held over an empty move or a repair while a load is booked ahead for the
      // truck (dispatcherLimits.ts carryNoLoadClock; board.ts moveEmpty holds the same test, though no truck with a load
      // booked ahead reaches it); so the dispatcher's plan for a truck's next load while it holds one (windows.ts
      // dispatchPlan) reads its hours from when it will be free. A truck
      // that loses its load after the take (cargo stolen, risk.ts stealCargo and fraud.ts stealLoad; a crash, safety.ts
      // crash) starts the clock at the loss (dispatcherLimits.ts noLoadClockAtLoss), as at a release or a no-show. False: a
      // booking (board.ts assign), a delivery and a change of fleet stop it, an empty move or a repair holds it whatever is
      // booked ahead, and a lost load leaves it as the take left it. population.humansOnly.standInNoLoadClock is for use
      // only with this on (a config test holds the base config and the live levers to it).
      ...({ noLoadClockStopsAtTake: false } as { noLoadClockStopsAtTake?: boolean }),
      // The live levers differ since 0.27.0: paysShare 0, cashShare 0.2 and maxMi 800.
      emptyRun: { paysShare: 1, cashShare: 0.1 as number | null, maxMi: 400 },
    },
    // The backhaul rule (engine standingOrders.ts backhaulOn, backhaulFloorOf): a truck with no load takes a cheap load
    // toward a market where it waits less rather than sit or run there empty. It binds every AI company (the stand-ins
    // too) and a person's company whose floor order has its cheapOut flag; for them it takes the place of
    // bookNow.desperation.belowBreakEven and of limits.cheapOutShare. Desperation, the asks and the ranking of loads that
    // clear the truck's ordinary floor (the floor order's margin as desperation eases it, the cash floor counted where
    // limits.cashFloor is on) are as without the rule. With it:
    // - only when no load clears that floor, a truck with no load in hand and none booked ahead may take one under it that
    //   saves it waiting: the expected wait for a load of its trailer (freight.ts expectedWaitDays, the measure the stuck
    //   run reads) is shorter at the load's destination than where it stands;
    // - the least it takes on such a load is the rate at which the load's cash result is minus the days saved ×
    //   bookNow.desperation.opportunityFdPerDay × `waitWeight` (atHomeMult of that at home), never under the rate that
    //   leaves the company no worse off in cash than driving empty to the destination (trips.ts emptyRunCost cashFd), the
    //   rate that costs it at most limits.emptyRun.cashShare of its cash, or `minCashShare` × the load's cash cost per mile
    //   (cashBreakEven), and never over its ordinary floor;
    // - it does not undercut: a person's dispatcher with limits.bookNowFirst takes Book now at or over that least, and
    //   otherwise it bids the load's ceiling, or its ordinary ask where that is lower;
    // - among such loads it takes the one with the most cash result + days saved × opportunityFdPerDay;
    // - along a run of such loads it never returns to a market of the run, and each ends where the wait is shorter than
    //   at any market of the run so far;
    // - the dispatcher runs a truck empty only when no such load goes to the hub it would run to, or to a market with a
    //   shorter wait than that hub's.
    // The owner's own bookings and hand bids are never limited. Optional in the type, so a config written before it reads
    // as off.
    ...({ backhaul: { enabled: false, minCashShare: 0.5, waitWeight: 1 } } as { backhaul?: { enabled: boolean; minCashShare: number; waitWeight: number } }),
    // backhaulRunLastHub (optional in the type; false): with the backhaul rule on, a load of a run of the rule's loads may
    // start in a market of the run only where the truck stands at the run's end (its last load's destination); false, in
    // whatever market of the run the truck stands (engine standingOrders.ts runAllows).
    ...({ backhaulRunLastHub: false } as { backhaulRunLastHub?: boolean }),
    // backhaulRunEndsOnFleetChange (optional in the type; false): a truck's run of the backhaul rule's loads (Truck.
    // backhaulRun) ends as the truck changes fleet (engine world.ts attachTruck, a listed truck bought;
    // playerLeases.ts moveFleet, a player lease taken or ended); false, the run goes with the truck to its new fleet.
    ...({ backhaulRunEndsOnFleetChange: false } as { backhaulRunEndsOnFleetChange?: boolean }),
  },

  // Design proposal (Jeff, 2026-10-28): safety and compliance. Owners choose how
  // legal to run; enforcement, crashes and audits make cutting corners pay now and
  // cost later. Modeled on FMCSA's CSA BASICs, roadside inspections and ratings.
  safety: {
    hos: { overHours: 4, teamHours: 22 }, // illegal: 15 driving hours a day on falsified logs; a team runs 22 legally
    speed: { fastMph: 56 },
    maintenance: {
      deferredCostMult: 0.55, // skipping preventive maintenance saves ~45% of it…
      defectPer1000Mi: { full: 0.01, deferred: 0.12 }, // …and brakes, tires and lights go bad (one every ~8,000 miles)
      fixFdPerDefect: 350,
      breakdownPerDefect: 0.15,
      crashPerDefect: 0.12,
      knowinglyUnsafeDefects: 3, // running this many known defects counts as willful
      // deferredAnyDay (the director's ruling 6c of 2026-12-14), for a person's company: a day whose close finds the
      // policy on deferred maintenance sets Company.deferredThisWeek (safety.ts dailySafety), and so does a switch to it
      // (deferredSwitched); the weekly check records the week's skipped maintenance for each truck with defects when the policy is deferred then or the flag is set, once,
      // and clears the flag (weeklySafety). A bot's records are unchanged. Off: only the policy at the weekly check counts,
      // as before. Optional in the type, so a config written before it reads as off.
      ...({ deferredAnyDay: false } as { deferredAnyDay?: boolean }),
    },
    crash: {
      per1MMi: 0.3, // a typical legal truck: with the risk factors, ≈0.4 crashes per million miles overall (US large trucks ≈0.3–0.5)
      fatiguePerOverHour: 0.3,
      fastMult: 1.5,
      injuryShare: 0.25,
      fatalShare: 0.03, // ≈0.015 fatal per million miles overall
      fatalWorseMult: 1.6, // fatigue or speed makes a crash deadlier
      atFault: 0.45,
      atFaultWithViolation: 0.9,
      truckRepairFd: { pdo: [2_000, 8_000] as const, injury: [8_000, 20_000] as const },
      downDays: { pdo: [1, 3] as const, injury: [3, 7] as const }, // a fatal crash totals the truck
      settlementFd: { pdo: [5_000, 25_000] as const, injury: [60_000, 400_000] as const, fatal: [1_000_000, 5_000_000] as const },
      negligenceMult: [2, 4] as const, // juries punish crashes with violations behind them
      insuranceLimitFd: 1_000_000,
      deductibleFd: 5_000,
      cargoDeductibleFd: 2_500,
      leasedTotalLossFd: 6_000, // owed to the lessor for a leased truck written off
      surcharge: { pdo: 0.25, injury: 0.6, fatal: 1.5 }, // insurance premium multiplier added per at-fault crash…
      surchargeDecayPerMonth: 0.05, // …shrinking 5% a month
      driverKilled: 0.15,
    },
    enforcement: {
      stationRadiusMi: 25, // a weigh station within this of the route is on it
      stationOpen: 0.6,
      pullIn: { clean: 0.05, alert: 0.35, conditional: 0.5, unsatisfactory: 0.7, newEntrant: 0.2 },
      inspectShare: 0.25, // pulled in: weighed, then inspected this often
      levels: [0.3, 0.3, 0.4] as const, // level 1 (full), 2 (walk-around), 3 (driver and logs)
      policePer1000Mi: 0.025,
      fastStopMult: 3.5,
      speedingTicket: 0.85,
      stopInspect: 0.4,
      logDetect: 0.5, // an inspection finds a falsified log day this often…
      recentLogDays: 8, // …within this window
      defectDetect: 0.7,
      defectOos: 0.5,
      fines: {
        speeding: [150, 500] as const,
        falseLog: [500, 2_500] as const,
        hosOos: [500, 1_500] as const,
        defect: [100, 500] as const,
        tracked: 1_000, // a shipper's tracking shows illegal hours
      },
      oosRepairFd: [400, 1_500] as const,
      oosHours: { hos: 10, defect: [4, 12] as const },
      // R18 (economy-player34.md stage 3): a fine at least this multiple of what the breach earned. A falsified log day
      // earned its over-hours miles at the load's rate; a week of deferred maintenance the maintenance it skipped; a
      // speeding day the time 56 mph saved. 0: the flat fines above, as today.
      fineEarnedMult: 0,
      points: { falseLog: 10, hos: 7, speeding: 5, defect: 4, crash: { pdo: 1, injury: 2, fatal: 3 } },
    },
    score: {
      // BASIC measure = time-weighted points ÷ (time-weighted inspections + prior); weights 3/2/1 for ≤180/≤365/≤730 days
      inspectionPrior: 2,
      thresholds: { hos: 5, unsafe: 4, maintenance: 6, crash: 1.5 }, // crash: time-weighted severity per truck
    },
    review: {
      newEntrantDay: 90, // the new-entrant safety audit
      alertsToReview: 2,
      alertCooldownDays: 180,
      // R18: any alert brings an audit within this many days. A company never rated gets one whatever the cooldown, so a
      // company with alerts is always rated. With it on, an audit after a rating judges only the window since that rating
      // (safety.ts complianceReview), so a company clean since an Unsatisfactory rating passes its follow-up. null: two
      // alerts and the cooldown, and every audit reads the whole record, as today.
      auditDays: null as number | null,
      rereviewDays: { conditional: 90, unsatisfactory: 45 },
      // R18's probation (economy-player34.md §3c): for this many days after an Unsatisfactory or a Conditional rating, a
      // new alert since the last rating brings an audit within auditDays whatever the cooldown; after an Unsatisfactory,
      // another revokes at once. It closes the loop the follow-up's window opens: cheat, clean up for the follow-up,
      // pass, cheat again. null: no probation, as today.
      probationDays: null as number | null,
      hiddenDetect: 0.35, // an audit finds each falsified log day or deferred-maintenance week this often
      fines: { falseLogDay: 1_000, maintenanceWeek: 300 },
      finesCap: 60_000,
      conditionalAt: 3,
      unsatisfactoryAt: 10,
      surchargePerFinding: 0.03, // each falsified log day or deferred-maintenance week found adds this to the insurance surcharge…
      surchargeCap: 1.5, // …up to this
    },
    // Shutdowns. Authority revoked, the fleet wound down, then a bar on the account
    // before it may file again: longer the worse the cause, permanent after repeat crimes.
    bars: { unsatisfactory: 30, imminentHazard: 180, fraud: 90, criminal: 365, jail: 365 },
    permanentAfterCrimes: 2,
    hotLoads: {
      share: 0.04,
      minMiles: 700, // long enough that one legal driving day (550 mi) can't make the window
      premium: [1.6, 2.2] as const,
      hoursPerDay: 15, // the window assumes 15 driving hours a day: illegal solo, easy for a team
      slackMinutes: 120,
      lateKeepsPremium: 0.5, // late, the shipper pays half the premium
      // The red team's sprint pass (ruleset 0.25.2): a hot load's premium reads the arrival at the receiver, as the mark and
      // the late claim do (docks.lateFromArrival), not the end of unloading. Off: the end of unloading, as before.
      premiumFromArrival: false,
      equipmentShare: { van: 0.3, reefer: 0.5, flatbed: 0.2 } satisfies Record<Equipment, number>,
    },
  },

  // Design proposal (Jeff, 2026-10-28): insurance on one-game-year contracts (insurance.ts).
  // A policy is priced at signing and at each renewal per truck on the road, billed
  // weekly: a base rate × the company's risk (safety rating, alerts, crash history,
  // a new authority, a long clean record) × its home hub's garaging factor × the
  // insurance market, which hardens after a year of heavy claims and softens after
  // a light one. A serious at-fault crash or a bad rating makes the insurer
  // re-write the policy on the spot.
  insurance: {
    baseAnnualPerTruck: 4_200, // ≈ the old 0.08 FD per loaded mile on a typical truck, after the starter hubs' ~1.15 average garaging
    loadedMilesPerYear: 52_500, // dispatchers spread the premium over this many loaded miles in break-even
    termDays: 365,
    rating: { none: 1.25, satisfactory: 1, conditional: 1.5, unsatisfactory: 2.5 },
    perAlert: 0.15,
    cleanDiscount: 0.9, // no crashes or alerts and authority at least this old:
    cleanYears: 3,
    clamp: [0.7, 4] as const,
    // The insurers' loss ratio (claims they paid ÷ premiums, trailing 12 months) against a target
    // moves the market index a few points a month.
    market: { targetLossRatio: 0.6, gain: 0.15, stepPerMonth: 0.03, range: [0.85, 1.4] as const }, // step = gain × the loss-ratio gap, capped
  },

  // Design proposal (Jeff, 2026-10-28): home markets (home.ts). A starter hub's crowding is the
  // carriers based there ÷ its fair share of all carriers by freight volume. Loads from within the
  // nearby radius of home get a bid-score edge, larger where fewer carriers share the hub; and a
  // home base pays yard rent per truck, dearer in big metros and in crowded ones.
  homeBase: {
    preference: 0.04, // bid-score edge at a fair share (≈ bidding 7% higher and still tying)
    preferenceClamp: [0.25, 2] as const, // × 1 ÷ crowding
    yardPerTruckWeek: 20, // each truck past the first: an owner-operator parks free
    yardTier: [0.6, 0.3] as const, // metro factor = 0.6 + 0.3 × hub weight (Chicago 1.5, Miami 1.08)
    yardCrowdClamp: [0.6, 2] as const, // × crowding
  },

  // Design proposal (Jeff, 2026-10-28): dealer prices follow supply and demand. Each month
  // every tractor tier and trailer type moves a third of the way toward a target set by the
  // dealer's order backlog and how much of its supply is left. Used values move with them.
  dealerPrices: {
    backlogWeight: 0.4, // + this × (lead time over base ÷ base, up to 1)
    scarcityWeight: 0.35, // + this × (scarceBelow − share of supply left), within −0.15…+0.35
    scarceBelow: 0.15, // with 1,800 tractors mostly owned, 0.25 was never cleared and prices only rose
    stepShare: 1 / 3,
    range: [0.85, 1.3] as const,
  },

  // The Reserve (Jeff, 2026-11-02; studio/reviews/economy-reserve.md). Off until sized. An account beside cash: FD in it
  // is sheltered from the season close's burn and the weekly holding cost up to `capWeeks` of the company's own
  // spending (the weeks the working-capital rule reads, averaged); above the cap both apply as to cash. No yield; a
  // deposit is instant, a withdrawal free and in cash `settleDays` later. The shelter reads the week's lowest balance,
  // so cash can't dip in for the weekly check. It counts toward credit as capital, and can't be pledged, staked or
  // posted as a bond. At the launch reset and in a liquidation it joins cash (cashReserve.ts).
  cashReserve: { enabled: false, capWeeks: 13, settleDays: 1 },

  // Player brokerages (Jeff, 2026-11-02: "Brokerages and carriers should be different companies. Each player can have 1
  // of each at most"; studio/specs/brokerage-rule.md, studio/reviews/economy-brokerage.md): a second company under the
  // same login. Off until the ruleset bump; while off nothing shows and nothing changes (engineering's two-company model
  // reads `enabled` too). A player's carrier with an active authority, at least `minCarrierAgeDays` old, forms its one
  // brokerage once the ladder's brokerage layer opens: the licence (permits.brokerLicenseRenewalFd), the bond as its
  // stake (token.staking.roles.broker) and the surety premium (permits.suretyPctPerYear) as an AI broker has them, no
  // starting grant, fresh credit. The owner moves capital between the two, either way, as equity (never revenue),
  // guarded, for `transferFeePct` of it to the reserve (Jeff: 3%). Rule A: a carrier may pass a direct contract tender
  // to its brokerage inside the tender's window. Rule B: a brokerage may tender its shipper freight straight to its own
  // carrier, the hauler's pay inside `band` × the lane's market rate (its trailing cleared rate, own companies' clears
  // left out). Between the two: a load counts once per person, payments stay out of credit, own paper is never
  // factored, the own carrier stands last in the bond's queue, one profit-tax allowance and one airdrop share per
  // person. At the launch reset a beta brokerage's bond burns, except the part behind open paper, which pays that
  // paper first and burns once it is paid (brokerage.ts).
  brokerage: {
    enabled: false,
    minCarrierAgeDays: 0,
    transferFeePct: 0.03,
    band: [0.85, 1.15] as const,
    // A new brokerage's first standing order and its float (studio/reviews/economy-brokerage.md §5c): formBrokerage gives it
    // the broker order at `defaultMarginPct` with `defaultOpenLoads`, vetting at `defaultVetting` (standard), and the
    // forming sheet's capital is its bond, its licence and `startCashFd` of working cash. A shipper's tender to it is held
    // off the board for contracts.tenderHours: the owner posts it, tenders it to the own carrier or declines it; at the
    // window's end the standing order posts it (or tenders it to the own carrier first, `ownFirst`), and with no order a
    // tender is declined and goes on as NPC freight. A passed load can't be declined: at the end of the carrier's window
    // the order posts it, or `defaultMarginPct` does.
    defaultMarginPct: 0.05,
    defaultOpenLoads: 20,
    defaultVetting: 1,
    startCashFd: 15_000,
    // Double brokering closed to player carriers in the rules, not only on the screens.
    closeDoubleBrokering: true,
    // A carrier takes a load its own brokerage posted, by any path (Book now, a sealed bid, its dispatcher), only at a pay
    // at or over the band's floor × the lane's market rate (brokerage.ts ownFloor, not lowered to the load's ceiling), and
    // never a load it passed to that brokerage. Rule B's tender keeps its own band check.
    ownCarrierFloor: false,
    // playerCarrierFloor (the director's ruling 4 of 2026-12-14): a person's carrier takes a load another person's
    // brokerage posted (a person's company that is not the carrier's own, samePerson), by any path (Book now, a sealed bid,
    // its dispatcher), only at a pay at or over the band's floor × the lane's market rate (brokerage.ts ownFloor), as
    // ownCarrierFloor holds a carrier to on its own brokerage's loads. Off (and absent): no floor on such a load.
    ...({ playerCarrierFloor: false } as { playerCarrierFloor?: boolean }),
    // refusePostUnderFloor (optional in the type; false), with playerCarrierFloor on: a person's brokerage's post of a
    // held tender at a ceiling under the lane's floor other people's carriers are held to (brokerage.ts postFloor) is
    // refused when the owner posts it by hand, with a reason that says which case it is (the shipper's whole rate under
    // the floor, so no margin clears it, or only the margin asked; a tender that can be declined, or a load the carrier
    // passed, which can't be and posts when the hold ends); and at the hold's end the standing order declines a
    // tender whose shipper's whole rate is under that floor (it goes on as the shipper's own freight), counted in the
    // brokerage log (holds.declinedUnderFloor). A tender the order would post at its margin under the floor while the
    // shipper's rate is over it is posted as before, as is a load the carrier passed (it can't be declined). Off (and
    // absent): such a post goes through.
    ...({ refusePostUnderFloor: false } as { refusePostUnderFloor?: boolean }),
    // bidAtLaneFloor: where a dispatcher's bid on such a load (another person's brokerage's, held by playerCarrierFloor,
    // or the carrier's own brokerage's, held by ownCarrierFloor) would ask under the lane's floor, for a person's company
    // or a test world's stand-in (Company.standIn), it bids that floor rounded up to the cent (brokerage.ts centUp
    // ownFloor) where the most a bid may be allows it, in place of passing the load (engine standingOrders.ts
    // laneFloorBid: the bid loop's ordinary bids and the backhaul rule's). A load the carrier passed to its brokerage
    // still never comes back to it. Off (and absent): the load is passed, as before.
    ...({ bidAtLaneFloor: false } as { bidAtLaneFloor?: boolean }),
    // laneRateSkipsPlayerLoads: the lane's and the origin market's trailing cleared rates (brokerage.ts laneRate, which
    // the band, ownFloor and the lane's floor read) take no clear on a load a person's brokerage posted (a person's
    // company, Company.human), whoever hauls it (engine brokerage.ts onAssign); the lane's and the market's clearing
    // rates "clears near" reads (engine freight.ts noteClear, clearsNear) take neither such a clear nor one between a
    // person's own two companies (brokerage.ts clearSkipsPrices; the clears' timing shares, freight.ts clearsWhen, take
    // every clear); and laneRate, where neither the lane nor the market has its clears, gives the load's own reference
    // (Load.refRate with its hot premium) in place of its ceiling. Off (and absent): laneRate's rates take every clear but
    // one between a person's own two companies, "clears near" takes every clear, and laneRate falls back to the ceiling.
    ...({ laneRateSkipsPlayerLoads: false } as { laneRateSkipsPlayerLoads?: boolean }),
    // tenderReach (engine tenderCover.ts): shippers tender a load to a person's brokerage only where a truck of its trailer
    // that the brokerage's vetting lets take it stands, or comes free, within `miles` of the pickup, and only while the
    // loads people's brokerages hold open within that distance are fewer than `loadsPerTruck` for each such truck. Any
    // other load stays the shipper's own. Off (and absent): a tender looks at no truck.
    ...({ tenderReach: { enabled: false, miles: 150, loadsPerTruck: 1 } } as { tenderReach?: { enabled: boolean; miles: number; loadsPerTruck: number } }),
    // fallOffByCity (engine tenderCover.ts fallOffShareOf): a broker pays the fall-off charge (brokerRisk.fallOffShare)
    // times the part of its pickup city's freight that carriers hauled: of the shippers' own loads there that a truck left
    // with, or that were lost unbooked at their pickup's close, in the trailing week (windows.coverDays), the part hauled.
    // `leanLoads` hauled loads are added to the count, so a city with few or none gives nearly the whole charge, and the
    // charge is never under `floorShare` of what the shipper would have paid. A load whose carrier didn't show up gives the
    // whole charge. Off (and absent): the whole charge everywhere.
    ...({ fallOffByCity: { enabled: false, leanLoads: 4, floorShare: 0.01 } } as { fallOffByCity?: { enabled: boolean; leanLoads: number; floorShare: number } }),
    // tenderAtSpotLevel: what a shipper pays a broker for a tender (engine freight.ts contractRefOf) takes the Reserve's
    // factor (token.circular.reserveFactor) and the balance dial (rateStabilizer) on the haul's pay, as a spot load's
    // price does, with the emission cap's rate lever both take. Off (and absent): the emission cap's lever alone.
    ...({ tenderAtSpotLevel: false } as { tenderAtSpotLevel?: boolean }),
    // tenderWalk (engine windows.ts walkTender): in the last rounds before its pickup closes (windows.urgencyRounds), a load
    // a shipper tendered to a person's brokerage walks: each round Book now goes on from where it opened to the ceiling.
    // overOwn: how far the shipper's pay may rise with it. A number: each round the shipper pays the brokerage
    // board.rolloverCeilingStep more, but no more than overOwn times the ceiling the same load would have by that round had
    // the shipper posted it itself; where it pays that or more already, nothing is raised. 0: the pay never rises. null: no
    // limit. Absent: 1. The ceiling rises by the same part as the pay, so the brokerage keeps the margin it posted at.
    // minPassOn: over 0, the shipper's pay rises in a round only where the load's ceiling, before that round's raise, is at
    // least minPassOn times the ceiling its own load would have then; elsewhere the round moves Book now alone. 0 (and
    // absent): no test. The raises are for other people's carriers: a haul by the brokerage's own carrier is billed at what
    // the shipper tendered the load at and pays the carrier no more than the ceiling posted against that (engine brokerage.ts
    // ownMost), a load the own carrier turns down goes back on the board at the tendered pay, and the charge for one that
    // falls off is counted on it. A brokerage stopped for a fee or being wound up walks nothing. Off (and absent): the
    // shipper's pay, the ceiling and Book now stay where the brokerage posted them.
    ...({ tenderWalk: { enabled: false, overOwn: 1, minPassOn: 0 } } as { tenderWalk?: { enabled: boolean; overOwn?: number | null; minPassOn?: number } }),
    // Batch scenario (ruleBots.ts), not a rule: the share of carrier bots that form a brokerage when they can, and
    // where their brokerage prices a tender to its own carrier inside the band (0 the floor, 1 the ceiling; null: its
    // posted book-now, held inside the band).
    // `fromDay`: no bot forms one before this day (the post-launch sizing); `marginPct`: their brokerages' margin, null
    // for their owner's persona's.
    bots: { share: 0.25, ownTenderAt: null as number | null, fromDay: 0, marginPct: null as number | null },
  },

  // Design proposal (Jeff, 2026-10-28): fraud — double brokering and freight theft,
  // against players and AI alike — and the vetting brokers and shippers do to avoid it.
  fraud: {
    // Players may take the same bad-actor actions as the AI (Jeff, 2026-10-28). False locks
    // an illegal policy, re-brokering and theft to AI companies (actions.ts refuses them from a player).
    players: true,
    cargoMultiple: { npcDirect: 1.5, van: 6, reefer: 7, flatbed: 4, hot: 1.5 }, // cargo value ÷ the freight bill
    // Vetting tiers a poster can require: 0 open (anyone), 1 standard, 2 strict (tracking required).
    vetting: {
      // orCleanLoads (engine fraud.ts vettingBlock): a carrier under minAuthorityDays passes standard too once it has
      // delivered this many loads, anybody's, and has none it booked and didn't haul (Company.failed: a release or a
      // no-show). 0 (and absent): the days alone.
      standard: { minAuthorityDays: 30, ...({ orCleanLoads: 0 } as { orCleanLoads?: number }) },
      strict: { minAuthorityDays: 90, minDelivered: 25, orAuthorityDays: 365, revokedLookbackDays: 365 },
    },
    botBrokerVetting: [0.2, 0.4, 0.4] as const, // share of AI brokers posting open / standard / strict
    theft: {
      // Stealing a load you were hired to haul (steal_load): Jeff, 2026-10-31, "What benefit is there for anyone
      // to steal their own freight that they were contracted to haul? I don't see any." False: no carrier,
      // player or AI, can; cargo theft comes from NPC thieves (and later hired robbers). True: the 0.18 rules.
      byCarrier: true,
      fenceShare: 0.3, // a fence pays 30% of cargo value — only once the case goes cold
      fenceCut: 0.2, // paid out of a broker's escrowed claim, the fence keeps this share (burned)
      brokerClaimShare: 0.1, // the broker on a stolen load pays this share of its value (negligent selection); at 0.3 a theft paid more than the haul
      caught: { base: 0.55, tracked: 0.3, established: 0.15, establishedDays: 180 },
      investigationDays: [5, 20] as const,
      claimDays: 365, // an open theft claim follows the carrier this long
    },
    doubleBroker: {
      detect: { paid: 0.15, unpaid: 0.9 },
      investigationDays: { paid: [5, 30] as const, unpaid: [3, 10] as const },
      fineFd: 5_000,
      spreadMult: 2,
      suspensionDays: 30,
    },
  },

  // The population dial (Jeff, 2026-11-02: "Load to truck ratio should maintain within a band so that the game always
  // welcomes new players. Boom and bust cycles still persist though, so there must be variance so that players who are
  // prudent businessmen win in the long run"; studio/reviews/economy-population-dial.md). The measure is national: NPC
  // loads posted a day per truck in service (every company's trucks on the road, free-path leases included), averaged
  // over `windowDays`. The dial acts only on the simulated carriers (rule-bot carriers; never a player, never a wave
  // newcomer standing in for one), never on freight, and only outside `band`, from `startDay` (the opening's fleet is
  // still forming): under the floor, a bot that goes under is not restarted (it retires, its debt unwritten: no
  // write-off faucet), and each week up to `windDownPerWeek` of the weakest bots (the lowest trailing profit per truck,
  // losing money) wind down: no orders, leases handed back, owned trucks sold, then retired. Over the ceiling, up to
  // `entrantsPerWeek` new bot companies a week enter on the free path, with no starting grant. It never moves cash,
  // rates or costs, so it bails nobody out and adds no faucet; under it NPC freight stays on its base path
  // (token.demandScalesWithCarriers is held off). Off: as before.
  population: {
    dial: { enabled: false, windowDays: 28, band: [0.55, 1.25] as readonly [number, number], startDay: 112, entrantsPerWeek: 5, windDownPerWeek: 5 },
    // A join wave for the batches (a scenario, not a rule): `perWeek` free-path newcomers a week for `weeks` weeks from
    // `startDay`, rule bots standing in for new players (strategy "wave:…"; the dial never touches them). The beta admits
    // no newcomers otherwise (token.newCompanies runs after launch), so the wave's twelve carry the normal two.
    wave: { enabled: false, startDay: 140, weeks: 8, perWeek: 12 },
    // The companies a world opens with (apps/web game.ts newWorld). Off: every world opens with the rule bots' population.
    // On: the shared world opens with no company run by the game, and a private test world with `standIns` one-truck
    // carriers run by the rule bots, spread evenly over the hubs a company may start at on the first day; and no company
    // run by the game joins later, except a test world's stand-ins (below): not the newcomers (token.newCompanies), the
    // join wave, the population dial's entrants, the sybil clusters or the speculators' wallets (adversaries), a brokerage
    // founded by broker entry (brokerRisk.entry) or one a carrier bot forms (brokerage.bots), whatever their own switches
    // say. Every stand-in is an honest carrier: it runs legal hours, speed and maintenance, never re-posts a load it won
    // and never steals. Every stand-in, at the opening or later, starts with a new authority, as a person's company does,
    // and stays a one-truck carrier for good: before and after the token's launch, with the token off and after a
    // restore, it never has a second truck, owned, on order or leased in (the free path's first owned truck replaces its
    // lease). In a test world, `standInsPerMonth` more stand-ins arrive as each game month begins while fewer than
    // `standInsCap` companies of the game have a truck, each at the open starter hub with the fewest companies' trucks
    // based there; `testTrucksPerHub`, when set, is the map's trucksPerHub in a test world (freight.openMap; null: the
    // map's own). `firstBidEases`: a stand-in's first bid by hand (freeEntry.firstBidByHand) is priced on the floor its
    // dispatcher would use for the truck, eased with its hours without a load as bookNow.desperation eases it, and with
    // dispatcher.backhaul on takes the backhaul rule's load when none clears that floor; off, it bids only over its
    // break-even. `standInTrailers`: "van", every stand-in's truck pulls a dry van (the free path's NPC lease); "mix", each
    // stand-in, at the opening and later, takes the trailer whose share of the companies' trucks in service is furthest
    // under its share of the freight the open cities' shippers post (demand.ts hubDemandPerRound, today), on the NPC lease
    // with the lessor's trailer of that kind, and its first owned truck keeps that trailer. The shared world has no
    // stand-ins, so none of these touch it. `standInCashFloor` (optional in the type; false): with dispatcher.limits.cashFloor
    // on, a stand-in's dispatcher puts its truck on the cash basis as a person's company's does (engine dispatcherLimits.ts
    // standInCashOn, read where limitsOn decides it: dispatcherFloorBasis, the bids, the look and the backhaul rule's
    // reading), its hours without a load read on the idle clock its desperation reads (Truck.idleSinceT); false, a stand-in
    // prices on the card's break-even as every AI company does. `standInLeasesAgain` (optional in the type; false): a stand-in
    // with no truck and none on order (as its loan's truck seized leaves it) takes the free path's NPC lease again on its
    // trailer (Company.leaseTrailer), where the engine allows it (capacity.ts leaseAgain), else winds down and leaves the
    // market; false, it stays with no truck. `standInRestartDeposit` (optional in the type; false): a stand-in restarting
    // after a wind-up on a new NPC lease has the lease's deposit held back from pay as a newcomer's and leaseAgain's are
    // (engine solvency.ts restart); false, only a company whose wind-up settles fully (a person's) does. `standInNoLoadClock`
    // (optional in the type; false): a stand-in's hours without a load are read on a person's no-load clock (engine
    // dispatcherLimits.ts noLoadClockOn: carried over empty moves, started again when home time ends), where the
    // dispatcher's limits or reach are on; false, on its idle clock, which starts again at every arrival. For use only
    // with dispatcher.limits.noLoadClockStopsAtTake on: without it a clock carried while a load is booked ahead runs on
    // after the truck takes that load (a config test holds the base config and the live levers to the pair). `standInsCapStrict`
    // (optional in the type; false): the month's arrivals count toward `standInsCap` every company of the game that may
    // have a truck again (one on order, one in liquidation, a stand-in that leases again, a bot that buys its way in), so
    // the companies with a truck never pass the cap; false, only those with a truck today.
    humansOnly: { enabled: false, standIns: 20, standInsPerMonth: 0, standInsCap: 20, testTrucksPerHub: null as number | null, firstBidEases: false, standInTrailers: "van" as "van" | "mix", ...({ standInCashFloor: false, standInLeasesAgain: false, standInRestartDeposit: false, standInNoLoadClock: false, standInsCapStrict: false } as { standInCashFloor?: boolean; standInLeasesAgain?: boolean; standInRestartDeposit?: boolean; standInNoLoadClock?: boolean; standInsCapStrict?: boolean }) },
  },

  // The hub card's season line (studio/reviews/economy-first-board.md): this block only feeds the hub card, never the sim.
  // Guidance (specs/guidance.md, the writer's guidance-strings.md): Julia's figures and milestones read these, and so do
  // her sentences, so the two can't drift apart. Screens and the guide bot only: no rule reads them.
  guide: {
    gapCushionWeeks: 4, // the gap to the next truck holds back this many weeks of the company's own spending
    cushionAvgWeeks: 4, // the cushion averages spending over this many weeks (at most seasonClose.workingCapitalWeeks are kept)
    milestoneWindowDays: 12, // a milestone's line shows within this many game days of its date (the director's gate)
    // The first-truck verdict's "sound" truck (the director's ruling A, 2026-11-10): a truck at or over this condition
    // (wear.ts condition, 0–1). Set by the economy from the wear rules (economy-sound-truck-2026-11-12.md §1): at 0.6 a
    // Workhorse's expected repairs run about twice a fresh truck's, and it sits above the cheapest moment to rebuild at
    // any mileage (0.47–0.57, at the rebuild prices live until 0.26.0; 0.26.0's cheaper rebuilds were not re-read here), so its owner earns without the shop's big job first. The client's worn line reads it too
    // (figures.ts WORN_BELOW). Screens only.
    soundCondition: 0.6,
  },
  // A hub reads its open dry-van loads whose ceiling clears a starter's break-even by `margin`, per round of its base van freight.
  ui: {
    season: { margin: 0.25, thinUnder: 0.15, fineFrom: 1.5, busyFrom: 4.5 },
    // Julia by tab and card (the writer's iuliia-lines.md): never two of her lines within this many real seconds, and each
    // shows this long before the walkthrough's Do line returns. Screens only: no rule reads it.
    // captionMinutes: a caption retires after this many real minutes (the producer's ask, R2's replay). Screens only.
    iuliia: { quietSeconds: 60, showSeconds: 6, captionMinutes: 5 },
    tapSettleMs: 400, // R6: a confirm ignores taps for this long after it opens, so the tap that opened it can't confirm it
  },
} as const;

/** Numbers widened so tests and the planner can build variant configs. */
type Widen<T> = T extends number
  ? number
  : T extends boolean
    ? boolean
    : T extends string
    ? T
    : T extends object
      ? { readonly [K in keyof T]: Widen<T[K]> }
      : T;

export type EconomyConfig = Widen<typeof economyConfig>;
