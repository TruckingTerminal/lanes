/**
 * "Your money, further ahead" (ui/pro/AheadPro.tsx): a company's cash over the next 90 days from what is on its books already,
 * each part on its day: invoices and Reserve money coming in, the rent on trucks it has out on lease, its weekly bills, loan
 * payments, the weekly fee, the fuel tax on the miles already run, the yearly permit, and what a brokerage owes its carriers.
 * No load that isn't delivered is in it, and no cost a truck has yet to run up. The walk is its own, apart from Finance's
 * free 30 days (figures.ts cashPath), which takes a daily cost off as well and has no line for the fee. Beside it, and
 * called guesses: the cash over the next four weeks if each goes like a typical one of the last four (guessAhead), and what
 * the next truck would take and cost (nextTruckAhead). It reads the world, the books and the record, and writes nothing.
 *
 * A day's end settles in the engine's order (step.ts endOfDay): what is paid on a day lands as that day starts, so Monday's
 * invoice is in before Sunday night's bills; then the weekly check, the fee that falls due as the new day starts, the permit
 * and the fuel tax. So every item has the day the other screens give it (`day`) and the night it settles in (`night`).
 */
import type { TractorTier } from "@lanes/config";
import { companyAccount, dayOf, expectedRepairPerMile, feeFdFor, feeRecord, feeShut, feeWeekBill, feeWeekDays, fuelPrice, holdingCostApplies, leasedOut, locksOn, ownerDrawFd, ownsTruck, peekDiscount, samePerson, settlementShare, stakeDiscount, tripCost, type Company, type TruckSpec, type World } from "@lanes/engine";
import { STARTER_TRUCK } from "../breakeven.js";
import { leaseWeeklyMin } from "../confirmspecs.js";
import { nextWeeklyCheckDay, shownTrucks } from "../figures.js";
import { feeCarrier } from "../feeview.js";
import { openLoan } from "../finance.js";
import { fuelTaxSoFar, invoices, weekBills } from "../ledger.js";
import { flowsBetween, nextGoal, type Goal } from "../nexttruck.js";
import { paceHere } from "../server/money.js";
import { cashLine, haulFigures, recordReach } from "./readers.js";
import { recorderOf } from "./recorder.js";

/** How many nights ahead the picture goes, today's the first. */
export const AHEAD_DAYS = 90;

/** What an item is: money in first, then money out, in the order the fold lists them. */
export const AHEAD_KINDS = ["invoice", "reserve", "rent", "bills", "holding", "loan", "fee", "tax", "permit", "carriers"] as const;
export type AheadKind = (typeof AHEAD_KINDS)[number];

export interface AheadItem {
  kind: AheadKind;
  /** The game day it is due, as the other screens say it, and the day whose end it settles in. */
  day: number;
  night: number;
  /** In over 0, out under it. */
  fd: number;
  /** An invoice's id, or the truck a loan or a rent is on. */
  id?: number;
}

export interface Ahead {
  /** Cash now, and at the end of each day from today; `apart`: of its change since now, what the books' pace has no part of (guessAhead). */
  now: number;
  nights: { night: number; fd: number; apart: number }[];
  /** In the order they settle. */
  items: AheadItem[];
  /** The lowest it gets, and the day whose end it is; null: it is never lower than now. */
  low: { fd: number; night: number | null };
  end: number;
  /** The day the token launches, where that cuts the picture short: that night most of the FD a company holds is reset. */
  launch: number | null;
  /** The company pays a weekly fee that has no FD price now, so it is left out. */
  feeNoPrice: boolean;
  /** A loan in default: what it takes to restore it is the player's to choose, so it is left out. */
  defaulted: boolean;
}

/** Cash the month books file as moved, not as earned or spent (books.ts lineOf), and the permit, which no four weeks stand for. */
const APART: readonly AheadKind[] = ["fee", "reserve", "rent", "permit"];

const cents = (x: number): number => Math.round(x * 100) / 100;

/** The picture for a company; null for one being wound up, which has no weeks of its own ahead. */
export function moneyAhead(w: World, c: Company): Ahead | null {
  if (c.liquidatingSince !== null || c.retiredDay !== undefined || feeShut(w, c)) return null;
  const { cfg } = w;
  const today = dayOf(w.t, cfg);
  const launchDay = cfg.token.enabled && w.token.launchDay === null ? Math.round(cfg.token.betaYears * cfg.time.daysPerSeason) : Infinity;
  // The launch's own night is left out: it resets the cash.
  const last = Math.min(today + AHEAD_DAYS - 1, launchDay - 2);
  const byNight = new Map<number, AheadItem[]>();
  const add = (i: AheadItem): void => {
    const night = Math.max(today, i.night);
    if (night > last || Math.abs(i.fd) < 0.005) return;
    (byNight.get(night) ?? byNight.set(night, []).get(night)!).push({ ...i, night });
  };

  for (const r of invoices(w, c)) add({ kind: "invoice", day: r.dueDay, night: r.dueDay - 1, fd: r.amountFd, id: r.id });
  for (const r of c.reserveOut ?? []) add({ kind: "reserve", day: r.day, night: r.day - 1, fd: r.fd });
  for (const r of w.receivables) if (r.payer === c.id && r.holder !== c.id) add({ kind: "carriers", day: r.dueDay, night: r.dueDay - 1, fd: -r.amountFd });

  // The fee (fees.ts feesDay): a bill unpaid is taken tonight, then each week's as its day starts, from credit first. This
  // week's is on the most trucks run in it so far; the later ones on today's.
  let feeNoPrice = false;
  const bill = feeCarrier(w, c) === c ? feeWeekBill(w, c) : null;
  if (bill) {
    const r = feeRecord(w, c);
    const fee = (day: number, night: number, usd: number): void => {
      if (!(usd > 0.005)) return;
      const fd = feeFdFor(w, usd);
      if (Number.isFinite(fd)) add({ kind: "fee", day, night, fd: -fd });
      else feeNoPrice = true;
    };
    fee(today, today, r?.dueUsd ?? 0);
    let credit = r?.credit ?? 0;
    const first = r?.next ?? Math.max(c.createdDay, today) + feeWeekDays(w);
    for (let day = first; day - 1 <= last; day += feeWeekDays(w)) {
      const usd = (day === first ? bill.peak : bill.today).usd;
      const used = Math.min(credit, usd);
      credit -= used;
      fee(day, day - 1, cents(usd - used));
    }
  }

  // The yearly permit (world.ts payPermits), on the last night of a game year; a brokerage wound down renews none.
  const year = cfg.time.daysPerSeason;
  if (!cfg.seasonClose.enabled && !(c.role === "broker" && c.partnerId !== undefined && c.stakedFd < 0.01)) {
    const night = (Math.floor(today / year) + 1) * year - 1;
    add({ kind: "permit", day: night, night, fd: -(c.role === "broker" ? cfg.permits.brokerLicenseRenewalFd : cfg.permits.carrierAuthorityFd) });
  }
  // The fuel tax on the gallons burned this month so far, and not a guess at the rest.
  const tax = fuelTaxSoFar(w, c);
  if (tax) {
    const night = Math.round(tax.closesT / cfg.time.gameMinutesPerDay) - 1;
    add({ kind: "tax", day: night, night, fd: -cents(tax.fd) });
  }

  // The weekly check's own figures, which don't hang on the cash there is then.
  const week = weekBills(w, c);
  const row = (k: string): number => week.rows.find((r) => r.kind === k)?.fd ?? 0;
  const flat = week.rows.reduce((s, r) => s + (r.kind === "holding" || r.kind === "leaseMinimum" ? 0 : r.fd), 0);
  // What the engine counts as spending of it (Ledger.outflowCents): a rent paid to another company and the pool's insurance aren't.
  const unspent = row("leaseIn") + (c.insurance.writer === "pool" ? row("insurance") : 0);
  const ef = cfg.equipmentFinance;
  const loans = [
    ...w.finance.loans.filter((l) => l.borrowerId === c.id && l.status === "active").map((l) => ({ truckId: l.truckId, left: l.principalFd, step: l.originalFd / ef.termWeeks, rate: ef.weeklyRate, spends: false })),
    ...w.purchaseLoans.filter((l) => l.borrowerId === c.id && l.status === "active").map((l) => ({ truckId: l.truckId, left: l.principalFd, step: l.originalFd / l.termWeeks, rate: l.weeklyRate, spends: true })),
  ];
  const out = w.trucks.filter((t) => t.lessorId === c.id && t.status !== "retired" && leasedOut(t));
  const firstCheck = nextWeeklyCheckDay(w);

  const acct = companyAccount(c.id);
  const now = w.ledger.balance(acct);
  const weeks = [...c.weeklySpend];
  let spent = (w.ledger.outflowCents(acct) - c.lastOutflowCents) / 100;
  let fd = now;
  let apart = 0;
  const nights: Ahead["nights"] = [];
  const items: AheadItem[] = [];
  const settle = (i: AheadItem): void => {
    if (Math.abs(i.fd) < 0.005) return;
    items.push(i);
    fd += i.fd;
    if (APART.includes(i.kind)) apart += i.fd;
  };
  for (let night = today; night <= last; night++) {
    const due = byNight.get(night) ?? [];
    const paper = (i: AheadItem): boolean => i.kind === "invoice" || i.kind === "reserve" || i.kind === "carriers";
    for (const i of due) if (paper(i)) settle(i);
    if (night >= firstCheck && (night - firstCheck) % 7 === 0) {
      // A truck out on lease pays its rent at each check until its shortest term is up; it can come back any day after that.
      for (const t of out) if (night + 1 <= t.leaseMinUntilDay) settle({ kind: "rent", day: night, night, fd: cents(t.leaseWeekFd * (1 - (samePerson(w, c.id, t.companyId) ? 0 : settlementShare(cfg)))), id: t.id });
      const bills = flat + (night === firstCheck ? row("leaseMinimum") : week.leaseMinimumFd);
      settle({ kind: "bills", day: night, night, fd: -bills });
      spent += bills - unspent;
      // The books file those two as moved as well.
      apart -= unspent;
      for (const l of loans) {
        if (!(l.left > 0.01)) continue;
        const pay = Math.min(l.left, l.step) + l.left * l.rate;
        l.left -= Math.min(l.left, l.step);
        settle({ kind: "loan", day: night, night, fd: -cents(pay), id: l.truckId });
        if (l.spends) spent += pay;
      }
      // The holding cost (solvency.ts chargeHoldingCost), on the cash this picture has by then.
      weeks.push(spent);
      if (weeks.length > cfg.seasonClose.workingCapitalWeeks) weeks.shift();
      spent = 0;
      const over = fd - Math.max(cfg.holdingCost.minProtectedFd, weeks.reduce((a, b) => a + b, 0));
      // No spending itself (ledger.ts NOT_SPENDING).
      if (holdingCostApplies(w) && c.role !== "holder" && over > 0) settle({ kind: "holding", day: night, night, fd: -cents(over * cfg.holdingCost.weeklyRate) });
    }
    for (const i of due) {
      if (paper(i)) continue;
      settle(i);
      spent += i.kind === "fee" ? -i.fd * cfg.token.fees.burnShare : -i.fd;
    }
    nights.push({ night, fd, apart });
  }
  let low: Ahead["low"] = { fd: now, night: null };
  for (const n of nights) if (n.fd < low.fd - 0.005) low = { fd: n.fd, night: n.night };
  return { now, nights, items, low, end: fd, launch: last < today + AHEAD_DAYS - 1 ? launchDay : null, feeNoPrice, defaulted: w.purchaseLoans.some((l) => l.borrowerId === c.id && l.status === "defaulted") };
}

/** The guesses rest on the last four full weeks, and the one on the cash covers the next four, in days. */
export const WEEKS4 = 28;

/**
 * Whether the company has four full weeks behind it on record (its first day is a part of one), and else the first day it
 * will (`day`). `gap`: a day inside them, or the one they start from, has no record, and the first day that doesn't matter.
 * Null for a brokerage: the recorder keeps a carrier's own days alone.
 */
export function fourWeeks(w: World, c: Company): { ready: boolean; day: number; gap: number | null } | null {
  const rec = recorderOf(w);
  const own = rec?.own.get(c.id);
  if (!rec || !own) return null;
  const today = dayOf(w.t, w.cfg);
  const from = Math.max(recordReach(rec, today, WEEKS4, w.cfg.time.gameMinutesPerDay, c.createdDay).from, paceHere(w, c).since ?? 0);
  const day = from + WEEKS4 + 1;
  const kept = new Set(cashLine(own).days.map((d) => d.day));
  let gap: number | null = null;
  for (let d = Math.max(from, today - WEEKS4 - 1); d < today; d++) if (!kept.has(d)) gap = d + WEEKS4 + 2;
  return { ready: today >= day, day, gap };
}

/** One of the four weeks: its days (`to` the day after its last), what it brought, and whether it counts. */
export interface GuessWeek {
  from: number;
  to: number;
  fd: number;
  use: "counts" | "best" | "worst";
}
export interface Guess {
  /** Cash at the end of each of the next four weeks' nights, or of the picture's where it is shorter, and at the last. */
  nights: { night: number; fd: number }[];
  end: number;
  /** The last four weeks, oldest first, and the typical one: the average of the two that are left without the best and the worst. */
  weeks: GuessWeek[];
  weekFd: number;
  /** Taken off at the weekly checks, and what goes in on its own day, over those nights. */
  holdingFd: number;
  apartFd: number;
}

/** The places of four figures, or fewer, that are neither the highest nor the lowest. */
function middle(xs: readonly number[]): { at: number[]; best: number; worst: number } {
  const by = xs.map((_, i) => i).sort((a, b) => xs[a]! - xs[b]! || a - b);
  return xs.length > 2 ? { at: by.slice(1, -1), best: by.at(-1)!, worst: by[0]! } : { at: by, best: -1, worst: -1 };
}
const typical = (xs: readonly number[]): number => {
  const { at } = middle(xs);
  return at.reduce((s, i) => s + xs[i]!, 0) / Math.max(1, at.length);
};

/**
 * The guess: the cash over the next four weeks if each goes like a typical one of the last four. A week is what the books
 * kept in cash (nexttruck.ts flowsBetween, as Money's pace counts it) and how much more the company was owed at its end than
 * at its start, net of what it owed: an invoice pays a month after its load, so the cash alone reads a company whose first
 * invoices are still out as losing money when it isn't. The best of the four and the worst are left out, so one big bill or
 * one lucky load hardly tells. The invoices, bills and loan payments on the books are such weeks' own, so none is added
 * again; what the books file as moved (Ahead.nights' `apart`) goes in on its day. The holding cost grows with the cash, so a
 * week is counted before it, and each check to come takes it on this line's own cash. Null before the four weeks are on
 * record, and with a day missing in them.
 */
export function guessAhead(w: World, c: Company, a: Ahead): Guess | null {
  const on = fourWeeks(w, c);
  if (!on?.ready || on.gap !== null) return null;
  const { cfg } = w;
  const now = w.t / cfg.time.gameMinutesPerDay;
  const today = dayOf(w.t, cfg);
  const days = new Map(cashLine(recorderOf(w)!.own.get(c.id)!).days.map((d) => [d.day, d]));
  const owed = (day: number): number => days.get(day)!.owedTo - days.get(day)!.owedBy;
  const check = nextWeeklyCheckDay(w);
  // The year's permit, where a week holds one: the next is a year off, or on the picture's own night.
  const turned = Math.floor(today / cfg.time.daysPerSeason) * cfg.time.daysPerSeason;
  const had = [4, 3, 2, 1].map((k) => {
    const [from, to] = [today - 7 * k, today - 7 * (k - 1)];
    const f = flowsBetween(w, c, from, to);
    const permit = !cfg.seasonClose.enabled && turned > from && turned <= to && turned > c.createdDay ? cfg.permits.carrierAuthorityFd : 0;
    // The week's one check, `k - 1` or `k` back from the one to come.
    const night = check - 7 * Math.ceil((check - to + 1) / 7);
    return { from, to, fd: (f ? f.inFd - f.outFd : 0) + owed(to - 1) - owed(from - 1) + permit + heldThen(w, c, days.get(night)!.cash, Math.round((check - night) / 7) - 1) };
  });
  const mid = middle(had.map((x) => x.fd));
  const weeks = had.map((x, i): GuessWeek => ({ ...x, use: i === mid.best ? "best" : i === mid.worst ? "worst" : "counts" }));
  const weekFd = typical(had.map((x) => x.fd));
  // Working capital, which the holding cost leaves alone, is the spending of the last weeks: the ones to come spend as a typical one did.
  const spends = [...c.weeklySpend];
  const spend = typical(spends.slice(-4));
  const holds = holdingCostApplies(w) && c.role !== "holder";
  let holdingFd = 0;
  const nights = a.nights.slice(0, WEEKS4).map(({ night, apart }) => {
    const fd = a.now + (weekFd * (night + 1 - now)) / 7 + apart - holdingFd;
    if (!holds || night < check || (night - check) % 7 !== 0) return { night, fd };
    spends.push(spend);
    if (spends.length > cfg.seasonClose.workingCapitalWeeks) spends.shift();
    // Before the fee and the permit of the same night.
    const late = a.items.reduce((s, i) => s + (i.night === night && (i.kind === "fee" || i.kind === "permit") ? i.fd : 0), 0);
    const cost = Math.max(0, cents((fd - late - Math.max(cfg.holdingCost.minProtectedFd, spends.reduce((x, y) => x + y, 0))) * cfg.holdingCost.weeklyRate));
    holdingFd += cost;
    return { night, fd: fd - cost };
  });
  return { nights, end: nights.at(-1)?.fd ?? a.now, weeks, weekFd, holdingFd, apartFd: a.nights[nights.length - 1]?.apart ?? 0 };
}

/**
 * About what the holding cost took at a check `back` checks before the last one, from the cash that day ended with
 * (`cashFd`): the books keep it with other taxes, so it is worked out again by the engine's rule (solvency.ts
 * chargeHoldingCost). The spending behind a check is the company's own week by week; of the weeks it no longer keeps, each
 * counts as one of those it does.
 */
function heldThen(w: World, c: Company, cashFd: number, back: number): number {
  if (!holdingCostApplies(w) || c.role === "holder") return 0;
  const n = w.cfg.seasonClose.workingCapitalWeeks;
  const kept = c.weeklySpend.slice(0, Math.max(0, c.weeklySpend.length - back));
  const sum = kept.reduce((s, x) => s + x, 0);
  const lost = c.weeklySpend.length < n || !kept.length ? 0 : n - kept.length;
  const over = cashFd - Math.max(w.cfg.holdingCost.minProtectedFd, sum + (lost * sum) / Math.max(1, kept.length));
  const r = w.cfg.holdingCost.weeklyRate;
  return over > 0 ? (over * r) / (1 - r) : 0;
}

/** A week's cost of a truck by its parts, each a figure of the page's or the engine's own; 0 for a part it has none of. */
export interface TruckWeek {
  /** The first week's loan payment, or the lessor's share of a week's loads (at least its minimum). */
  pay: number;
  /** The company's own policy, which has every truck on it but the lessor's first one; and cover on what the company owns. */
  liability: number;
  cover: number;
  upkeep: number;
  fd: number;
}
export interface NextTruck {
  goal: Goal;
  tier: TractorTier;
  /** Its whole price with the taxes on it, paid in cash. */
  costFd: number;
  /**
   * What one of the company's trucks made in a week of the last four, by the reader of "Trucks and people", with the lessor's
   * share of a leased truck's loads left in (`lessorFd` of it): a truck of the company's own keeps it.
   */
  profitFd: number;
  lessorFd: number;
  weeks: number | null;
  miles: number;
  /** The owner drives now, and this truck comes on top of the ones there are, so somebody has to be hired for one of them. */
  hire: boolean;
  buy: TruckWeek & { loanWeeks: number | null };
  /**
   * One like it from the lessor, where there are leases: a Workhorse, the only tractor the lessor has. `least`: the weekly
   * minimum is the more. "own": the lessor leases another only to a company with a truck of its own (capacity.ts leaseTruck).
   */
  lease: (TruckWeek & { least: boolean }) | "own" | null;
}

/**
 * The next truck Money is aiming for (`chosen`: the player's pick there): how many weeks it takes to earn its price back at
 * what the company's own trucks made, and about what it costs a week bought and leased, in the parts that differ. A string:
 * why there is none to work out.
 */
export function nextTruckAhead(w: World, c: Company, chosen: string | null): NextTruck | "ordered" | "room" | "none" {
  const n = nextGoal(w, c, chosen);
  const g = n.goal;
  if (n.ordered) return "ordered";
  if (g && g.kind !== "truck") return "room";
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  // The lessor's first truck goes back when the company buys one of its own (truckChoices).
  const swaps = fleet.some((t) => t.lease === "npc");
  const spec = g && shownTrucks(w, c, fleet[0]?.trailer ?? "van", swaps).find((x) => x.open === g.key)?.spec;
  if (!g?.need || !spec) return "none";
  const plan = g.need.plan;
  const f = haulFigures(recorderOf(w)!.own.get(c.id)!, dayOf(w.t, w.cfg), WEEKS4, "fleet").get(0);
  const week = (x: number): number => (f?.truckDays ? (x / f.truckDays) * 7 : 0);
  const [gross, loaded, miles] = [week(f?.gross ?? 0), week(f?.loadedMi ?? 0), week((f?.loadedMi ?? 0) + (f?.emptyMi ?? 0))];
  // `lessor`: what the profit has lost to the lessor's share; the part that paid a week's minimum is in the profit already.
  const lessorFd = (f?.perMile?.lessor ?? 0) * miles;
  const profitFd = week(f?.profit ?? 0) + lessorFd;
  // As a break-even counts them (the engine's breakEvenCosts), over the week's miles.
  const upkeep = (t: TruckSpec): number => tripCost(w.cfg, t, fuelPrice(w), miles, loaded).maintenance + expectedRepairPerMile(w.cfg, t) * miles;
  // Whole FD, so a sheet's rows add to its total.
  const sum = (...x: [number, number, number, number]): TruckWeek => {
    const [pay, liability, cover, up] = x.map(Math.round) as [number, number, number, number];
    return { pay, liability, cover, upkeep: up, fd: pay + liability + cover + up };
  };
  const loan = openLoan(plan);
  const assets = w.cfg.assets;
  // Insurance as the weekly check bills it (insurance.ts billInsurance), less the stake's discount.
  const billed = (x: number): number => (locksOn(w) ? x - peekDiscount(w, c, x) : x * (1 - stakeDiscount(w, c)));
  const liability = billed(c.insurance.annualPerTruck / 52);
  const cover = assets.enabled ? billed((assets.physicalDamage.annualShareOfValue * plan.price) / 52) : 0;
  const least = leaseWeeklyMin(w, spec.trailer);
  const share = gross * w.cfg.costs.npcLeaseShareOfGross;
  return {
    goal: g,
    tier: spec.tier,
    costFd: plan.cashNeed,
    profitFd,
    lessorFd,
    weeks: profitFd >= 0.5 ? Math.max(1, Math.round(plan.cashNeed / profitFd)) : null,
    miles,
    hire: !swaps && fleet.some((t) => ownerDrawFd(w, t, 1) > 0),
    buy: { ...sum(loan?.weekly ?? 0, liability, cover, upkeep(spec)), loanWeeks: loan?.termWeeks ?? null },
    lease: !w.cfg.freeEntry.leases.enabled ? null : !fleet.some((t) => ownsTruck(w, t)) ? "own" : { ...sum(Math.max(least, share), liability, 0, upkeep({ ...STARTER_TRUCK, trailer: spec.trailer })), least: least > share },
  };
}

/** Each kind's items counted and added up, in AHEAD_KINDS' order; a kind with none is left out. */
export function aheadSums(a: Ahead): { kind: AheadKind; n: number; fd: number }[] {
  return AHEAD_KINDS.map((kind) => {
    const of = a.items.filter((i) => i.kind === kind);
    return { kind, n: of.length, fd: of.reduce((s, i) => s + i.fd, 0) };
  }).filter((r) => r.n > 0);
}
