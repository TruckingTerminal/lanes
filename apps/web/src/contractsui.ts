import { activeContracts, contractSlots, hubHours, type Company, type Contract, type World } from "@lanes/engine";

/**
 * A contract's figures for its card (contracts.ts): what a week of it pays, the board's rate today on its lane, what a week
 * of it asks of the fleet, the performance stake, and the trust it runs on. Reads only.
 */

/** The lane's loaded miles (the network's own lane). */
export function contractMiles(w: World, k: Contract): number {
  return w.net.lanesFrom[k.origin]!.find((l) => l.id === k.laneId)?.miles ?? 0;
}

/** A week of the contract at its rate: its loads times the lane's miles (contracts.ts weeklyValue). */
export const weekFd = (w: World, k: Contract): number => k.loadsPerWeek * contractMiles(w, k) * k.ratePerMile;

/** The performance stake signing locks (contracts.ts acceptOffer): direct freight's weeks of it, or a dedicated lane's; 0 when none. */
export function stakeFd(w: World, k: Contract): number {
  const d = w.cfg.contracts.direct;
  return d.enabled || k.dedicated ? d.stakeWeeks * weekFd(w, k) : 0;
}

/** The term in days (a dedicated lane runs standing's). */
export const termDays = (w: World, k: Contract): number => (k.dedicated ? w.cfg.standing.perks.dedicated.termDays : w.cfg.contracts.termDays);

/**
 * The board today on the contract's lane: the mean Book now per mile of the loads posted on it for its trailer (`lane`),
 * else of the loads out of its market for the trailer within a third of its miles either way (`market`: a short run pays
 * more a mile, so only runs about as long); null with none posted.
 */
export function boardToday(w: World, k: Contract): { rate: number; n: number; where: "lane" | "market" } | null {
  let lane = 0;
  let laneN = 0;
  let mkt = 0;
  let mktMi = 0;
  const mi = contractMiles(w, k);
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.origin !== k.origin || l.equipment !== k.equipment || l.contractId !== 0) continue;
    if (Math.abs(l.miles - mi) <= mi / 3) {
      mkt += l.bookNow * l.miles;
      mktMi += l.miles;
    }
    if (l.dest === k.dest) {
      lane += l.bookNow;
      laneN++;
    }
  }
  if (laneN > 0) return { rate: lane / laneN, n: laneN, where: "lane" };
  if (mktMi > 0) return { rate: mkt / mktMi, n: 0, where: "market" };
  return null;
}

/** The player's working trucks of a trailer (not retired, listed or parked). */
export function trucksOf(w: World, c: Company, eq: Contract["equipment"]): number {
  return (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.trailer === eq && t.status !== "retired" && t.status !== "listed" && t.status !== "parked").length;
}

/**
 * What a week of the contract asks of the fleet: each load there and back empty, at the road's hours and a driver's hours
 * a day, in truck-days; against the trucks of its trailer. `fit`: "ok" up to five days a truck, "tight" up to seven,
 * "over" past that, "none" with no truck of the trailer.
 */
export function fleetFit(w: World, c: Company, k: Contract): { days: number; trucks: number; fit: "ok" | "tight" | "over" | "none" } {
  const hours = 2 * hubHours(w, k.origin, k.dest);
  const days = Math.max(0.5, Math.round(((k.loadsPerWeek * hours) / w.cfg.hos.drivingHoursPerDay) * 2) / 2);
  const trucks = trucksOf(w, c, k.equipment);
  const fit = trucks === 0 ? "none" : days <= trucks * 5 ? "ok" : days <= trucks * 7 ? "tight" : "over";
  return { days, trucks, fit };
}

/** Whether another contract can be signed now (contracts.ts acceptOffer's cap), and the cap. */
export function slotsLeft(w: World, c: Company): { held: number; slots: number } {
  return { held: activeContracts(w, c.id).length, slots: contractSlots(w, c) };
}

/** The open tenders on a held contract for this company, soonest first. */
export function openTenders(w: World, c: Company, k: Contract): { id: number; until: number }[] {
  const out: { id: number; until: number }[] = [];
  for (const l of w.loads.values()) if (l.status === "open" && l.contractId === k.id && l.tenderedTo === c.id) out.push({ id: l.id, until: l.tenderUntil });
  return out.sort((a, b) => a.until - b.until);
}
