import { companyAccount, condition, loanStakeAccount, rebuildable, riskPremium, truckValue, type Company, type Truck, type World } from "@lanes/engine";
import { numberTrucks } from "./trucknos.js";

/**
 * The month's books (R10, player2-ux.md section 4): what each player's company earned and spent by kind, and why its
 * cash moved differently, read from the ledger as the world runs. Every world on the page is rebuilt by replaying its
 * seed and its log (game.ts TestGame.restore, live.ts), so an observer on the ledger sees every posting a company ever
 * made; it only reads, so the replay is untouched. A month closes when the engine writes its month record (intel.ts
 * monthlyIntel, the last job of the close), so the books and Intel cut the month at the same posting.
 *
 * It adds up by construction: every posting to the company's cash lands in exactly one line, and the invoices the
 * company holds (or owes, for a brokerage) at each close turn the cash in from loads into what the month's deliveries
 * earned. The coverage test (books.test.ts) pins it.
 *
 * It also keeps R9's money events: a breakdown, a fine or ticket, a cargo claim of guard.newsFd or more, with what
 * made it likely, read at the moment it was paid.
 */

/** Earned: what the month's work brought in. */
export const EARNED = ["loads", "detention", "goods", "fees", "otherIn"] as const;
/** Spent: what the month's work cost. */
export const SPENT = ["fuel", "fuelTax", "wages", "lessor", "settlement", "maintenance", "insurance", "tolls", "yard", "fines", "claims", "interest", "overhead", "idle", "carrierPay", "taxes", "newTax", "otherOut"] as const;
/** Cash that moved for other reasons: why cash moved differently from what was kept. */
export const MOVED = ["bought", "sold", "loansIn", "principal", "held", "setAside", "between", "capital", "token"] as const;
export type BookLine = (typeof EARNED)[number] | (typeof SPENT)[number] | (typeof MOVED)[number];

export interface MoneyEvent {
  t: number;
  kind: "breakdown" | "crash" | "fine" | "claim";
  /** FD paid, positive. */
  fd: number;
  truckId: number | null;
  /** The fine's kind (the ref's: shoulder, speeding, hos, falselog, tracking), when a fine; a windows claim's (late, noshow, cancel). */
  sub?: string;
  /** A delivery windows claim's load. */
  loadId?: number;
  /** What made a breakdown likely, read at the moment it was paid. */
  why?: { condition: number; odometer: number; ageMi: number; defects: number; mountainShare: number; canRebuild: boolean };
  ref: string;
}

interface Open {
  fromDay: number;
  cashStart: number;
  owedStart: number;
  /** Of owedStart, a player shipper's goods sold to the NPC market and not yet paid (the Goods sold row's share). */
  goodsOwedStart: number;
  payStart: number;
  /** Signed FD by line: + into the company's cash, − out of it. */
  flows: Partial<Record<BookLine, number>>;
  loadedMi: number;
  emptyMi: number;
  /** The owner's draw kept by the company so far (Company.ownerDrawFd, labor.owner.drawStays) as the month began. */
  drawStart: number;
  /**
   * Client batch 8a item 19 (the borrower: May's bridge lost about 68,000 FD of loans with no line): trucks the lender
   * took this month, and what their loans owed when it did (purchaseLoans.ts seize; read from the loans, not the ledger).
   */
  taken?: number;
  takenLoansFd?: number;
  /**
   * Client batch 8b item 15 (the exploit hunter: February's report had no "Invoices not yet paid" though about 17,000 FD
   * of February's was owed): the invoices owed to the company as the month began, by id, so the close can split what's
   * owed into this month's still unpaid and earlier months' paid (the report showed only their net, under one label).
   */
  owedIdsStart?: number[];
  /**
   * dispatcher.limits (the director's ruling 1 of 2026-12-08, rule 5): the loads delivered this month, the dispatcher's and
   * the owner's own, each with the sum of its pay cards' Profit rows in whole FD (hear.ts, at each delivery: noteDelivered).
   * Absent while the switch is off.
   */
  delivered?: DeliveredSplit;
  /**
   * Page batch P14, item 1: what no load's pay card carries, kept beside the books (no line, no sum: every figure here is
   * also in a line). Absent on a month kept before it.
   */
  offCard?: OffCard;
  /**
   * Page batch P15, item 3(c): the minute the books began for a company they saw begin (its cash 0 before its first
   * posting): the starting money paid in that minute (`grantFd`, the Starting money row's line), the costs charged in it by
   * Spent line (`costs`: the carrier's authority, sink:permits, at formation, world.ts payPermits), and the cash once that
   * minute's postings were done (`cashFd`, the first figure the top bar gave). Display only; absent otherwise.
   */
  opening?: Opening;
  /**
   * Page batch P32, item D: capital called back between the owner's two companies at a restart (insolvency.capitalCallBack;
   * brokerage.ts callBackCapital, ref capital:call:{other}:{wound up}), filed with the money moved between them: each call,
   * FD signed (+ into this company, the one wound up; − out of it, the other), and the other company. Absent with none.
   */
  calls?: CapitalCall[];
}
export interface CapitalCall {
  fd: number;
  withId: number;
}
/** The two companies of a capital call's ref (brokerage.ts callBackCapital): the one called from, and the one wound up. */
export function capitalCallOf(ref: string): { otherId: number; woundUpId: number } | null {
  const m = /^capital:call:(\d+):(\d+)$/.exec(ref);
  return m ? { otherId: Number(m[1]), woundUpId: Number(m[2]) } : null;
}
export interface Opening {
  t: number;
  grantFd: number;
  costs: Record<string, number>;
  cashFd: number;
}
/**
 * Page batch P14, item 1. A pay card's Profit (rolling.ts payProfit) is the load and its detention less what the delivery
 * cost (the engine's own cost for the trip, trips.ts deliver: its fuel, tolls, wages, upkeep, sales tax on the upkeep, the
 * settlement fee, the lessor's share and a late claim, all posted on the load's ref at the delivery), less the card's own
 * pay as the driver, plus the part of the lessor's share that paid the week's lease minimum (dispatcher.limits.rentCredit).
 * Everything else the company earned or spent in the month is on no card: postings on any other ref, the fees (an Earned
 * line), the minimum's part of the share (`minimum`, from the cards), and the owner's pay on miles no card counted (the
 * month's draw less the cards' own). Keyed by kind: `minimum`, the cards' part of the lessor's share that paid the week's lease
 * minimum; `minimumShort`, the minimum's unpaid part charged at the week's close (capacity.ts, ref rent:{truck}); `idleFuel`, sink:idle_fuel (fuel
 * while idle or resting); `runs`, trip costs settled on an empty run's ref (reposition, abandon, turn, release, crash);
 * `perDiem` and `bus`, sink:per_diem on its two refs; else the Spent line's own name, or `fees`.
 */
export interface OffCard {
  /** FD by kind: + out of cash, − back into it. */
  costs: Record<string, number>;
  /** FD in by Earned line (goods sold to the market, other income). */
  income: Record<string, number>;
  /** The cards' "Your pay as the driver" rows, summed in whole FD. */
  cardDrawFd: number;
  /** Of the Fuel line, the diesel burned idle or resting (sink:idle_fuel), as Money's week counts it (P13, item 4). */
  idleFuelFd: number;
  /**
   * The producer's amendment: the books began counting part-way through the month (a month already open in a world kept
   * before this batch), so its kinds and its idle fuel are not the whole month's and the card names neither.
   */
  partial?: boolean;
  /**
   * Page batch P15, item 3(b): FD out by Spent line on a delivered load's own refs (ON_CARD: the trip's fuel, upkeep, the
   * sales tax on the upkeep, tolls, a hired driver's pay, the lessor's share, the settlement fee, a late claim), the costs the
   * month's pay cards split into their rows.
   */
  onCard?: Record<string, number>;
  /**
   * Page batch P15, item 3(b): the Taxes line by part, FD out: `cards`, sales tax posted on a delivered load's ref (the tax on
   * its upkeep, trips.ts serviceBill); else the sink's own tag (sales_tax on other bills, holding_cost, profit_tax).
   */
  taxBy?: Record<string, number>;
  /**
   * Page batch P15, item 3(b): the month's pay cards' Fuel, Truck upkeep, Tolls and hired driver's rows, each summed in the
   * whole FD each card showed (rolling.ts wholeLine), noted at each delivery beside its Profit (noteDelivered).
   */
  cardRows?: { fuel: number; upkeep: number; tolls: number; driver: number; lessor?: number };
}
/** A posting a delivered load's pay card counts: the load's own ref (its settlement fee's too), a late claim, its detention. */
const ON_CARD = /^(?:(?:fee:)?load:\d+|claim:late:\d+|detention:.*)$/;
/** Trip costs settled on an empty run's ref (trips.ts payTripCosts' callers other than the delivery; safety.ts crash). */
const RUN_REF = /^(?:reposition|abandon|turn|release|crash):\d+$/;
const offOf = (o: Open): OffCard => (o.offCard ??= { costs: {}, income: {}, cardDrawFd: 0, idleFuelFd: 0, partial: true });
/** Loads delivered, and the sum of their pay cards' Profit, by who booked them. */
export interface DeliveredSplit {
  dispatcher: { loads: number; profitFd: number };
  owner: { loads: number; profitFd: number };
}
export interface MonthBooks extends Open {
  closedDay: number;
  cashEnd: number;
  owedEnd: number;
  /** Of owedEnd, what earlier months raised and is still unpaid (item 15); absent on months kept before it. */
  owedEarlierEnd?: number;
  goodsOwedEnd: number;
  payEnd: number;
  loads: number;
  onTime: number;
  drawEnd: number;
}

interface CompanyBooks {
  open: Open;
  closed: MonthBooks[];
  mark: number | null;
  events: MoneyEvent[];
  /** Each truck's odometer as the hour began, and which truck it was (a hand-over puts a new truck under the same id). */
  odo: Map<number, { odo: number; loaded: boolean; built: number; lease: Truck["lease"]; tier: Truck["tier"] }>;
  /** Each purchase loan's status and what it owed as the hour began (item 19: a loan closed by the lender taking its truck). */
  loans: Map<number, { status: string; owedFd: number; truckId: number; missed: number }>;
  /** A brokerage's loads, by the game minute it paid the carrier (the menu system's brokerage stage, display only). */
  brokered?: Map<string, number>;
  /** Page batch P13, item 4: the diesel idle trucks burned in a lease week (sink:idle_fuel), for Money's row; display only. */
  idleFuel?: { week: number; fd: number };
  /**
   * Page batch P16, item 5: by truck, the game minute of its last lease minimum charge (capacity.ts chargeMinimumRent posts
   * the week's unpaid part to sink:npc_lease, ref rent:{truck}, at the week's close; nothing when the shares paid it all),
   * and the FD it took, for Today's line after a close; display only.
   */
  rentAt?: Record<number, { t: number; fd: number }>;
}
interface WorldBooks {
  byCompany: Map<number, CompanyBooks>;
  /**
   * Page batch P16, item 5: the game minute the books began reading the ledger on this world (watchBooks), so a line that
   * reads an absence (no lease charge at a close) is said only for a close the books saw; absent on books from before it.
   */
  sinceT?: number;
}
const BOOKS = new WeakMap<World, WorldBooks>();
/** The books as the replay built them, hour by hour: what a local cut carries beside the world (cuts.ts cutExtras). */
export type BooksState = WorldBooks;
export const booksState = (w: World): BooksState | null => BOOKS.get(w) ?? null;

// --- The page's notes, kept with this browser's own copy of a world ---------------------------------------------------

/**
 * Every WeakMap<World> the page fills with notes of hours gone by (an afterHour hook, the ledger's reader, the page's own
 * event listener) is named here, in one line beside it: `keepNote("name", MAP)`. A browser's own copy of a world (cuts.ts
 * localExtras: the live page's local cuts, a test world's copies) carries them in the same text as the world, and a page
 * that starts from the copy takes them back, so it shows what a page that replayed from the first day shows. A map left
 * out starts empty on such a page; a cache that comes back by itself (an hour's table, a scan of the world's own records)
 * stays out. notes.test.ts lists every WeakMap<World> as one or the other. A note holds plain objects, arrays, Maps, Sets,
 * numbers and strings only (engine checkpoint.ts encodeWorld). The month books and the truck numbers ride in cutExtras.
 * A page whose note-writing code differs from the one that wrote a copy never starts from it (replay-build.mjs notesBuild).
 */
const NOTES = new Map<string, WeakMap<World, unknown>>();
export function keepNote<T>(name: string, map: WeakMap<World, T>): void {
  const had = NOTES.get(name);
  if (had && had !== map) throw new Error(`two page notes are named ${name}`);
  NOTES.set(name, map as WeakMap<World, unknown>);
}
/** A world's notes by name, in the order of their names (so one world always writes one text). */
export type NotesState = [string, unknown][];
export const notesState = (w: World): NotesState =>
  [...NOTES.keys()].sort().flatMap((k): NotesState => {
    const v = NOTES.get(k)!.get(w);
    return v === undefined ? [] : [[k, v]];
  });
/** The notes back on a restored world. A name this page doesn't keep throws: that copy was written by other code. */
export function restoreNotes(w: World, s: NotesState): void {
  for (const [k] of s) if (!NOTES.has(k)) throw new Error(`a copy's note ${k} isn't one this page keeps`);
  for (const [k, v] of s) NOTES.get(k)!.set(w, v);
}

/** Invoices the company holds, not yet paid: what it is owed. */
/** The ids of the invoices owed to the company and held by it (item 15's split). */
const owedIds = (w: World, c: Company): number[] => w.receivables.filter((r) => r.payeeId === c.id && r.holder === c.id).map((r) => r.id);
export const owedTo = (w: World, c: Company): number => w.receivables.reduce((s, r) => (r.payeeId === c.id && r.holder === c.id ? s + r.amountFd : s), 0);
/** Of what the company is owed, its goods sold to the NPC market (trips.ts: the market buys a player shipper's goods). */
export const goodsOwed = (w: World, c: Company): number => w.receivables.reduce((s, r) => (r.payeeId === c.id && r.holder === c.id && r.faucet === "faucet:npc_market" ? s + r.amountFd : s), 0);
/** Paper the company owes others (a brokerage's carrier pay, a shipper's freight bills). */
export const owedBy = (w: World, c: Company): number => w.receivables.reduce((s, r) => (r.payer === c.id ? s + r.amountFd : s), 0);

const tagOf = (acct: string) => acct.slice(acct.indexOf(":") + 1);

/** A delivery's pay that is the company's own goods sold to the NPC market: it shipped the load (trips.ts). */
const ownGoods = (w: World, c: Company, ref: string): boolean => {
  const m = /^load:(\d+)$/.exec(ref);
  return m !== null && w.loads.get(Number(m[1]))?.shipperId === c.id;
};

/** The line a posting to or from a company's cash belongs to, from the account on the other side and the ref. */
export function lineOf(w: World, c: Company, other: string, ref: string, inflow: boolean): BookLine {
  if (other.startsWith("sink:") || other.startsWith("faucet:")) {
    switch (tagOf(other)) {
      case "npc_shipper":
        return ref.startsWith("detention:") ? "detention" : "loads";
      case "npc_market":
        return inflow ? "goods" : "otherOut";
      case "npc_factor":
        // The factor's advance on the market's paper for a shipper's goods is the goods' sale, paid early.
        if (inflow && ownGoods(w, c, ref)) return "goods";
        // In, the factor's pay for a load; out (sink:npc_factor), the payer settling freight it owed on paper the NPC factor
        // or lessor holds (receivables.ts holderAccount): a broker repaying the advance to its carrier, a shipper the same.
        return inflow ? "loads" : "carrierPay";
      case "npc_lessor":
      // An NPC's advance on a company's paper (engine receivables.ts NPC_ADVANCE): a carrier's pay for a load, paid early.
      case "npc_advance":
        return "loads";
      case "factoring_fee":
      case "board_fee":
      // The reserve's 3% on capital moved between one owner's companies (form_brokerage and the rest).
      case "capital_transfer_fee":
        return "fees";
      case "fuel":
      case "idle_fuel":
      case "reefer_fuel":
        return "fuel";
      case "fuel_tax":
        return "fuelTax";
      case "driver_wages":
      case "dispatch":
      case "per_diem":
      case "management":
      case "signing_bonus":
      case "severance":
        return "wages";
      case "npc_lease":
      case "trailer_rent":
        return "lessor";
      case "trade_burn":
        return "settlement"; // token.settlementFee (the director: one row, "Settlement fees")
      case "parts":
      case "repairs":
      case "road_service":
      case "rebuild":
      case "maintenance":
        return "maintenance";
      case "insurance":
      case "liability":
      // In: the cargo insurance pays a shipper for goods lost (safety.ts).
      case "cargo_insurance":
        return "insurance";
      case "tolls":
        return "tolls";
      case "yard":
      case "yard_security":
        return "yard";
      case "fines":
      // Cash taken by the authorities (safety.ts owe/collect).
      case "seized":
        return "fines";
      case "cargo_claims":
      case "cargo_claim":
      case "broker_falloff":
      // Delivery windows (engine windows.ts claimOn): a late, no-show or released load's claim on NPC paper, or between one
      // owner's two sides.
      case "service_failure":
        return "claims";
      case "loan_interest":
      case "loan_risk":
        return "interest";
      case "fleet_overhead":
      case "permits":
      case "surety":
      case "business_upkeep":
      case "facility_upkeep":
        return "overhead";
      case "idle_fee":
        return "idle";
      case "holding_cost":
      case "profit_tax":
      case "profit_tax_burn":
      case "sales_tax":
        return "taxes";
      // costs.newEquipmentTax (Jeff, 2026-12-17): the tax on new trucks and trailers, its own line.
      case "new_equipment_tax":
        return "newTax";
      case "loan_principal":
        return "principal";
      case "npc_finance":
        // Client batch 8d item 4: the surplus on a seized truck (purchaseLoans.ts seize, `seized:`) is its value over the
        // loan, paid back: a sale's proceeds, not a loan.
        if (inflow && ref.startsWith("seized:")) return "sold";
        return inflow ? "loansIn" : "principal";
      case "lease_deposit":
        return "held";
      case "used_lot":
      case "equipment_dealer":
      case "business_dealer":
      case "facility_dealer":
      case "asset_burn":
      case "asset_reserve":
      case "security":
      case "logbook_boost":
      case "market_fee":
        return "bought";
      case "scrap":
      case "dealer_buyback":
        return "sold";
      case "starting_grant":
      case "bankruptcy_writeoff":
        return "capital";
      case "airdrop":
      case "auction":
      case "airdrop_forfeit":
      case "season_close":
      case "launch_reset":
      case "exchange_fee":
      // The weekly buyback auction (buyback.ts): FD sold to the treasury for dollars, burned.
      case "buyback":
        return "token";
      case "insurance_pd":
        return "otherIn";
      default:
        // Jeff's standing rule: crime stays out of the chrome. The robbery and fence accounts (sink:crew_fee, sink:wash,
        // faucet:fence, faucet:fence_resale, faucet:chop_parts) are unnamed on purpose and fall here, to Other income and
        // Other costs. Don't give them rows.
        return inflow ? "otherIn" : "otherOut";
    }
  }
  if (other.startsWith("alloc:") || other === "reserve") return inflow ? "token" : "bought";
  const id = /^co:(\d+)$/.exec(other)?.[1];
  // Paper settled at its due day (receivables.ts): paid out, freight the company owed, whoever holds it (a company, the
  // pool, a broker's bond); paid in, its own invoice collected (a company holds only paper it is the payee of).
  const settled = ref.startsWith("receivable:");
  if (id === undefined) {
    if (settled) return inflow ? "loads" : "carrierPay";
    // The factoring pool's advance on a delivery, and a surety claim paying a carrier's invoice: freight pay reaching it.
    if (inflow && other === "co:pool:factoring" && ref.startsWith("load:")) return ownGoods(w, c, ref) ? "goods" : "loads";
    if (inflow && other === "co:pool:surety" && ref.startsWith("surety:")) return "loads";
    // Escrows, stakes, the Reserve, bonds, the pools, the bridge: cash set aside (and back), not earned or spent.
    if (other.startsWith("co:pool:") && ref.startsWith("loan:")) return "loansIn";
    if (other.startsWith("co:pool:") && (ref.startsWith("payment:") || ref.startsWith("repay:"))) return "principal";
    if (other === "co:pool:exchange") return "token";
    return "setAside";
  }
  const them = Number(id);
  // A delivery windows claim between companies (windows.ts claimOn, ref claim:late|noshow|cancel:<load>): paid, a cost on
  // the Claims row; received, money back on it. One owner's two sides never pay each other one (it goes to the sink).
  if (ref.startsWith("claim:")) return "claims";
  if (c.partnerId === them || w.companies[them - 1]?.partnerId === c.id) return "between";
  if (settled) return inflow ? "loads" : "carrierPay";
  // Another company: freight pay between a carrier and its broker, a shop's or a stop's bill, or a trade.
  if (ref.startsWith("load:") || ref.startsWith("rebroker:") || ref.startsWith("detention:")) {
    if (inflow) return ref.startsWith("detention:") ? "detention" : "loads";
    // A carrier pays another company on a trip's ref only for fuel at its station; a broker pays its haulers.
    return c.role === "broker" ? "carrierPay" : "fuel";
  }
  if (/^(breakdown|fix|rebuild|refurb|crash|oos):/.test(ref)) return "maintenance";
  if (ref.startsWith("rest:")) return "yard";
  if (ref.startsWith("reposition:") || ref.startsWith("abandon:")) return "fuel";
  return inflow ? "sold" : "bought";
}

/** Postings to watch: a person's company's own cash account (never an NPC's, never a stake or escrow). */
function watched(w: World, acct: string): Company | null {
  if (acct.charCodeAt(0) !== 99 || !acct.startsWith("co:")) return null;
  const id = Number(acct.slice(3));
  if (!Number.isInteger(id) || id < 1) return null;
  const c = w.companies[id - 1];
  return c?.human ? c : null;
}

const dayOfT = (w: World, t: number) => Math.floor(t / w.cfg.time.gameMinutesPerDay);

function booksOf(w: World, c: Company, cashBefore: number): CompanyBooks {
  const wb = BOOKS.get(w)!;
  let b = wb.byCompany.get(c.id);
  if (!b) {
    b = { open: { fromDay: dayOfT(w, w.t), cashStart: cashBefore, owedStart: owedTo(w, c), goodsOwedStart: goodsOwed(w, c), payStart: owedBy(w, c), flows: {}, loadedMi: 0, emptyMi: 0, drawStart: c.ownerDrawFd, taken: 0, takenLoansFd: 0, owedIdsStart: owedIds(w, c), offCard: { costs: {}, income: {}, cardDrawFd: 0, idleFuelFd: 0 } }, closed: [], mark: c.lastMonth?.closedDay ?? null, events: [], odo: new Map(), loans: new Map() };
    // Page batch P15, item 3(c): a company the books see begin (no cash before its first posting) keeps its opening minute.
    if (Math.abs(cashBefore) < 0.005) b.open.opening = { t: w.t, grantFd: 0, costs: {}, cashFd: cashBefore };
    wb.byCompany.set(c.id, b);
  }
  return b;
}

const truckOfRef = (w: World, ref: string): number | null => {
  const m = /^[a-z]+:(?:[a-z]+:)?(\d+)$/.exec(ref);
  if (!m) return null;
  const id = Number(m[1]);
  return w.trucks[id - 1]?.id === id ? id : (w.trucks.find((t) => t.id === id)?.id ?? null);
};

function moneyEvent(w: World, b: CompanyBooks, other: string, ref: string, fd: number): void {
  const kind: MoneyEvent["kind"] | null = ref.startsWith("breakdown:") ? "breakdown" : ref.startsWith("crash:") && other === "sink:repairs" ? "crash" : ref.startsWith("fine:") ? "fine" : other.startsWith("sink:cargo_claim") || ref.startsWith("claim:") ? "claim" : null;
  if (!kind) return;
  // One event per ref and minute: a bill split between a shop and the pump, or a tax on it, is one breakdown.
  const last = b.events[b.events.length - 1];
  if (last && last.ref === ref && last.t === w.t) {
    last.fd += fd;
    return;
  }
  // A company-wide fine (the compliance review, double brokering) is no truck's (the player's long runs, item 8: the
  // audit was filed under "truck 2", from the company's id in its ref).
  const companyWide = ref.startsWith("fine:review:") || ref.startsWith("fine:doublebroker:");
  const truckId = kind === "claim" || companyWide ? null : truckOfRef(w, ref.startsWith("fine:") ? ref.slice(5) : ref);
  const e: MoneyEvent = { t: w.t, kind, fd, truckId, ref };
  if (kind === "fine") e.sub = ref.split(":")[1];
  // A delivery windows claim names its kind and its load (ref claim:{kind}:{load id}).
  if (kind === "claim" && ref.startsWith("claim:")) {
    const [, sub, load] = ref.split(":");
    e.sub = sub;
    e.loadId = Number(load);
  }
  if (kind === "breakdown" && truckId) {
    const t = w.trucks.find((x) => x.id === truckId)!;
    e.why = { condition: condition(w.cfg, t), odometer: t.odometer, ageMi: w.cfg.breakdowns.ageMi, defects: t.defects, mountainShare: t.legMiles > 0 ? t.legMountainMi / t.legMiles : 0, canRebuild: rebuildable(w.cfg, t) };
  }
  b.events.push(e);
  if (b.events.length > 200) b.events.splice(0, b.events.length - 200);
}

/** The menu system §2.4: told of each cost that leaves a watched company's cash (a SPENT line), for the cost chip. */
let costHook: ((w: World, c: Company, fd: number, line: (typeof SPENT)[number], ref: string) => void) | null = null;
export function onCost(f: typeof costHook): void {
  costHook = f;
}

function note(w: World, acct: string, other: string, fd: number, ref: string, inflow: boolean): void {
  const c = watched(w, acct);
  if (!c) return;
  const before = w.ledger.balance(acct) + (inflow ? -fd : fd);
  const b = booksOf(w, c, before);
  const line = lineOf(w, c, other, ref, inflow);
  b.open.flows[line] = (b.open.flows[line] ?? 0) + (inflow ? fd : -fd);
  if (!inflow) moneyEvent(w, b, other, ref, fd);
  // Page batch P13, item 4: the lease week's idle fuel (step.ts posts it to sink:idle_fuel at the day's end), kept per week.
  if (!inflow && other === "sink:idle_fuel") {
    const week = Math.floor(dayOfT(w, w.t) / 7);
    b.idleFuel = { week, fd: (b.idleFuel?.week === week ? b.idleFuel.fd : 0) + fd };
  }
  // Page batch P16, item 5: a lease minimum's charge at the week's close, by truck.
  const rent = !inflow && other === "sink:npc_lease" ? /^rent:(\d+)$/.exec(ref) : null;
  if (rent) (b.rentAt ??= {})[Number(rent[1])] = { t: w.t, fd };
  offCardNote(b.open, line, other, ref, inflow ? fd : -fd);
  // Page batch P32, item D: a capital call at a restart, beside the line it sits in (Moved between your companies).
  const call = capitalCallOf(ref);
  if (call && line === "between") (b.open.calls ??= []).push({ fd: inflow ? fd : -fd, withId: inflow ? call.otherId : call.woundUpId });
  // Page batch P15, item 3(c): the minute the books began, for a company seen from its first posting.
  const op = b.open.opening;
  if (op && op.t === w.t) {
    if (inflow && line === "capital") op.grantFd += fd;
    if (!inflow && (SPENT as readonly string[]).includes(line)) op.costs[line] = (op.costs[line] ?? 0) + fd;
    op.cashFd = w.ledger.balance(acct);
  }
  if (!inflow && fd > 0 && costHook && (SPENT as readonly string[]).includes(line)) costHook(w, c, fd, line as (typeof SPENT)[number], ref);
}

/** Page batch P14, item 1: a posting no load's pay card counts, by kind (OffCard), beside its line. `signed`: + into cash. */
function offCardNote(o: Open, line: BookLine, other: string, ref: string, signed: number): void {
  const off = offOf(o);
  if (other === "sink:idle_fuel") off.idleFuelFd -= signed;
  // Page batch P15, item 3(b): the Taxes line by part, and every Spent line's part on a delivered load's refs.
  if (line === "taxes") {
    const by = (off.taxBy ??= {});
    const k = ON_CARD.test(ref) ? "cards" : tagOf(other);
    by[k] = (by[k] ?? 0) - signed;
  }
  if ((SPENT as readonly string[]).includes(line) && ON_CARD.test(ref)) {
    const on = (off.onCard ??= {});
    on[line] = (on[line] ?? 0) - signed;
  }
  if ((EARNED as readonly string[]).includes(line)) {
    if (line === "loads" || line === "detention") return;
    if (line === "fees") off.costs.fees = (off.costs.fees ?? 0) - signed;
    else off.income[line] = (off.income[line] ?? 0) + signed;
    return;
  }
  if (!(SPENT as readonly string[]).includes(line) || ON_CARD.test(ref)) return;
  const kind =
    other === "sink:idle_fuel"
      ? "idleFuel"
      : other === "sink:per_diem"
        ? ref.startsWith("bus:") ? "bus" : "perDiem"
        : RUN_REF.test(ref)
          ? "runs"
          : line === "lessor" && /^rent:\d+$/.test(ref)
            ? "minimumShort"
            : line;
  off.costs[kind] = (off.costs[kind] ?? 0) - signed;
}

/**
 * Each hour: the loads a player's brokerage has taken on (a load whose broker it is), by the game minute first seen, for
 * the menu system's brokerage stage (the producer, 2026-11-14; display only). Kept 30 days.
 */
function brokeredOf(w: World, c: Company, b: CompanyBooks): void {
  if (c.role !== "broker") return;
  const m = (b.brokered ??= new Map());
  // The player's long runs, item 4 (the office at 0 loads moved, 31 offers waiting): a load counts once a carrier has
  // booked it, not while it's an offer held for the brokerage or a posting nobody took.
  for (const l of w.loads.values()) if (l.brokerId === c.id && l.status !== "open" && !l.hold && !m.has(`load:${l.id}`)) m.set(`load:${l.id}`, w.t);
  const keep = w.t - 30 * w.cfg.time.gameMinutesPerDay;
  for (const [k, t] of m) if (t < keep) m.delete(k);
}

/** A brokerage's loads taken on in the trailing `days` game days (the menu system's brokerage stage). */
export function brokeredLoads(w: World, c: Company, days = 30): number {
  const m = BOOKS.get(w)?.byCompany.get(c.id)?.brokered;
  if (!m) return 0;
  const from = w.t - days * w.cfg.time.gameMinutesPerDay;
  let n = 0;
  for (const t of m.values()) if (t >= from) n++;
  return n;
}

/**
 * The player round of 2026-11-24 (item 2): the figures of a truck the lender took (purchaseLoans.ts seize), read from the
 * postings seize makes while its loan still reads "defaulted": the truck's value (read as seize read it, before it's
 * detached), what the loan owed, what came back over the loan (`seized:`), the stake that came back or was kept, and the
 * cash taken (closePurchaseLoan, `loan:`). The repossession sheet reads it; nothing in the world does.
 */
export interface Seizure {
  loanId: number;
  truckId: number;
  t: number;
  valueFd: number;
  owedFd: number;
  overFd: number;
  stakeBackFd: number;
  stakeKeptFd: number;
  cashTakenFd: number;
}
const SEIZED = new WeakMap<World, Map<number, Seizure>>();
keepNote("books.seized", SEIZED);
export const seizureOf = (w: World, loanId: number): Seizure | null => SEIZED.get(w)?.get(loanId) ?? null;

function noteSeizure(w: World, from: string, to: string, fd: number, ref: string): void {
  const m = /^(seized|loan):(\d+)$/.exec(ref);
  if (!m) return;
  const loan = w.purchaseLoans[Number(m[2]) - 1];
  if (!loan || loan.status !== "defaulted" || loan.truckId === 0) return;
  const acct = companyAccount(loan.borrowerId);
  const stake = loanStakeAccount(loan.id);
  const over = m[1] === "seized" && from === "faucet:npc_finance" && to === acct;
  const fromStake = m[1] === "loan" && from === stake && (to === acct || to === "sink:loan_principal");
  const fromCash = m[1] === "loan" && from === acct && to === "sink:loan_principal";
  if (!over && !fromStake && !fromCash) return;
  const truck = w.trucks[loan.truckId - 1];
  if (!truck || truck.companyId !== loan.borrowerId) return;
  let map = SEIZED.get(w);
  if (!map) SEIZED.set(w, (map = new Map()));
  let s = map.get(loan.id);
  if (!s || s.t !== w.t) {
    // seize has set the loan's principal to what the truck's value didn't cover: what's left plus the value when the
    // value fell short; else the value less what came back over the loan.
    const valueFd = truckValue(w, truck);
    const left = loan.principalFd;
    s = { loanId: loan.id, truckId: truck.id, t: w.t, valueFd, owedFd: left > 0.01 ? left + valueFd : valueFd - (over ? fd : 0), overFd: 0, stakeBackFd: 0, stakeKeptFd: 0, cashTakenFd: 0 };
    map.set(loan.id, s);
  }
  if (over) s.overFd += fd;
  else if (fromStake && to === acct) s.stakeBackFd += fd;
  else if (fromStake) s.stakeKeptFd += fd;
  else s.cashTakenFd += fd;
}

/**
 * Starts the books on a new world (game.ts newWorld): wraps the ledger's post with a reader. It never throws into the
 * engine: a fault in the books is the page's, never the world's.
 */
export function watchBooks(w: World, from: BooksState | null = null): void {
  if (BOOKS.has(w)) return;
  // A world restored from a local cut (cuts.ts) takes back the books the replay had built to then.
  BOOKS.set(w, from ?? { byCompany: new Map(), sinceT: w.t });
  const ledger = w.ledger;
  const post = ledger.post.bind(ledger);
  ledger.post = (t, from, to, amountFd, ref, mode) => {
    if (amountFd > 0)
      try {
        noteSeizure(w, from, to, Math.round(amountFd * 100) / 100, ref);
      } catch (e) {
        console.error(e);
      }
    const r = post(t, from, to, amountFd, ref, mode);
    if (amountFd > 0)
      try {
        const fd = Math.round(amountFd * 100) / 100;
        if (from.startsWith("co:")) note(w, from, to, fd, ref, false);
        if (to.startsWith("co:")) note(w, to, from, fd, ref, true);
        if (to === "sink:broker_falloff" && ref.startsWith("load:")) noteFallOff(w, Number(ref.slice(5)), fd);
      } catch (e) {
        console.error(e);
      }
    return r;
  };
  // token.settlementFee's refund (ledger.unburn): it nets the settlement line, as the fee's own entry.
  const unburn = ledger.unburn.bind(ledger);
  ledger.unburn = (t, to, amountFd, lockedFd, ref) => {
    const r = unburn(t, to, amountFd, lockedFd, ref);
    if (r > 0)
      try {
        note(w, to, "sink:trade_burn", -Math.round(r * 100) / 100, ref, false);
      } catch (e) {
        console.error(e);
      }
    return r;
  };
}

/** After each game hour (TestGame.stepHour, LiveWorld.advance): the miles, and the month close once the engine has written it. */
/**
 * Page batch P17, items 1(d) and 8: other page memories read once an hour, after the engine's hour (limitsui.ts registers
 * its own). Page state only: nothing here is written to the world.
 */
const HOUR_HOOKS: ((w: World) => void)[] = [];

/** The fall-off charges the ledger took since the last hour's hooks ran, by load (board.ts giveUp); emptied once they have. */
const FALL_OFFS = new WeakMap<World, Map<number, number>>();
function noteFallOff(w: World, loadId: number, fd: number): void {
  let m = FALL_OFFS.get(w);
  if (!m) FALL_OFFS.set(w, (m = new Map()));
  m.set(loadId, (m.get(loadId) ?? 0) + fd);
}
/** What a lost load's broker was charged this hour, or undefined where none was. For an hour's hooks (afterHour). */
export const fallOffPaid = (w: World, loadId: number): number | undefined => FALL_OFFS.get(w)?.get(loadId);

export const afterHour = (f: (w: World) => void): void => {
  if (!HOUR_HOOKS.includes(f)) HOUR_HOOKS.push(f);
};

export function booksAfterHour(w: World): void {
  numberTrucks(w); // client batch 8a: each truck's number, given once (trucknos.ts)
  for (const f of HOUR_HOOKS) {
    try {
      f(w);
    } catch (e) {
      console.error(e);
    }
  }
  FALL_OFFS.get(w)?.clear();
  const wb = BOOKS.get(w);
  if (!wb) return;
  try {
    for (const [id, b] of wb.byCompany) {
      const c = w.companies[id - 1]!;
      for (const t of w.trucksByCompany.get(c.id) ?? []) milesOf(b, t);
      brokeredOf(w, c, b);
      takenOf(w, c, b);
      const closed = c.lastMonth?.closedDay ?? null;
      if (closed === null || closed === b.mark) continue;
      b.mark = closed;
      const cashEnd = w.ledger.balance(companyAccount(c.id));
      const owedEnd = owedTo(w, c);
      const earlier = new Set(b.open.owedIdsStart ?? []);
      const owedEarlierEnd = w.receivables.reduce((s, r) => (r.payeeId === c.id && r.holder === c.id && earlier.has(r.id) ? s + r.amountFd : s), 0);
      const goodsOwedEnd = goodsOwed(w, c);
      const payEnd = owedBy(w, c);
      b.closed.push({ ...b.open, closedDay: closed, cashEnd, owedEnd, owedEarlierEnd: b.open.owedIdsStart ? owedEarlierEnd : undefined, goodsOwedEnd, payEnd, loads: c.lastMonth!.loads, onTime: c.lastMonth!.onTime, drawEnd: c.ownerDrawFd });
      if (b.closed.length > 24) b.closed.shift();
      b.open = { fromDay: closed, cashStart: cashEnd, owedStart: owedEnd, goodsOwedStart: goodsOwedEnd, payStart: payEnd, flows: {}, loadedMi: 0, emptyMi: 0, drawStart: c.ownerDrawFd, taken: 0, takenLoansFd: 0, owedIdsStart: owedIds(w, c), offCard: { costs: {}, income: {}, cardDrawFd: 0, idleFuelFd: 0 } };
    }
  } catch (e) {
    console.error(e);
  }
}

/**
 * Client batch 8a item 19: a purchase loan of the company's that closed this hour with its truck retired from the
 * company was the lender taking the truck (purchaseLoans.ts seize); the month counts the truck and what the loan owed.
 * A loan repaid, or closed by a sale (the truck goes on to its buyer), isn't one.
 */
function takenOf(w: World, c: Company, b: CompanyBooks): void {
  for (const loan of w.purchaseLoans) {
    if (loan.borrowerId !== c.id) continue;
    const was = b.loans.get(loan.id);
    const open = loan.status === "active" || loan.status === "defaulted";
    if (was && (was.status === "active" || was.status === "defaulted") && !open) {
      const t = was.truckId ? w.trucks[was.truckId - 1] : undefined;
      if (t && t.status === "retired") {
        // Client batch 8b (the writer's flag 3): a seizure in the same weekly step as the miss that defaulted it comes
        // after that week's interest is added (purchaseLoans.ts), so the owed matches the lender's notice.
        const k = w.cfg.equipmentFinance.purchase;
        const interest = loan.missed > was.missed ? was.owedFd * (loan.weeklyRate + (k.risk.enabled ? riskPremium(w, c).rate : 0)) : 0;
        b.open.taken = (b.open.taken ?? 0) + 1;
        b.open.takenLoansFd = (b.open.takenLoansFd ?? 0) + was.owedFd + interest;
      }
    }
    if (open) b.loans.set(loan.id, { status: loan.status, owedFd: loan.principalFd, truckId: loan.truckId, missed: loan.missed });
    else b.loans.delete(loan.id);
  }
}

/**
 * dispatcher.limits (ruling 1, rule 5): a delivered load's pay-card Profit, in whole FD, into the open month's split by who
 * booked it. The page calls it at each delivery (hear.ts), a replay's included, so the month line is the sum of the
 * month's pay cards. Nothing for a company the books don't watch.
 */
export function noteDelivered(w: World, companyId: number, by: "dispatcher" | "owner", profitFd: number, card: { rentFd: number; drawFd: number; rows?: { fuel: number; upkeep: number; tolls: number; driver: number; lessor?: number } } | null = null): void {
  const b = BOOKS.get(w)?.byCompany.get(companyId);
  if (!b) return;
  const x = (b.open.delivered ??= { dispatcher: { loads: 0, profitFd: 0 }, owner: { loads: 0, profitFd: 0 } });
  x[by].loads++;
  x[by].profitFd += Math.round(profitFd);
  // Page batch P14, item 1: the card's own minimum part (it adds it back above Profit) and its pay row, in whole FD.
  if (card) {
    const off = offOf(b.open);
    if (card.rentFd !== 0) off.costs.minimum = (off.costs.minimum ?? 0) + card.rentFd;
    off.cardDrawFd += card.drawFd;
    // Page batch P15, item 3(b): the card's own cost rows, in its whole FD.
    if (card.rows) {
      const first = off.cardRows === undefined;
      const r = (off.cardRows ??= { fuel: 0, upkeep: 0, tolls: 0, driver: 0 });
      r.fuel += card.rows.fuel;
      r.upkeep += card.rows.upkeep;
      r.tolls += card.rows.tolls;
      r.driver += card.rows.driver;
      // Page batch P17, item 7: the card's lessor row as it showed it (rolling.ts lessorRowsOf: the share, or the part past
      // the week's minimum, 0 when all of it went there). A month whose first card came before this was kept has none.
      if (card.rows.lessor !== undefined && (first || r.lessor !== undefined)) r.lessor = (r.lessor ?? 0) + card.rows.lessor;
    }
  }
}

/** The hour's miles, loaded or empty by what the truck was doing as the hour began. */
function milesOf(b: CompanyBooks, t: Truck): void {
  const was = b.odo.get(t.id);
  const loaded = t.status === "loaded";
  // Client batch 8a item 20: an ordered truck handed over in place of the lessor's keeps the id but brings its own
  // odometer (dealer.ts handOver); that jump is the truck's past, not the month's miles. A new truck starts the count.
  const same = was !== undefined && was.built === t.builtDay && was.lease === t.lease && was.tier === t.tier;
  if (was && same) {
    const d = t.odometer - was.odo;
    if (d > 0) {
      if (was.loaded) b.open.loadedMi += d;
      else b.open.emptyMi += d;
    }
  }
  b.odo.set(t.id, { odo: t.odometer, loaded, built: t.builtDay, lease: t.lease, tier: t.tier });
}

/** Empty miles the books have counted for the company in all (closed months and the open one), item 60's "while away". */
export function emptyMilesSoFar(w: World, c: Company): number {
  const b = BOOKS.get(w)?.byCompany.get(c.id);
  if (!b) return 0;
  return b.closed.reduce((s, m) => s + m.emptyMi, 0) + b.open.emptyMi;
}

/** The company's closed months, newest first. */
export function closedMonths(w: World, c: Company): MonthBooks[] {
  return [...(BOOKS.get(w)?.byCompany.get(c.id)?.closed ?? [])].reverse();
}
/**
 * Page batch P13, item 4: the diesel the company's idle trucks have burned this lease week so far (days 0 to 6, 7 to 13, ...:
 * the week the lease minimum closes), in FD; 0 when none has.
 */
export function idleFuelWeek(w: World, c: Company): number {
  const x = BOOKS.get(w)?.byCompany.get(c.id)?.idleFuel;
  return x && x.week === Math.floor(dayOfT(w, w.t) / 7) ? x.fd : 0;
}
/**
 * Page batch P16, item 5: a truck's lease minimum charge at the week's close at `closeT` (the FD it took from cash), or null
 * when the books saw none then (the week's lessor shares paid it all, or it billed nothing).
 */
/** Page batch P16, item 5: whether the books were reading the ledger before the game minute `t` (watchBooks' sinceT). */
export const booksSawT = (w: World, t: number): boolean => {
  const since = BOOKS.get(w)?.sinceT;
  return since !== undefined && since < t;
};
export function rentChargedAt(w: World, c: Company, truckId: number, closeT: number): number | null {
  const x = BOOKS.get(w)?.byCompany.get(c.id)?.rentAt?.[truckId];
  return x && x.t === closeT ? x.fd : null;
}
/** The month so far (what "This week" and the chip may read), or null before the company's first posting. */
export function openMonth(w: World, c: Company): Open | null {
  return BOOKS.get(w)?.byCompany.get(c.id)?.open ?? null;
}
/** R9's money events at or over guard.newsFd, newest first, since a game minute. */
export function moneyEvents(w: World, c: Company, sinceT: number, minFd = w.cfg.guard.newsFd): MoneyEvent[] {
  return (BOOKS.get(w)?.byCompany.get(c.id)?.events ?? []).filter((e) => e.t >= sinceT && e.fd >= minFd).reverse();
}

export interface MonthReport {
  closedDay: number;
  fromDay: number;
  earned: { line: (typeof EARNED)[number]; fd: number }[];
  spent: { line: (typeof SPENT)[number]; fd: number }[];
  earnedFd: number;
  spentFd: number;
  keptFd: number;
  /** Why cash moved differently, in order: the start, kept, then each other movement, to the close. */
  cashStart: number;
  /** Invoices raised this month still owed at the close, less those of earlier months paid in it (− in the sum). */
  owedChange: number;
  /**
   * Item 15: owedChange in its two parts, when the month kept them: this month's invoices still unpaid at the close
   * (`owedNew`, out of cash: − in the path) and earlier months' paid in it (`owedEarlierPaid`, + in the path).
   * owedChange = owedNew − owedEarlierPaid.
   */
  owedNew?: number;
  owedEarlierPaid?: number;
  /** Bills the company owes at the close not yet paid, less earlier ones paid (+ in the sum). */
  payChange: number;
  moved: { line: (typeof MOVED)[number]; fd: number }[];
  cashEnd: number;
  loads: number;
  onTimePct: number | null;
  loadedMi: number;
  allMi: number;
  /** labor.owner.drawStays: the owner's draw as the driver this month, priced in break-even but kept in cash (so in kept). */
  drawFd: number;
  /** Client batch 8a item 19: trucks the lender took this month, and what their loans owed then. */
  taken: number;
  takenLoansFd: number;
  /** dispatcher.limits: the month's deliveries and their pay cards' Profit, the dispatcher's beside the owner's; absent with the switch off. */
  delivered?: DeliveredSplit;
  /** Page batch P14, item 1: what no load's pay card carried, beside the books (OffCard); absent on a month kept before it. */
  offCard?: OffCard;
  /** Page batch P14, item 1: of the Fuel row, the diesel burned idle or resting (0 on a month kept before it). */
  idleFuelFd: number;
  /** Page batch P15, item 3(c): the minute the books began, in a company's first month (Open.opening); absent otherwise. */
  opening?: Opening;
  /** Page batch P32, item D: the month's capital calls (Open.calls), within its Moved between your companies row; absent with none. */
  calls?: CapitalCall[];
}

/**
 * A month as its report reads it. Earned's loads are the cash in for loads plus the change in what's owed (so a load
 * delivered on the 30th and paid on the 5th counts in the month it was delivered); a brokerage's carrier pay likewise
 * with what it owes. Kept = earned − spent; cash at the start + kept − the owed change + the payable change + every
 * other movement = cash at the close, to the cent.
 */
/** Whole numbers summing to `total`, each the floor of its value or one more (largest remainder). */
function apportion(xs: number[], total: number): number[] {
  const out = xs.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  // By the remainder each gave up, largest first to add, smallest first to take back.
  const byRem = xs.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; left > 0 && byRem.length; k++, left--) out[byRem[k % byRem.length]!.i]!++;
  for (let k = byRem.length - 1; left < 0 && byRem.length; k--, left++) out[byRem[((k % byRem.length) + byRem.length) % byRem.length]!.i]!--;
  return out;
}

/**
 * A month as the screen shows it, in whole FD that add up as shown (QA item 8: the rows came to 1 FD short of Kept, each
 * row rounded alone). Earned and spent are their totals rounded; Kept is earned less spent; the rows of each part share
 * its total by largest remainder; the cash path's rows share what's left between cash at the start and at the close.
 * Every screen that quotes the month (the report, the month-close line, the return card) reads these.
 */
export function shownReport(r: MonthReport): MonthReport {
  const earnedFd = Math.round(r.earnedFd);
  const spentFd = Math.round(r.spentFd);
  const keptFd = earnedFd - spentFd;
  const part = <T extends { fd: number }>(rows: T[], total: number): T[] => {
    const ints = apportion(
      rows.map((x) => x.fd),
      total,
    );
    return rows.map((x, i) => ({ ...x, fd: ints[i]! })).filter((x) => x.fd !== 0);
  };
  const earned = part(r.earned, earnedFd);
  const spent = part(r.spent, spentFd);
  const cashStart = Math.round(r.cashStart);
  const cashEnd = Math.round(r.cashEnd);
  // The cash path: −owed change, + payable change, + every other movement, to land on cash at the close.
  const path = apportion([-r.owedChange, r.payChange, ...r.moved.map((x) => x.fd)], cashEnd - cashStart - keptFd);
  const moved = r.moved.map((x, i) => ({ ...x, fd: path[i + 2]! })).filter((x) => x.fd !== 0);
  // Item 15: the two parts in whole FD that still net to the path's owed change.
  const owedChange = -path[0]!;
  const owedEarlierPaid = r.owedEarlierPaid === undefined ? undefined : Math.round(r.owedEarlierPaid);
  const owedNew = owedEarlierPaid === undefined ? undefined : owedChange + owedEarlierPaid;
  return { ...r, earned, spent, earnedFd, spentFd, keptFd, cashStart, cashEnd, owedChange, owedNew, owedEarlierPaid, payChange: path[1]!, moved, drawFd: Math.round(r.drawFd), idleFuelFd: Math.round(r.idleFuelFd) };
}

export function monthReport(m: MonthBooks): MonthReport {
  const f = (k: BookLine) => m.flows[k] ?? 0;
  const owedChange = m.owedEnd - m.owedStart;
  const payChange = m.payEnd - m.payStart;
  // What's owed splits as the rows do: the market's unpaid paper for goods to Goods sold, the rest to Loads delivered.
  const goodsChange = m.goodsOwedEnd - m.goodsOwedStart;
  const owedRow = (line: BookLine) => (line === "loads" ? owedChange - goodsChange : line === "goods" ? goodsChange : 0);
  const earned = EARNED.map((line) => ({ line, fd: f(line) + owedRow(line) }));
  const spent = SPENT.map((line) => ({ line, fd: line === "carrierPay" ? -f(line) + payChange : -f(line) }));
  const earnedFd = earned.reduce((s, r) => s + r.fd, 0);
  const spentFd = spent.reduce((s, r) => s + r.fd, 0);
  const moved = MOVED.map((line) => ({ line, fd: f(line) }));
  return {
    closedDay: m.closedDay,
    fromDay: m.fromDay,
    earned: earned.filter((r) => Math.abs(r.fd) >= 0.5),
    spent: spent.filter((r) => Math.abs(r.fd) >= 0.5),
    earnedFd,
    spentFd,
    keptFd: earnedFd - spentFd,
    cashStart: m.cashStart,
    owedChange,
    owedNew: m.owedEarlierEnd === undefined ? undefined : m.owedEnd - m.owedEarlierEnd,
    owedEarlierPaid: m.owedEarlierEnd === undefined ? undefined : m.owedStart - m.owedEarlierEnd,
    payChange,
    moved: moved.filter((r) => Math.abs(r.fd) >= 0.5),
    cashEnd: m.cashEnd,
    loads: m.loads,
    onTimePct: m.loads > 0 ? m.onTime / m.loads : null,
    loadedMi: m.loadedMi,
    allMi: m.loadedMi + m.emptyMi,
    drawFd: Math.max(0, m.drawEnd - m.drawStart),
    taken: m.taken ?? 0,
    takenLoansFd: m.takenLoansFd ?? 0,
    ...(m.delivered ? { delivered: m.delivered } : {}),
    ...(m.offCard ? { offCard: m.offCard } : {}),
    idleFuelFd: m.offCard && !m.offCard.partial ? m.offCard.idleFuelFd : 0,
    ...(m.opening ? { opening: m.opening } : {}),
    ...(m.calls?.length ? { calls: m.calls } : {}),
  };
}
