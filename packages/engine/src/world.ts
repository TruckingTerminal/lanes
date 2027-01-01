import type { Layer } from "./ladder.js";
import { newRobberyState, type RobberyState } from "./robbery.js";
import { newBackLotState, type BackLotState } from "./backlot.js";
import type { EconomyConfig, Equipment, FacilityType, TractorTier } from "@lanes/config";
import { buildSites } from "./sites.js";
import { PLACE_OF_HUB, placeMiles as netPlaceMiles, placeMilesFast as netPlaceMilesFast, placeRoute as netPlaceRoute, type Feeds, type Network, type Route } from "@lanes/data";
import { Ledger, companyAccount } from "./ledger.js";
import { truckCap } from "./staking.js";
import { accountBlock } from "./engineLimits.js";
import { newPool } from "./pools.js";
import { Rng } from "./rng.js";
import type { BackhaulMark, BrokerEntryState, BrokerWoundUp, BuybackWeek, BrokerageLog, GameEvent, TokenState, Company, Business, DriverClock, EmissionState, Facility, TruckStopSite, FinancePool, FactoringLog, PopulationState, FraudCase, LeaseKind, Listing, Load, ManagerKind, Pool, PoolLine, PurchaseLoan, Receivable, Role, SeasonCloseRecord, Staff, StandingOrder, StandingStats, Trailer, Truck, TruckOrder, Contract, LeaseOffer } from "./types.js";
import { newEmissionState } from "./emission.js";
import { fitTrailer, handBack, hook, hookedTrailer, newTrailer } from "./trailers.js";
import type { AssetSale } from "./assetSales.js";
import { signPolicy } from "./insurance.js";
import { seedPool } from "./labor.js";
import { limitsOn } from "./dispatcherLimits.js";
import { MetricsRecorder } from "./metrics.js";
import { leaseValueFd } from "./wear.js";
import { noteHeldFrom } from "./newEquipmentTax.js";
import { feeShut, openFeeAccount } from "./fees.js";
import { startProTrial } from "./pro.js";

export interface WorldOptions {
  cfg: EconomyConfig;
  net: Network;
  feeds: Feeds;
  seed: number;
  /** Keep every ledger entry (tests, inspection). Long sims keep totals only. */
  keepLedgerEntries?: boolean;
  /** A person's private test world (token.pro: set_pro switches Pro there); kept only while token.pro is on. */
  test?: boolean;
}

export interface World {
  cfg: EconomyConfig;
  net: Network;
  feeds: Feeds;
  seed: number;
  /** `windows`: delivery windows' lead days (windows.ts), its own stream so the freight it times draws the same either way. */
  rng: { freight: Rng; board: Rng; agents: Rng; ops: Rng; labor: Rng; safety: Rng; fraud: Rng; dispatch: Rng; contracts: Rng; windows: Rng };
  t: number;
  round: number;
  /** Loads booked at their book-now price since the last round, folded into that round's clearing stats. */
  booked: { n: number; rateSum: number };
  ledger: Ledger;
  companies: Company[];
  trucks: Truck[];
  trucksByCompany: Map<number, Truck[]>;
  /** Trailers as their own assets (assets.enabled): every trailer ever made (ids are index + 1), and each company's current ones. */
  trailers: Trailer[];
  trailersByCompany: Map<number, Trailer[]>;
  /** Player lessors (assets): tractors offered for lease by the week, open and closed. */
  leaseOffers: LeaseOffer[];
  /** Resale (assets): businesses, facilities and yards players put up for sale to each other. */
  assetSales: AssetSale[];
  /** Loads still on the board or in progress; delivered/covered loads are dropped. */
  loads: Map<number, Load>;
  nextLoadId: number;
  /** Equipment remaining in the PoC supply (§Assets and supply caps). */
  supply: { tractor: Record<TractorTier, number>; trailer: Record<Equipment, number> };
  /** Each cap as it stands: the PoC cap plus anything the dealer has added (free entry). */
  supplyCap: { tractor: Record<TractorTier, number>; trailer: Record<Equipment, number> };
  /** Units the dealer added to its caps under free entry. */
  capAddedUnits: number;
  /** The NPC lessor's extra-lease fleet (free entry): its size and how many are out on lease. */
  lessor: { fleet: number; out: number; peakFleet: number };
  /** Part of the Workhorse and dry-van supply held for first-truck buyers. */
  starterReserve: { workhorse: number; van: number };
  facilities: Facility[];
  businesses: Business[];
  /** Truck-stop sites on the interstates (sites.ts), and the fleet size the open count is scaled from. */
  sites: TruckStopSite[];
  sitesBaseTrucks: number;
  /** Facilities remaining in the PoC supply. */
  facilitySupply: Record<FacilityType, number>;
  seasonCloses: SeasonCloseRecord[];
  /** Dealer orders not yet delivered. */
  orders: TruckOrder[];
  nextOrderId: number;
  /** The used-truck market, open and closed listings. */
  listings: Listing[];
  finance: FinancePool;
  /** Purchase loans from the NPC lender (purchaseLoans.ts), and what the lending has come to. */
  purchaseLoans: PurchaseLoan[];
  /** Hired robbers (robbery.ts): the crews out, the public feed, and the tallies. */
  robbery: RobberyState;
  /** The Back Lot v2 (backlot.ts): the crew board, the demand boards, and who hired lately. */
  backlot: BackLotState;
  /** The unlock ladder (ladder.ts): the day each layer opened after launch, null while closed. */
  ladder: Record<Layer, number | null>;
  /** The NPC used lot (usedMarket.npcLot): rigs on the lot, and rigs sold. */
  usedLot: { stock: number; sold: number; due?: number };
  /** costs.newEquipmentTax (newEquipmentTax.ts): the first-truck marks used and the scrap credits open, made on first use. */
  newEquipmentTax?: import("./newEquipmentTax.js").NewEquipmentTaxState;
  purchaseLending: { madeFd: number; interestFd: number; defaults: number; seized: number; writtenOffFd: number; stakeSlashedFd: number };
  /** Published stabilizers (§Circular economy — targets and stabilizers), and the emission cap's two levers (emission.ts): the NPC rate and the NPC posted volume. */
  stab: { volumeMult: number; rackSpread: number; rateMult: number; emissionMult: number; emissionVolMult: number };
  /** Last round's load-to-truck ratio per hub, for repositioning. */
  lastRatio: Float64Array;
  /** Smoothed share of open loads that clear each round, by equipment (public board data). */
  fillRate: Record<Equipment, number>;
  /**
   * Per hub and equipment: the spot market's rate level (ratio^0.35 × weather ×
   * seasonal rate) smoothed over the contract lag. Broker contract rates use it.
   */
  contractIndex: Float64Array;
  /** Last round's load-to-truck ratio per hub and trailer type (planIndex order). */
  lastRatioEq: Float64Array;
  /**
   * Windows batch 9: the last posting's ratio by hub and trailer without the lost-load memory (freight.ts), beside
   * lastRatioEq's with it; set only with windows on. The bots read the memory's lift from the two (windows.ts memoryLift).
   */
  lastRatioEqBase?: Float64Array;
  /** Smoothed load-to-truck ratio per hub and trailer type: how easily a truck reloads after delivering there. */
  reloadIndex: Float64Array;
  /** National average of reloadIndex per trailer type. */
  reloadMean: Float64Array;
  /**
   * Windows batch 5: reloadIndex and reloadMean as they'd read without the lost-load memory and under rates.ratioClamp,
   * for a facility's sale value (freight.ts facilityRef). Made the first round windows are on; absent otherwise.
   */
  reloadIndexBase?: Float64Array;
  /**
   * Windows batch 7: the contract index as it'd read without the lost-load memory and under rates.ratioClamp, for every
   * brokered tender's contract (freight.ts contractRef). Made the first round windows are on, from the contract index as
   * it stood; absent otherwise.
   */
  contractIndexBase?: Float64Array;
  /**
   * Windows batch 6 (windows.ts tally): per key, the trailing days' loads taken and lost at their pickup's close, one
   * entry a day: `b:{hub}` for the AI brokers' tenders at a hub (batch 7; per broker and hub in batch 6), `f:{hub}` for
   * facility freight, `n:{hub}` for NPC shippers' freight (batch 7), whose entries also count the loads hauled (`hauled`,
   * absent until the day's first) while brokerage.fallOffByCity is on. Absent with windows off.
   */
  winTally?: Record<string, { day: number; taken: number; lost: number; hauled?: number }[]>;
  /** freight.workingTrucks (workingTrucks.ts): each company truck's deliveries in the window and its weight as capacity, made on first use. */
  workTrucks?: import("./workingTrucks.js").WorkingTrucksState;
  /** freight.openMap (openMap.ts): which hubs are open, the window of counted trucks and the openings, made on the first daily step. */
  openMap?: import("./openMap.js").OpenMapState;
  /** freight.localFreight (localFreight.ts): each city's multiplier, the trucks counted for it and its opening, made on the first daily step. */
  localFreight?: import("./localFreight.js").LocalFreightState;
  /** freight.localFreight: the new loads of each trailer the last round expected near each hub, by planIndex (freight.ts newNear); the expected wait reads it. */
  lastNewNear?: Float64Array;
  /** freight.followTrucks (followTrucks.ts): the multiplier on NPC shippers' expected loads and its figures, made on the first daily step. */
  freightFollow?: import("./followTrucks.js").FreightFollowState;
  /** population.humansOnly: a test world's stand-ins (the agents' populate and admitStandIns); absent in the shared world and with the switch off. */
  standIns?: StandInsState;
  /** token.exchange.allowance (allowance.ts): the haul odometers, the allowances and the haul pot's pay period, made on first use. */
  allowance?: import("./allowance.js").AllowanceState;
  /** token.fees (fees.ts): each person's carrier's fee account and the haul pot's spend-only count, made on the first daily step. */
  fees?: import("./fees.js").FeesState;
  /** token.pro: a private test world, where set_pro is taken (createWorld's `test`). */
  test?: true;
  /** token.pro: the accounts (a person's company strategy, "player:<key>") that have had a Pro trial, in the order they had it. */
  proTrials?: string[];
  /** The public monthly report's tallies and closed months (econMonth.ts): state for the screens, read by no rule. */
  econ?: import("./econMonth.js").EconBook;
  /**
   * Windows batch 8 (windows.ts blockFacilityHub): by hub, the day until which bots buy no facility there, set when a bot
   * closes one at a loss (windows.facilityBlockWeeks). Absent with windows off.
   */
  facilityBlocked?: Record<number, number>;
  /**
   * assets.expedite (expedite.ts): expedite slots taken, by the week (day ÷ 7) the expedited order is ready in; and the
   * NPC dealer queue's deliveries by day, the trailing four weeks the slots are sized from. Absent with the switch off.
   */
  expedite?: { byWeek: Record<number, number>; deliveredByDay?: Record<number, number> };
  reloadMeanBase?: Float64Array;
  /** The weekly buyback auction: standing offers, rolled-over budget, results, and each company's last fill. */
  buyback: {
    offers: Map<number, { amountFd: number; minPriceUsd: number }>;
    carryUsd: number;
    weeks: BuybackWeek[];
    lastFill: Map<number, number>;
  };
  /** FD as a real-money token (token.ts). */
  token: TokenState;
  /** NPC freight multiplier for a grown player base (token mode). */
  demandScale: number;
  /** Trucks the AI companies started with (set by populate): the beta cap on their growth is a multiple of it. */
  aiFleetStart: number;
  /**
   * Bids placed by hand for the next board round, by truck. `backhaul` (dispatcher.backhaul): a test world's stand-in's
   * first bid by hand on a load the rule took under its floor carries the rule's mark (standingOrders.ts
   * markHandBidByRule), which the round passes on as the dispatcher's own bids carry it.
   */
  manualBids: Map<number, { loadId: number; rate: number; backhaul?: BackhaulMark }>;
  /** Every driver and dispatcher, in the pool or employed (labor.ts). Ids are index + 1. */
  staff: Staff[];
  staffByCompany: Map<number, Staff[]>;
  /** The labor market: the wage index (market pay × this). */
  labor: { wageIndex: number };
  /** Open and closed fraud investigations (fraud.ts). */
  cases: FraudCase[];
  /** Contract lanes offered and held (contracts.ts). */
  contracts: Contract[];
  nextContractId: number;
  /** The insurance market (insurance.ts): its price index and the last 12 months of premiums and claims. */
  insuranceMarket: { index: number; premiums: number[]; claims: number[] };
  /** Player-funded pools by line (pools.ts). */
  pools: Record<PoolLine, Pool>;
  /** Freight pay owed under payment terms (receivables.ts). */
  receivables: Receivable[];
  /** The factoring log (receivables.ts), made on first use while payment terms are on. */
  factoringLog?: FactoringLog;
  /** Player brokerages (brokerage.ts), made on first use. */
  brokerageLog?: BrokerageLog;
  /** The dispatcher's log for human companies (dispatcherLimits.ts, dispatcher.limits.enabled), made on the first entry; read by no rule. */
  dispatchLog?: import("./dispatcherLimits.js").DispatchLog;
  /** Standing (standing.ts): its tallies for the economy's pair, made on first use while standing.enabled. */
  standingStats?: StandingStats;
  /** R11 and R1 (economy-player34.md stage 2): what loads really clear at, trailing, by lane and trailer and by origin market. */
  /** `ratio`: the table holds ratios to the reference (freight.clearsNear.ratio); absent, rates per mile. */
  clears?: { lane: Record<string, [number, number]>; hub: Record<string, [number, number]>; ratio?: true };
  /**
   * When loads clear (delivery windows; economy-windows-clearsnear-2026-11-13.md), under the rate's keys: per key the
   * time-weighted share of clears within a round of posting, the share in the urgency walk, the decayed weight and its
   * minute. Kept only while windows are on (freight.ts noteClear).
   */
  clearsWhen?: { lane: Record<string, [number, number, number, number]>; hub: Record<string, [number, number, number, number]> };
  /**
   * Delivery windows, batch 4 (windows.ts noteLost, lostMemory): NPC freight lost at its pickup's close, per hub and trailer
   * (planIndex), decayed to `t` with windows.lostMemoryHalfLifeDays. Made on the first loss; absent with windows off.
   */
  lostMem?: { t: number; v: number[] };
  /** The Reserve (cashReserve.ts), made on first use: holding cost and season burns taken from it, deposits and withdrawals. */
  reserveStats?: { holdingFd: number; burnedFd: number; depositFd: number; withdrawFd: number };
  /** The population dial (population.ts), made on first use while it is on. */
  population?: PopulationState;
  /** brokerRisk.windUpDormant: the AI brokers wound up as they could no longer trade, oldest first (population.ts). */
  brokersWoundUp?: BrokerWoundUp[];
  /** insolvency.windUpNpcFleets: the failed NPC fleets wound up instead of restarted, oldest first (population.ts). */
  fleetsWoundUp?: BrokerWoundUp[];
  /** brokerRisk.entry: the signals and the brokerages founded (brokerEntry.ts); absent while it is off. */
  brokerEntry?: BrokerEntryState;
  /** The emission cap (emission.ts): its budget, pacing and levers; kept with the cap off too, so a baseline reports what it would have capped. */
  emission: EmissionState;
  /** Staking locks' tally (staking.ts lockStats), made on first use while they are on. */
  lockStats?: { made: Record<string, { locks: number; fd: number }>; rolled: number; matured: number; broken: number; discountsFd: number; slashedFd: number; brokenDiscountsFd: number };
  nextReceivableId: number;
  /** Dealer price index by tractor tier and trailer type (dealer.ts). */
  dealerIndex: { tractor: Record<TractorTier, number>; trailer: Record<Equipment, number> };
  /** Home-hub crowding per hub (home.ts), recomputed by the engine at fixed points. */
  homeCrowding: Float64Array;
  /** Optional listener for game events (a player's UI); never affects the simulation. */
  listener: ((e: GameEvent) => void) | null;
  metrics: MetricsRecorder;
}

export function createWorld(o: WorldOptions): World {
  const root = new Rng(o.seed);
  const { cfg } = o;
  const emission = newEmissionState(cfg, o.net.hubs.length);
  const w: World = {
    cfg,
    net: o.net,
    feeds: o.feeds,
    seed: o.seed,
    rng: {
      freight: root.fork("freight"),
      board: root.fork("board"),
      agents: root.fork("agents"),
      ops: root.fork("ops"),
      labor: root.fork("labor"),
      safety: root.fork("safety"),
      fraud: root.fork("fraud"),
      dispatch: root.fork("dispatch"),
      contracts: root.fork("contracts"),
      windows: root.fork("windows"), // a fork never advances the root: the other streams draw as before
    },
    t: 0,
    round: 0,
    booked: { n: 0, rateSum: 0 },
    ledger: new Ledger(o.keepLedgerEntries ?? false, o.cfg.token.circular, o.cfg.ledger?.capitalNotSpending === true),
    companies: [],
    trucks: [],
    trucksByCompany: new Map(),
    trailers: [],
    trailersByCompany: new Map(),
    leaseOffers: [],
    assetSales: [],
    loads: new Map(),
    nextLoadId: 1,
    supply: {
      tractor: {
        workhorse: cfg.tractors.workhorse.pocCap,
        highwayPro: cfg.tractors.highwayPro.pocCap,
        flagship: cfg.tractors.flagship.pocCap,
      },
      trailer: { van: cfg.trailers.van.pocCap, reefer: cfg.trailers.reefer.pocCap, flatbed: cfg.trailers.flatbed.pocCap },
    },
    supplyCap: {
      tractor: {
        workhorse: cfg.tractors.workhorse.pocCap,
        highwayPro: cfg.tractors.highwayPro.pocCap,
        flagship: cfg.tractors.flagship.pocCap,
      },
      trailer: { van: cfg.trailers.van.pocCap, reefer: cfg.trailers.reefer.pocCap, flatbed: cfg.trailers.flatbed.pocCap },
    },
    capAddedUnits: 0,
    lessor: { fleet: cfg.freeEntry.leases.startFleet, out: 0, peakFleet: cfg.freeEntry.leases.startFleet },
    starterReserve: {
      workhorse: Math.round(cfg.tractors.workhorse.pocCap * cfg.starterReserveShare),
      van: Math.round(cfg.trailers.van.pocCap * cfg.starterReserveShare),
    },
    facilities: [],
    businesses: [],
    sites: [],
    sitesBaseTrucks: 0,
    facilitySupply: {
      warehouse: cfg.facilities.types.warehouse.pocCap,
      coldStorage: cfg.facilities.types.coldStorage.pocCap,
      factory: cfg.facilities.types.factory.pocCap,
    },
    seasonCloses: [],
    orders: [],
    nextOrderId: 1,
    listings: [],
    purchaseLoans: [],
    robbery: newRobberyState(),
    backlot: newBackLotState(),
    ladder: { businesses: null, brokerage: null, robbery: null },
    usedLot: { stock: cfg.usedMarket.npcLot.stock, sold: 0 },
    purchaseLending: { madeFd: 0, interestFd: 0, defaults: 0, seized: 0, writtenOffFd: 0, stakeSlashedFd: 0 },
    finance: {
      shares: new Map(),
      totalShares: 0,
      outstandingFd: 0,
      loans: [],
      interestPaidFd: 0,
      writtenOffFd: 0,
      peakOutstandingFd: 0,
      loansMade: 0,
    },
    // The balance dial's day 0 (token.circular.rateStabilizer.start; 1 today): R11 can open the beta nearer its resting level.
    stab: { volumeMult: 1, rackSpread: 1, rateMult: cfg.token.circular.enabled && cfg.token.circular.rateStabilizer.enabled ? cfg.token.circular.rateStabilizer.start : 1, emissionMult: emission.rateMult, emissionVolMult: emission.volMult },
    emission,
    lastRatio: new Float64Array(o.net.hubs.length).fill(1),
    fillRate: { van: 0.7, reefer: 0.7, flatbed: 0.7 },
    contractIndex: new Float64Array(o.net.hubs.length * 3).fill(NaN),
    lastRatioEq: new Float64Array(o.net.hubs.length * 3).fill(1),
    reloadIndex: new Float64Array(o.net.hubs.length * 3).fill(1),
    reloadMean: new Float64Array(3).fill(1),
    buyback: { offers: new Map(), carryUsd: 0, weeks: [], lastFill: new Map() },
    token: {
      launchDay: null,
      profitTaxRate: cfg.token.profitTaxRate,
      poolUsd: 0,
      treasury: { usd: 0, seedUsd: 0, productUsd: 0, feeUsd: 0, buybackUsd: 0, buybackFd: 0, opsUsd: 0, buybackQueueUsd: 0, dailyBuybackUsd: 0, weekRevenueUsd: 0, seedEscrowUsd: 0, vestedFd: 0, devUsd: 0 },
      priceHistory: [],
      launch: null,
      launchPriceUsd: 0,
      floorUsd: 0,
      exchange: { soldFd: 0, boughtFd: 0 },
      dayOpen: { day: -1, price: 0 },
      bandClips: 0,
      auctionBids: [],
      auction: null,
      launchFee: { buyUsd: 0, sellFd: 0 },
      bridge: { dayOut: { day: -1, fd: 0 }, requestedFd: 0, clearedFd: 0, waitDays: 0, cleared: 0, cappedFd: 0, cappedDays: 0, cancelledFd: 0 },
      airdrop: { mintedFd: 0, forfeitedFd: 0, haircutFd: 0, seasonsPaid: 0 },
      ceiling: { baseFd: null, launchMult: 1, holding: false, roomFd: 0, weeksHolding: 0, weeksAtFloor: 0, vestHeldWeeks: 0, releasedFd: 0 },
      baseCarriers: 0,
      newCompanies: 0,
    },
    demandScale: 1,
    aiFleetStart: 0,
    manualBids: new Map(),
    staff: [],
    staffByCompany: new Map(),
    labor: { wageIndex: 1 },
    cases: [],
    contracts: [],
    nextContractId: 1,
    insuranceMarket: { index: 1, premiums: [0], claims: [0] },
    pools: { insurance: newPool(), factoring: newPool(), surety: newPool() },
    receivables: [],
    nextReceivableId: 1,
    dealerIndex: { tractor: { workhorse: 1, highwayPro: 1, flagship: 1 }, trailer: { van: 1, reefer: 1, flatbed: 1 } },
    homeCrowding: new Float64Array(o.net.hubs.length).fill(1),
    listener: null,
    metrics: new MetricsRecorder(),
  };
  if (o.test === true && cfg.token.pro.enabled) w.test = true;
  seedPool(w);
  buildSites(w);
  return w;
}

export interface NewCompany {
  name: string;
  role: Role;
  homeHubId: string;
  strategy: string;
  orders: StandingOrder[];
  /** Carrier free start: one NPC-leased Workhorse + dry van (§Roles). */
  freePath: boolean;
  /** The owner's skill as a driver and dispatcher (default: a new human owner's). */
  ownerSkill?: number;
  /** An established company: its authority is this many days old. */
  authorityAgeDays?: number;
  /** Run by a person, not an agent. */
  human?: boolean;
  /** The starting grant (default true); the population dial's entrants come without one, so they mint nothing. */
  grant?: boolean;
  /** The grant's faucet (default faucet:starting_grant): brokerRisk.entry's entrants draw theirs on the cap's budget (brokerEntry.ts). */
  grantFrom?: string;
  /**
   * The free path's trailer (default van): a test world's stand-in on population.humansOnly.standInTrailers "mix" takes
   * the NPC lease with the lessor's trailer of this kind. Every other company's NPC lease is a Workhorse and dry van.
   */
  trailer?: Equipment;
}

export function newSafetyRecord(): Company["safety"] {
  return {
    rating: "none",
    ratingDay: null,
    reviewDay: null,
    revokeDay: null,
    reviewWanted: false,
    violations: [],
    inspections: [],
    hidden: [],
    crashes: [],
    measures: { hos: 0, unsafe: 0, maintenance: 0, crash: 0 },
    alerts: [],
    insuranceSurcharge: 0,
    finesFd: 0,
    outOfService: 0,
  };
}

// First names: clearly men's, then clearly women's, no unisex names, the same mix of origins as the surnames (Jeff,
// 2026-11-02: a man's portrait under "Tanya"). The half a name falls in sets the person's look.
const FIRST_M = ["Marcus", "Luis", "Hector", "Andre", "Omar", "Ray", "Earl", "Darnell", "Tyrone", "Miguel", "Carlos", "Javier", "Diego", "Duc", "Tuan", "Hung", "Raj", "Vikram", "Arjun", "Sanjay", "Chidi", "Emeka", "Tunde", "Kwame", "Karim", "Tariq", "Nabil", "Yusuf", "Frank", "Dale", "Wayne", "Gary", "Bill", "Jake", "Hank", "Travis"];
const FIRST_F = ["Maria", "Lucia", "Carmen", "Elena", "Sofia", "Lan", "Mai", "Trang", "Hoa", "Priya", "Anjali", "Deepa", "Sunita", "Ngozi", "Amara", "Chioma", "Adaeze", "Layla", "Yasmin", "Nadia", "Rania", "Peggy", "Brenda", "Donna", "Carol", "Linda", "Sharon", "Tammy", "Rosa", "Tanya", "Lena", "Nia", "June", "Ivy", "Darlene", "Keisha"];
const FIRST = [...FIRST_M, ...FIRST_F];
const LAST = ["Reyes", "Walker", "Nguyen", "Brooks", "Patel", "Hayes", "Moreno", "Kowalski", "Price", "Okafor", "Bell", "Duarte", "Fischer", "Lam", "Carter", "Ruiz", "Mills", "Haddad", "Stone", "Ortiz", "Grant", "Silva", "Boone", "Ward", "Lowe", "Vance", "Cole", "Diaz", "Ford", "Hart"];

/** A person for the labor pool (or an owner). Names come from the labor stream, so they replay. */
export function newStaff(w: World, kind: Staff["kind"], skill: number, potential: number): Staff {
  const rng = w.rng.labor;
  const [lo, hi] = w.cfg.labor.pool.personal;
  // One draw for the first name, as ever, so the labor stream replays the same; the half it falls in is the look.
  // Every kind is painted in both looks now (Graphics, a5d1c04), so every kind draws from the whole list.
  const first = rng.int(0, FIRST.length - 1);
  const person: Staff = {
    id: w.staff.length + 1,
    kind,
    name: `${FIRST[first]!} ${LAST[rng.int(0, LAST.length - 1)]!}`,
    look: first < FIRST_M.length ? "m" : "f",
    skill,
    potential: Math.max(skill, potential),
    experience: 0,
    pending: 0,
    personal: rng.range(lo, hi),
    // The better people tend to be the ones who won't run illegal.
    integrity: Math.min(1, Math.max(0, 0.35 + 0.5 * skill + rng.range(-0.3, 0.3))),
    morale: w.cfg.labor.morale.start,
    status: "pool",
    companyId: 0,
    truckId: 0,
    pay: 0,
    hiredDay: 0,
    owner: false,
    releaseDay: null,
    unseatedWeeks: 0,
    offer: null,
    matchedPay: 0,
    matchedDay: -1,
    peakPay: 0,
    violations: 0,
    crashes: 0,
    awayDays: 0,
    restDays: 0,
    fatigue: 0,
    buffer: 0,
    longDays: 0,
    drivenMinToday: 0,
    homeUntilDay: null,
    wantsHome: false,
  };
  w.staff.push(person);
  return person;
}

function addOwner(w: World, c: Company, skill: number): Staff {
  const owner = newStaff(w, "driver", skill, w.cfg.labor.owner.potential);
  owner.name = "You (owner)";
  owner.owner = true;
  owner.integrity = 0;
  owner.status = "employed";
  owner.companyId = c.id;
  owner.pay = w.cfg.labor.owner.driverPayPerMile;
  owner.hiredDay = c.createdDay;
  w.staffByCompany.get(c.id)!.push(owner);
  return owner;
}

export const staffById = (w: World, id: number): Staff => w.staff[id - 1]!;

const finite = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

/** board.knownFieldsOnly: the kinds of rule a list holds at most one of, by the name the refusal gives them. */
const ONE_A_LIST: ReadonlyMap<string, string> = new Map([
  ["floor", "floor"],
  ["region", "home region"],
  ["homeTime", "home-time"],
  ["contracts", "contracts"],
]);

const ownKey = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/**
 * board.knownFieldsOnly: why a reposition rule's target can't be taken, or null. It is "nearestStarterHub", or a record
 * holding exactly one of openLoadsWithinMi (0 to 5,000) and hubId (a hub of `hubs`, when given).
 */
function badTarget(to: unknown, hubs: readonly { id: string }[] | undefined): string | null {
  if (to === "nearestStarterHub") return null;
  if (!to || typeof to !== "object" || Array.isArray(to)) return "bad destination";
  const within = ownKey(to, "openLoadsWithinMi");
  if (within === ownKey(to, "hubId")) return "bad destination";
  if (within) return finite((to as { openLoadsWithinMi: unknown }).openLoadsWithinMi, 0, 5_000) ? null : "bad destination";
  const id = (to as { hubId: unknown }).hubId;
  if (typeof id !== "string") return "bad destination";
  return hubs && !hubs.some((h) => h.id === id) ? "unknown destination hub" : null;
}

/**
 * Why a set of standing orders can't be taken, or null. Orders come from players'
 * browsers, so every field is checked: a bad number here would reach bid scores
 * and the ledger and stop the shared world for everyone.
 * `hubs`: the network's hubs, read with board.knownFieldsOnly on for a reposition rule's hub id (not read when left out).
 * With the switch on, a reposition target is taken in exactly one of its forms, and a list holds at most one floor,
 * home region, home-time and contracts rule. Off, as before.
 */
export function invalidOrders(cfg: EconomyConfig, orders: unknown, hubs?: readonly { id: string }[]): string | null {
  if (!Array.isArray(orders)) return "standing orders must be a list";
  if (orders.length > 20) return "too many standing orders";
  const known = cfg.board.knownFieldsOnly === true;
  const had = new Set<string>();
  // With the switch on, a second rule of a kind the list holds once is refused, naming the kind; off, never.
  const again = (kind: string): string | null => {
    if (!known) return null;
    const name = ONE_A_LIST.get(kind);
    if (name === undefined) return null;
    if (had.has(kind)) return `only one ${name} order is allowed`;
    had.add(kind);
    return null;
  };
  let counted = 0;
  for (const o of orders as StandingOrder[]) {
    if (!o || typeof o !== "object") return "bad standing order";
    switch (o.kind) {
      case "bid":
        if (!finite(o.maxDeadheadMi, 0, 2_000)) return "bad max empty miles";
        if (o.minCeilingPerMile !== undefined && !finite(o.minCeilingPerMile, 0, 100)) return "bad minimum ceiling";
        if (!o.price || (o.price.mode !== "ceilingPct" && o.price.mode !== "breakEvenPlus" && o.price.mode !== "clearsNear") || !finite(o.price.pct, o.price.mode === "clearsNear" ? -0.5 : 0, 5)) return "bad bid price";
        if (o.equipment !== undefined && (!Array.isArray(o.equipment) || !o.equipment.every((e) => e === "van" || e === "reefer" || e === "flatbed"))) return "bad equipment list";
        if (o.originHubs !== undefined && (!Array.isArray(o.originHubs) || !o.originHubs.every((h) => typeof h === "string"))) return "bad origin list";
        break;
      case "floor": {
        if (!finite(o.breakEvenPlusPct, 0, 5)) return "bad floor";
        // dispatcher.limits.enabled: the cheap way out's flag is checked; off, an extra field on the floor is ignored, as before
        // (and with board.knownFieldsOnly, not stored: knownOrder keeps it only as a boolean).
        if (cfg.dispatcher.limits.enabled && o.cheapOut !== undefined && typeof o.cheapOut !== "boolean") return "bad floor";
        const twice = again(o.kind);
        if (twice) return twice;
        continue;
      }
      case "region": {
        // dispatcher.limits.enabled: the home region, hub miles from the home hub or null for anywhere; off, unknown as before.
        if (!cfg.dispatcher.limits.enabled) return "unknown standing order";
        if (o.radiusMi !== null && !finite(o.radiusMi, 0, 5_000)) return "bad region";
        const twice = again(o.kind);
        if (twice) return twice;
        continue;
      }
      case "reposition":
        if (!finite(o.afterIdleRounds, 1, 1_000)) return "bad idle rounds";
        if (known) {
          const bad = badTarget(o.to, hubs);
          if (bad) return bad;
          break;
        }
        if (o.to !== "nearestStarterHub" && !(o.to && typeof o.to === "object" && (("openLoadsWithinMi" in o.to && finite(o.to.openLoadsWithinMi, 0, 5_000)) || ("hubId" in o.to && typeof o.to.hubId === "string")))) return "bad destination";
        break;
      case "broker":
        if (!finite(o.marginPct, 0, 0.9) || !finite(o.maxOpenLoads, 0, 10_000) || (o.ownFirst !== undefined && typeof o.ownFirst !== "boolean")) return "bad broker order";
        break;
      case "rebroker":
        if (!finite(o.share, 0, 1) || !finite(o.keepPct, 0, 0.9) || typeof o.pays !== "boolean") return "bad rebroker order";
        break;
      case "bookNow":
        if (!finite(o.breakEvenPlusPct, 0, 5) || !finite(o.maxDeadheadMi, 0, 2_000)) return "bad book-now order";
        break;
      case "homeTime": {
        if (!finite(o.afterDays, 1, 365) || !finite(o.restDays, 1, 60)) return "bad home-time order";
        const twice = again(o.kind);
        if (twice) return twice;
        continue;
      }
      case "contracts": {
        if (typeof o.acceptOffers !== "boolean" || (o.spotAbovePct !== null && !finite(o.spotAbovePct, 0, 5)) || !finite(o.maxDeadheadMi, 0, 2_000)) return "bad contracts order";
        const twice = again(o.kind);
        if (twice) return twice;
        continue;
      }
      default:
        return "unknown standing order";
    }
    counted++;
  }
  return counted > cfg.board.freeStandingOrders ? "too many standing orders" : null;
}

type Rule<K extends StandingOrder["kind"]> = Extract<StandingOrder, { kind: K }>;

/** One standing order built afresh from its known fields; an optional field is written only when it holds its type. */
function knownOrder(o: StandingOrder): StandingOrder {
  switch (o.kind) {
    case "bid": {
      const b: Rule<"bid"> = { kind: "bid", maxDeadheadMi: o.maxDeadheadMi, price: { mode: o.price.mode, pct: o.price.pct } };
      if (o.equipment !== undefined) b.equipment = Array.from(o.equipment, (e) => e);
      if (o.originHubs !== undefined) b.originHubs = Array.from(o.originHubs, (h) => h);
      if (o.minCeilingPerMile !== undefined) b.minCeilingPerMile = o.minCeilingPerMile;
      return b;
    }
    case "floor": {
      const f: Rule<"floor"> = { kind: "floor", breakEvenPlusPct: o.breakEvenPlusPct };
      if (typeof o.cheapOut === "boolean") f.cheapOut = o.cheapOut;
      return f;
    }
    case "region":
      return { kind: "region", radiusMi: o.radiusMi };
    case "reposition":
      return {
        kind: "reposition",
        afterIdleRounds: o.afterIdleRounds,
        to: typeof o.to === "string" ? o.to : ownKey(o.to, "hubId") ? { hubId: (o.to as { hubId: string }).hubId } : { openLoadsWithinMi: (o.to as { openLoadsWithinMi: number }).openLoadsWithinMi },
      };
    case "bookNow":
      return { kind: "bookNow", breakEvenPlusPct: o.breakEvenPlusPct, maxDeadheadMi: o.maxDeadheadMi };
    case "homeTime":
      return { kind: "homeTime", afterDays: o.afterDays, restDays: o.restDays };
    case "contracts":
      return { kind: "contracts", acceptOffers: o.acceptOffers, spotAbovePct: o.spotAbovePct, maxDeadheadMi: o.maxDeadheadMi };
    case "broker": {
      const k: Rule<"broker"> = { kind: "broker", marginPct: o.marginPct, maxOpenLoads: o.maxOpenLoads };
      if (typeof o.ownFirst === "boolean") k.ownFirst = o.ownFirst;
      return k;
    }
    case "rebroker":
      return { kind: "rebroker", share: o.share, keepPct: o.keepPct, pays: o.pays };
  }
}

/**
 * board.knownFieldsOnly: a list of standing orders that invalidOrders has taken, built afresh rule by rule from the known
 * fields of each kind, nested records and lists included. Nothing else from the list is kept, and the result shares no
 * object or array with it.
 */
export function knownOrders(orders: readonly StandingOrder[]): StandingOrder[] {
  return orders.map(knownOrder);
}

export function ownerOf(w: World, companyId: number): Staff | undefined {
  return w.staffByCompany.get(companyId)?.find((s) => s.owner);
}

/** Market pay for a skill level today: drivers FD/mi, dispatchers FD/week. */
/** The employed managers of a kind at a company. */
export const managersOf = (w: World, companyId: number, kind: ManagerKind): Staff[] => (w.staffByCompany.get(companyId) ?? []).filter((s) => s.kind === kind && s.status === "employed");

/** The best skill among a company's managers of a kind, 0 with none: the edge they give scales with it. */
export function managerSkill(w: World, companyId: number, kind: ManagerKind): number {
  let best = 0;
  for (const s of managersOf(w, companyId, kind)) best = Math.max(best, s.skill);
  return best;
}

export function marketPay(w: World, kind: Staff["kind"], skill: number): number {
  const m = w.cfg.labor.managers;
  const [lo, hi] =
    kind === "driver" ? w.cfg.labor.driver.payPerMile
    : kind === "dispatcher" ? w.cfg.labor.dispatcher.payPerWeek
    : kind === "opsManager" ? m.ops.payPerWeek
    : kind === "maintManager" ? m.maint.payPerWeek
    : kind === "ceo" ? m.ceo.payPerWeek
    : kind === "securityManager" ? m.security.payPerWeek
    : m.sales.payPerWeek;
  return (lo + (hi - lo) * skill) * w.labor.wageIndex;
}

/** What someone asks to take a job (or to move). */
export const askingPay = (w: World, s: Staff) => marketPay(w, s.kind, s.skill) * s.personal;


/** Recomputes a truck's cached crew and policy numbers. Call after any seat, pay, skill or policy change. */
export function syncTruck(w: World, truck: Truck): void {
  const { cfg } = w;
  const d = truck.driverId ? staffById(w, truck.driverId) : null;
  const co = truck.coDriverId ? staffById(w, truck.coDriverId) : null;
  // An operations manager (labor.ts) lifts every driver a little above their skill.
  const m = cfg.labor.managers;
  const bonus = m.enabled && truck.companyId ? m.ops.skillBonus * managerSkill(w, truck.companyId, "opsManager") : 0;
  if (d && co) {
    truck.wagePerMile = (d.pay + co.pay) * cfg.labor.driver.teamPayShare;
    truck.driverSkill = Math.min(1, (d.skill + co.skill) / 2 + bonus);
  } else if (d) {
    truck.wagePerMile = d.pay;
    truck.driverSkill = Math.min(1, d.skill + bonus);
  } else {
    truck.wagePerMile = cfg.costs.driverWagePerMile;
    truck.driverSkill = 0.5;
  }
  const c = truck.companyId ? companyById(w, truck.companyId) : null;
  truck.maintPolicyMult = c?.policy.maintenance === "deferred" ? cfg.safety.maintenance.deferredCostMult : 1;
  // Break-even spreads the policy's price over a typical truck's loaded miles; the NPC lessor carries its own trucks' policy.
  truck.insuranceMult = truck.lease === "npc" ? 0 : c && c.insurance.annualPerTruck > 0 ? c.insurance.annualPerTruck / cfg.insurance.baseAnnualPerTruck : 1;
}

export function syncFleet(w: World, companyId: number): void {
  for (const t of w.trucksByCompany.get(companyId) ?? []) syncTruck(w, t);
}

/** Puts a driver on a truck (as co-driver if `team`). The caller checks the rules. */
/** R12's keys on: the driver's clocks follow the driver, not the truck (red team pass 3). Off: they stay on the truck, as today. */
export const clocksFollowDriver = (w: World): boolean => w.cfg.hos.restHours > 0 || w.cfg.hos.cycleHours > 0;

function takeClock(truck: Truck): DriverClock {
  return { shiftStartT: truck.shiftStartT, shiftDrivenMin: truck.shiftDrivenMin, overMin: truck.overMin, offDutySinceT: truck.offDutySinceT, breakShiftT: truck.breakShiftT, cycleMin: truck.cycleMin, cycleLastT: truck.cycleLastT };
}

function giveClock(truck: Truck, k: DriverClock): void {
  truck.shiftStartT = k.shiftStartT;
  truck.shiftDrivenMin = k.shiftDrivenMin;
  truck.overMin = k.overMin;
  truck.offDutySinceT = k.offDutySinceT;
  truck.breakShiftT = k.breakShiftT;
  truck.cycleMin = k.cycleMin;
  truck.cycleLastT = k.cycleLastT;
}

export function seatDriver(w: World, s: Staff, truck: Truck, team = false): void {
  // Already in that seat: nothing to do (re-seating would knock the other driver out).
  if ((team && truck.coDriverId === s.id) || (!team && truck.driverId === s.id)) return;
  if (team && truck.driverId === s.id) return;
  if (s.truckId) unseatDriver(w, s);
  if (team) truck.coDriverId = s.id;
  else {
    if (truck.driverId) unseatDriver(w, staffById(w, truck.driverId));
    truck.driverId = s.id;
    if (clocksFollowDriver(w) && s.clock) giveClock(truck, s.clock);
  }
  s.truckId = truck.id;
  s.unseatedWeeks = 0;
  syncTruck(w, truck);
}

export function unseatDriver(w: World, s: Staff): void {
  if (!s.truckId) return;
  const truck = truckById(w, s.truckId);
  if (truck.driverId === s.id) {
    if (clocksFollowDriver(w)) s.clock = takeClock(truck);
    truck.driverId = truck.coDriverId;
    truck.coDriverId = 0;
  } else if (truck.coDriverId === s.id) truck.coDriverId = 0;
  if (clocksFollowDriver(w)) {
    s.lastHub = truck.hub;
    s.lastPlace = truck.place;
  }
  s.truckId = 0;
  syncTruck(w, truck);
}

/** The previous owner's logs, hours, unsettled miles and leg don't follow a truck to its next owner (or its next authority). */
export function freshPaperwork(truck: Truck): void {
  truck.logDays = [];
  truck.overMin = 0;
  truck.shiftStartT = null;
  truck.shiftDrivenMin = 0;
  delete truck.turnedToday;
  truck.emptyMi = 0;
  truck.loadedMi = 0;
  truck.breakdownMin = 0;
  if (truck.stop !== undefined) delete truck.stop; // dispatcher.limits.record: the stop goes with the minutes
  truck.legKey = -1;
  truck.legTollFd = 0;
}

/** A truck with a driver can run; one without sits until someone is hired. */
export const crewed = (t: Truck) => t.driverId !== 0;

/** The drivers the home rules read (labor.coDriversCount, the red team's L5): every seated driver; off, the lead alone. */
export const crewOf = (w: World, t: Truck): Staff[] => (w.cfg.labor.coDriversCount === true ? [t.driverId, t.coDriverId] : [t.driverId]).filter((id) => id > 0).map((id) => w.staff[id - 1]!);

/** The owner takes the wheel of a new truck if they aren't driving one. */
function seatOwnerIfFree(w: World, truck: Truck): void {
  const owner = ownerOf(w, truck.companyId);
  if (owner && owner.truckId === 0 && owner.status === "employed") seatDriver(w, owner, truck);
}

/**
 * Company formation (§Roles — company formation). Pays the one-time starting
 * grant, then the carrier authority filing or broker license fee.
 */
export function formCompany(w: World, c: NewCompany): Company {
  const homeHub = w.net.hubs.findIndex((h) => h.id === c.homeHubId);
  if (homeHub < 0) throw new Error(`Unknown hub ${c.homeHubId}`);
  const bad = invalidOrders(w.cfg, c.orders, w.net.hubs);
  if (bad) throw new Error(bad);
  const taken = accountBlock(w, c); // company.engineLimits: one carrier for an account (off: none)
  if (taken) throw new Error(taken);
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const company: Company = {
    id: w.companies.length + 1,
    name: c.name,
    role: c.role,
    homeHub,
    strategy: c.strategy,
    human: c.human ?? false,
    freePath: c.freePath,
    orders: c.orders,
    // reputation.threeParts: a new company starts with no experience (1 − the experience part's weight), else at `start`.
    reputation: w.cfg.reputation.threeParts?.enabled === true ? 1 - w.cfg.reputation.threeParts.experience : w.cfg.reputation.start,
    delivered: 0,
    onTime: 0,
    late: 0,
    milesTotal: 0,
    milesHistory: [],
    milesByDay: { day, amount: 0 },
    lanePairToday: new Map(),
    firstOwnedTruckDay: null,
    firstAffordDay: null,
    firstHandBidDay: null,
    ownerDrawFd: 0,
    createdDay: day,
    openBrokerLoads: 0,
    bidStats: { truckRounds: 0, wins: 0 },
    operating: { revenueFd: 0, costFd: 0 },
    overheadPaidFd: 0,
    truckWeeks: 0,
    weeklySpend: [],
    lastOutflowCents: 0,
    repossessions: 0,
    usedBought: 0,
    usedSold: 0,
    weeksInDebt: 0,
    liquidatingSince: null,
    suspendedOrders: [],
    bankruptcies: 0,
    usd: { wallet: 0, in: 0, out: 0 },
    freePathLockedFd: 0,
    stakedFd: 0,
    unstaking: [],
    tierGraceDay: null,
    soldFd: { day: -1, fd: 0 },
    withdrawals: [],
    sellDays: [],
    payTerms: "net",
    factoring: null,
    insuranceStakeFd: 0,
    credit: { onTimeFd: 0, lateFd: 0 },
    minBrokerCredit: w.cfg.token.credit.minForCarriers,
    yard: "none",
    yardBondFd: 0,
    trailerSpaces: 0,
    usdSpentBeta: 0,
    usdSpentBetaAssets: 0,
    fuelGalMonth: 0,
    nightRisk: 1,
    suretyWriter: "npc",
    suretyClaimedFd: 0,
    seasonBase: { miles: 0, profit: 0 },
    airdrop: null,
    loadsThisWeek: 0,
    taxBaseFd: 0,
    ownerDispatch: { skill: c.ownerSkill ?? w.cfg.labor.owner.humanSkill, potential: w.cfg.labor.owner.potential, experience: 0, learned: 0 },
    policy: { hos: "legal", speed: "legal", maintenance: "full" },
    safety: newSafetyRecord(),
    authority: {
      since: day - (c.authorityAgeDays ?? 0),
      status: "active",
      suspendedUntil: null,
      barredUntil: null,
      revocations: 0,
      crimes: 0,
      frauds: 0,
      lastRevokedDay: null,
      record: [],
    },
    vetting: 0,
    autoStaff: c.human ? w.cfg.guard.autoStaffDefault : true, // R8: a player's starts off when guard.autoStaffDefault is false; bots always auto-staff
    claims: [],
    localBanUntilDay: 0,
    tenderAcceptance: 1,
    judgmentFd: 0,
    insurance: { annualPerTruck: 0, signedDay: day, renewDay: day, risk: 1, garaging: 1, market: 1, writer: "npc" },
  };
  // An established company has passed its new-entrant audit long ago.
  if ((c.authorityAgeDays ?? 0) >= w.cfg.safety.review.newEntrantDay) {
    company.safety.rating = "satisfactory";
    company.safety.ratingDay = company.authority.since;
  }
  // businesses.parking.townByDefault (the director's ruling 2 of 2026-12-11, rule 1): a company a person founds, the
  // limits binding it (limitsOn), starts with "Stop in a town at night" chosen where the choice is offered (stopInTown),
  // the state set_night_stop "town" leaves; the owner may change it as before. A bot's company is untouched.
  if (w.cfg.businesses.parking.townByDefault === true && w.cfg.businesses.parking.stopInTown && limitsOn(w, company)) company.nightStop = "town";
  w.companies.push(company);
  w.trucksByCompany.set(company.id, []);
  w.trailersByCompany.set(company.id, []);
  w.staffByCompany.set(company.id, []);
  signPolicy(w, company);
  // A carrier's owner drives and dispatches for it (labor.ts).
  if (c.role === "carrier") addOwner(w, company, c.ownerSkill ?? w.cfg.labor.owner.humanSkill);
  // A holder is a wallet, not a company: no grant, no permits.
  if (c.role !== "holder") {
    if (c.grant !== false) {
      w.ledger.post(w.t, c.grantFrom ?? "faucet:starting_grant", companyAccount(company.id), w.cfg.company.startingGrantFd, `grant:${company.id}`);
      // After launch a new company's grant is spend-only, so a fresh account can't be cashed out.
      if (w.token.launchDay !== null && w.cfg.token.lockGrants) w.ledger.lock(companyAccount(company.id), w.cfg.company.startingGrantFd);
    }
    payPermits(w, company);
  }
  if (c.role === "carrier" && c.freePath) {
    // A stand-in on standInTrailers "mix" leases the lessor's trailer of its kind (addTruck holds every other NPC lease to a dry van).
    const starter = c.trailer !== undefined && c.trailer !== "van" ? createTruck(w, company, "npc", "workhorse", c.trailer) : addTruck(w, company, "npc", "workhorse", "van");
    if (c.trailer !== undefined && c.trailer !== "van") company.leaseTrailer = c.trailer; // the lease a restart goes back to (solvency.ts restart)
    // A lease priced by value: the deposit is held back from the first settlements (trips.ts).
    if (w.cfg.freeEntry.leases.byValue.enabled) starter.depositDueFd = w.cfg.freeEntry.leases.byValue.depositShare * leaseValueFd(w.cfg, starter);
  }
  openFeeAccount(w, company); // token.fees: its first bill's day fixed from its first day (off: nothing)
  startProTrial(w, company);
  return company;
}

/** Hands back an NPC lease's deposit when the truck goes back to the lessor or is replaced. */
export function refundLeaseDeposit(w: World, truck: Truck): void {
  if (truck.depositFd > 0.005 && truck.companyId) {
    w.ledger.post(w.t, "faucet:lease_deposit", companyAccount(truck.companyId), truck.depositFd, `deposit:${truck.id}`);
    // What was paid in with spend-only FD comes back as such (ledger.ts).
    w.ledger.lock(companyAccount(truck.companyId), Math.min(truck.depositFd, truck.depositLockedFd ?? 0));
  }
  truck.depositFd = 0;
  truck.depositDueFd = 0;
  truck.depositLockedFd = 0;
}

/**
 * The deposit a company's NPC lease holds, when it counts toward the truck that replaces it
 * (freeEntry.leases.byValue.depositToPurchase): to the cent, as the ledger posts it when it comes back.
 */
export function depositCredit(w: World, c: Company): number {
  const k = w.cfg.freeEntry.leases.byValue;
  if (!k.enabled || !k.depositToPurchase) return 0;
  const heldFd = (w.trucksByCompany.get(c.id) ?? []).find((t) => t.lease === "npc")?.depositFd ?? 0;
  return heldFd > 0.005 ? Math.round(heldFd * 100) / 100 : 0;
}

/** What a company's cash would be with `extraFd` more in it, to the cent, as the ledger holds it. */
export const cashWith = (w: World, companyId: number, extraFd: number): number => Math.round((w.ledger.balance(companyAccount(companyId)) + extraFd) * 100) / 100;

/** A purchase that replaces the NPC lease: the lease's deposit, counted in the cash its checks read (depositCredit), is released ahead of the payments. */
export function releaseDepositFor(w: World, c: Company): void {
  if (depositCredit(w, c) === 0) return;
  refundLeaseDeposit(w, w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!);
}

/** freeEntry.freePath "spendOnly": the first owned truck makes what the free path earned sellable. */
export function unlockFreePathEarnings(w: World, c: Company): void {
  w.ledger.unlock(companyAccount(c.id), c.freePathLockedFd);
  c.freePathLockedFd = 0;
}

/** The FD a borrower has locked against one purchase loan (purchaseLoans.ts). */
export const loanStakeAccount = (loanId: number): string => `co:loanstake:${loanId}`;

/**
 * equipmentFinance.lenderHoldsTruck binds the company: the switch on and the company a person's. A truck with a loan on it
 * is the lender's security until the loan is paid off (finance.ts loanHoldBlock).
 */
export const lenderHoldsOn = (w: World, companyId: number): boolean => w.cfg.equipmentFinance.lenderHoldsTruck === true && companyId > 0 && w.companies[companyId - 1]?.human === true;

/** equipmentFinance.purchase.loanKeepsLock: a purchase loan leaves its borrower's free FD where it was (purchaseLoans.ts keepLoanLocked, countPrincipal; closePurchaseLoan). */
export const loanKeepsLock = (w: World): boolean => w.cfg.equipmentFinance.purchase.loanKeepsLock === true;

/** The purchase loan open on a truck, if any. */
export function purchaseLoanOn(w: World, truckId: number): PurchaseLoan | undefined {
  return w.purchaseLoans.find((l) => l.truckId === truckId && (l.status === "active" || l.status === "defaulted"));
}

/**
 * Closes a purchase loan from what the borrower has: its cash first (a sale's proceeds land there before
 * the truck leaves), then the stake; the lender writes off any rest, and what's left of the stake goes
 * back. `stakeFirst` for a default, where the stake is the lender's first recourse. `proceedsFd`
 * (equipmentFinance.lenderHoldsTruck): what the truck itself brought, already in the borrower's account (its sale, its
 * trade-in, its scrap, the insurer's payout): a person's company pays the loan that much before anything else it owes, its
 * cash under zero or not. `freeBeforeFd`: the free FD the borrower held before the truck brought it anything. With
 * equipmentFinance.purchase.loanKeepsLock on, the free FD that has landed since pays the loan before its spend-only FD does.
 * Returns the spend-only FD the borrower's cash paid.
 */
export function closePurchaseLoan(w: World, loan: PurchaseLoan, stakeFirst = false, proceedsFd = 0, freeBeforeFd?: number): number {
  const acct = companyAccount(loan.borrowerId);
  const stakeAcct = loanStakeAccount(loan.id);
  let owed = loan.principalFd;
  const fromStake = (cap: number) => {
    const fd = Math.min(cap, w.ledger.balance(stakeAcct));
    if (fd > 0.005) w.ledger.post(w.t, stakeAcct, "sink:loan_principal", fd, `loan:${loan.id}`);
    w.purchaseLending.stakeSlashedFd += stakeFirst ? Math.max(0, fd) : 0;
    return Math.max(0, fd);
  };
  if (stakeFirst) owed -= fromStake(owed);
  const cash = Math.min(owed, Math.max(0, w.ledger.balance(acct), lenderHoldsOn(w, loan.borrowerId) ? proceedsFd : 0));
  const fromFree = freeBeforeFd !== undefined && loanKeepsLock(w) ? Math.min(cash, Math.max(0, w.ledger.free(acct) - freeBeforeFd)) : 0;
  if (fromFree > 0.005) w.ledger.post(w.t, acct, "sink:loan_principal", fromFree, `loan:${loan.id}`, "freeFirst");
  const carried = cash - fromFree > 0.005 ? w.ledger.post(w.t, acct, "sink:loan_principal", cash - fromFree, `loan:${loan.id}`) : 0;
  owed -= Math.max(0, cash);
  if (!stakeFirst) owed -= fromStake(owed);
  if (owed > 0.005) w.purchaseLending.writtenOffFd += owed;
  const back = w.ledger.balance(stakeAcct);
  if (back > 0.005) w.ledger.post(w.t, stakeAcct, acct, back, `loan:${loan.id}`);
  loan.principalFd = 0;
  loan.status = owed > 0.005 ? "closed" : "repaid";
  return carried;
}

/** Carrier authority or broker license; paid at formation and renewed each season. */
export function payPermits(w: World, company: Company): void {
  if (company.role === "holder") return;
  // A player's brokerage wound down (brokerage.ts): its licence lapsed with its stake, and isn't renewed.
  if (company.role === "broker" && w.cfg.brokerage.enabled && company.partnerId !== undefined && company.stakedFd < 0.01) return;
  if (feeShut(w, company)) return; // token.fees: a company shut for unpaid fees renews nothing until it comes back
  const { permits } = w.cfg;
  const fee = company.role === "carrier" ? permits.carrierAuthorityFd : permits.brokerLicenseRenewalFd;
  w.ledger.post(w.t, companyAccount(company.id), "sink:permits", fee, `permit:${company.id}`);
}

/** Wear and age for equipment that isn't new: the initial PoC allocation. */
export interface UsedEquipment {
  odometer: number;
  milesSinceRebuild: number;
  builtDay: number;
  /** Assets: rebuilds already done (estimated from the miles when left out), and the trailer's own miles since its refurbishment. */
  rebuilds?: number;
  trailerMilesSinceRefurb?: number;
}

export function addTruck(
  w: World,
  company: Company,
  lease: "npc" | "owned",
  tier: TractorTier,
  trailer: Equipment,
  firstTruck = false,
  used?: UsedEquipment,
): Truck {
  const fleet = w.trucksByCompany.get(company.id)!;
  if (fleet.length >= truckCap(w, company)) throw new Error(`Company ${company.id} at truck cap`);
  if (lease === "npc" && (tier !== "workhorse" || trailer !== "van" || fleet.some((t) => t.lease === "npc"))) {
    throw new Error("NPC lease is one Workhorse + dry van only");
  }
  if (lease === "owned" && !takeSupply(w, tier, trailer, firstTruck)) throw new Error("PoC supply exhausted");
  return createTruck(w, company, lease, tier, trailer, used);
}

/**
 * Puts a truck into a company's fleet. Supply must already be accounted for. Assets on, it comes with a
 * trailer: a new one of its own ("new"), the lessor's for an NPC lease, or for a tractor bought alone
 * ("fit") a spare from the yard or a rental.
 */
export function createTruck(
  w: World,
  company: Company,
  lease: LeaseKind,
  tier: TractorTier,
  trailer: Equipment,
  used?: UsedEquipment,
  hub = company.homeHub,
  fit: "new" | "fit" = "new",
): Truck {
  const fleet = w.trucksByCompany.get(company.id)!;
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const truck: Truck = {
    id: w.trucks.length + 1,
    companyId: company.id,
    lease,
    tier,
    trailer,
    status: "idle",
    hub,
    targetHub: hub,
    place: PLACE_OF_HUB[hub]!,
    targetPlace: PLACE_OF_HUB[hub]!,
    remainingMi: 0,
    loadId: null,
    shiftStartT: null,
    shiftDrivenMin: 0,
    dwellMin: 0,
    breakdownMin: 0,
    repairUntilT: null,
    odometer: used?.odometer ?? 0,
    milesSinceRebuild: used?.milesSinceRebuild ?? 0,
    rebuilds: used ? (used.rebuilds ?? Math.min(w.cfg.assets.tractor.maxRebuilds, Math.floor(Math.max(0, used.odometer - used.milesSinceRebuild) / (w.cfg.wear.lifeMiles * 0.75)))) : 0,
    trailerId: 0,
    trailerWear: 0,
    lessorId: 0,
    leaseWeekFd: 0,
    leaseMinUntilDay: 0,
    builtDay: used?.builtDay ?? day,
    idleRounds: 0,
    idleSinceDay: day,
    idleSinceT: w.t,
    pricedOutRound: -1,
    emptyMi: 0,
    loadedMi: 0,
    leasedDay: lease === "lessor" ? day : null,
    leaseShareWeekFd: 0,
    depositFd: 0,
    depositDueFd: 0,
    driverId: 0,
    coDriverId: 0,
    wagePerMile: w.cfg.costs.driverWagePerMile,
    driverSkill: 0.5,
    maintPolicyMult: 1,
    mods: { apu: false, aero: false, tires: false, sleeper: false },
    insuranceMult: 1,
    defects: 0,
    overMin: 0,
    logDays: [],
    legKey: -1,
    legMiles: 0,
    nextStation: 0,
    legTollFd: 0,
    restShiftT: null,
    restSite: 0,
    legHighwayShare: 0,
    legClimbM: 0,
    legMountainMi: 0,
    legPassMi: 0,
  };
  w.trucks.push(truck);
  fleet.push(truck);
  if (lease === "owned") noteHeldFrom(w, truck); // costs.newEquipmentTax.scrapCredit
  if (w.cfg.assets.enabled) {
    if (lease !== "owned") hook(w, truck, newTrailer(w, company, trailer, "npc"));
    else if (fit === "fit") fitTrailer(w, truck, trailer);
    else {
      const life = w.cfg.assets.trailer.wearMi[trailer];
      const usedTrailer = used ? { odometer: used.odometer, milesSinceRefurb: used.trailerMilesSinceRefurb ?? Math.min(used.odometer, used.milesSinceRebuild * (life / w.cfg.wear.lifeMiles)), builtDay: used.builtDay } : undefined;
      hook(w, truck, newTrailer(w, company, trailer, "owned", usedTrailer));
    }
  }
  seatOwnerIfFree(w, truck);
  syncTruck(w, truck);
  return truck;
}

/** Units a buyer can take: first-truck buyers may draw on the starter reserve. */
export function availableSupply(w: World, tier: TractorTier, trailer: Equipment, firstTruck: boolean): number {
  const tractors = w.supply.tractor[tier] - (!firstTruck && tier === "workhorse" ? w.starterReserve.workhorse : 0);
  const trailers = w.supply.trailer[trailer] - (!firstTruck && trailer === "van" ? w.starterReserve.van : 0);
  return Math.max(0, Math.min(tractors, trailers));
}

export function takeSupply(w: World, tier: TractorTier, trailer: Equipment, firstTruck: boolean): boolean {
  if (availableSupply(w, tier, trailer, firstTruck) <= 0) return false;
  w.supply.tractor[tier]--;
  w.supply.trailer[trailer]--;
  if (firstTruck && tier === "workhorse" && w.starterReserve.workhorse > 0) w.starterReserve.workhorse--;
  if (firstTruck && trailer === "van" && w.starterReserve.van > 0) w.starterReserve.van--;
  return true;
}

/** Assets: units a buyer can take of a rig, a tractor alone, or a trailer alone. */
export function availableSupplyFor(w: World, kind: TruckOrder["kind"], tier: TractorTier, trailer: Equipment, firstTruck: boolean): number {
  if (kind === "rig") return availableSupply(w, tier, trailer, firstTruck);
  if (kind === "tractor") return Math.max(0, w.supply.tractor[tier] - (!firstTruck && tier === "workhorse" ? w.starterReserve.workhorse : 0));
  return Math.max(0, w.supply.trailer[trailer] - (!firstTruck && trailer === "van" ? w.starterReserve.van : 0));
}

export function takeSupplyFor(w: World, kind: TruckOrder["kind"], tier: TractorTier, trailer: Equipment, firstTruck: boolean): boolean {
  if (kind === "rig") return takeSupply(w, tier, trailer, firstTruck);
  if (availableSupplyFor(w, kind, tier, trailer, firstTruck) <= 0) return false;
  if (kind === "tractor") {
    w.supply.tractor[tier]--;
    if (firstTruck && tier === "workhorse" && w.starterReserve.workhorse > 0) w.starterReserve.workhorse--;
  } else {
    w.supply.trailer[trailer]--;
    if (firstTruck && trailer === "van" && w.starterReserve.van > 0) w.starterReserve.van--;
  }
  return true;
}

/**
 * Takes a truck out of its company's fleet (sale, repossession, retirement). `proceedsFd` and `freeBeforeFd` as in
 * closePurchaseLoan. Returns the spend-only FD its owner's cash paid its purchase loan off with.
 */
export function detachTruck(w: World, truck: Truck, proceedsFd = 0, freeBeforeFd?: number): number {
  refundLeaseDeposit(w, truck);
  // A truck bought on a purchase loan that leaves its owner (sold, traded in, written off, scrapped, stolen)
  // settles the loan at once.
  // equipmentFinance.lenderHoldsTruck: a person's tractor leased out to another carrier settles its owner's loan too, and
  // `proceedsFd`, what the truck brought, pays a person's loan first.
  const loan = purchaseLoanOn(w, truck.id);
  const closes = loan && (loan.borrowerId === truck.companyId || (leasedOutBy(truck, loan.borrowerId) && lenderHoldsOn(w, loan.borrowerId)));
  const carried = closes ? closePurchaseLoan(w, loan, false, proceedsFd, freeBeforeFd) : 0;
  // The crew stays with the company, without a truck.
  if (truck.coDriverId) unseatDriver(w, staffById(w, truck.coDriverId));
  if (truck.driverId) unseatDriver(w, staffById(w, truck.driverId));
  const fleet = w.trucksByCompany.get(truck.companyId);
  if (fleet) {
    const i = fleet.indexOf(truck);
    if (i >= 0) fleet.splice(i, 1);
  }
  // Assets: an owned trailer goes with the rig (off the company's books until the next owner has it);
  // a rental or an NPC lease's trailer goes back to the lessor.
  const tr = w.cfg.assets.enabled ? hookedTrailer(w, truck) : null;
  if (tr && tr.lease === "owned") {
    const list = w.trailersByCompany.get(tr.companyId);
    if (list) {
      const i = list.indexOf(tr);
      if (i >= 0) list.splice(i, 1);
    }
    tr.companyId = 0;
  } else if (tr) handBack(w, tr);
  if (truck.moveNotice !== undefined) delete truck.moveNotice; // a posted move is its company's: it goes with the truck
  truck.companyId = 0;
  truck.lessorId = 0; // sold, repossessed or retired: any player lease on it ends with it
  return carried;
}

/** The tractor `ownerId` owns runs in another carrier's fleet on a player lease (playerLeases.ts leasedOut). */
const leasedOutBy = (truck: Truck, ownerId: number): boolean => truck.lessorId === ownerId && truck.companyId !== ownerId;

/** Hands a truck to a new owner, idle where it stands. */
export function attachTruck(w: World, truck: Truck, companyId: number): void {
  truck.companyId = companyId;
  truck.status = "idle";
  truck.idleRounds = 0;
  truck.idleSinceDay = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  truck.idleSinceT = w.t;
  if (truck.sitSinceT !== undefined) delete truck.sitSinceT; // the idle clock starts on its first day in the fleet
  if (truck.moveNotice !== undefined) delete truck.moveNotice; // a posted move is its old company's
  if (truck.backhaulRun !== undefined && w.cfg.dispatcher.backhaulRunEndsOnFleetChange === true) delete truck.backhaulRun; // the run was its old company's
  truck.targetHub = truck.hub;
  truck.place = PLACE_OF_HUB[truck.hub]!;
  truck.targetPlace = truck.place;
  freshPaperwork(truck);
  w.trucksByCompany.get(companyId)!.push(truck);
  noteHeldFrom(w, truck); // costs.newEquipmentTax.scrapCredit: a new owner's holding starts today
  if (w.cfg.assets.enabled) {
    const tr = hookedTrailer(w, truck);
    if (tr) {
      tr.companyId = companyId;
      w.trailersByCompany.get(companyId)!.push(tr);
      if (tr.lease === "owned") noteHeldFrom(w, tr);
    } else fitTrailer(w, truck, truck.trailer);
  }
  seatOwnerIfFree(w, truck);
  syncTruck(w, truck);
}

/** Trucks registered to operate (§Owned vs. leased: unregistered assets can't run). */
export function operatingTrucks(w: World, companyId: number): number {
  let n = 0;
  for (const t of w.trucksByCompany.get(companyId)!) if (t.status !== "parked" && t.status !== "listed") n++;
  return n;
}

export function hubMiles(w: World, a: number, b: number): number {
  return w.net.miles[a * w.net.hubs.length + b]!;
}

/** The road route from hub a to hub b (null between a hub and itself). */
export function hubRoute(w: World, a: number, b: number): Route | null {
  return w.net.routes[a * w.net.hubs.length + b] ?? null;
}

/** Tolls a truck pays from hub a to hub b. */
export function hubToll(w: World, a: number, b: number): number {
  return hubRoute(w, a, b)?.tollFd ?? 0;
}

/** Driving hours from hub a to hub b at each road's speed. */
export function hubHours(w: World, a: number, b: number): number {
  const r = hubRoute(w, a, b);
  return r ? r.hours : hubMiles(w, a, b) / w.cfg.hos.avgMph;
}

/** A hub's own place. */
export const placeOfHub = (hub: number): number => PLACE_OF_HUB[hub]!;

/** The road route between two places (null between a place and itself). */
export function placeRoute(w: World, a: number, b: number): Route | null {
  return netPlaceRoute(w.net, a, b);
}

/** A quick estimate of the miles between two places, for scanning boards (great circle × circuity). */
export function placeMiles(w: World, a: number, b: number): number {
  return netPlaceMilesFast(w.net, a, b);
}

/** Road miles between two places, for a leg a truck is about to drive. */
export function placeLegMiles(w: World, a: number, b: number): number {
  return netPlaceMiles(w.net, a, b);
}

/** board.roadMilesHuman: the switch on and a human company, whose empty miles to a pickup are the road's (emptyMiles). */
export function roadMilesOn(w: World, company: Company | null | undefined): boolean {
  return w.cfg.board.roadMilesHuman === true && company?.human === true;
}

/**
 * A truck's empty miles from a place to a pickup, as its company prices, refuses and shows them: the road's miles
 * (placeLegMiles, what the truck drives and pays for) for a human company with board.roadMilesHuman on, else the quick
 * estimate (placeMiles). The dispatcher's scan bound and the clearing's deadhead score read placeMiles for every company.
 */
export function emptyMiles(w: World, company: Company | null | undefined, fromPlace: number, toPlace: number): number {
  return roadMilesOn(w, company) ? placeLegMiles(w, fromPlace, toPlace) : placeMiles(w, fromPlace, toPlace);
}

/** Tolls between two places. */
export function placeToll(w: World, a: number, b: number): number {
  return placeRoute(w, a, b)?.tollFd ?? 0;
}

/** Driving hours between two places at each road's speed. */
export function placeHours(w: World, a: number, b: number): number {
  const r = placeRoute(w, a, b);
  return r ? r.hours : placeMiles(w, a, b) / w.cfg.hos.avgMph;
}

export function companyById(w: World, id: number): Company {
  return w.companies[id - 1]!;
}

export function truckById(w: World, id: number): Truck {
  return w.trucks[id - 1]!;
}

/** The staff name pools, for companyNames.ts: the world's company owners come from the same towns as its drivers. */
export { FIRST as STAFF_FIRST_NAMES, LAST as STAFF_LAST_NAMES };

/** A test world's stand-ins (population.humansOnly): how many have arrived after the opening, and on which game days. */
export interface StandInsState {
  arrived: number;
  days: number[];
}
