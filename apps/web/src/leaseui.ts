import { dayOf, holdsFd, leaseTakeNeedFd, leaseTermLeftFd, maxLeaseRent, type Company, type LeaseOffer, type Truck, type World } from "@lanes/engine";
import { PENDING } from "./copy-pending.js";
import { fdFull, weekdayDate } from "./format.js";
import type { TapAsk } from "./sitsui.js";

/**
 * Page batch P30, item 4: a tractor leased to or from another company, for a person's company (playerLeases.ts,
 * assets.playerLeases.cashBacked): the most the weekly rent may be when it is offered, what taking it needs in hand, and
 * what a hand-back inside the minimum term costs. The figures are the engine's own (playerLeases.ts maxLeaseRent,
 * leaseTakeNeedFd, leaseTermLeftFd) and what the company holds (solvency.ts holdsFd). Null where the bounds don't bind the
 * company.
 */
const binds = (w: World, c: Company): boolean => w.cfg.assets.playerLeases.cashBacked === true && c.human;

/** A sum asked for, rounded up to the whole FD, and a sum held, rounded down, as playerLeases.ts words them. */
const asked = (fd: number): string => fdFull(Math.ceil(fd - 0.005));
const held = (fd: number): string => fdFull(Math.floor(Math.max(0, fd) + 0.005));
const shareWords = (share: number): string => `${Math.round(share * 10_000) / 100}%`;
const WEEKS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const weeksOfRent = (n: number): string => (n === 1 ? "a week's rent" : `${WEEKS[n] ?? n} weeks' rent`);

/** Offering: the most a week's rent may be for this tractor (offerLease), in whole FD, with its value and the share. */
/**
 * Page batch P85a, item 5: the minimum term an offer to lease a truck out asks, in weeks. The engine keeps the order's own
 * figure on the offer (playerLeases.ts offerLease: LeaseOffer.minWeeks, held to 1..assets.playerLeases.maxMinWeeks) and
 * holds the lessee to it (takeLease: leaseMinUntilDay); the order and its words both read this one figure.
 */
const OFFER_MIN_WEEKS = 4;
export const offerMinWeeks = (w: World): number => Math.max(1, Math.min(OFFER_MIN_WEEKS, w.cfg.assets.playerLeases.maxMinWeeks));

export function leaseRentCap(w: World, c: Company, t: Truck): { capFd: number; valueFd: number; line: string } | null {
  if (!binds(w, c)) return null;
  const k = w.cfg.assets.playerLeases;
  const { capFd: cap, valueFd } = maxLeaseRent(w, t);
  const capFd = Math.floor(cap + 0.005);
  return { capFd, valueFd, line: PENDING.leaseRentCap(fdFull(capFd), shareWords(k.maxWeeklyShareOfValue), fdFull(valueFd)) };
}

/** Taking: the weeks' rent needed in hand (takeLease), against what the company holds; `short` when it holds less. */
export function leaseTakeNeed(w: World, c: Company, o: LeaseOffer): { needFd: number; holdsFd: number; short: boolean; line: string } | null {
  if (!binds(w, c)) return null;
  const k = w.cfg.assets.playerLeases;
  const needFd = leaseTakeNeedFd(w, o);
  const h = holdsFd(w, c.id);
  return { needFd, holdsFd: h, short: h + 0.005 < needFd, line: PENDING.leaseTakeNeeds(weeksOfRent(k.takeWeeks), asked(needFd), held(h)) };
}

/**
 * Handing back a tractor leased in, inside its minimum term (endPlayerLease): the rest of the term at the weekly rent, what
 * the company holds, and the day it goes back free; `short` when it holds less, which the engine refuses. Null past the
 * term, and where the bounds don't bind.
 */
export function leaseBackCost(w: World, c: Company, t: Truck): { owedFd: number; holdsFd: number; freeDay: number; short: boolean } | null {
  if (!binds(w, c)) return null;
  const owedFd = leaseTermLeftFd(t, dayOf(w.t, w.cfg));
  if (owedFd <= 0.01) return null;
  const h = holdsFd(w, c.id);
  return { owedFd, holdsFd: h, freeDay: t.leaseMinUntilDay, short: h + 0.005 < owedFd };
}

/** The figures as the hand-back's words give them: what it costs, what is held, and the free day, as the page dates days. */
export const leaseBackWords = (x: { owedFd: number; holdsFd: number; freeDay: number }): { owed: string; holds: string; free: string } => ({ owed: asked(x.owedFd), holds: held(x.holdsFd), free: weekdayDate(x.freeDay) });

/** The line in Return's place while the company holds less than the rest of the term: the engine's refusal, dated. */
export const leaseBackShortLine = (truck: number, x: { owedFd: number; holdsFd: number; freeDay: number }): string => {
  const v = leaseBackWords(x);
  return PENDING.leaseBackShort(truck, v.free, v.owed, v.holds);
};

/**
 * A refusal's game day ("before day 41") as the page dates days ("before Mon Feb 10"): the lease hand-back's words; and
 * (page batch P31, item A) a loan's day to restore it that has passed ("day 41, has passed": purchaseLoans.ts cureLoan).
 */
export const datedReason = (reason: string): string =>
  reason.replace(/\b(before|from) day (\d+)\b/g, (_m, w: string, d: string) => `${w} ${weekdayDate(Number(d))}`).replace(/\bday (\d+), has passed\b/g, (_m, d: string) => `${weekdayDate(Number(d))}, has passed`);

/**
 * The ask before "Lease it" (ui/panels/Showroom.tsx): taking a tractor binds the company for the offer's minimum term
 * (playerLeases.ts takeLease sets the truck's leaseMinUntilDay to today plus the term's weeks; endPlayerLease charges the
 * rest of the term before it). The rent a week, the weeks and their total, the day it can go back free and, where the
 * bounds bind the company, what it holds. The ask stands while the offer, the rent, the weeks and what is held stand.
 */
export function leaseTakeTap(w: World, c: Company, o: LeaseOffer): TapAsk {
  const freeDay = dayOf(w.t, w.cfg) + o.minWeeks * 7;
  const holds = binds(w, c) ? held(holdsFd(w, c.id)) : null;
  const rent = fdFull(o.weeklyFd);
  const total = fdFull(o.weeklyFd * o.minWeeks);
  return {
    key: `lease:take:${o.id}`,
    sig: [o.id, rent, o.minWeeks, holds ?? "", freeDay].join("|"),
    ask: PENDING.leaseTakeAsk(rent, o.minWeeks, total, weekdayDate(freeDay), holds),
    go: PENDING.leaseTakeGo,
  };
}
