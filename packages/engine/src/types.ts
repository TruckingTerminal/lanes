import type { Equipment, FacilityType, TractorTier } from "@lanes/config";

/** "holder": a wallet outside the game that only holds and trades FD (the sim's speculators; no trucks, no permits, no costs). */
export type Role = "carrier" | "broker" | "holder";

/**
 * Standing orders: the small rule language shared by humans and bots
 * (§Load board — standing orders). Bots never bid any other way.
 */
/**
 * token.pro (pro.ts): a company's Pro. `paidThrough`: the game minute it runs to (it lapses then); `kind`: how it came, a
 * trial, paid, or switched on by hand in a test world; `asleep`: Pro-only orders put to sleep at a lapse (none exist yet).
 */
export interface ProEntitlement {
  paidThrough: number;
  kind: "trial" | "paid" | "test";
  asleep: StandingOrder[];
}

export type StandingOrder =
  | {
      kind: "bid";
      equipment?: Equipment[];
      originHubs?: string[];
      /** Only consider loads whose ceiling pays at least this per mile. */
      minCeilingPerMile?: number;
      maxDeadheadMi: number;
      // "clearsNear" (R1's bid anchor): bid at what the load usually clears near (freight.ts clearsNear: the lane's trailing clears) plus pct,
      // with break-even as the floor.
      price: { mode: "ceilingPct"; pct: number } | { mode: "breakEvenPlus"; pct: number } | { mode: "clearsNear"; pct: number };
    }
  | {
      /** Never bid below lane break-even × (1 + pct). */
      kind: "floor";
      breakEvenPlusPct: number;
      /**
       * The dispatcher's limits (dispatcher.limits.enabled, a human company): a desperate truck may go under the card's
       * break-even, by at most dispatcher.limits.cheapOutShare, only with this set. Read by nothing with the switch off.
       */
      cheapOut?: boolean;
    }
  | {
      /**
       * The dispatcher's limits (dispatcher.limits.enabled, a human company): the home region, hub miles from the home hub
       * (null: anywhere). The dispatcher books, bids and repositions only to end inside it, or nearer home. Refused as an
       * unknown order with the switch off.
       */
      kind: "region";
      radiusMi: number | null;
    }
  | {
      kind: "reposition";
      afterIdleRounds: number;
      /** openLoadsWithinMi: the hub in range with the most freight still uncovered after clearing. */
      to: "nearestStarterHub" | { openLoadsWithinMi: number } | { hubId: string };
    }
  | {
      /** Book loads at their book-now price between rounds when it clears break-even × (1 + pct); desperation lowers the pct. */
      kind: "bookNow";
      breakEvenPlusPct: number;
      maxDeadheadMi: number;
    }
  | {
      /** Bring drivers home after this many days out, for this many days off. */
      kind: "homeTime";
      afterDays: number;
      restDays: number;
    }
  | {
      /**
       * Contracts: take the offers local shippers make, and take their tenders onto an idle truck
       * within reach — unless spot is more than spotAbovePct above the contract rate (null: always honor).
       */
      kind: "contracts";
      acceptOffers: boolean;
      spotAbovePct: number | null;
      maxDeadheadMi: number;
    }
  | {
      /** Broker: accept tendered NPC freight and repost it at this margin. */
      kind: "broker";
      marginPct: number;
      maxOpenLoads: number;
      /** A player's brokerage (brokerage.ts): at a held tender's end, tender it to the own carrier first, inside the band. */
      ownFirst?: boolean;
    }
  | {
      /**
       * Double brokering on autopilot (fraud.ts): re-post this share of loads the
       * dispatcher wins (before pickup), keeping `keepPct` of the rate, and pay the
       * hauler or not.
       */
      kind: "rebroker";
      share: number;
      keepPct: number;
      pays: boolean;
    };

/** How legal a company runs (safety.ts). "hot": only on hot loads that need it. */
export type RuleScope = "legal" | "hot" | "always";
export interface CompliancePolicy {
  /** Falsified logs: 15 driving hours a day instead of 11. */
  hos: RuleScope;
  /** 56 mph instead of 50. */
  speed: RuleScope;
  /** Deferred: preventive maintenance skipped, so defects build up. */
  maintenance: "full" | "deferred";
}

/** What a poster requires of carriers: 0 open, 1 standard, 2 strict (tracking required). */
export type VettingTier = 0 | 1 | 2;

export type SafetyRating = "none" | "satisfactory" | "conditional" | "unsatisfactory";
export type Basic = "hos" | "unsafe" | "maintenance" | "crash";

/** A violation on the company's record (an inspection, a stop, a crash, an audit). */
export interface Violation {
  day: number;
  basic: Basic;
  points: number;
  what: string;
}

/** Something illegal nobody has found yet: a falsified log day, a week on deferred maintenance. */
export interface HiddenViolation {
  day: number;
  kind: "falseLog" | "maintenance";
  truckId: number;
  /** R18 (safety.enforcement.fineEarnedMult), set only while it's on: what the breach earned, which its fine is a multiple of. */
  earnedFd?: number;
}

export interface SafetyRecord {
  rating: SafetyRating;
  ratingDay: number | null;
  /** Next scheduled review (new-entrant audit, or a follow-up), or null. */
  reviewDay: number | null;
  /** Unsatisfactory: authority is revoked on this day unless a follow-up review clears it. */
  revokeDay: number | null;
  /** A crash or a run of alerts asked for a review now. */
  reviewWanted: boolean;
  /**
   * R18's probation (safety.review.probationDays): after an Unsatisfactory or a Conditional rating, until this day. Any
   * new alert brings an audit within auditDays. After an Unsatisfactory (`probationRevokes`), another revokes at once.
   */
  probationUntil?: number | null;
  probationRevokes?: boolean;
  violations: Violation[];
  inspections: number[];
  hidden: HiddenViolation[];
  crashes: { day: number; severity: CrashSeverity; atFault: boolean }[];
  /** BASIC measures and which are over threshold, recomputed weekly. */
  measures: Record<Basic, number>;
  alerts: Basic[];
  /** Insurance premium multiplier added by at-fault crashes; decays monthly. */
  insuranceSurcharge: number;
  finesFd: number;
  outOfService: number;
}

export type AuthorityStatus = "active" | "suspended" | "revoked";
export interface Authority {
  /** Day the current authority was granted (the MC's age, for vetting). */
  since: number;
  status: AuthorityStatus;
  suspendedUntil: number | null;
  /** Revoked: no new authority until this day (null = never). */
  barredUntil: number | null;
  revocations: number;
  crimes: number;
  /** Double-brokering convictions. */
  frauds: number;
  /** Day of the last revocation, for vetting ("linked to a revoked authority"). */
  lastRevokedDay: number | null;
  /** Plain-language history, newest last. */
  record: { day: number; text: string }[];
}

export type CrashSeverity = "pdo" | "injury" | "fatal";

/** A month-close record (intel.ts): a month behind, for the screens. */
export interface MonthRecord {
  revenueFd: number;
  loads: number;
  onTime: number;
  spentFd: number;
  closedDay: number;
}

/**
 * What the payee's side takes of a held-back payment when it is paid (solvency.ts releaseOwed), as the payment's own point
 * takes it of the part paid at once: the payee's operating revenue; the settlement fee from the payee (its other side
 * `feeBuyer`, else the payer), a cost where the pay is revenue; the takings of the payee's business `businessId`; and, for
 * freight pay to the payee's truck `truckId`, the NPC lease's share and the deposit hold (trips.ts payLeaseShare, costs)
 * and the free path's lock (lockFreePathPay).
 */
export interface OwedCount {
  revenue?: true;
  fee?: true;
  feeBuyer?: number;
  businessId?: number;
  truckId?: number;
}

/** One bill held back for its payee (Company.owedTo). */
export interface OwedEntry {
  to: number;
  fd: number;
  ref: string;
  day: number;
  count?: OwedCount;
}

export interface Company {
  id: number;
  name: string;
  role: Role;
  homeHub: number;
  /** Agent strategy label, used only for reporting ("greedy", "conservative", …). */
  strategy: string;
  /** Run by a person (the bad-actor actions can be locked to AI: config `fraud.players`). */
  human: boolean;
  /**
   * A test world's stand-in for a person (population.humansOnly; agents ruleBots.ts populate's `standIns`, admitStandIns):
   * a one-truck carrier the rule bots run. brokerage.playerCarrierFloor holds it as it holds a person's carrier
   * (brokerage.ts playerLoadBlock). Absent otherwise.
   */
  standIn?: true;
  /**
   * The trailer of the free path's NPC lease when it is not a dry van (world.ts formCompany's `trailer`: a test world's
   * stand-in on population.humansOnly.standInTrailers "mix"). The lease the company goes back to at a restart after a wind-up
   * (solvency.ts restart) is of this trailer. Absent: a dry van.
   */
  leaseTrailer?: Equipment;
  /** businesses.parking.stopInTown: the company's night choice when no site is in reach ("town"); absent, the shoulder. */
  nightStop?: "town";
  /** Started on the free NPC-lease path (§Roles — carrier free start). */
  freePath: boolean;
  orders: StandingOrder[];
  reputation: number; // 0–1, used in bid scoring
  /**
   * reputation.threeParts (reputation.ts): the decayed counters at `day` (x experience, l loads delivered, f service
   * failures), the dated failures of the last 120 days, and for a year after a refile the safety part it had (R3).
   * Kept through a bankruptcy and a refile (R2). Also kept for the logbook's service milestones.
   */
  rep3?: { day: number; x: number; l: number; f: number; log: { day: number; kind: "late" | "release" | "noShow" | "claim" }[]; priorS?: number; priorUntil?: number };
  /** brokerRisk.windUpDormant: weekly checks running that found this AI broker unable to trade (population.ts). */
  dormantWeeks?: number;
  /** brokerRisk.entry: an AI brokerage that entered by conditions (brokerEntry.ts): the day it was founded; it opened on createdDay. */
  entrant?: { foundedDay: number };
  /**
   * brokerRisk.entry, a brokerage a carrier owns: the last day it posted a held tender, tendered a load to its own carrier
   * or took one its carrier passed it (brokerage.ts), so an idle one stops counting as trading (brokerEntry.ts).
   */
  brokerActiveDay?: number;
  delivered: number;
  onTime: number;
  late: number;
  /** Miles earned this season. */
  milesTotal: number;
  /** Miles snapshotted at each completed season close (§Circular economy — points are snapshotted). */
  milesHistory: number[];
  milesByDay: { day: number; amount: number };
  lanePairToday: Map<number, number>; // laneId → loads counted today
  firstOwnedTruckDay: number | null;
  /** First day cash covered a Workhorse + dry van (free-path companies). */
  firstAffordDay: number | null;
  /** Day of the first bid or booking the owner placed by hand; freeEntry.firstBidByHand holds a one-truck company's standing orders until then. */
  firstHandBidDay: number | null;
  /** The owner's draw kept by the company so far (labor.owner.drawStays): the owner's own driving, paid to themself. */
  ownerDrawFd: number;
  createdDay: number;
  /** Broker-only loads currently held. */
  openBrokerLoads: number;
  /** Cumulative: idle truck-rounds that bid, and how many of them won a load. Agents read these to tune prices. */
  bidStats: { truckRounds: number; wins: number };
  /**
   * Cumulative operating result. Carriers: freight revenue, and the costs of
   * earning it (trip costs, lease share, repairs, rebuilds), excluding fleet
   * overhead so agents can weigh one against the other. Brokers: what shippers
   * paid, against carrier pay and board fees.
   */
  operating: { revenueFd: number; costFd: number };
  /** Intel's month close (intel.ts): the counters at the start of this game month, and last month's record. Screens only. */
  monthMark?: { revenueFd: number; delivered: number; onTime: number; costFd: number; overheadFd: number; finesFd?: number };
  /**
   * Fines paid outside operating costs (safety.ts fine, fraud.ts's double-brokering fine; a shoulder ticket is an
   * operating cost already), so the month record counts them. Screens only: no rule reads it.
   */
  finesOffCostsFd?: number;
  /** `spentFd`: operating costs, fleet overhead and the fines outside operating costs over the month. */
  lastMonth?: MonthRecord;
  /** The company's first month-close record, kept (Julia's first-month milestone). Screens only. */
  firstMonth?: MonthRecord;
  overheadPaidFd: number;
  /** Operating (unparked) truck-weeks, counted at each weekly overhead charge. */
  truckWeeks: number;
  /**
   * assets.expedite: the books at each weekly close (cumulative operating revenue and cost, and truck-weeks), the last
   * keptSpanWeeks + 1, for what the trucks have each kept a week (expedite.ts keptPerTruck). Absent with the switch off.
   */
  expediteBooks?: { revenueFd: number; costFd: number; truckWeeks: number }[];
  /** Spending over the last few weeks (FD per week), for the season-close working-capital carryover. */
  weeklySpend: number[];
  lastOutflowCents: number;
  repossessions: number;
  usedBought: number;
  usedSold: number;
  /** Consecutive weekly checks more than the debt limit in the red. */
  weeksInDebt: number;
  /** Day liquidation began, or null when solvent. */
  liquidatingSince: number | null;
  /**
   * insolvency.paysFromHoldings (solvency.ts payCompany): bills to other companies this company could not pay from what it
   * held, oldest first, each held back for its payee (`to`) in co:owed:<id> until releaseOwed pays it; `ref` the bill's
   * ledger ref, `day` the game day it was charged, `count` what the payee's books count when it is paid. Absent when none.
   */
  owedTo?: OwedEntry[];
  /** Standing orders set aside while liquidating, restored on restart. */
  suspendedOrders: StandingOrder[];
  bankruptcies: number;
  /** Real money (buyback or token phase): outside dollars the owner will put in, and dollars put in and taken out so far. */
  usd: { wallet: number; in: number; out: number };
  /**
   * Spend-only FD lives in the ledger (ledger.locked): the launch carryover, a post-launch grant, the free path's
   * earnings, the airdrop paid locked, and locked FD received from other players. This is the part of it the free
   * path earned (freeEntry.freePath "spendOnly"), unlocked with the first owned truck.
   */
  freePathLockedFd: number;
  /** Staking (staking.ts): FD locked as the bond behind the licence, and FD in the exit queue with the day each slice clears. */
  stakedFd: number;
  unstaking: { fd: number; day: number }[];
  /** Day the grace period for being over a tier (or under the broker stake) runs out, null while within it. */
  tierGraceDay: number | null;
  /** FD bought on the exchange and not yet sold back (exchange.launchTax.boughtExempt): sold, it pays the normal fee, not the early-sale tax. */
  boughtFdOpen?: number;
  /** FD sold on the exchange today (the daily sell limit). */
  soldFd: { day: number; fd: number };
  /** Days with a sale on the exchange, within the frequency fee's window (token.exchange.frequency). */
  sellDays: number[];
  /** The bridge (token.bridge): withdrawals waiting out the timer, the FD frozen in the company's bridge account. */
  withdrawals: { fd: number; day: number }[];
  /** Spend-only FD the yard was bought with: its resale returns proceeds locked up to it. */
  yardLockedBasisFd?: number;
  /** A wallet outside the game (adversaries.onChain): trades meet the pool alone, never the bridge. */
  onChain?: boolean;
  /** Payment terms (receivables.ts): wait for the due day, take quick pay, or factor the invoice. */
  payTerms: "net" | "quick" | "factor";
  /** The factoring contract in force: its term and the stake locked behind it (receivables.ts). */
  factoring: {
    until: number;
    stakeFd: number;
    /**
     * The contract (token.payment.factoring.contract): the discount per invoice, fixed for the term; the fleet it was set
     * by; whether it renews at term (else it lapses into `thenTerms`, net by default); the trucks it covers when it isn't
     * whole-fleet; and its line in the world's factoring log.
     */
    rate?: number;
    trucks?: number;
    renew?: boolean;
    thenTerms?: "net" | "quick";
    truckIds?: number[];
    log?: number;
  } | null;
  /** The deductible stake behind a pool-written insurance policy (insurance.ts). */
  insuranceStakeFd: number;
  /** Staking locks (token.staking.lockDiscounts; staking.ts): FD locked for a term at its discount, with the discounts it has given. */
  locks?: StakeLock[];
  /** The population dial (population.ts): the day a simulated carrier began to wind down, and the day it left the market. */
  windingDownDay?: number;
  retiredDay?: number;
  /** The payment record behind the credit score (credit.ts): invoices paid with cash in hand, and from an overdraft or never. */
  credit: { onTimeFd: number; lateFd: number };
  /** Carriers: the lowest broker credit this company hauls for. */
  minBrokerCredit: number;
  /** Gallons burned this month, on the road and idling, for the monthly fuel tax (fuelTax.ts). */
  fuelGalMonth: number;
  /** Where the fleet sleeps, as theft exposure: the running average of its nights' risk × parking (risk.ts), for its insurance. */
  nightRisk: number;
  /** The catalogue (items.ts): the yard, its bond, and dollars spent in the farming season's window. */
  yard: "none" | "small" | "large";
  /** Extra trailer space bought for the yard (assets.yard.spacePerPurchase each). */
  trailerSpaces: number;
  /** Yard security installed (robbery.lot.yard). */
  yardSecurity?: Partial<Record<YardItem, boolean>>;
  /** Heat (robbery.lot.heat): the law's interest in this company, 0–100, private to it. */
  heat?: number;
  yardBondFd: number;
  usdSpentBeta: number;
  /** Dollars spent on rigs and trailers in the farming season (catalogue.usdWindow.assets). */
  usdSpentBetaAssets: number;
  /** Brokers: who carries the bond this term, the surety pool or the NPC surety, and what the bond has paid out on this company so far. */
  suretyWriter: "pool" | "npc";
  suretyClaimedFd: number;
  /** Miles and operating result at the start of the current airdrop season (token.ts seasons). */
  seasonBase: { miles: number; profit: number };
  airdrop: Airdrop | null;
  /** Loads delivered, brokered or shipped this week (airdrop unlocks). */
  loadsThisWeek: number;
  /** Operating result (freight and facilities) at the last profit-tax week. */
  taxBaseFd: number;
  /** Player brokerages (brokerage.ts): the owner's other company, the carrier's brokerage or the brokerage's carrier. */
  partnerId?: number;
  /** token.pro (pro.ts): Pro, written only while the switch is on. */
  pro?: ProEntitlement;
  /** The Reserve (cashReserve.ts): its lowest balance this week, and withdrawals on their way to cash. */
  reserveLowFd?: number;
  reserveOut?: { fd: number; day: number }[];
  /** Rule A, as a standing choice: a direct contract tender this carrier's trucks don't take is passed to its brokerage before it lapses. */
  passTenders?: boolean;
  /** A player brokerage across the launch reset (brokerage.ts): the part of its beta bond kept behind the paper open at the reset, what that paper has drawn from it since, and the paper. */
  launchBond?: { heldFd: number; drawnFd: number; paper: number[] };
  /** The owner dispatching their own trucks (labor.ts): skill grows with loads dispatched. */
  ownerDispatch: { skill: number; potential: number; experience: number; learned: number };
  policy: CompliancePolicy;
  /**
   * safety.maintenance.deferredAnyDay (safety.ts dailySafety, deferredSwitched): a day of this week closed with the policy
   * on deferred maintenance, or the policy was switched to it this week; read and cleared by the weekly check (weeklySafety). Absent when not set.
   */
  deferredThisWeek?: true;
  /**
   * insolvency.capitalCallBack (brokerage.ts transferCapital): each transfer of capital this person's company sent to the
   * owner's other company, its day and FD (the fee apart), the formation's included; dropped once older than callBackDays
   * before today (or before the other company's wind-up began, while it is being wound up), and cleared on both companies
   * at a restart after a wind-up (solvency.ts restart). Absent when there is none.
   */
  capitalSent?: { day: number; fd: number }[];
  safety: SafetyRecord;
  authority: Authority;
  /** Vetting this company requires on freight it posts (brokered loads, facility loads). */
  vetting: VettingTier;
  /** The engine keeps seats filled: hires drivers for empty trucks and dispatchers past the owner's span. */
  autoStaff: boolean;
  /** R8 (guard.hireCoverWeeks): the hire auto-staff held back on its last pass, for want of cash cover; null when none. */
  hireBlock?: { staffId: number; kind: Staff["kind"]; weeklyFd: number; needFd: number; day: number } | null;
  /** Passes on which auto-staff held a hire back (R8's sizing). */
  hireBlockedDays?: number;
  /** R16 (labor.underpayMemory): drivers ask more of this company until this day, after one left it unhappy. */
  underpaidUntilDay?: number;
  /** Local shippers pass this carrier over until this day (turned-down contract tenders). */
  localBanUntilDay: number;
  /** Moving average of contract tenders accepted, across contracts (offers go to the reliable). */
  tenderAcceptance: number;
  /**
   * Standing with each origin market's shippers (standing.ts), keyed by the market's hub; set only while standing.enabled,
   * from the company's first load there. Kept at the company: never sold or shared, and gone at a liquidation.
   */
  standing?: Record<number, Scorecard>;
  /** Standing: the first on-time load for a market's shippers was noticed (Julia's first line, once). */
  standingNoticed?: true;
  /**
   * Standing (UX next-screens §1.6): the best tier the company has held with any market's shippers; it never goes down.
   * A milestone reached above it is a tier-reached hero, owed (oldest first) until the player has seen it (the
   * standing_seen action), so a reload or a second device never plays it twice and a missed one waits. At most one a
   * review, and five in a company's life. An owed hero goes if its market falls below its tier before it is seen.
   */
  standingBest?: number;
  standingOwed?: { tier: number; hub: number; t: number }[];
  /** Open claims against this company (theft, unpaid carriers), by the day each expires. */
  claims: { day: number; until: number; kind: "theft" | "unpaid" }[];
  /**
   * Delivery windows: loads this carrier booked and never hauled (a release or a no-show; windows.ts), set only once it
   * has one. They count against its reputation as a late delivery does, without counting as loads delivered.
   */
  failed?: number;
  /** Owed on a judgment or seizure, paid out of whatever the company still has. */
  judgmentFd: number;
  /** The company's insurance policy (insurance.ts). */
  insurance: InsurancePolicy;
}

/** A one-game-year insurance policy: the price per truck is fixed for the term. */
/** The catalogue (items.ts): yards, and the upgrades a truck can carry. */
export type TruckMod = "apu" | "aero" | "tires" | "sleeper";
/** Yard security (robbery.lot.yard): a gate, cameras, lighting, a guard; each cuts a crew's odds at the yard. */
export type YardItem = "yardGate" | "yardCameras" | "yardLighting" | "yardGuard";
export type ItemKind = "yardSmall" | "yardLarge" | "trailerSpace" | TruckMod | YardItem;

/** A player-funded pool (pools.ts): units at net asset value, an exit queue, and the line's running income and losses. */
export type PoolLine = "insurance" | "factoring" | "surety";

/** Freight pay owed under payment terms (receivables.ts): who pays, who is owed, and who holds the paper. */
/**
 * The factoring log (receivables.ts), kept while payment terms are on: every contract signed or renewed (the old
 * one-year contract too) with what it factored and the discounts it paid, the brokers' bond at work, and each
 * liquidation with the owned trucks it took, for the report.
 */
export interface FactoringLog {
  contracts: { companyId: number; day: number; trucks: number; rate: number; renewal: boolean; broker: boolean; invoicesFd: number; feesFd: number }[];
  /** Cash now (token.payment.cashNow): invoices cashed, their face, the fees, and the cash-ins under a contract. */
  cashNow?: { invoices: number; fd: number; feeFd: number; underContract: number; companies: number[] };
  lapses: number;
  /** Broker tenders some broker had to pass up at its posted bond (the AP cap), those no broker could take (they went to the open board), and bids and bookings refused on brokers' loads. */
  tendersCapped: number;
  tendersToBoard: number;
  /** Windows batch 6: tenders an AI broker passed up for losing too much of what it takes at that hub (windows.brokerMaxLostShare). */
  tendersUncovered?: number;
  bookingsCapped: number;
  /** Brokers' paper paid from the bond because their cash couldn't, and the part of it that went to the NPC factor or lessor. */
  bondPaidFd: number;
  bondToNpcFd: number;
  /** NPC-held paper (the factor's, the lessor's) its broker never paid, and paid from an overdraft: the faucet the cap closes. */
  uncoveredFd: number;
  overdraftFd: number;
  /** Brokered and direct loads delivered, and their pay to the carrier (for the brokered-freight check). */
  brokered: { loads: number; payFd: number; miles: number };
  direct: { loads: number; payFd: number; miles: number };
  liquidations: { companyId: number; day: number; ownedTrucks: number }[];
  /** The day each company first ran an owned truck (an ordered one counts from its delivery). */
  firstInService: Record<number, number>;
  /** The last day a broker heard it was at its bond, so the notice comes once a day. */
  capNoticeDay: Record<number, number>;
}

/** A staking lock (staking.ts): `fd` locked from `startDay` to `endDay` at `rate` off, up to `budgetFd` of discounts over the term. */
export interface StakeLock {
  id: number;
  fd: number;
  months: number;
  startDay: number;
  endDay: number;
  rate: number;
  budgetFd: number;
  usedFd: number;
  roll: boolean;
}

/** The population dial's state (population.ts), kept while it is on. */
/** brokerRisk.windUpDormant: an AI broker wound up as it could no longer trade (population.ts windUpDormantBrokers). */
export interface BrokerWoundUp {
  day: number;
  companyId: number;
}

/** One reading of brokerRisk.entry's signals (brokerEntry.ts): the flow over its reference and the margin, null until they read. */
export interface BrokerEntryReading {
  day: number;
  /** Tenders a week per trading broker over flowWeeks, over the reference; null before the reference is taken. */
  flowRatio: number | null;
  /** The AI brokers' margin after costs over marginWeeks; null with no revenue in it. */
  margin: number | null;
  /** Trading brokers (AI and players'), and those founded and not open yet. */
  trading: number;
  pending: number;
}

/** brokerRisk.entry (brokerEntry.ts): the signals' weekly samples and the brokerages founded, kept while it is on. */
export interface BrokerEntryState {
  /** NPC tenders offered to brokers since the rule began (freight.ts tenderToBroker), running. */
  tenders: number;
  /**
   * The weekly samples, the rule's check 0 (when it began) first: the running tenders, the AI brokers' running revenue and
   * costs, and the brokers trading then. Kept whole to the reference, then to the longest window.
   */
  weeks: { check: number; day: number; tenders: number; revenueFd: number; costFd: number; trading: number }[];
  /** Weekly checks run. */
  checks: number;
  /** The reference: NPC tenders a week per trading broker over the rule's weeks refFromWeek to refToWeek; null until then. */
  ref: number | null;
  /** The last check's reading, and every fourth check's, for the report and the director's seam (brokerEntrySignal). */
  last: BrokerEntryReading | null;
  readings: BrokerEntryReading[];
  /**
   * The brokerages founded, oldest first: the day founded and the day it opens; once open, its company and the day; or
   * the day it was withdrawn before opening (yieldEntrant, the director's seam).
   */
  entrants: { founded: number; opens: number; companyId?: number; opened?: number; withdrawn?: number; withdrawnFor?: number }[];
  /**
   * The director's players-first ruling (§2, the monthly report): the brokerages a carrier owns (a player's, or a bot
   * carrier's pair) trading at the last check, and each that stopped trading since (dormant, lapsed or liquidated).
   */
  carrierOwned?: number[];
  carrierOwnedStops?: { day: number; companyId: number }[];
  /** FD drawn on the emission cap's budget for the entrants' capital (faucet:broker_entry). */
  capitalFd: number;
}

export interface PopulationState {
  /** The last `windowDays` days' loads posted per truck in service. */
  daily: number[];
  /** Their mean, and where it sits against the band. */
  mean: number;
  state: "within" | "under" | "over";
  /** Bot carriers held from a restart (retired), wound down, and entered; with the days the dial sat under and over the band. */
  retired: number;
  woundDown: number;
  entered: number;
  daysUnder: number;
  daysOver: number;
}

/**
 * The emission cap's state (emission.ts): the budget, the pacing window and the levers. Kept whether or not the cap is
 * on, so a baseline reports what it would have capped; only the levers wait for the switch.
 */
export interface EmissionState {
  /** The month the current budget is for, its budget, and what earlier months left unspent (+) or overspent (−). */
  month: number;
  monthBudgetFd: number;
  carryFd: number;
  /** NPC freight pay committed at the invoice (receivables.ts bill, trips.ts detention): lifetime, this month, today. */
  committedFd: number;
  committedMonthFd: number;
  todayFd: number;
  /** The pacing window: each closed day's commitments, and the lever product that priced that day's freight. */
  daily: number[];
  levers: number[];
  /** The lever product now and its split (also in w.stab), and the days each lever has sat at its floor. */
  product: number;
  volMult: number;
  rateMult: number;
  daysAtVolFloor: number;
  daysAtRateFloor: number;
  /**
   * Closed days in a row with the lever product at 1: the cap is slack once they reach pacing.lagDays + holdAfterLagDays
   * and binding the day the product drops under 1 (emission.ts emissionSlack; the volume dial's precedence).
   */
  daysAtOne: number;
  /** Lifetime budget issued and the subsidy's part of it (R); the ledger's NPC cash pay when the month opened. */
  budgetedFd: number;
  subsidyFd: number;
  paidAtMonthStartFd: number;
  /** Closed months: the budget, what was committed and paid in cash against it, R's subsidy, the carry after it. */
  months: { month: number; budgetFd: number; committedFd: number; paidFd: number; subsidyFd: number; carryFd: number }[];
  /** brokerRisk.entry: the entrants' capital drawn on the budget (faucet:broker_entry), lifetime; in committedFd too. Absent while none was. */
  brokerEntryFd?: number;
  /** The last pacing reading, for the metrics: yesterday's commitments, the horizon's budget, the spend per unit of lever, the target. */
  lastDay: { committedFd: number; availableFd: number; spendPerLeverFd: number; target: number };
  /** NPC pay by kind at the invoice: spot board loads, loads tendered to brokers, contract tenders, the NPC market's purchases of facilities' goods. */
  pay: Record<"spot" | "brokered" | "contract" | "market", { loads: number; fd: number }>;
  /** The newcomer check: per hub, the NPC loads planFreight asked for today; a row a day with the open NPC loads and idle trucks per hub at day end. */
  hubExpectedToday: Float64Array;
  hubDays: { expected: number[]; open: number[]; idle: number[]; openSpot: number; openContract: number }[];
}

export interface Receivable {
  id: number;
  /** Company id, or 0 for an NPC payer drawing on `faucet`. */
  payer: number;
  faucet?: string;
  payeeId: number;
  amountFd: number;
  dueDay: number;
  /** The payee's id, or HOLDER_POOL (factored to the pool) or HOLDER_NPC_FACTOR. */
  holder: number;
  /** A player shipper's paper for its facility freight (receivables.ts Bill.shipperPaper): never treated as bonded. */
  shipperPaper?: boolean;
  /**
   * The settlement fee its payee paid at delivery on this paper (token.settlementFee; settlement.ts): the fee, the
   * spend-only part of it, and the amount it was charged on. Refunded on the part written off if the payer defaults.
   */
  fee?: { fd: number; lockedFd: number; onFd: number };
  /**
   * insolvency.windUpSettlesFully (receivables.ts handPaperToFactor): paper its payee still held at its restart, handed to
   * the NPC factor with no advance made on it. The payer's payment is no repayment of an advance: it goes to sink:unpaid.
   */
  noAdvance?: true;
  /**
   * token.payment.advanceKeepsLock: the NPC's advance on it landed spend-only with its payee. As the payer pays it, what it
   * pays in free FD frees as much in the payee's hands (receivables.ts freeAdvance).
   */
  advanceLocked?: true;
}
export interface Pool {
  shares: Map<number, number>;
  totalShares: number;
  exiting: { companyId: number; shares: number; day: number }[];
  premiumsFd: number;
  claimsFd: number;
  /** Losses the pool could not pay (the NPC backstop is deemed to carry them). */
  shortfallFd: number;
  /** The line's exposure: annual premiums of the policies the pool has written. */
  exposureFd: number;
}

export interface InsurancePolicy {
  annualPerTruck: number;
  signedDay: number;
  renewDay: number;
  /** Who wrote it (pools.ts): the player-funded pool, or the NPC insurer as the dearer backstop. */
  writer: "pool" | "npc";
  /** What went into the price when it was signed. */
  risk: number;
  garaging: number;
  market: number;
}

/** People from the labor pool; the CEO, security manager and sales rep are the optional roles (labor.managers.roles). */
export type StaffKind = "driver" | "dispatcher" | "opsManager" | "maintManager" | "ceo" | "securityManager" | "salesRep";
/** Every staff kind past the drivers and dispatchers: salaried by the week, learning by the week on the job. */
export type ManagerKind = "opsManager" | "maintManager" | "ceo" | "securityManager" | "salesRep";
export type StaffStatus = "pool" | "employed" | "jailed" | "gone";

/** A driver or dispatcher (labor.ts). */
/** R12: the hours-of-service clocks a driver carries between trucks (the truck's fields of the same names). */
export interface DriverClock {
  shiftStartT: number | null;
  shiftDrivenMin: number;
  overMin: number;
  offDutySinceT?: number;
  breakShiftT?: number;
  cycleMin?: number;
  cycleLastT?: number;
}

export interface Staff {
  id: number;
  kind: StaffKind;
  name: string;
  /** The portrait's look, matching the first name (cosmetic: nothing in the rules reads it). */
  look: "m" | "f";
  /** 0–1, shown as 1–5 stars; grows with experience toward `potential`. */
  skill: number;
  potential: number;
  /** Drivers: miles driven; dispatchers: loads dispatched. Counted since the last skill update in `pending`. */
  experience: number;
  pending: number;
  /** Over market pay, what this person asks. */
  personal: number;
  /** 0–1: how much they mind being pushed to break the rules (and how likely to refuse). */
  integrity: number;
  morale: number;
  status: StaffStatus;
  /** Employer, 0 in the pool. */
  companyId: number;
  /** Drivers: their truck, 0 for none. */
  truckId: number;
  /** Drivers: FD per mile; dispatchers: FD per week. */
  pay: number;
  hiredDay: number;
  /** The company's owner: never quits, can't be poached, fired or hired. */
  owner: boolean;
  /** Jailed until this day. */
  releaseDay: number | null;
  /** Weeks without a truck (drivers); they walk after a while. */
  unseatedWeeks: number;
  /**
   * An offer from another company, waiting on the current employer to match it. `noticeDay` (labor.hiring.bonusHeld, a
   * person's company on either side): the day of the unhappy notice the offer took the place of (its own `day`, settling
   * labor.morale.noticeDays later), carried over by a better offer; an offer that lapses for its sign-on bonus gives the
   * notice back with it.
   */
  offer: { companyId: number; pay: number; truckId: number; day: number; noticeDay?: number } | null;
  /** Pay the employer matched to keep them, and when: a cut below it soon after is a broken promise. */
  matchedPay: number;
  matchedDay: number;
  /** The most they've been paid lately: a raise only lifts morale above it, so a cut-and-restore isn't a raise. */
  peakPay: number;
  /** R16: on notice for being unhappy (labor.unhappyNoticeDays); a raise to their ask withdraws it. */
  unhappyNotice?: boolean;
  /**
   * R16 (labor.underpayMemory.days on): the raise that withdrew an unhappy notice, and when. A cut below it within the
   * memory's days re-opens the notice at once, as a matched offer's cut does (red team pass 3).
   */
  unhappyHeld?: { pay: number; day: number };
  /**
   * R16 (labor.payFloorShareOfMarket): the notice is for pay the market has left under the floor, so a raise to the
   * floor withdraws it (red team pass 3).
   */
  underFloor?: boolean;
  /**
   * R12 (its hos keys on): the driver's own day and week clocks, kept while off a truck and carried to the next one,
   * so a tired driver on a rested truck is still tired (red team pass 3). Unset until the driver first leaves a seat.
   */
  clock?: DriverClock;
  /** R12 (its hos keys on): the hub where the driver last left a truck; they're seated only on a truck there. */
  lastHub?: number;
  /** The town where they left it (QA's 0.25.3 replay: the page names towns, never a market's hub for a truck elsewhere in it). */
  lastPlace?: number;
  /**
   * labor.busHome (labor.ts dailyDrivers): daily passes without a truck outside the home radius (the wait before the bus),
   * and the latest bus home: from where, the miles, the fare, when it left, the game day it arrives at (home from that
   * day's start), and whether it's done (arrived, or the driver seated on the way).
   */
  trucklessDays?: number;
  bus?: { from: number; miles: number; fareFd: number; leftT: number; arriveDay: number; done?: true; to?: number; toHub?: number; toPlace?: number };
  /** labor.busToTruck (§20): the day a driver let go went to the pool, keeping the hub they left from for poolWeeks. */
  pooledDay?: number;
  /** Career record any employer can see. */
  violations: number;
  crashes: number;
  /** Drivers: consecutive days away from the home hub, and consecutive days off at home. */
  awayDays: number;
  restDays: number;
  /** 0–1 (labor.ts dailyDrivers): weeks on the road and long days build it; days off at home reset it. */
  fatigue: number;
  /** Fatigue absorbed before it counts, banked by days off past the reset. */
  buffer: number;
  /** Consecutive days over the long-day limit before today. */
  longDays: number;
  /** Minutes at the wheel today (a team splits the truck's). */
  drivenMinToday: number;
  /** On home time until this day: the dispatcher leaves the truck alone. */
  homeUntilDay: number | null;
  /**
   * labor.homeRun.noIdleFuelOnDaysOff, for a company the switch binds: the game minute the days off set by startHomeTime
   * began (now; the next day's first minute for a driver who drove that day). Optional, so a world saved before it reads;
   * absent, offAtHomeTrucks waives no day for these days off, only for the next ones that set it.
   */
  daysOffFromT?: number;
  /** Heading home for days off (a home-time order or send_home). */
  wantsHome: boolean;
}

/** An open fraud investigation (fraud.ts). */
export interface FraudCase {
  id: number;
  kind: "theft" | "doubleBroker";
  companyId: number;
  /** Who lost money: a broker, a shipper, or the carrier left unpaid (0: an NPC). */
  victimId: number;
  loadId: number;
  resolveDay: number;
  caught: boolean;
  /** Theft: the fence's payout if the case goes cold. Double brokering: the spread kept. */
  amountFd: number;
  /** What the victim lost, for restitution. */
  lossFd: number;
  /** A broker's cargo claim, held until the case resolves. */
  escrowFd: number;
  /** Theft: the truck that carried it, and who was driving (they go to jail with the owner). */
  truckId: number;
  driverId: number;
  /** Double brokering: the carrier who hauled and wasn't paid, if any. */
  unpaidCarrierId: number;
}

export interface Airdrop {
  totalFd: number;
  unlockedFd: number;
  /** logbook.paidLocked: the allocation's spend-only part not yet unlocked for withdrawal (bookkeeping; the ledger holds the lock). */
  lockedFd?: number;
  forfeitedFd: number;
  /** Unlocked but waiting for room under the supply ceiling (ceiling.ts): owed, paid as room comes back. */
  queuedFd: number;
  weeksLeft: number;
  claimedEarly: boolean;
  /** The logbook (token.airdrop.logbook): milestones in place of the weekly vest. */
  logbook?: Logbook;
}

/** The logbook (logbook.ts): an allocation paid out for milestones, opened at launch or a later season. */
export interface Logbook {
  startDay: number;
  /** After this day what's still locked is never minted. */
  deadlineDay: number;
  /** The allocation it opened with: each milestone unlocks its share of what the opening payment left. */
  allocationFd: number;
  /** Milestones reached, in order. */
  done: string[];
  /** Where the company stood when it opened: progress counts from here. */
  /** `failed` and `late` (logbook.serviceMilestones, the red team's L3): the service record when the book opened. */
  base: { onTime: number; delivered: number; profitFd: number; ownedTrucks: number; failed?: number; late?: number };
  /** Counted since it opened: loads handled (delivered, brokered or shipped), contract terms kept, crew hits and rigs, the criminal take, cases gone cold. */
  handled: number;
  contractsKept: number;
  hits: number;
  rigs: number;
  takeFd: number;
  coldCases: number;
  closed: boolean;
  /** Milestones bought forward (logbook.boost). */
  boosts?: string[];
}

/**
 * "parked": owned but not registered to operate — can't haul, pays no fleet overhead, pays the idle fee.
 * "listed": for sale on the used market (off the road). "retired": out of the game — a returned NPC
 * lease, or a repossessed truck that went back to dealer supply unsold.
 */
export type TruckStatus =
  | "idle"
  | "toPickup"
  | "loading"
  | "loaded"
  | "unloading"
  | "repositioning"
  | "repair"
  | "parked"
  | "listed"
  | "retired";

/**
 * "npc": the free path's one NPC-leased Workhorse + dry van. "lessor": an extra
 * truck leased from the NPC lessor by a carrier that already owns one (free
 * entry), on the same terms. "owned": bought from the dealer or the used market.
 */
export type LeaseKind = "npc" | "lessor" | "owned";

export interface Truck {
  id: number;
  companyId: number;
  /** Spend-only FD this truck was bought with (ledger.ts locks): a sale, a write-off or scrap returns proceeds locked up to it. */
  lockedBasisFd?: number;
  /** The part of its lease deposit that was paid with spend-only FD, refunded locked. */
  depositLockedFd?: number;
  lease: LeaseKind;
  tier: TractorTier;
  trailer: Equipment;
  status: TruckStatus;
  hub: number; // current market when idle; the leg's origin market otherwise
  targetHub: number;
  /** The place the truck stands at (or left), and the place it's heading for. */
  place: number;
  targetPlace: number;
  remainingMi: number;
  loadId: number | null;
  /**
   * Delivery windows, booking ahead (windows.ts; absent unless one is booked): the load booked for after this one, two
   * deep and never three. It's "assigned" with `ahead`, and becomes the truck's load when the job in hand ends (trips.ts
   * setIdle).
   */
  nextLoadId?: number;
  /** Start of the current 24-hour duty day, or null before the first one. */
  shiftStartT: number | null;
  shiftDrivenMin: number;
  /**
   * R12, set only while its keys are on (a run at the defaults leaves them unset): when the truck last stopped driving
   * (the 11 hours reset after hos.restHours off), the shift whose break it took, minutes left of a break or a fuel stop,
   * and miles since its last fuel stop.
   */
  offDutySinceT?: number;
  breakShiftT?: number;
  /** R12's weekly clock (hos.cycleHours), set only while it's on: driving minutes since the last restart, and when it last drove. */
  cycleMin?: number;
  cycleLastT?: number;
  pauseMin?: number;
  fuelMi?: number;
  /** Minutes left loading or unloading. */
  dwellMin: number;
  /** Minutes left stopped after a breakdown (tow and repair). */
  breakdownMin: number;
  /**
   * dispatcher.limits.record (the director's ruling 5 of 2026-12-11, rule 4; a company the limits bind): what put the
   * truck's stop minutes (`breakdownMin`) on it, the newest cause first (dispatcherLimits.ts StopCause), the game minute it
   * began, the minute it is expected to end (that minute plus the stop minutes then), and the town it stands nearest.
   * Cleared when the stop minutes run out or are cleared; read through dispatcherLimits.ts stopOf. Absent otherwise.
   */
  stop?: { cause: import("./dispatcherLimits.js").StopCause; sinceT: number; endT: number; place: number };
  /** When a rebuild in the shop finishes. */
  repairUntilT: number | null;
  /** Lifetime miles (drives the million-mile level) and miles since the last rebuild (drives wear). */
  odometer: number;
  milesSinceRebuild: number;
  /** Rebuilds so far (assets: a tractor takes assets.tractor.maxRebuilds, then runs out its life). */
  rebuilds: number;
  /**
   * Assets (tractors and trailers apart): the trailer it pulls (0 with assets off, where `trailer` alone
   * says what it pulls), and that trailer's wear 0 (fresh) → 1 (worn), cached for running costs.
   * `trailer` stays the type of the trailer it pulls, so freight matching reads it as before.
   */
  trailerId: number;
  trailerWear: number;
  /**
   * Assets, player lessors: the company that owns the tractor when it runs under another's authority
   * (0 when the operator owns it), its weekly rent, and the day its minimum term ends.
   */
  lessorId: number;
  leaseWeekFd: number;
  leaseMinUntilDay: number;
  /** In-game day the truck was built (negative for trucks older than the world). Drives the "year" in its used value. */
  builtDay: number;
  /** costs.newEquipmentTax.scrapCredit: the day its owner of title got it (newEquipmentTax.ts); absent with the switch off. */
  heldFromDay?: number;
  idleRounds: number;
  idleSinceDay: number;
  /** Game minute the truck last went idle (for the client's idle clock; nothing decides on it). */
  idleSinceT: number;
  /** Last round in which this truck had loads in range but none it would take at their ceilings. */
  pricedOutRound: number;
  /** Miles driven since the last settlement, split for cost accounting. */
  emptyMi: number;
  loadedMi: number;
  /** Lessor trucks: the day the lease began, and the lease share paid this week (against the minimum rent). */
  leasedDay: number | null;
  leaseShareWeekFd: number;
  /** An NPC lease priced by value (freeEntry.leases.byValue): the deposit the lessor holds, and what it's owed in all. */
  depositFd: number;
  depositDueFd: number;
  /** Security fittings against hired robbers (robbery.ts). */
  security?: Partial<Record<"tracker" | "locks" | "camera", boolean>>;
  /**
   * The dispatcher's limits (dispatcher.limits.enabled, rule 5): the reposition order's move posted ahead on an idle truck
   * of a human company, by that company: the round it comes at the earliest, the hub, and the round it was posted. It is
   * cleared when the truck changes fleet or leaves it (playerLeases.ts moveFleet, world.ts attachTruck and detachTruck,
   * the dealer's replacement, a company's retirement) and when the owner acts on the truck (dispatcherLimits.ts
   * ownerActs). Absent otherwise.
   */
  moveNotice?: {
    round: number;
    hub: number;
    postedRound: number;
    /**
     * dispatcher.limits.repositionPays: the empty miles to the hub, and the loads there that pay the truck with the run
     * counted; the game minute it is due, the run's cost and what it takes from the company's cash (trips.ts emptyRunCost
     * costFd and cashFd) and what posted it. Set when posted, never changed; a notice posted before cashFd was kept has
     * none.
     */
    emptyMi?: number;
    payingLoads?: number;
    dueT?: number;
    costFd?: number;
    cashFd?: number;
    /**
     * What posted it: the reposition order, the stuck run, or (labor.homeRun.noticeRounds over 0, ruling 3 rule 3) the
     * home rule's run home empty for days off ("home"; hub the home hub, with emptyMi, dueT, costFd and cashFd).
     */
    via?: "order" | "stuck" | "home";
  };
  /**
   * The idle clock (dispatcherLimits.ts noLoadFor; a human company's truck, with dispatcher.limits or its reach on): held
   * over an empty move, which restarts idleSinceT on arrival, and set to the end of the days off when home time starts,
   * until the truck next gets a load. Absent otherwise.
   */
  sitSinceT?: number;
  /**
   * dispatcher.backhaul: the run of loads the rule took for the truck under its ordinary floor, while it lasts: the markets
   * it has been in along the run (`hubs`: the market the truck stood in when it took the first load, then each load's
   * pickup and destination markets, and any market it stood in when it took a later one) and the shortest of their
   * destinations' expected waits for a load (freight.ts expectedWaitDays, days) as each was read when the load was taken
   * (`waitDays`). The next such load must end in a market not in `hubs` whose wait is under `waitDays`, and be picked up
   * where the truck stands or in a market not in `hubs`; a load taken any other way ends the run, and with
   * dispatcher.backhaulRunEndsOnFleetChange so does a change of fleet (world.ts attachTruck, playerLeases.ts moveFleet).
   * Absent otherwise.
   */
  backhaulRun?: { hubs: number[]; waitDays: number };
  /** Drivers (labor.ts): the driver, and a co-driver for a team (0 = none). */
  driverId: number;
  coDriverId: number;
  /** Upgrades fitted (items.ts): an APU halves idle fuel, an aero kit saves fuel, premium tires maintenance, a sleeper per diem. */
  mods: Record<TruckMod, boolean>;
  /** Cached from the crew and the company's policy (labor.syncTruck): pay per mile, the driver's skill, cost multipliers. */
  wagePerMile: number;
  driverSkill: number;
  maintPolicyMult: number;
  insuranceMult: number;
  /** Brake, tire and light defects from deferred maintenance (safety.ts). */
  defects: number;
  /** Minutes driven past the legal limit in the current duty day. */
  overMin: number;
  /** Days with falsified logs, recent first window (roadside inspections look back 8 days). */
  logDays: number[];
  /** labor.sendHomeToWork: run home, no days off, the moment the job in hand ends (trips.ts setIdle). Absent otherwise. */
  homeAfter?: "work";
  /** businesses.parking.stopInTown: tonight's stop is the town it stands at (trips.ts moveTrucks). Absent otherwise. */
  townNight?: true;
  /**
   * businesses.parking.townOncePerStay: the town the truck took its night in, and the leg and the miles it stood at then
   * (its leg's key, legMiles and remainingMi after the detour). While all three still hold (the truck has not driven
   * since), each further night is in that town (trips.ts moveTrucks, townStayOf). Cleared when the truck drives.
   */
  townStay?: { place: number; legKey: number; legMiles: number; remainingMi: number };
  /**
   * businesses.parking.stopInTown with labor.turnWhileEmpty: the truck turned this duty day (trips.ts turnTruck), so the
   * leg it is on began at a turn, not idle in a town, and the night in town doesn't apply to it (the red team's 0.24.1
   * pass: a turn an hour before the hours ran out bought a legal night anywhere). Cleared when the duty day closes or the
   * truck goes idle. Absent otherwise.
   */
  turnedToday?: true;
  /** The current leg (origin, target, loaded) and the next weigh station on it. */
  legKey: number;
  legMiles: number;
  nextStation: number;
  /** Tolls still to be paid on this leg (charged as the miles are settled), and the share of it on two-lane highway. */
  legTollFd: number;
  legHighwayShare: number;
  /** The leg's terrain (data/terrain.ts): meters climbed, miles on mountain grades, miles above the pass elevation. */
  legClimbM: number;
  legMountainMi: number;
  legPassMi: number;
  /** The shift whose night on the road has been charged (sites.ts parkForTheNight), so a night is charged once; and the site the truck sleeps at, 0 on the shoulder or none. */
  restShiftT: number | null;
  restSite: number;
}

/**
 * A trailer (assets): its own asset, with its own wear and life. "hooked": behind a tractor;
 * "dropped": waiting in its owner's yard at the home hub; "listed": for sale on the used market;
 * "gone": scrapped, stolen, written off, or a rental or NPC trailer handed back.
 * "owned": the company's; "rental": rented by the week from the NPC lessor; "npc": part of an
 * NPC lease (the free path's rig, an extra lease).
 */
export type TrailerStatus = "hooked" | "dropped" | "listed" | "gone";
export interface Trailer {
  id: number;
  /** The company that has it (owns or rents it); 0 once gone. */
  companyId: number;
  /** Spend-only FD it was bought with: a sale, a write-off or scrap returns proceeds locked up to it. */
  lockedBasisFd?: number;
  type: Equipment;
  lease: "owned" | "rental" | "npc";
  status: TrailerStatus;
  /** The tractor pulling it, 0 when it isn't hooked. */
  truckId: number;
  /** Where it was dropped. */
  hub: number;
  odometer: number;
  milesSinceRefurb: number;
  refurbs: number;
  builtDay: number;
  /** costs.newEquipmentTax.scrapCredit: the day its owner got it (newEquipmentTax.ts); absent with the switch off. */
  heldFromDay?: number;
  /** Rentals: the day the rental began, and the rent paid so far (the minimum term is owed on return). */
  rentedDay: number;
  rentPaidFd: number;
  /** In the shop for a refurbishment until then (it can't be hooked). */
  refurbUntilT: number | null;
}

/** "expired": nobody hauled it before the shipper gave up (board.giveUpAfterRounds); the freight is lost. */
export type LoadStatus = "open" | "assigned" | "inTransit" | "delivered" | "expired";

/** Player brokerages (brokerage.ts): what the rule did in this world, for the reports. */
export interface BrokerageLog {
  /** Each pair formed: when, the capital it started with, the capital moved each way since and the fees on it. */
  formed: { day: number; carrierId: number; brokerId: number; capitalFd: number; toBrokerFd: number; toCarrierFd: number; feeFd: number; marks?: { days: number; operatingFd: number; gainFd: number }[] }[];
  /** Batch scenario (ruleBots.ts): carriers not chosen to form one that could have, and the day they first could (the control group). */
  controls: { carrierId: number; day: number }[];
  transfers: number;
  transferFd: number;
  feeFd: number;
  /** Transfers into a company with negative cash or weeks in debt. */
  rescues: number;
  rescueFd: number;
  refused: Record<string, number>;
  passes: number;
  passesBooked: number;
  passesFellOff: number;
  ownTenders: number;
  ownTendersBooked: number;
  ownTenderFd: number;
  /** Booked own tenders: the pay over the lane's trailing clearing rate (brokerage.ts laneRate), summed (the rate flag), and at the band's edges. */
  ownRateOverRef: number;
  ownAtEdge: number;
  /** A brokerage's board loads won by its own carrier, and their rate over the lane's trailing clearing rate. */
  ownBoardWins: number;
  ownBoardRateOverRef: number;
  /** Every board booking (sealed bid, book-now, tender) within 0.2–5× the lane's trailing clearing rate: count and rate over it, for the comparison. */
  clears: number;
  clearsRateOverRef: number;
  /** Loads not counted twice for one person (logbook loads, broker Miles). */
  countedOnce: number;
  /** The lane's band (brokerage.ts laneRate): trailing cleared rate per mile by lane id, and by origin hub and trailer, each [level, clears]. */
  laneRates: Record<string, [number, number]>;
  hubRates: Record<string, [number, number]>;
  /** The launch reset (brokerage.ts launchHold): beta bond kept behind open paper, what that paper drew from it, what burned once it was paid, and the days it took. */
  /** Tenders held for player brokerages: how many, and how each hold ended. */
  /** declinedUnderFloor: brokerage.refusePostUnderFloor's declines by the standing order (absent until the first). */
  holds: { held: number; postedByOrder: number; postedByHand: number; declined: number; toOwn: number; passedPosted: number; declinedUnderFloor?: number };
  launchHeldFd: number;
  launchDrawnFd: number;
  launchLateBurnFd: number;
  launchHoldDays: number[];
}

export interface Load {
  id: number;
  laneId: number;
  origin: number;
  dest: number;
  miles: number;
  equipment: Equipment;
  brokerId: number | null;
  /** Player shipper (a facility owner) who posted this load, or null for NPC freight. */
  shipperId: number | null;
  facilityId: number | null;
  /** What the NPC market pays the player shipper on delivery (FD, whole load). */
  saleValue: number;
  /** What the NPC shipper pays per mile (to the broker, or to the carrier if direct). For brokered loads, the broker's contract rate. */
  shipperRate: number;
  /** brokerage.tenderWalk: the shipperRate the load was tendered to a person's brokerage at, kept once the walk has raised it (windows.ts walkTender). */
  tenderedAt?: number;
  /** What an NPC shipper would pay per mile on the spot market when this was posted. */
  spotShipperRate: number;
  refRate: number;
  /** Current board ceiling per mile. */
  ceiling: number;
  /** Take-it-now price per mile the poster set (board.ts bookLoad); a sealed bid never pays more. */
  bookNow: number;
  /** The book-now it opened at, kept at its first rollover (R11, bookNow.towardCeilingRounds) or at the first step of its urgency walk (windows.ts urgencyStep, walkTender), and counted up from. */
  bookNowOpen?: number;
  postedRound: number;
  roundsUnfilled: number;
  status: LoadStatus;
  carrierId: number | null;
  truckId: number | null;
  clearedRate: number;
  /**
   * windows.claimsOnBookNow: the rate a release, no-show or late claim on the load is priced on (windows.ts claimOn), when
   * it is not the rate won: the load's Book now (on its own brokerage's load, what a booking there clears at), where a
   * person's hand bid won it under that in the round (board.ts assign). Absent: claims read clearedRate.
   */
  claimRate?: number;
  dueT: number;
  /** A hot load's premium over the reference rate (0 if not hot): it pays for a window a solo driver can only make by breaking the rules. */
  hot: number;
  /** What the poster requires of carriers. Strict (2) requires tracking. */
  vet: VettingTier;
  /** What the goods are worth (FD), for theft and claims. */
  cargoValue: number;
  /** Re-posted by the carrier that won it (double brokering): who, at what rate it was won, and whether they'll pay. */
  doubleBroker: { companyId: number; upstreamRate: number; pays: boolean } | null;
  /** What's in the trailer (packages/data commodities.ts), and the places it ships between (origin/dest are their markets). */
  commodity: number;
  originPlace: number;
  destPlace: number;
  /** The delivery appointment, set when posted: due is never later than this. Perishables spoil past it. */
  appointmentT: number;
  /** An appointment load's delivery slot, set at booking (docks.ts); 0 for first come, first served. */
  slotT: number;
  /** Detention (cfg.detention) owed with this load: the hours past the free time at each closed dock, and what they pay. */
  detention?: { pickupH: number; deliveryH: number; fd: number };
  /** When the truck reached the receiver (docks.lateFromArrival counts lateness from it). */
  arrivedT?: number;
  /** The road route between the places: driving hours and tolls. */
  routeHours: number;
  routeTollFd: number;
  /** Local-first: held for carriers based near the origin through this round (0: open to all). */
  localUntilRound: number;
  /** A contract tender: the carrier it's held for until `tenderUntil`, and the contract. */
  contractId: number;
  tenderedTo: number;
  tenderUntil: number;
  /**
   * contracts.releaseCountsRefused: a person's company accepted this load as its contract's tender (contracts.ts
   * acceptTender, settleTender). Released before pickup or not shown for, the tender counts as refused (tenderReleased);
   * deleted then, once it's loaded (trips.ts), and when the load goes back on the board (safety.ts reopenLoad).
   */
  tenderTaken?: true;
  /** Rule A (brokerage.ts): the carrier that passed this direct contract tender to its brokerage; it is never tendered back to it. */
  passedBy?: number;
  /** Rule B: a tender from the broker to its own carrier at this pay per mile, inside the lane's band. */
  ownTenderRate?: number;
  /** QA's S4: the own carrier let that tender lapse, and the load went to the board at this rate (the card's line). */
  ownTenderLapsed?: number;
  /** A shipper's tender held off the board for a player's brokerage until `until` (brokerage.ts): it posts, tenders to its own carrier or (unless passed) declines. */
  /**
   * `lead`: delivery windows (windows batch 7, the economy): the lead drawn at posting for a shipper's tender held for a
   * player's brokerage. The load has no window while it's held; its pickup window opens at the release, with this lead,
   * so the hold doesn't eat the 24 to 48 hours a carrier has to take it.
   */
  /**
   * `marginPct`: the margin a shipper's tender was drawn at (the broker's order, freight.ts tenderToBroker); the held
   * load posts at no more than it (the economy, 2026-11-12: the shipper picks the broker on the cut it advertises).
   */
  hold?: { brokerId: number; until: number; declinable: boolean; lead?: number; marginPct?: number };
  /**
   * Delivery windows (item 4, windows.ts; set at posting while windows.enabled, absent otherwise): ready to load at the
   * shipper from `readyT`; unbooked at `latestPickupT` it is lost; delivered after `latestDeliveryT` it is late (a claim).
   * The appointment and the due time sit inside them.
   */
  readyT?: number;
  latestPickupT?: number;
  latestDeliveryT?: number;
  /** windows.fullOpenDay (§24): the window clipped to the dock's last open hours ("clip"), or moved to its next full open day ("move"). */
  windowShift?: "clip" | "move";
  /** The urgency walk's steps taken in the last rounds before the pickup closes (windows.urgencyRounds at most). */
  urgentSteps?: number;
  /**
   * Booked ahead for a truck still on another job (Truck.nextLoadId): "assigned", but nothing moves on it (no due time,
   * no slot, no receivable) until the truck takes it.
   */
  ahead?: true;
  /**
   * The red team's bundle pass (finding 4): booked by a carrier at least once (set while windows or the brokers' fall-off
   * line are on). Lost, such a load joins neither the hub's lost-load memory nor the brokers' cover tally: a carrier can't
   * raise a hub's pay by booking and not showing.
   */
  booked?: true;
  /** The red team's bundle pass (finding 1): the carriers that released this load; none of them may book it again. */
  releasedBy?: number[];
  /** Batch 4: booked ahead by the player's own hand (a bid or Book now), not by the dispatcher: a breakdown asks first. */
  aheadByHand?: true;
  /** windows.releaseCurrent: booked by the player's own hand, ahead or not, kept once it's the truck's load: a breakdown asks first. */
  byHand?: true;
  /**
   * Batch 4: a breakdown broke canMake for this load booked ahead, on a company that books by hand: the player is asked to
   * release it (at the early share, `fd`) or keep it (windows.ts afterBreakdown). Unanswered, the close makes it a no-show.
   */
  releaseAsk?: { truckId: number; fd: number; t: number };
  /**
   * dispatcher.backhaul: what the load, taken by the backhaul rule under its truck's ordinary floor, takes from its
   * carrier's cash at the rate taken (standingOrders.ts backhaulRiskFd of its mark), written when it is taken
   * (noteBackhaulTaken) where that is over 0. The rule's cash bound counts it while the load is the truck's in hand or
   * booked ahead (backhaulHeldFd). Absent for any other load, and taken off when the load is taken without a mark.
   */
  backhaulRiskFd?: number;
  /** Batch 4: posted for pickup the same day, with windows.sameDayPremium on its reference. */
  sameDay?: true;
  /**
   * Standing (standing.ts): a first call, the market's direct load held for one carrier at the first-call tier through the
   * clearing of `round`, ahead of any locals-first hold (`localUntil`, put back a round later if the call lapses). `state`:
   * open; taken (booked by the carrier); declined (turned down, or let lapse).
   */
  firstCall?: { companyId: number; round: number; localUntil: number; state: "open" | "taken" | "declined" };
}

/** A contract lane a local shipper gives a carrier: a weekly volume at a fixed rate for a term (contracts.ts). */
export interface Contract {
  id: number;
  carrierId: number;
  origin: number;
  dest: number;
  laneId: number;
  equipment: Equipment;
  originPlace: number;
  destPlace: number;
  ratePerMile: number;
  loadsPerWeek: number;
  startDay: number;
  endDay: number;
  offerExpiresDay: number;
  tendered: number;
  accepted: number;
  /** Moving average of tenders accepted. */
  acceptance: number;
  /** Already cut for rejections this term. */
  cut: boolean;
  status: "offered" | "active" | "ended";
  /** Direct freight (contracts.direct): the performance stake locked against it while it's active. */
  stakeFd: number;
  /** Standing's dedicated lane (standing.ts, the top tier): the direct freight's stake and failure fee, direct freight on or off. */
  dedicated?: true;
}

export interface Bid {
  loadId: number;
  truckId: number;
  companyId: number;
  rate: number;
  /**
   * The empty miles to the pickup as the clearing scores them (scoreBid's deadhead term): the quick estimate (placeMiles)
   * for every company's sealed bid, so a bid scores alike whoever made it. A booking's (book-now, a tender, by hand) is
   * the miles its company priced it on (world.ts emptyMiles). Read by board.ts assign only as whether the truck must
   * drive to the pickup (trips.ts startJob).
   */
  deadheadMi: number;
  score: number;
  tiebreak: number;
  /**
   * dispatcher.limits.bestWin: the bid's place among its truck's bids this round in the dispatcher's own order (0 is the
   * load it wants most; standingOrders.ts bidsFromStandingOrders). Set only on the dispatcher's bids for a company the
   * limits bind with the switch on; absent on every other bid. Read by board.ts clearRound.
   */
  rank?: number;
  /**
   * dispatcher.backhaul: set on a dispatcher's bid or booking of a load the backhaul rule took under the truck's ordinary
   * floor (BackhaulMark; standingOrders.ts backhaulMarkOf). Read when the load is taken (board.ts assign): the truck's run
   * of such loads, and the log.
   */
  backhaul?: BackhaulMark;
}

/**
 * dispatcher.backhaul, what a load the rule took under the truck's ordinary floor was measured against
 * (standingOrders.ts backhaulMarkOf), figures a mile without the wait for a later ready day: the card's break-even
 * (`breakEven`), the ordinary floor (`ordinary`), the least the rule took (`least`) and which bound set it (`bound`: "wait",
 * the loss the days saved are worth; "emptyRun", no worse off than the empty run to the destination; "cash", at most
 * limits.emptyRun.cashShare of the company's cash; "share", minCashShare × the load's cash cost per mile; "brokered", on
 * a load a brokerage posted, the load's cash break-even by the ledger's reading, trips.ts loadLegCash; "ordinary", the
 * ordinary floor itself), the expected waits for a load where the truck stood and at the destination and the days saved
 * (freight.ts expectedWaitDays), the empty run to the destination from where the truck stood (`emptyRunFd`, trips.ts
 * emptyRunCost cashFd), and the load's cash result at the rate (`cashFd`, negative for a loss). `hereHub`: the market the
 * truck stood in (as its dispatcher planned it) when the load was read, where `waitHereDays` is read; a run of such loads
 * (Truck.backhaulRun) holds it.
 */
export interface BackhaulMark {
  breakEven: number;
  ordinary: number;
  least: number;
  bound: "wait" | "emptyRun" | "cash" | "share" | "brokered" | "ordinary";
  hereHub: number;
  waitHereDays: number;
  waitThereDays: number;
  savedDays: number;
  emptyRunFd: number;
  cashFd: number;
  /**
   * What the truck's lease holds of the load's pay at the rate toward the deposit on the owner's own truck
   * (freeEntry.leases.byValue; trips.ts leaseHoldFd, the hold payLeaseShare takes at delivery), as the truck stood when
   * the mark was made. Absent where the lease holds none (an owned truck, a deposit already whole).
   */
  heldFd?: number;
}

export interface Facility {
  id: number;
  type: FacilityType;
  /** 0 once its owner was liquidated: the facility is closed and its slot is back in supply. */
  ownerId: number;
  /** Spend-only FD it was bought with: a resale returns proceeds locked up to it. */
  lockedBasisFd?: number;
  hub: number;
  equipment: Equipment;
  boughtDay: number;
  /** Running FD result for the owner: sale value − freight − fees − expediting − upkeep. */
  netFd: number;
}

export type BusinessKind = "shop" | "truckStop" | "fuelStation" | "dealership" | "fence" | "chopShop";

/** A truck-stop site on an interstate (sites.ts): where a truck stop can be built. */
export interface TruckStopSite {
  id: number;
  /** The road edge it sits on and how far along it (0–1 from the edge's a end). */
  edge: number;
  frac: number;
  lat: number;
  lon: number;
  /** Freight passing, relative to the busiest site (1). */
  traffic: number;
  /** For sale (the busiest sites open first; more open as the fleet grows). */
  open: boolean;
  /** The truck stop built here, 0 for none. */
  businessId: number;
  /** Parking spaces (every site is a public rest area), and trucks sleeping here tonight. */
  spaces: number;
  parked: number;
  /** Cargo-theft risk here (risk.ts): 1 away from the hotspots. */
  theftRisk: number;
}

/** A player business (businesses.ts): a shop or a fuel station at a hub, or a truck stop at a site. */
export interface Business {
  id: number;
  kind: BusinessKind;
  /** 0 once closed (its owner liquidated): the slot is back in supply. */
  ownerId: number;
  /** Spend-only FD it was bought with (a resale returns proceeds locked up to it), the same for the stock on its lot, and the locked part of its last sale's payment (for the order it fills). */
  lockedBasisFd?: number;
  stockLockedFd?: number;
  lastSaleLockedFd?: number;
  /** Hub businesses: the hub; a truck stop: −1, and its site below. */
  hub: number;
  site: number;
  boughtDay: number;
  /** The staked bond behind it, returned when it closes. */
  bondFd: number;
  /** Shops: the price of their work against the NPC shop's list (1 = list). */
  markup: number;
  /** Truck stops: the nightly parking price. */
  parkingFd: number;
  /** Running FD result for the owner: margins − purchase − upkeep; and the purchase alone (price and tax), so the trade can be read apart from it. */
  netFd: number;
  purchaseFd: number;
  /** Dealerships (assets): new units in stock, bought wholesale from the factory allocation; units sold this month and last. */
  stock: { tractor: Record<TractorTier, number>; trailer: Record<Equipment, number> };
  soldMonth: number;
  soldLastMonth: number;
}

/** Assets: a tractor its owner offers to lease to another carrier by the week. */
export interface LeaseOffer {
  id: number;
  truckId: number;
  lessorId: number;
  weeklyFd: number;
  minWeeks: number;
  listedDay: number;
  status: "open" | "taken" | "withdrawn";
}

/** A dealer order: paid at order, delivered after the lead time. */
export interface TruckOrder {
  id: number;
  companyId: number;
  /** Assets: a tractor with a new trailer ("rig"), a tractor alone, or a trailer alone. Always "rig" with assets off. */
  kind: "rig" | "tractor" | "trailer";
  tier: TractorTier;
  trailer: Equipment;
  /** Free-path order: the new truck replaces the NPC lease on delivery. */
  replaceNpcLease: boolean;
  /** assets.handOverAtTruck (the director's sprint §6): the hub where the truck waits and is handed over; set only with it on. */
  hub?: number;
  orderedDay: number;
  dueDay: number;
  /** Spend-only FD the order was paid with: the delivered asset's locked basis (ledger.ts). */
  lockedPaidFd?: number;
  /** From the NPC used lot (usedMarket.npcLot): the worn rig it delivers, as priced. */
  used?: { odometer: number; milesSinceRebuild: number; rebuilds: number; builtDay: number; trailerMilesSinceRefurb: number };
  /** assets.expedite: the price paid at the order (the fee reads it), a player dealership's order's dealership (not expeditable), and the fees paid on it. Set only with the switch on. */
  priceFd?: number;
  dealershipId?: number;
  expediteFeesFd?: number;
}

/** An Equipment Finance loan against one owned truck (§DeFi buildings). */
export interface Loan {
  id: number;
  borrowerId: number;
  truckId: number;
  originalFd: number;
  /** Still owed, including any interest capitalized after a missed payment. */
  principalFd: number;
  missed: number;
  status: "active" | "repaid" | "defaulted" | "repossessed" | "closed";
}

/**
 * A purchase loan from the NPC lender (purchaseLoans.ts): a truck bought on credit, secured by the truck
 * itself and an FD stake. `orderId` is the dealer order it paid for (0 for a used truck); `truckId` is
 * bound when the truck arrives.
 */
export interface PurchaseLoan {
  id: number;
  borrowerId: number;
  orderId: number;
  truckId: number;
  originalFd: number;
  principalFd: number;
  weeklyRate: number;
  termWeeks: number;
  stakeFd: number;
  missed: number;
  status: "active" | "repaid" | "defaulted" | "closed";
  /**
   * The lender took its truck (purchaseLoans.ts seize). The status alone can't say it: a truck worth what the loan owed
   * closes it "repaid" (QA's 0.25.2 replay: the repossession sheet stayed silent in that, the common, case).
   */
  seized?: true;
  /**
   * equipmentFinance.purchase.cure, a person's company: what its missed payments left unpaid, by part: each miss adds that
   * week's interest (its risk premium apart) and the principal part that was due. Absent on a loan that has missed nothing;
   * cleared by a payment made on time, as `missed` is. Each principal part is no more than what the parts before it leave of
   * the balance, so a loan restored (cure_loan) stands at the balance every payment made on time would have left.
   */
  missedOwed?: { interestFd: number; premiumFd: number; principalFd: number };
  /**
   * equipmentFinance.purchase.cure, a person's company: the day of the weekly check after the one that defaulted the loan
   * (the check runs as that day ends). Until that day has passed the lender takes no truck, and the borrower may restore
   * the loan (cure_loan).
   */
  cureByDay?: number;
  /**
   * equipmentFinance.purchase.loanKeepsLock: how much of its principal, paid in spend-only FD, is in its truck's spend-only
   * basis (purchaseLoans.ts countPrincipal). It begins at 0 when the loan is made with the key on, and at a launch that ran
   * with betaLocks.assets and the key on, which gave the truck its value less what was owed as its basis, at all that was
   * repaid by then. Absent on any other loan, whose payments add nothing.
   */
  lockedPaidFd?: number;
}

/** A truck for sale on the used market. sellerId 0 = Equipment Finance selling a repossession. */
export interface Listing {
  id: number;
  /** The truck (a rig: the tractor and the trailer it pulls, if its own), or 0 for a trailer sold alone. */
  truckId: number;
  /** A trailer sold alone (assets), else 0. */
  trailerId: number;
  sellerId: number;
  /** For a repossession, the loan the sale settles; for an owner's sale, any loan on the truck. */
  loanId: number | null;
  /** Who owned the truck before (the borrower, for a repossession). */
  formerOwnerId: number;
  listedDay: number;
  askFd: number;
  floorFd: number;
  /** Weekly price cut while unsold. */
  stepFd: number;
  status: "open" | "sold" | "withdrawn" | "returned";
  /** token.fees: the ask it was listed at (written only with the fees on). */
  startAskFd?: number;
}

/** The Equipment Finance pool: depositors' shares against cash plus what borrowers owe. */
export interface FinancePool {
  shares: Map<number, number>;
  totalShares: number;
  outstandingFd: number;
  loans: Loan[];
  interestPaidFd: number;
  writtenOffFd: number;
  peakOutstandingFd: number;
  loansMade: number;
}

export interface SeasonCloseRecord {
  season: number;
  day: number;
  supplyBeforeFd: number;
  burnedFd: number;
  supplyAfterFd: number;
  companiesAtCap: number;
}

/** Actions are the only way players and agents change the world (§Tech — same action API). */
export type Action =
  | { type: "set_standing_orders"; orders: StandingOrder[] }
  /** A dealer order. Assets: `tractorOnly` orders the tractor without a trailer (it hooks a spare from the yard, or a rental). */
  /** `finance`: on a purchase loan (purchaseLoans.ts) instead of cash. */
  | { type: "buy_asset"; tier: TractorTier; trailer: Equipment; replaceNpcLease: boolean; tractorOnly?: boolean; dealershipId?: number; finance?: boolean; used?: boolean; pay?: "usd"; expedite?: boolean }
  /** assets.expedite: bring an order's ready day forward for a fee (expedite.ts). */
  | { type: "expedite_order"; orderId: number }
  /** Assets: a trailer alone, delivered to the yard (or straight behind a tractor pulling a rental there). From a player dealership's stock, or the NPC dealer. */
  | { type: "buy_trailer"; trailer: Equipment; dealershipId?: number; pay?: "usd"; expedite?: boolean }
  /** Assets: sell an idle owned truck to a dealership's used lot at its trade-in share of value. */
  | { type: "trade_in"; truckId: number; dealershipId: number }
  /** Assets, player lessors: offer an idle tractor for lease by the week, withdraw the offer, or take one. A lessee hands it back with return_lease. */
  | { type: "offer_lease"; truckId: number; weeklyFd: number; minWeeks: number }
  | { type: "withdraw_lease_offer"; offerId: number }
  | { type: "take_lease"; offerId: number }
  /** Assets, resale: put a business, a shipper facility or the yard up for sale to another player, take it down, or buy one. */
  | { type: "list_asset_sale"; kind: "business" | "facility" | "yard"; refId: number; askFd: number }
  | { type: "withdraw_asset_sale"; saleId: number }
  | { type: "buy_asset_sale"; saleId: number }
  /** Assets: at the home hub, hook a trailer waiting in the yard; the one it pulls is dropped there (or handed back, a rental). */
  | { type: "swap_trailer"; truckId: number; trailerId: number }
  /** Assets: rent a trailer from the NPC lessor for this tractor; its own is dropped in the yard (home hub only), a rental handed back. */
  | { type: "rent_trailer"; truckId: number; trailer: Equipment }
  | { type: "refurbish_trailer"; trailerId: number }
  /** Assets: scrap a tractor (its own trailer is dropped in the yard), or a trailer in the yard. */
  | { type: "scrap_truck"; truckId: number }
  | { type: "scrap_trailer"; trailerId: number }
  | { type: "list_trailer"; trailerId: number; askFd: number; floorFd: number; stepFd: number }
  | { type: "rebuild_truck"; truckId: number }
  | { type: "park_truck"; truckId: number }
  | { type: "unpark_truck"; truckId: number }
  | { type: "list_truck"; truckId: number; askFd: number; floorFd: number; stepFd: number }
  | { type: "withdraw_listing"; listingId: number }
  | { type: "buy_listing"; listingId: number; finance?: boolean }
  /** Hired robbers (robbery.ts): a crew against another company's truck, and a security fitting on your own. */
  | { type: "hire_crew"; truckId: number; crewId?: number }
  /** A bounty on a company (robbery.bounty): FD held in escrow, paid to whoever's crew hits it. */
  | { type: "post_bounty"; targetId: number; fd: number }
  /** The logbook's shop item (token.airdrop.logbook.boost): brings a milestone forward, once. */
  | { type: "buy_logbook_boost"; milestone: string }
  | { type: "fit_security"; truckId: number; item: "tracker" | "locks" | "camera" }
  | { type: "deposit_finance"; amountFd: number }
  | { type: "withdraw_finance"; amountFd: number }
  | { type: "borrow"; truckId: number; amountFd: number }
  | { type: "repay_loan"; loanId: number }
  /** equipmentFinance.purchase.cure: restore a purchase loan in default by paying what it owes and the late fee, from cash. */
  | { type: "cure_loan"; loanId: number }
  /** equipmentFinance.lenderHoldsTruck: pay a purchase loan off before its term ends, its balance and a week's interest, from cash. */
  | { type: "pay_off_loan"; loanId: number }
  | { type: "buy_facility"; facility: FacilityType; hubId: string; pay?: "usd" }
  | { type: "lease_truck"; trailer: Equipment }
  /** A sealed bid by hand for the next board round (§Load board: sealed bids, plus standing orders). It replaces this truck's standing-order bids that round. */
  | { type: "place_bid"; truckId: number; loadId: number; rate: number }
  | { type: "cancel_bid"; truckId: number }
  /** Delivery windows: drop a load booked ahead (windows.ts releaseLoad), with the cancel claim. */
  | { type: "release_load"; loadId: number }
  /** Delivery windows, batch 4: keep a load booked ahead after a breakdown's ask (windows.ts afterBreakdown). */
  | { type: "keep_load"; loadId: number }
  /** Take an open load at its book-now price, now, for an idle truck within reach. */
  | { type: "book_load"; truckId: number; loadId: number }
  /** Send an idle truck home for its driver's days off (home time). */
  /** `work` (labor.sendHomeToWork): home to work, no days off; at once when idle, else after the job in hand. */
  | { type: "send_home"; truckId: number; work?: boolean }
  /**
   * labor.homeRun.callOff (the director's ruling 3 of 2026-12-11, rule 1): call off the order for days off on a truck
   * (send_home's, either way it is given, or the home rule's run home) until the days off start (labor.ts callOffHome).
   */
  | { type: "call_off_home"; truckId: number }
  /** Contracts: take or decline a local shipper's offer; take a tender onto an idle truck, or leave it for the board. */
  | { type: "accept_contract"; contractId: number }
  | { type: "decline_contract"; contractId: number }
  | { type: "accept_tender"; loadId: number; truckId: number }
  | { type: "decline_tender"; loadId: number }
  /** Cash now (receivables.ts cashInvoice): an open invoice the company holds, sold to the NPC factor today. */
  | { type: "cash_invoice"; receivableId: number }
  /** The Reserve (cashReserve.ts): cash in at once; out, free, in cash after the settle. */
  | { type: "reserve_deposit"; fd: number }
  | { type: "reserve_withdraw"; fd: number }
  | { type: "send_driver"; staffId: number; truckId: number }
  /** Player brokerages (brokerage.ts): a carrier forms its brokerage with this much capital (the bond and the licence come out of it). */
  | { type: "form_brokerage"; name: string; capitalFd: number }
  /** The owner's capital moved to its other company (equity, never revenue), less the transfer fee. */
  | { type: "transfer_capital"; fd: number }
  /** A player's brokerage posts a held shipper tender to the board, at this margin (its standing order's when left out). */
  | { type: "post_tender"; loadId: number; marginPct?: number }
  /** Rule A: a carrier passes a direct contract tender to its brokerage. */
  | { type: "pass_tender"; loadId: number }
  /** Rule B: a brokerage tenders one of its shipper loads to its own carrier at this pay per mile. */
  | { type: "tender_own"; loadId: number; rate: number }
  /** Send an idle truck empty to another hub. */
  | { type: "reposition_truck"; truckId: number; hubId: string }
  | { type: "buy_fd"; usd: number }
  /** The opening auction (token.launch.auction): dollars bid before launch, cleared at one price when it opens. */
  | { type: "bid_auction"; usd: number }
  /** The bridge (token.bridge): takes back the withdrawals still waiting, for the cancel burn. */
  | { type: "cancel_withdrawal" }
  | { type: "sell_fd"; fd: number }
  /** token.fees (fees.ts payFee): pay what is due, in dollars or FD; `file`: file authority (the authority fee with its interest and any bill due); `prepayWeeks`: whole weeks paid ahead; `pro` (token.pro, pro.ts payWithPro): Pro paid with it, in FD. */
  | { type: "pay_fee"; in: "usd" | "fd"; file?: boolean; prepayWeeks?: number; pro?: boolean }
  /** token.pro (pro.ts setProTest): Pro switched on or off by hand, in a test world only. */
  | { type: "set_pro"; on: boolean }
  /** token.fees.dueFromCash (fees.ts setFeeFromCash): the carrier's bills, those falling due and those still unpaid, taken from its cash at the day's end, or not. */
  | { type: "set_fee_from_cash"; on: boolean }
  | { type: "stake_fd"; fd: number; months?: number; roll?: boolean }
  | { type: "unstake_fd"; fd: number; instant: boolean; breakLocks?: boolean }
  | { type: "deposit_pool"; line: PoolLine; amountFd: number }
  | { type: "withdraw_pool"; line: PoolLine; amountFd: number }
  | { type: "set_pay_terms"; terms: "net" | "quick" | "factor" }
  | { type: "buy_item"; item: ItemKind; pay: "fd" | "usd"; truckId?: number }
  | { type: "buy_business"; kind: "shop" | "fuelStation" | "dealership" | "fence" | "chopShop"; hubId: string; pay?: "usd" }
  | { type: "buy_business"; kind: "truckStop"; siteId: number; pay?: "usd" }
  | { type: "set_shop_markup"; businessId: number; markup: number }
  | { type: "set_parking_price"; businessId: number; fd: number }
  | { type: "add_parking"; businessId: number }
  | { type: "claim_airdrop_now" }
  /** Standing offer in the weekly buyback auction; amount 0 withdraws it. */
  | { type: "offer_fd"; amountFd: number; minPriceUsd: number }
  | { type: "return_lease"; truckId: number }
  /** Hire from the pool, or poach from another company (they get the chance to match). Drivers: FD/mi and the truck; dispatchers: FD/week. */
  | { type: "offer_staff"; staffId: number; pay: number; truckId?: number }
  | { type: "release_staff"; staffId: number }
  | { type: "set_staff_pay"; staffId: number; pay: number }
  /** Seat a driver: as the driver, or as co-driver to make a team. truckId 0 takes them off their truck. */
  | { type: "assign_driver"; staffId: number; truckId: number; team?: boolean }
  | { type: "set_auto_staff"; on: boolean }
  /** Standing (standing.ts): the player saw the tier-reached hero owed at this tier; it clears. */
  | { type: "standing_seen"; tier: number }
  | { type: "set_compliance"; policy: CompliancePolicy }
  /** businesses.parking.stopInTown: where a truck sleeps when no site with room is within its hours. */
  | { type: "set_night_stop"; choice: "town" | "shoulder" }
  | { type: "fix_defects"; truckId: number }
  | { type: "set_vetting"; tier: VettingTier }
  /** After a revocation and its bar: file for new authority and start over on the free path. */
  | { type: "refile_authority" }
  /** Double brokering: re-post a load you won (before pickup) at a lower rate, and pay the hauler or not. */
  | { type: "rebroker_load"; loadId: number; rate: number; pay: boolean }
  /** Freight theft: the load on this truck never arrives. */
  | { type: "steal_load"; truckId: number }
  | { type: "wait" };

/** One week's buyback auction. */
export interface BuybackWeek {
  day: number;
  offeredFd: number;
  boughtFd: number;
  /** Uniform clearing price, $ per FD (null when nothing was bought). */
  priceUsd: number | null;
  spentUsd: number;
}

/** The token's launch, as it happened. */
export interface LaunchRecord {
  supplyBeforeFd: number;
  resetBurnedFd: number;
  lockedFd: number;
  airdropAllocatedFd: number;
  unallocatedByCapFd: number;
  liquidityFd: number;
  /** FD in circulation after the reset (what the pool's dollars have to support) and the price they set. */
  floatFd: number;
  priceUsd: number;
  /**
   * token.launch.betaLocks: what the switches that were on did that day, each absent with its switch off. The lease deposits
   * and direct contracts' stakes made spend-only; the spend-only bases of what companies owned, and the purchase loans'
   * stakes made spend-only; the invoices paid before the reset, and the brokerages' bonds kept spend-only.
   */
  betaLocks?: { depositsFd?: number; assetsFd?: number; stakesFd?: number; paperFd?: number; bondsFd?: number };
}

export interface TokenState {
  launchDay: number | null;
  /** The profit-tax rate in force (set at launch, then moved by the tax stabilizer). */
  profitTaxRate: number;
  /** Dollar side of the exchange pool (its FD side is the ledger account co:pool:exchange). */
  poolUsd: number;
  treasury: {
    usd: number;
    seedUsd: number;
    productUsd: number;
    feeUsd: number;
    buybackUsd: number;
    buybackFd: number;
    opsUsd: number;
    buybackQueueUsd: number;
    dailyBuybackUsd: number;
    weekRevenueUsd: number;
    /** Farming-season dollars held for the launch pool (items.ts), and the developer's vested FD sold and the dollars it brought (token.ts weeklyVest). */
    seedEscrowUsd: number;
    vestedFd: number;
    devUsd: number;
    /** The vest's allocation at launch (vest.linear: the week's share is of this). */
    vestBaseFd?: number;
  };
  /** Daily pool price after launch. */
  priceHistory: number[];
  launch: LaunchRecord | null;
  /** The price the launch set (seed dollars over the pool's FD), and the floor buyers pay while a one-sided range stands (0 two-sided). */
  launchPriceUsd: number;
  floorUsd: number;
  /** FD sold into and bought out of the pool since launch (net of fees), for the demand break-even. */
  exchange: { soldFd: number; boughtFd: number };
  /** The daily price band (exchange.priceBand): the day's open, fixed at its first trade, and the trades it clipped. */
  dayOpen: { day: number; price: number };
  bandClips: number;
  /** The opening auction (token.launch.auction): the bids held until launch, and how it cleared. */
  auctionBids: { companyId: number; usd: number }[];
  auction: { usd: number; fd: number; bidders: number; priceUsd: number; poolUsd: number; poolFd: number; treasuryUsd: number } | null;
  /** The pool's launch fees (exchange.launchFee, sizeFee): dollars taken on buys and FD burned on sales above the normal fees. */
  launchFee: { buyUsd: number; sellFd: number };
  /** The bridge (token.bridge): today's outflow against the cap, and the tallies: requested, cleared, days a request waited, and FD held back by the cap. */
  bridge: { dayOut: { day: number; fd: number }; requestedFd: number; clearedFd: number; waitDays: number; cleared: number; cappedFd: number; cappedDays: number; cancelledFd: number };
  airdrop: {
    mintedFd: number;
    forfeitedFd: number;
    haircutFd: number;
    seasonsPaid: number;
    /** The logbook's tallies (logbook.ts), once it runs: paid when a book opens, by honest and by criminal milestones, lost at the deadline, forfeited on conviction, and companies reaching each milestone. */
    logbook?: { openFd: number; honestFd: number; criminalFd: number; lostFd: number; convictedFd: number; reached: Record<string, number> };
  };
  /**
   * The supply ceiling (ceiling.ts): FD outstanding right after launch (null before, or when it's off)
   * and the rate multiplier then, the dial's top; whether the scheduled payouts wait this week and the
   * room queued slices may be paid from; and the tallies the reports publish.
   */
  ceiling: {
    baseFd: number | null;
    launchMult: number;
    holding: boolean;
    roomFd: number;
    weeksHolding: number;
    weeksAtFloor: number;
    vestHeldWeeks: number;
    releasedFd: number;
  };
  baseCarriers: number;
  newCompanies: number;
}

/** What happened, for a player's screen (the engine emits these for every company; a UI filters to its own). */
/** What moved a standing tier (standing.ts): the month report's cause and Julia's line. */
export type StandingCause = "rise" | "decay" | "aged" | "onTime" | "claim" | "noShow" | "release" | "late" | "declined";

/**
 * Standing with one origin market's shippers (standing.ts). `days` holds the window's loads by day, oldest first, each
 * [day, weight, loads, contract loads, delivered, on time, claims, late, no-shows, releases, declined first calls, FD paid,
 * first calls taken]
 * (weight: a contract load double, a short hop half; the hits are counted apart and netted at the review; FD paid: the
 * carrier's pay for the day's loads, a figure for the net-15 moment, absent on a row from before it was kept).
 */
export interface Scorecard {
  tier: number;
  days: number[][];
  /** The last load delivered for the market (game minutes); -1 before the first. */
  lastLoadT: number;
  /** The last decay, and the last warning of one (game minutes). */
  decayedT?: number;
  warnedT?: number;
  /** The last reviews' steps (-1, 0 or 1), newest last. */
  trend: number[];
  /** The last hit, the cause a fall names. */
  lastHit?: { t: number; cause: StandingCause };
  /** Tier changes with their cause, newest last (the window's). */
  log: { t: number; from: number; to: number; cause: StandingCause }[];
  /** The game day of the last dedicated-lane offer. */
  dedicatedDay?: number;
  /** The lanes of the last loads delivered (laneId × 4 + the trailer's index), oldest first: the dedicated lane's pick. */
  lanes?: number[];
  /** First calls offered and taken here (the red team's S4: their own acceptance, apart from the contract tenders'). */
  calls?: [number, number];
  /** standing.noticeReviews (the director's sprint §13): reviews so far found below the tier's floors, on notice; gone once back at them or stepped down. */
  notice?: number;
}

/** Standing's tallies for the economy's pair (World.standingStats, made on first use while standing.enabled). */
export interface StandingStats {
  firstCalls: { offered: number; taken: number; declined: number; lost: number };
  moves: { up: number; down: number; decays: number };
  dedicatedOffered: number;
  netBills: number;
  dockStops: number;
  /** Each quarter's first review: the best tier each operating carrier holds, counts for tiers 1 to 10, one truck and fleets. */
  quarters: { day: number; oneTruck: number[]; fleet: number[] }[];
}

export type GameEvent =
  | { kind: "won"; companyId: number; truckId: number; loadId: number; origin: number; dest: number; miles: number; rate: number; manual: boolean }
  /** `rentOwedFd` (dispatcher.limits.rentCredit, a human company's leased truck): the lessor's share on this load that the week's minimum rent would have billed anyway. */
  | { kind: "delivered"; companyId: number; truckId: number; loadId: number; origin: number; dest: number; grossFd: number; costFd: number; onTime: boolean; rentOwedFd?: number }
  | { kind: "lostBid"; companyId: number; truckId: number; loadId: number; origin: number; dest: number; rate: number; winningRate: number | null }
  /**
   * A week closed with a leased truck's weekly minimum rent unmet (capacity.ts chargeMinimumRent): `takenFd` left the
   * company's cash for the truck, the minimum less what the lessor's shares paid of it that week (`minimumFd`, `paidFd`).
   * `week`: the week it was for (days 7 × week to 7 × week + 6, the weeks standingOrders.ts rentDueWeek counts).
   */
  | { kind: "leaseMinimum"; companyId: number; truckId: number; week: number; minimumFd: number; paidFd: number; takenFd: number }
  | { kind: "breakdown"; companyId: number; truckId: number; repairFd: number }
  | { kind: "truckDelivered"; companyId: number; truckId: number }
  | { kind: "liquidated"; companyId: number }
  /**
   * insolvency.paysFromHoldings (solvency.ts payCompany): a bill between two companies that the payer could not pay in full
   * from what it held, raised to the payer and to the payee (`companyId` the one it is for): `billFd` charged, `paidFd`
   * paid at once, `heldFd` held back for the payee; `ref` the bill's ledger ref.
   */
  | { kind: "heldBack"; companyId: number; payerId: number; payeeId: number; billFd: number; paidFd: number; heldFd: number; ref: string }
  /** solvency.ts releaseOwed: `paidFd` of a bill `payerId` had held back, paid to the payee `companyId`; `ref` the bill's ledger ref. */
  | { kind: "owedPaid"; companyId: number; payerId: number; paidFd: number; ref: string }
  /** solvency.ts settleOwed: `payerId` was wound up or retired, and the `lostFd` it still held back for `companyId` went to sink:unpaid. */
  | { kind: "owedLost"; companyId: number; payerId: number; lostFd: number }
  /** solvency.ts settleOwed: `companyId` was wound up or retired, and the `lostFd` that `payerId` still held back for it went to sink:unpaid. */
  | { kind: "owedForfeited"; companyId: number; payerId: number; lostFd: number }
  /**
   * insolvency.windUpSettlesFully (solvency.ts startLiquidation), at a person's company's wind-up start: `depositFd`, its NPC
   * lease's deposit, handed back into cash, and `paperFd`, the paper it held from the world or from the same person's other
   * company, settled now; both pay its debts. Paper another company owes it keeps its due day.
   */
  | { kind: "windUpSettled"; companyId: number; depositFd: number; paperFd: number }
  /**
   * equipmentFinance.purchase.cure (purchaseLoans.ts weeklyPurchaseLoans): a person's company's purchase loan `loanId`
   * defaulted at the weekly check. The lender takes `truckId` (0 while the truck is on order) unless `dueFd` is paid by
   * the end of day `byDay`, the day of the next weekly check (cure_loan): `owedFd`, what the missed payments left unpaid,
   * and `feeFd`, the late fee.
   */
  | { kind: "loanDefaulted"; companyId: number; loanId: number; truckId: number; owedFd: number; feeFd: number; dueFd: number; byDay: number }
  /**
   * insolvency.windUpSettlesFully (solvency.ts restart): a person's company restarts on the free lease; `windUps`, its
   * wind-ups so far (Company.bankruptcies), this one included; `waitedDays`, the days from the wind-up's start;
   * `paperToFactorFd`, the face value of the paper other companies still owed it, handed to the NPC factor, which the
   * payers pay at its due day and for which the company is paid nothing.
   */
  | { kind: "restarted"; companyId: number; windUps: number; waitedDays: number; paperToFactorFd: number }
  /**
   * insolvency.capitalCallBack (solvency.ts restart, brokerage.ts callBackCapital): told to each of the owner's two
   * companies (`companyId`) at the restart of `woundUpId` after its wind-up, when something was called back: `calledFd`, from
   * `otherId`, the capital moved to it in the window less what came back, up to what the wound-up company owed; and
   * `writtenOffFd`, what was written off after it.
   */
  | { kind: "capitalCalledBack"; companyId: number; woundUpId: number; otherId: number; calledFd: number; writtenOffFd: number }
  | { kind: "launched" }
  /**
   * token.fees.dueFromCash (fees.ts): `weeks` weekly bills, `usd` dollars, were paid from the company's cash in FD at the
   * day's price (`fd`, `priceUsd` a FD): the week's bill on its day (`dueDay`), after `creditUsd` drawn from credit paid
   * ahead, or, at the first day's end the cash covered them, all the bills still unpaid (`dueDay` the oldest's, `creditUsd` 0).
   */
  | { kind: "feePaidFromCash"; companyId: number; dueDay: number; weeks: number; usd: number; creditUsd: number; fd: number; priceUsd: number }
  /**
   * token.fees, a carrier being wound up for its debts or with its authority revoked (fees.ts payFee): its owner's order paid
   * `weeks` weekly bills due, or (`ahead`) weeks paid ahead, for `usd` dollars: `fromBrokerageFd` from the cash of the
   * owner's brokerage (`brokerageId`, null when none of it did) at the day's price (`priceUsd` a FD), and `fromWalletUsd`
   * from the wallet. Nothing from the carrier (`companyId`).
   */
  | { kind: "feePaidInWindUp"; companyId: number; brokerageId: number | null; ahead: boolean; weeks: number; usd: number; fromBrokerageFd: number; fromWalletUsd: number; priceUsd: number }
  /** Staff, safety and fraud news for a company's feed. */
  | { kind: "notice"; companyId: number; topic: "staff" | "safety" | "crash" | "fraud" | "authority" | "contracts" | "board" | "fleet" | "airdrop"; text: string; tone: "good" | "bad" | "info"; truckId?: number }
  /**
   * Standing (standing.ts), for the page's words: a tier change (`from`, `to`, `cause`); a first call held for the company
   * (`loadId`, `truckId`), or one it declined or let lapse; a decay a week ahead; the first on-time load noticed.
   */
  | { kind: "standing"; companyId: number; hub: number; what: "tier" | "firstCall" | "declined" | "decayAhead" | "noticed" | "onNotice"; from?: number; to?: number; cause?: StandingCause; loadId?: number; truckId?: number };
