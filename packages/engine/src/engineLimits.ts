import { dayOf } from "./clock.js";
import { opsCap } from "./labor.js";
import { leasedOut } from "./playerLeases.js";
import { runningTrucks, truckCap } from "./staking.js";
import type { Company, ItemKind, StandingOrder, Truck } from "./types.js";
import { managersOf, type NewCompany, type World } from "./world.js";

/**
 * company.engineLimits: the limits the page's buttons and forms hold, kept by the engine for a company a person owns
 * (Company.human). Each function gives the reason an order is refused, or null where the limit lets it through or the
 * switch is off. They read the world and change nothing.
 */
export const engineLimitsOn = (w: World, c: Company): boolean => w.cfg.company.engineLimits?.enabled === true && c.human;

/** The trucks a company has on its books: all but the retired. */
const trucksOf = (w: World, c: Company): Truck[] => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");

/** Whether the company has a truck that isn't the lessor's, as the page reads it: one it bought, or one leased from a player. */
const hasOwnTruck = (w: World, c: Company): boolean => trucksOf(w, c).some((t) => t.lease === "owned");

/**
 * The operations managers' limit (labor.ts opsCap) for a company that counts `trucks` already, where it is the lower of the
 * two: null where truckCap is as low or lower, whose own check then answers.
 */
export function managersBlock(w: World, c: Company, trucks: number): string | null {
  if (!engineLimitsOn(w, c)) return null;
  const cap = opsCap(w, c);
  if (trucks < cap || cap >= truckCap(w, c, false)) return null;
  return `past ${cap} trucks, you need ${managersOf(w, c.id, "opsManager").length > 0 ? "another" : "an"} operations manager`;
}

/** A parked truck goes back on the road only under both limits, the running trucks counted as the daily check counts them (staking.ts dailyStaking). */
export function unparkBlock(w: World, c: Company): string | null {
  if (!engineLimitsOn(w, c)) return null;
  const running = runningTrucks(w, c);
  return managersBlock(w, c, running) ?? (running >= truckCap(w, c, false) ? "the company is at its truck limit" : null);
}

/** Dollars in the company's first month (time.daysPerMonth): they buy the small yard and nothing else. */
export function firstMonthDollarsBlock(w: World, c: Company, item?: ItemKind): string | null {
  if (!engineLimitsOn(w, c) || item === "yardSmall") return null;
  const days = w.cfg.time.daysPerMonth;
  return dayOf(w.t, w.cfg) - c.createdDay < days ? `dollars can't buy this in your company's first ${days} days` : null;
}

/** A truck paid in dollars is never the company's first. */
export const dollarTruckBlock = (w: World, c: Company): string | null =>
  engineLimitsOn(w, c) && !hasOwnTruck(w, c) ? "you need to own a truck before you can buy one with dollars" : null;

/** A company's only truck is neither listed for sale nor offered for lease. */
export function onlyTruckBlock(w: World, c: Company, truck: Truck, act: "sell" | "lease out"): string | null {
  if (!engineLimitsOn(w, c) || truck.companyId !== c.id || truck.lease !== "owned" || leasedOut(truck)) return null;
  return trucksOf(w, c).length > 1 ? null : `you can't ${act} your only truck`;
}

/** The least FD one sale takes (`leastSaleFd`). */
export function leastSaleBlock(w: World, c: Company, fd: number): string | null {
  const k = w.cfg.company.engineLimits;
  return k && engineLimitsOn(w, c) && fd < k.leastSaleFd ? `the smallest sale is ${k.leastSaleFd} FD` : null;
}

/** How a company is paid: quick pay isn't a brokerage's, and a carrier chooses its terms once it has a truck of its own. */
export function payTermsBlock(w: World, c: Company, terms: "net" | "quick" | "factor"): string | null {
  if (!engineLimitsOn(w, c)) return null;
  if (c.role === "broker") return terms === "quick" ? "a brokerage can't take quick pay" : null;
  // A factoring contract that is running is the company's to renew or let lapse, with a truck or without.
  return c.factoring || hasOwnTruck(w, c) ? null : "you need to own a truck before you can choose your pay terms";
}

/** The most loads a broker order holds open (`maxOpenLoads`). */
export function openLoadsBlock(w: World, c: Company, orders: readonly StandingOrder[]): string | null {
  const k = w.cfg.company.engineLimits;
  if (!k || !engineLimitsOn(w, c)) return null;
  return orders.some((o) => o.kind === "broker" && o.maxOpenLoads > k.maxOpenLoads) ? `a brokerage can keep at most ${k.maxOpenLoads} loads open` : null;
}

/** One carrier for an account: the account is the label a person's company is formed under (the page's joinCompany: strategy "player:<key>"). */
export function accountBlock(w: World, c: NewCompany): string | null {
  if (w.cfg.company.engineLimits?.enabled !== true || c.human !== true || c.role !== "carrier" || !c.strategy.startsWith("player:")) return null;
  return w.companies.some((x) => x.human && x.role === "carrier" && x.strategy === c.strategy) ? "this account already has a carrier, and each account runs just one" : null;
}
