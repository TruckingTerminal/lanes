import { dayOf, weekdayName } from "./clock.js";
import { feeCeased } from "./fees.js";
import { managersOf, managerSkill } from "./world.js";
import { clamp, finiteIn, fmtInt } from "./economics.js";
import { companyAccount } from "./ledger.js";
import { holdsFd } from "./solvency.js";
import type { Company, Load, ManagerKind, Staff, Truck, StandingOrder } from "./types.js";
import { condition } from "./wear.js";
import { carryNoLoadClock, homeCallOffOn, noIdleFuelOnDaysOffOn, noLoadClockOn, ownerOutEndsDaysOffOn } from "./dispatcherLimits.js";
import { askingPay, clocksFollowDriver, companyById, crewed, crewOf, marketPay, newStaff, seatDriver, staffById, syncTruck, truckById, unseatDriver, type World, hubMiles } from "./world.js";

/**
 * Staff (design proposal, Jeff 2026-10-28). Every truck needs a driver; the owner
 * drives one and dispatches up to three, and hired dispatchers run the rest.
 * Drivers' skill moves fuel, maintenance, breakdowns, speed and crash odds;
 * dispatchers' skill moves how well standing orders price and position trucks.
 * Skill comes from hiring (market pay rises with it) and grows with experience,
 * so a rookie who learns asks for a raise — and gets poached if they don't get it.
 */

export const stars = (skill: number) => 1 + Math.min(4, Math.floor(skill * 5));

export const companyStaff = (w: World, companyId: number): Staff[] => w.staffByCompany.get(companyId) ?? [];
export const dispatchersOf = (w: World, companyId: number) => companyStaff(w, companyId).filter((s) => s.kind === "dispatcher");
export const driversOf = (w: World, companyId: number) => companyStaff(w, companyId).filter((s) => s.kind === "driver");
export const poolOf = (w: World, kind: Staff["kind"]) => w.staff.filter((s) => s.status === "pool" && s.kind === kind);

const lerp = (range: readonly [number, number], x: number) => range[0] + (range[1] - range[0]) * x;

/** The raise it takes to poach someone this happy. */
export const lerpLoyalty = (w: World, morale: number) => lerp(w.cfg.labor.morale.loyalty, morale);

/** labor.payFloorAllStaff (the director's ruling 5 of 2026-12-14): the floor, the notices and the premium read every kind of staff for a person's company. */
const allStaffOn = (w: World, c: Company | undefined): boolean => w.cfg.labor.payFloorAllStaff === true && c?.human === true;
/** The company someone works for, or none. */
const employerOf = (w: World, s: Staff): Company | undefined => (s.status === "employed" && s.companyId > 0 ? companyById(w, s.companyId) : undefined);
/** R16's rules for this person: every driver's, and with labor.payFloorAllStaff anyone's at a person's company. */
const r16Binds = (w: World, s: Staff, c: Company | undefined): boolean => s.kind === "driver" || allStaffOn(w, c);

/**
 * R16 (labor.payFloorShareOfMarket): the least someone may be paid or offered, a share of their market rate; 0 with no
 * floor. A driver's at every company; with labor.payFloorAllStaff, every kind's at a person's company: `c`, the company
 * paying or offering, or with none named, their employer. Someone with neither reads the floor a person's company would.
 */
export const payFloor = (w: World, s: Staff, c?: Company): number => {
  if (s.kind !== "driver") {
    const co = c ?? employerOf(w, s);
    if (!(co ? allStaffOn(w, co) : w.cfg.labor.payFloorAllStaff === true)) return 0;
  }
  return w.cfg.labor.payFloorShareOfMarket * marketPay(w, s.kind, s.skill);
};

/**
 * What someone asks of this company: their ask, more while it is remembered for underpaying (labor.underpayMemory). A
 * driver's at every company; with labor.payFloorAllStaff, every kind's at a person's company.
 */
export function askOf(w: World, c: Company, s: Staff): number {
  const ask = askingPay(w, s);
  if (!r16Binds(w, s, c) || (c.underpaidUntilDay ?? -1) < dayOf(w.t, w.cfg)) return ask;
  return ask * (1 + w.cfg.labor.underpayMemory.askPremium);
}

/** R16: a driver leaving unhappy is remembered against the company (labor.underpayMemory). */
function rememberUnderpay(w: World, c: Company): void {
  const m = w.cfg.labor.underpayMemory;
  if (m.days > 0) c.underpaidUntilDay = dayOf(w.t, w.cfg) + m.days;
}

export function spanOf(w: World, s: Staff): number {
  return Math.round(lerp(w.cfg.labor.dispatcher.span, s.skill));
}

export interface DispatchProfile {
  /** Span-weighted skill of the owner and the hired dispatchers. */
  skill: number;
  span: number;
  /** Share of operating trucks the team can keep working (1 when the span covers the fleet). */
  coverage: number;
  noise: number;
  reloadWeight: number;
  foresightDays: number;
  /** How many loads ahead the team weighs a destination's market (1–3 by skill). */
  lookaheadLoads: number;
}

/** How well a company's standing orders run: the owner plus whoever it hired. */
export function dispatchProfile(w: World, c: Company, operating: number): DispatchProfile {
  const { labor, board } = w.cfg;
  let span = labor.owner.span;
  let weighted = span * c.ownerDispatch.skill;
  for (const d of dispatchersOf(w, c.id)) {
    const s = spanOf(w, d);
    span += s;
    weighted += s * d.skill;
  }
  // Managers (config labor.managers): past the threshold a fleet without an operations manager prices
  // worse and looks less far ahead; with one it prices tighter and the team works a little above its skill.
  const m = labor.managers;
  const hasOps = m.enabled && managersOf(w, c.id, "opsManager").length > 0;
  const ops = hasOps ? managerEffect(w, c, "opsManager") : 0; // the best operations manager's skill (and load, and the CEO's lift, on the ladder)
  const opsNeeded = m.enabled && operating > m.ops.requiredAbove && !hasOps;
  // The staff ladder: the team works worse the fuller its span; a CEO sharpens it.
  const team = weighted / span;
  const ladder = labor.ladder.enabled ? loadFactor(w, operating / span, team) : 1;
  const ceo = m.roles ? m.ceo.dispatchBonus * managerSkill(w, c.id, "ceo") : 0;
  const skill = Math.min(1, team * ladder + m.ops.skillBonus * ops + ceo);
  const noiseMult = opsNeeded ? m.ops.noiseWithout : hasOps ? 1 - (1 - m.ops.noiseWith) * ops : 1;
  return {
    skill,
    span,
    coverage: operating <= 0 ? 1 : Math.min(1, span / operating),
    noise: lerp(labor.dispatcher.noise, skill) * noiseMult,
    reloadWeight: board.reloadWeight * lerp(labor.dispatcher.reloadAware, skill),
    foresightDays: Math.round(lerp(labor.dispatcher.foresightDays, skill)),
    lookaheadLoads: Math.max(1, Math.round(lerp(labor.dispatcher.lookaheadLoads, skill)) - (opsNeeded ? 1 : 0)),
  };
}

/** Credits a load dispatched by standing orders to the team, by span. */
export function creditDispatch(w: World, c: Company): void {
  const team = dispatchersOf(w, c.id);
  const ownerSpan = w.cfg.labor.owner.span;
  const total = ownerSpan + team.reduce((s, d) => s + spanOf(w, d), 0);
  c.ownerDispatch.experience += ownerSpan / total;
  for (const d of team) d.pending += spanOf(w, d) / total;
}

function notice(w: World, companyId: number, text: string, tone: "good" | "bad" | "info", truckId?: number): void {
  w.listener?.({ kind: "notice", companyId, topic: "staff", text, tone, truckId });
}

const KIND_LABEL: Record<Staff["kind"], string> = { driver: "Driver", dispatcher: "Dispatcher", opsManager: "Operations manager", maintManager: "Maintenance manager", ceo: "CEO", securityManager: "Security manager", salesRep: "Sales rep" };
/** Salaried by the week and learning by the week on the job: every kind past drivers and dispatchers. */
export const isManager = (kind: Staff["kind"]): kind is ManagerKind => kind !== "driver" && kind !== "dispatcher";
/** The pool's kinds: the optional roles only when they're on (so a world without them draws as before). */
const poolKinds = (w: World): Staff["kind"][] =>
  w.cfg.labor.managers.roles ? ["driver", "dispatcher", "opsManager", "maintManager", "ceo", "securityManager", "salesRep"] : ["driver", "dispatcher", "opsManager", "maintManager"];
const learnWeeks = (w: World, kind: ManagerKind): number => {
  const m = w.cfg.labor.managers;
  return kind === "opsManager" ? m.ops.learnWeeks : kind === "maintManager" ? m.maint.learnWeeks : kind === "ceo" ? m.ceo.learnWeeks : kind === "securityManager" ? m.security.learnWeeks : m.sales.learnWeeks;
};
const label = (s: Staff) => `${KIND_LABEL[s.kind]} ${s.name} (${stars(s.skill)}★)`;
/** Experience behind a skill level: miles for drivers, loads for dispatchers, weeks on the job for managers. */
const experienceScale = (kind: Staff["kind"]) => (kind === "driver" ? 600_000 : kind === "dispatcher" ? 3_000 : 150);

// --- The pool ---------------------------------------------------------------------

/** People already in the industry when the world starts: a spread of skill, most of it middling. */
export function seedPool(w: World): void {
  const { pool } = w.cfg.labor;
  const rng = w.rng.labor;
  const start: Record<Staff["kind"], number> = { driver: pool.startDrivers, dispatcher: pool.startDispatchers, opsManager: pool.startOpsManagers, maintManager: pool.startMaintManagers, ceo: pool.startCeos, securityManager: pool.startSecurity, salesRep: pool.startSales };
  for (const [kind, n] of poolKinds(w).map((k) => [k, start[k]] as const)) {
    for (let i = 0; i < n; i++) {
      const u = rng.next();
      const skill = clamp(0.05 + 0.85 * u * u * (3 - 2 * u) * 0.95, 0, 0.95);
      const s = newStaff(w, kind, skill, skill + (1 - skill) * rng.range(0, 0.6));
      s.experience = Math.round(skill * experienceScale(kind));
    }
  }
}

function entrant(w: World, kind: Staff["kind"]): Staff {
  const { pool } = w.cfg.labor;
  const rng = w.rng.labor;
  const veteran = rng.next() < pool.veteranShare;
  const skill = veteran ? rng.range(pool.veteranSkill[0], pool.veteranSkill[1]) : rng.range(pool.rookieSkill[0], pool.rookieSkill[1]);
  const s = newStaff(w, kind, skill, rng.range(pool.potential[0], pool.potential[1]));
  s.experience = Math.round(skill * experienceScale(kind));
  return s;
}

// --- Hiring, poaching, firing ---------------------------------------------------------

/**
 * An offer to someone in the pool (hired on the spot if it meets their ask) or
 * working for someone else (a poach: they take it if it beats their pay by enough
 * for how happy they are, and their employer gets the notice period to match).
 * Returns an error, or null.
 */
export function offerStaff(w: World, c: Company, s: Staff, pay: number, truckId: number): string | null {
  const { morale } = w.cfg.labor;
  if (c.role !== "carrier") return "only a carrier can hire drivers and dispatchers";
  if (c.authority.status === "revoked" || c.liquidatingSince !== null) return "your authority isn't active";
  if (s.owner) return "owners aren't for hire";
  if (s.status === "jailed") return `${s.name} is in jail`;
  if (s.status === "gone") return `${s.name} has left the industry`;
  if (s.companyId === c.id) return `${s.name} already works for you`;
  if (!finiteIn(pay, 0.01, s.kind === "driver" ? 20 : 50_000)) return "that pay is too high";
  let truck: Truck | null = null;
  if (s.kind === "driver") {
    if (!truckId) return "pick the truck they'll drive";
    truck = truckById(w, truckId);
    if (!truck || truck.companyId !== c.id) return "not your truck";
    if (crewed(truck)) return "that truck already has a driver";
    if (truck.status === "retired" || truck.status === "listed" || truck.status === "parked") return "that truck isn't on the road";
    const held = heldFor(w, truck);
    if (held) return `that seat is held for ${held.name}, who's on the bus`;
  }
  const ask = askOf(w, c, s);
  const floor = payFloor(w, s, c);
  if (pay < floor - 1e-9) return `that's below the pay floor of ${fmtPay(s, floor)}`;
  if (pay < ask) return `${s.name} wants at least ${fmtPay(s, ask)}`;
  if (s.status === "pool") {
    hire(w, c, s, pay, truck);
    return null;
  }
  // A poach: it has to beat what they make by their loyalty premium, and it costs a sign-on bonus up front. An unhappy
  // driver on notice (R16) moves for their ask: rivals hire them first.
  const unhappy = s.unhappyNotice === true && s.offer?.companyId === 0;
  if (s.offer && s.offer.companyId === 0 && !unhappy) return `${s.name} has already given notice`;
  const bonus = signOnBonus(w, s, pay);
  if (bonusHeldOn(w, c)) {
    // labor.hiring.bonusHeld: this bonus and those of its other open poach offers, against what it holds.
    const others = openBonusesOf(w, c, s);
    const holds = holdsFd(w, c.id);
    if (holds + 0.005 < bonus + others) {
      const more = others >= 0.005 ? `, and your other open offers need ${asked(others)} FD more` : "";
      return `A sign-on bonus of ${asked(bonus)} FD is due when ${s.name} moves${more}. You have ${held(holds)} FD.`;
    }
  } else if (w.ledger.balance(companyAccount(c.id)) < bonus) return `you need ${fmtInt(bonus)} FD up front for the sign-on bonus`;
  const needed = unhappy ? ask : s.pay * (1 + lerp(morale.loyalty, s.morale));
  if (pay < needed) return `${s.name} would move for ${fmtPay(s, needed)} or more`;
  if (s.offer && s.offer.companyId !== 0 && s.offer.pay >= pay) return `${s.name} already has a better offer`;
  // labor.hiring.bonusHeld: the unhappy notice this offer takes the place of keeps its day, carried by a better offer.
  const noticeDay = s.offer?.noticeDay ?? (unhappy && w.cfg.labor.hiring.bonusHeld === true && (c.human || companyById(w, s.companyId).human) ? s.offer!.day : undefined);
  s.offer = { companyId: c.id, pay, truckId: truck?.id ?? 0, day: dayOf(w.t, w.cfg), ...(noticeDay !== undefined ? { noticeDay } : {}) };
  notice(w, s.companyId, `${label(s)} has an offer from ${c.name} at ${fmtPay(s, pay)}. Match it within ${morale.noticeDays} days or lose them.`, "bad", s.truckId || undefined);
  notice(w, c.id, `${s.name} accepted your offer; their employer has ${morale.noticeDays} days to match it.`, "info");
  return null;
}

/** A pay figure in its unit: a driver's by the mile, anyone else's by the week. */
export const fmtPay = (s: Staff, x: number) => (s.kind === "driver" ? `${x.toFixed(2)} FD/mi` : `${fmtInt(x)} FD/wk`);
/** A sum asked for, rounded up to the whole FD, and a sum held, rounded down: the words never show the two equal when the one falls short. */
const asked = (fd: number) => fmtInt(Math.ceil(fd - 0.005));
const held = (fd: number) => fmtInt(Math.floor(Math.max(0, fd) + 0.005));

/** labor.hiring.bonusHeld (the director's ruling 5 of 2026-12-14): a person's company's poach offers need their bonuses held. */
const bonusHeldOn = (w: World, c: Company): boolean => w.cfg.labor.hiring.bonusHeld === true && c.human;

/**
 * The sign-on bonuses of a company's open poach offers, but for its offer to `except` (none left out without it): what
 * labor.hiring.bonusHeld counts beside a new offer's bonus (offerStaff).
 */
export function openBonusesOf(w: World, c: Company, except?: Staff): number {
  let fd = 0;
  for (const s of w.staff) if (s !== except && s.status === "employed" && s.offer && s.offer.companyId === c.id) fd += signOnBonus(w, s, s.offer.pay);
  return fd;
}

/** What it costs to hire someone away: two weeks of their new pay, paid to them on signing (and gone from the economy). */
export function signOnBonus(w: World, s: Staff, pay: number): number {
  const h = w.cfg.labor.hiring;
  return s.kind === "driver" ? pay * h.milesPerWeek * h.signOnWeeks : pay * h.signOnWeeks;
}

/**
 * Letting someone go soon after hiring them costs severance: two weeks of pay. With labor.hiring.severanceFromPeak, at a
 * person's company, two weeks of the most they were paid since being hired (Staff.peakPay) or of their pay, whichever is
 * more.
 */
export function severance(w: World, s: Staff): number {
  const h = w.cfg.labor.hiring;
  if (dayOf(w.t, w.cfg) - s.hiredDay >= h.severanceWithinDays) return 0;
  const pay = h.severanceFromPeak === true && employerOf(w, s)?.human === true ? Math.max(s.pay, s.peakPay) : s.pay;
  return s.kind === "driver" ? pay * h.milesPerWeek * h.severanceWeeks : pay * h.severanceWeeks;
}

function hire(w: World, c: Company, s: Staff, pay: number, truck: Truck | null, poached = false): void {
  if (poached) {
    const bonus = signOnBonus(w, s, pay);
    w.ledger.post(w.t, companyAccount(c.id), "sink:signing_bonus", bonus, `signon:${s.id}`);
    c.operating.costFd += bonus;
  }
  s.status = "employed";
  s.companyId = c.id;
  s.pay = pay;
  s.hiredDay = dayOf(w.t, w.cfg);
  s.offer = null;
  s.matchedPay = 0;
  s.matchedDay = -1;
  s.peakPay = pay;
  s.unseatedWeeks = 0;
  // Starting happy if paid well over market, less so if barely.
  s.morale = clamp(0.6 + w.cfg.labor.morale.payWeight * (pay / marketPay(w, s.kind, s.skill) - 1), 0.3, 0.95);
  w.staffByCompany.get(c.id)!.push(s);
  // labor.busToTruck (§20): a driver let go within poolWeeks stands where they were let go; for a truck at another hub, the
  // bus there first, at the hirer's cost. After that, they've moved on, and a hire starts at the truck.
  const kept = poolRide(w, s, truck);
  if (s.pooledDay !== undefined) {
    delete s.pooledDay;
    if (!kept && (truck || !busToTruckOn(w))) {
      s.lastHub = undefined;
      delete s.lastPlace;
    }
  }
  if (truck && kept) startRide(w, c, s, truck);
  else if (truck) seatDriver(w, s, truck);
  if (s.kind === "opsManager") for (const t of w.trucksByCompany.get(c.id) ?? []) syncTruck(w, t); // the drivers' bonus
}

/** Back to the pool (fired, quit, or the company folded). */
export function releaseStaff(w: World, s: Staff): void {
  if (s.owner || s.status !== "employed") return;
  // R16 (labor.underpayMemory): fired on an unhappy notice, they leave unhappy all the same (red team pass 3).
  if (s.unhappyNotice) rememberUnderpay(w, companyById(w, s.companyId)); // a rival's bid during the notice changes nothing
  unseatDriver(w, s);
  const list = w.staffByCompany.get(s.companyId);
  const at = list ? list.indexOf(s) : -1;
  if (list && at >= 0) list.splice(at, 1);
  s.status = "pool";
  s.companyId = 0;
  s.pay = 0;
  s.offer = null;
  if (s.unhappyNotice) s.unhappyNotice = false;
  if (s.unhappyHeld) s.unhappyHeld = undefined;
  if (s.underFloor) s.underFloor = undefined;
  if (busToTruckOn(w)) {
    // labor.busToTruck (§20): they keep the hub where they were let go for poolWeeks; a ride under way ends there.
    if (s.bus && !s.bus.done) s.bus.done = true;
    s.pooledDay = dayOf(w.t, w.cfg);
  } else {
    if (s.lastHub !== undefined) s.lastHub = undefined; // in the pool, a driver is no longer anywhere in particular
    if (s.lastPlace !== undefined) delete s.lastPlace;
  }
  s.morale = w.cfg.labor.morale.start;
}

export function setPay(w: World, s: Staff, pay: number): void {
  const before = s.pay;
  const today = dayOf(w.t, w.cfg);
  s.pay = pay;
  // A cut stings at once; a raise lifts them at once, but only above the most they've made lately and only
  // so far: the weekly drift does the rest. So cutting pay and restoring it is a loss, never a free reset.
  const ref = Math.max(before, s.peakPay);
  const change = clamp(pay / ref - 1, -0.5, 0.25);
  s.morale = clamp(s.morale + change * w.cfg.labor.morale.payWeight * 0.5, 0, 1);
  s.peakPay = Math.max(s.peakPay, pay);
  if (s.unhappyNotice && s.offer?.companyId === 0 && (pay >= askingPay(w, s) - 1e-9 || (s.underFloor === true && pay >= payFloor(w, s, companyById(w, s.companyId)) - 1e-9))) {
    // R16: raised in time (to their ask, or to the floor when the notice was the floor's); they stay, no longer unhappy.
    s.offer = null;
    s.unhappyNotice = false;
    s.underFloor = undefined;
    s.morale = Math.max(s.morale, w.cfg.labor.morale.unhappyBelow + 0.05);
    if (w.cfg.labor.underpayMemory.days > 0) s.unhappyHeld = { pay, day: today };
    notice(w, s.companyId, `${label(s)} is staying: you raised their pay in time.`, "good", s.truckId || undefined);
  } else if (s.offer && s.offer.companyId !== 0 && pay >= s.offer.pay) {
    const other = companyById(w, s.offer.companyId);
    notice(w, other.id, `${s.name} stayed: their employer matched your offer.`, "bad");
    notice(w, s.companyId, `You kept ${s.name}.`, "good", s.truckId || undefined);
    s.offer = null;
    if (s.unhappyNotice) s.unhappyNotice = false;
    s.matchedPay = pay;
    s.matchedDay = today;
  } else if (s.matchedPay > 0 && pay < s.matchedPay && today - s.matchedDay < w.cfg.labor.hiring.matchedPayHoldDays && !s.offer) {
    // A match cut back soon after is a broken promise: they walk as soon as their truck is at a hub.
    s.morale = 0;
    s.offer = { companyId: 0, pay: 0, truckId: 0, day: today - w.cfg.labor.morale.noticeDays };
    notice(w, s.companyId, `${label(s)} is leaving: you cut the pay you matched to keep them.`, "bad", s.truckId || undefined);
  } else if (s.unhappyHeld && !s.offer && pay < s.unhappyHeld.pay - 1e-9 && today - s.unhappyHeld.day < w.cfg.labor.underpayMemory.days) {
    // R16: the raise that withdrew their notice, cut back while they still remember: the notice re-opens at once.
    s.unhappyHeld = undefined;
    s.morale = 0;
    s.unhappyNotice = true;
    s.offer = { companyId: 0, pay: 0, truckId: 0, day: today - w.cfg.labor.morale.noticeDays };
    notice(w, s.companyId, `${label(s)} is leaving: you cut the raise that kept them.`, "bad", s.truckId || undefined);
  }
  if (s.truckId) syncTruck(w, truckById(w, s.truckId));
}

/** Jail (a criminal case): off the market until released. */
export function jail(w: World, s: Staff, days: number): void {
  if (s.owner) return;
  if (s.status === "employed") releaseStaff(w, s);
  s.status = "jailed";
  s.releaseDay = dayOf(w.t, w.cfg) + days;
}

/** Leaves the industry for good (retired, or killed in a crash). */
export function removeStaff(w: World, s: Staff): void {
  if (s.owner) return;
  if (s.status === "employed") releaseStaff(w, s);
  s.status = "gone";
}

/** A driver can move only when their truck is parked at a hub. */
const free = (w: World, s: Staff) => {
  if (!s.truckId) return true;
  const st = truckById(w, s.truckId).status;
  return st === "idle" || st === "parked" || st === "listed" || st === "retired";
};

// --- Daily, weekly, monthly ---------------------------------------------------------------

/** An offer whose notice has run out, with the driver's truck stopped at a hub: it settles now. */
const offerDue = (w: World, s: Staff, today: number): boolean =>
  s.status === "employed" && s.offer !== null && today - s.offer.day >= w.cfg.labor.morale.noticeDays && free(w, s);

/** The offer settles: they quit, or they move to the rival's seat if it's still open. */
function settleOffer(w: World, s: Staff): void {
  const { companyId, pay, truckId } = s.offer!;
  const from = companyById(w, s.companyId);
  if (companyId !== 0 && bonusLapses(w, s, from)) return;
  if (s.unhappyNotice) rememberUnderpay(w, from); // leaving unhappy, for a rival or for good
  if (companyId === 0) {
    notice(w, from.id, `${label(s)} quit${s.unhappyNotice ? ", unhappy with their pay or how they're treated" : ""}.`, "bad", s.truckId || undefined);
    releaseStaff(w, s);
    return;
  }
  const to = companyById(w, companyId);
  const truck = truckId ? truckById(w, truckId) : null;
  // The new seat has to still be open and the new employer still running.
  if ((truck && (truck.companyId !== to.id || crewed(truck))) || to.authority.status === "revoked" || to.liquidatingSince !== null) {
    s.offer = null;
    return;
  }
  notice(w, from.id, `${label(s)} left for ${to.name}.`, "bad", s.truckId || undefined);
  releaseStaff(w, s);
  hire(w, to, s, pay, truck, true);
  notice(w, to.id, `${label(s)} joined you from ${from.name}.`, "good", truck?.id);
}

/**
 * labor.hiring.bonusHeld, for a poacher that is a person's company: due to move, the person stays when the poacher holds
 * less than the sign-on bonus. The offer lapses, they stay with their employer on their present pay, nothing is charged to
 * either side, and both are told. An unhappy notice the offer took the place of (Staff.offer.noticeDay) stands again with
 * its own day and flags: they leave when it settles, at the next settle if that day has passed, unless a raise in time
 * keeps them. Returns whether it lapsed.
 */
function bonusLapses(w: World, s: Staff, from: Company): boolean {
  const to = companyById(w, s.offer!.companyId);
  if (!bonusHeldOn(w, to)) return false;
  const bonus = signOnBonus(w, s, s.offer!.pay);
  if (holdsFd(w, to.id) + 0.005 >= bonus) return false;
  const noticeDay = s.offer!.noticeDay;
  if (noticeDay !== undefined) s.offer = { companyId: 0, pay: 0, truckId: 0, day: noticeDay };
  else {
    s.offer = null;
    if (s.unhappyNotice) s.unhappyNotice = false;
    if (s.underFloor) s.underFloor = undefined;
  }
  notice(w, to.id, `Your offer to ${s.name} lapsed: you didn't have the ${asked(bonus)} FD sign-on bonus when they were due to move.`, "bad");
  notice(w, from.id, `${s.name} is staying: the other company couldn't pay the sign-on bonus.`, "good", s.truckId || undefined);
  return true;
}

/**
 * Hourly (labor.hiring.settleAtStop; QA's poach row): an offer past its notice settles the hour the driver's truck
 * next stops at a hub. At the day's close alone, a driver who is always rolling at midnight never moves, and the
 * offer, the notice and the seat wait forever. Off: the day's close only, as today.
 */
export function hourlyLabor(w: World): void {
  if (!w.cfg.labor.hiring.settleAtStop) return;
  const today = dayOf(w.t, w.cfg);
  for (const s of w.staff) if (s.offer && offerDue(w, s, today)) settleOffer(w, s);
}

/** Daily: offers whose notice ran out move people; quitters leave once their truck is parked. */
export function dailyLabor(w: World): void {
  const today = dayOf(w.t, w.cfg);
  for (const s of w.staff) {
    if (s.status === "jailed" && s.releaseDay !== null && today >= s.releaseDay) {
      s.status = "pool";
      s.releaseDay = null;
      s.companyId = 0;
      continue;
    }
    const k = w.cfg.labor;
    // R16 (labor.unhappyNoticeDays): an unhappy driver gives notice, with the days and the pay that would keep them; with
    // labor.payFloorAllStaff, anyone at a person's company.
    if (k.unhappyNoticeDays > 0 && s.status === "employed" && !s.owner && !s.offer && s.morale < k.morale.unhappyBelow && r16Binds(w, s, employerOf(w, s))) {
      s.offer = { companyId: 0, pay: 0, truckId: 0, day: today + k.unhappyNoticeDays - k.morale.noticeDays };
      s.unhappyNotice = true;
      notice(w, s.companyId, `${label(s)} has given notice: they're unhappy with their pay or how they're treated. They leave in ${k.unhappyNoticeDays} days unless you raise their pay to ${fmtPay(s, askingPay(w, s))}.`, "bad", s.truckId || undefined);
      continue;
    }
    // R16 (labor.payFloorShareOfMarket, with the notice on): pay the market has left under the floor is underpay all
    // the same (red team pass 3). The notice runs and names the floor; a raise to it in time withdraws it, and a
    // driver who leaves on it leaves unhappy (the memory). With labor.payFloorAllStaff, anyone at a person's company.
    if (k.payFloorShareOfMarket > 0 && k.unhappyNoticeDays > 0 && s.status === "employed" && !s.owner && !s.offer && r16Binds(w, s, employerOf(w, s)) && s.pay < payFloor(w, s) - 1e-9) {
      s.offer = { companyId: 0, pay: 0, truckId: 0, day: today + k.unhappyNoticeDays - k.morale.noticeDays };
      s.unhappyNotice = true;
      s.underFloor = true;
      notice(w, s.companyId, `${label(s)} has given notice: the market has moved, and their pay is now below the pay floor. They leave in ${k.unhappyNoticeDays} days unless you raise their pay to ${fmtPay(s, payFloor(w, s))}.`, "bad", s.truckId || undefined);
      continue;
    }
    if (offerDue(w, s, today)) settleOffer(w, s);
  }
  for (const c of w.companies) {
    if (c.role !== "carrier") continue;
    if (c.human && feeCeased(w, c)) continue; // token.fees: a stopped company hires no one
    if (c.autoStaff) autoStaff(w, c);
    else if (w.cfg.labor.seatPaidDrivers) seatPaidDrivers(w, c); // the director's rule I
  }
  dailyDrivers(w);
}

// --- Fatigue, home time and per diem (design decision, Jeff 2026-10-28) -----------------------

/** Minutes at the wheel today, per seated driver: a team splits the truck's. */
export function creditDriving(w: World, t: Truck, minutes: number): void {
  const d = t.driverId ? w.staff[t.driverId - 1] : undefined;
  const co = t.coDriverId ? w.staff[t.coDriverId - 1] : undefined;
  if (d && co) {
    d.drivenMinToday += minutes / 2;
    co.drivenMinToday += minutes / 2;
  } else if (d) d.drivenMinToday += minutes;
}

/**
 * A truck standing still within the home radius: its drivers are home. Read at the day's end (dailyDrivers: the days out
 * back to 0, and an undriven day a rest day), so for the page (the director's ruling 5 of 2026-12-11, rule 5) it answers
 * whether the truck is home tonight as it stands now.
 */
export const standingAtHome = (w: World, c: Company, t: Truck): boolean =>
  (t.status === "idle" || t.status === "parked" || t.status === "repair") && hubMiles(w, c.homeHub, t.hub) <= w.cfg.map.nearbyRadiusMi;

const seatedDrivers = (w: World, t: Truck): Staff[] => [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);

/** The truck's drivers start their days off: the dispatcher leaves the truck alone until they're over. */
export function startHomeTime(w: World, c: Company, t: Truck): void {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  const days = hm?.restDays ?? w.cfg.fatigue.resetDays;
  const today = dayOf(w.t, w.cfg);
  let endDay = -1;
  // labor.homeRun.noIdleFuelOnDaysOff: when the days off begin, kept for offAtHomeTrucks (for a company the switch binds).
  const keepFrom = noIdleFuelOnDaysOffOn(w, c);
  for (const d of seatedDrivers(w, t)) {
    d.wantsHome = false;
    // A day they drove home on isn't a day off: the days off start tomorrow.
    d.homeUntilDay = (d.drivenMinToday > 0 ? today + 1 : today) + days;
    if (keepFrom) d.daysOffFromT = d.drivenMinToday > 0 ? (today + 1) * w.cfg.time.gameMinutesPerDay : w.t;
    else if (d.daysOffFromT !== undefined) delete d.daysOffFromT; // an earlier days off' minute is not these days off
    if (d.homeUntilDay > endDay) endDay = d.homeUntilDay;
    notice(w, c.id, `${d.owner ? "You're" : `${label(d)} is`} home for ${days} days off${d.fatigue >= w.cfg.fatigue.tiredAt ? " (much needed)" : ""}.`, "info", t.id);
  }
  // The idle clock (dispatcherLimits.ts noLoadFor) starts again when the days off end (standingOrders.ts resting).
  if (endDay >= 0 && t.loadId === null && t.nextLoadId === undefined && noLoadClockOn(w, c)) t.sitSinceT = endDay * w.cfg.time.gameMinutesPerDay;
}

/**
 * labor.homeRun.ownerOutEndsDaysOff (for a company the switch binds): the truck sets out on a job (trips.ts startJob: off
 * to the pickup, or loading where it stands) while its owner-operator, seated on it, is on days off (home until a later
 * day): from this minute the owner is not on days off. The owner's Staff.homeUntilDay is cleared, and with it the minute
 * the days off began (Staff.daysOffFromT). Nothing else is changed: the days off already ended at home were counted by
 * dailyDrivers as each day ended, the days-away count stands as it is, and a hired driver seated with the owner keeps
 * their days off (rule H holds such a truck before a job can start). Off, or another company: nothing.
 */
export function ownerBackOut(w: World, c: Company, t: Truck): void {
  if (!ownerOutEndsDaysOffOn(w, c)) return;
  const today = dayOf(w.t, w.cfg);
  for (const d of seatedDrivers(w, t)) {
    if (!d.owner || d.homeUntilDay === null || d.homeUntilDay <= today) continue;
    d.homeUntilDay = null;
    if (d.daysOffFromT !== undefined) delete d.daysOffFromT;
  }
}

/** homeArrival's test, reading only: the truck stands at home, and its days off would start now. */
export function homeTimeDue(w: World, t: Truck): boolean {
  if (!t.companyId) return false;
  const c = companyById(w, t.companyId);
  return standingAtHome(w, c, t) && (seatedDrivers(w, t).some((d) => d.wantsHome) || (w.cfg.labor.homeAtOnce && dueHomeNow(w, c, t)));
}

/**
 * labor.dueHomePlan (the director's ruling 17, amending §5 and 0.25.1 ruling 2): a load booked ahead is freight on, so a due
 * driver home with one hauls it first, as freight in the trailer is delivered first; the days off start when they're home
 * with nothing on and nothing booked ahead. Told as the load goes (trips.ts setIdle).
 */
export function homeTimeWaits(w: World, t: Truck, load: Load): void {
  const d = t.driverId ? w.staff[t.driverId - 1] : undefined;
  if (!d || !t.companyId) return;
  const lane = `${w.net.places[load.originPlace]!.name} → ${w.net.places[load.destPlace]!.name}`;
  const day = weekdayName(Math.max(w.t, load.readyT ?? w.t), w.cfg);
  notice(w, t.companyId, d.owner ? `You're due for days off, but ${lane} is booked for ${day}. That load goes first, and your days off start once you're home with nothing booked.` : `${label(d)} is due for days off, but ${lane} is booked for ${day}. That load goes first, and their days off start once they're home with nothing booked.`, "info", t.id);
}

/**
 * A truck just went idle: if it's home and a driver was heading there for days off, they start now. labor.homeAtOnce (the
 * director's ruling 2): a driver due home by the home rule's days out starts them now too, inside the radius that counts a
 * night at home, rather than at the next round's look (board.ts maybeReposition), before the hour's dispatch can book the
 * truck out again.
 */
export function homeArrival(w: World, t: Truck): void {
  if (!t.companyId) return;
  const c = companyById(w, t.companyId);
  if (!standingAtHome(w, c, t)) return;
  if (seatedDrivers(w, t).some((d) => d.wantsHome) || (w.cfg.labor.homeAtOnce && dueHomeNow(w, c, t))) startHomeTime(w, c, t);
}
/**
 * An order for days off on a truck (labor.homeRun, the director's ruling 3 of 2026-12-11), for the page. Reads only.
 * - `ordered`: an order for days off stands: a seated driver wants home (Staff.wantsHome: "Head home for days off" or
 *   Send home, by send_home, or the home rule's own run home) and the days off have not started.
 * - `started`: the days off have started (a driver the home rules read, crewOf, is home until a later day).
 * - `canCallOff`: `ordered`, and call_off_home would take it now (labor.homeRun.callOff, a company the limits bind).
 * - `due`: a driver the home rules read is at or past the home rule's days out. Calling off leaves this as it is.
 * - `run`: the home rule's run home posted on the truck (labor.homeRun.noticeRounds; Truck.moveNotice via "home"): the
 *   round and the game minute it goes at, the home hub, the empty miles, the cost and what it takes from the cash, as
 *   posted. Null with none.
 * Null for a truck with no company or nobody driving it.
 */
export interface HomeOrder {
  ordered: boolean;
  started: boolean;
  canCallOff: boolean;
  due: boolean;
  run: { round: number; dueT: number; hub: number; emptyMi: number; costFd: number; cashFd: number } | null;
}

export function homeOrderOf(w: World, t: Truck): HomeOrder | null {
  if (!t.companyId || !crewed(t)) return null;
  const c = companyById(w, t.companyId);
  const day = dayOf(w.t, w.cfg);
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  const started = crewOf(w, t).some((d) => d.homeUntilDay !== null && d.homeUntilDay > day);
  const ordered = !started && seatedDrivers(w, t).some((d) => d.wantsHome);
  const due = hm !== undefined && crewOf(w, t).some((d) => d.awayDays >= hm.afterDays);
  const n = t.moveNotice;
  const run = n !== undefined && n.via === "home" ? { round: n.round, dueT: n.dueT ?? 0, hub: n.hub, emptyMi: n.emptyMi ?? 0, costFd: n.costFd ?? 0, cashFd: n.cashFd ?? 0 } : null;
  return { ordered, started, canCallOff: ordered && homeCallOffOn(w, c), due, run };
}

/**
 * labor.homeRun.callOff (ruling 3 rule 1): the call_off_home action's work, or why it is refused. It takes the order for
 * days off off the truck: each seated driver's Staff.wantsHome is cleared, and nothing else is changed. Before the truck
 * sets out nothing moves (a truck on a job finishes it and is free as any other). A truck already running empty to its
 * home hub runs on as the owner's own empty move: the idle clock runs on over it, as over reposition_truck's
 * (dispatcherLimits.ts carryNoLoadClock), and the owner may turn it as any other. A driver at or past the home rule's
 * days out is still due, so the home rule reads them as before. A run home posted on the truck is taken away by the
 * act (dispatcherLimits.ts ownerActs, logged with cause "owner"). Refused once the days off have started.
 */
export function callOffHome(w: World, c: Company, t: Truck): string | null {
  if (!homeCallOffOn(w, c)) return "days off can't be called off yet";
  if (!crewed(t)) return "nobody is driving it";
  const order = homeOrderOf(w, t);
  if (order?.started) return "the days off have already started";
  if (!order?.ordered) return "no days off are ordered for this truck";
  for (const d of seatedDrivers(w, t)) d.wantsHome = false;
  if (t.status === "repositioning" && t.targetHub === c.homeHub) carryNoLoadClock(w, t);
  return null;
}

/**
 * labor.homeRun.noIdleFuelOnDaysOff (ruling 3 rule 5): the trucks that burn no idle fuel at the end of `day` (step.ts
 * endOfDay, read before dailyLabor moves the drivers' days on): idle within the home radius (standingAtHome) for a
 * company the switch binds, with a driver the home rules read (crewOf) on days off that day and undriven, as
 * dailyDrivers counts a day off (home until a later day), whose days off had begun when the day began (Staff.daysOffFromT
 * at or before the day's first minute): days off ordered during a day waive nothing that day, and a driver who drove home
 * has the next day waived. A driver whose days off carry no daysOffFromT (set before it was kept, or while the switch was
 * off) waives no day until the next days off set it. Null with the switch off for every company, reading nothing.
 */
export function offAtHomeTrucks(w: World, day: number): Set<number> | null {
  if (w.cfg.labor.homeRun?.noIdleFuelOnDaysOff !== true) return null;
  const out = new Set<number>();
  for (const t of w.trucks) {
    if (t.status !== "idle" || !t.companyId || !t.driverId) continue;
    const c = companyById(w, t.companyId);
    if (!noIdleFuelOnDaysOffOn(w, c) || !standingAtHome(w, c, t)) continue;
    const dayStart = day * w.cfg.time.gameMinutesPerDay;
    if (crewOf(w, t).some((d) => d.homeUntilDay !== null && d.homeUntilDay > day && d.drivenMinToday === 0 && d.daysOffFromT !== undefined && d.daysOffFromT <= dayStart)) out.add(t.id);
  }
  return out;
}

/** standingOrders.ts needsHome by the home rule's days out, for a driver not already on days off (no import edge to it). */
function dueHomeNow(w: World, c: Company, t: Truck): boolean {
  const day = dayOf(w.t, w.cfg);
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  // L5: any seated driver (crewOf) past the home rule's days out and not already on days off.
  return hm !== undefined && crewOf(w, t).some((d) => !(d.homeUntilDay !== null && d.homeUntilDay > day) && d.awayDays >= hm.afterDays);
}

/** The driver fatigue a truck runs with: the average of its seated drivers'. */
export function driverFatigue(w: World, t: Truck): number {
  const ds = seatedDrivers(w, t);
  return ds.length ? ds.reduce((s, d) => s + d.fatigue, 0) / ds.length : 0;
}

/**
 * Daily, every employed driver: days out and days off, fatigue from weeks on the
 * road and long days (a buffer banked by extra days off absorbs it first), per
 * diem for every day away, and the morale cost of running tired.
 */
export function dailyDrivers(w: World): void {
  const f = w.cfg.fatigue;
  const perDiem = w.cfg.labor.driver.perDiemFd;
  const today = dayOf(w.t, w.cfg);
  for (const s of w.staff) {
    if (s.status !== "employed" || s.kind !== "driver") continue;
    const c = companyById(w, s.companyId);
    const t = s.truckId ? truckById(w, s.truckId) : null;
    const hours = s.drivenMinToday / 60;
    // labor.daysOffFull: the day just ended was one of the days off (today <= homeUntilDay), undriven, is a day off at home
    // whatever the truck is doing now: the hour's dispatch can take the truck at the very midnight the days off end, before
    // this check, and the last day off would go uncounted (and fatigue never reset).
    // labor.truckLessHomeByHub (the red team's 0.25.3 pass, finding 6): the days-off credit counts only where the driver
    // is home (the truck at home, or off it inside the home radius), so a window cut by driving out isn't rest anywhere.
    const homeNow = !w.cfg.labor.truckLessHomeByHub || (t ? standingAtHome(w, c, t) : s.lastHub === undefined || hubMiles(w, s.lastHub, c.homeHub) <= w.cfg.map.nearbyRadiusMi);
    const dayOff = w.cfg.labor.daysOffFull && s.homeUntilDay !== null && today <= s.homeUntilDay && hours === 0 && homeNow;
    // labor.busToTruck (§19): on the bus to a truck, days away with no rest, wherever they left from.
    const ridingOut = s.bus !== undefined && s.bus.done !== true && s.bus.to !== undefined;
    // labor.busHome (0.25.3): a driver with no truck away from home rides the bus home, or arrives.
    const onBus = busOn(w) && busHome(w, c, s, t, today);
    // labor.truckLessHomeByHub (the sprint pass): off the truck, home only inside the home radius of where they stepped off.
    const strayed = !t && w.cfg.labor.truckLessHomeByHub === true && s.lastHub !== undefined && hubMiles(w, s.lastHub, c.homeHub) > w.cfg.map.nearbyRadiusMi;
    const home = !ridingOut && ((!t && !strayed) || dayOff || (t !== null && standingAtHome(w, c, t)));
    s.drivenMinToday = 0;
    if (home && hours === 0) {
      // A day off at home.
      s.awayDays = 0;
      s.restDays++;
      if (s.restDays >= f.resetDays) {
        s.fatigue = 0;
        if (s.restDays > f.resetDays) s.buffer = Math.min(f.bufferMax, s.buffer + f.bufferPerExtraDay);
      } else s.fatigue = Math.max(0, s.fatigue - f.recoverAtHome);
      // labor.daysOffFull (the economy's ruling): free once the end day has come, as resting() reads it; off, a day early.
      if (s.homeUntilDay !== null && (w.cfg.labor.daysOffFull ? today : today + 1) >= s.homeUntilDay) s.homeUntilDay = null;
      continue;
    }
    s.restDays = 0;
    if (home) s.awayDays = 0;
    else {
      s.awayDays++;
      // A layover: a truck that has sat idle away from home for a day or more costs the company per diem.
      if (hours === 0 && t && t.status === "idle" && w.t - t.idleSinceT >= w.cfg.time.gameMinutesPerDay) {
        const due = perDiem * (t.mods.sleeper ? 0.5 : 1); // a sleeper halves the layover (items.ts)
        w.ledger.post(w.t, companyAccount(c.id), "sink:per_diem", due, `perdiem:${s.id}`);
        c.operating.costFd += due;
      } else if (strayed && hours === 0 && !onBus) {
        // labor.truckLessHomeByHub: off the truck away from home, a layover with no cab to sleep in (on the bus, the fare holds it).
        w.ledger.post(w.t, companyAccount(c.id), "sink:per_diem", perDiem, `perdiem:${s.id}`);
        c.operating.costFd += perDiem;
      }
    }
    let accrual = 0;
    if (hours > f.longDayHours) {
      accrual += f.perHourOver * (hours - f.longDayHours) * (1 + f.consecutiveMult * Math.min(s.longDays, f.consecutiveCap));
      s.longDays++;
    } else s.longDays = 0;
    if (s.awayDays > f.roadDays) accrual += f.roadPerDay * (1 + (s.awayDays - f.roadDays) / f.roadDays);
    // A banked buffer absorbs the build-up first; every day recovers a little (more for a day off on the road).
    const fromBuffer = Math.min(s.buffer, accrual);
    s.buffer -= fromBuffer;
    const before = s.fatigue;
    s.fatigue = clamp(s.fatigue + accrual - fromBuffer - (hours === 0 ? f.restDayOnRoad : f.recoverPerDay), 0, 1);
    if (before < f.tiredAt && s.fatigue >= f.tiredAt) notice(w, c.id, `${label(s)} is running tired: ${s.awayDays} days on the road${s.longDays > 1 ? `, ${s.longDays} long days in a row` : ""}. Crash odds are up and they're slowing down.`, "bad", t?.id);
    if (!s.owner && s.fatigue > 0.5) s.morale = clamp(s.morale - f.moralePerDay * (s.fatigue - 0.5) * 2, 0, 1);
  }
}

/** labor.busHome, which runs only with labor.truckLessHomeByHub (a config without the key reads as off). */
const busOn = (w: World): boolean => w.cfg.labor.busHome?.enabled === true && w.cfg.labor.truckLessHomeByHub === true;

/** A driver on the bus home now (labor.busHome): a trip under way, and no truck. */
export const onTheBus = (s: Staff): boolean => s.bus !== undefined && s.bus.done !== true && s.truckId === 0;

/** labor.busToTruck (the director's sprint §19 and §20), which runs only with the bus home it mirrors. */
export const busToTruckOn = (w: World): boolean => busOn(w) && w.cfg.labor.busToTruck?.enabled === true;

/** The bus from hub to hub, priced as the bus home's: miles a day, a fare of fareDays' per diem plus a day's for each day on it. */
export function busRide(w: World, fromHub: number, toHub: number): { miles: number; days: number; fareFd: number; arriveDays: number } {
  const k = w.cfg.labor.busHome;
  const miles = hubMiles(w, fromHub, toHub);
  const days = miles / k.miPerDay;
  return { miles, days, fareFd: w.cfg.labor.driver.perDiemFd * (k.fareDays + days), arriveDays: Math.ceil(days) };
}

/** §19: the rider a truck's empty seat is held for while they're on the bus to it, if any. */
export function heldFor(w: World, t: Truck): Staff | undefined {
  if (!t.companyId) return undefined;
  return (w.staffByCompany.get(t.companyId) ?? []).find((s) => s.bus !== undefined && s.bus.done !== true && s.bus.to === t.id);
}

/** §19: due for days off by the home rule (or sent home): the home rule is the driver's, so no bus to a truck first. */
function dueHome(c: Company, s: Staff): boolean {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  return s.wantsHome || (hm !== undefined && s.awayDays >= hm.afterDays);
}

/**
 * §19: why `s` can't be sent by bus to `truck`, or null. A driver with no truck, hired or the owner, standing at another
 * hub, not on days off nor due for them, not on a bus already; the truck the company's, at a hub, its seat empty and not
 * held for another rider. Reads only (the page offers only what this allows).
 */
export function sendBlock(w: World, c: Company, s: Staff, truck: Truck): string | null {
  if (!busToTruckOn(w)) return "there's no bus to a truck";
  if (s.companyId !== c.id || s.status !== "employed" || s.kind !== "driver") return "not one of your drivers";
  const who = s.owner ? "you" : s.name;
  if (s.truckId) return `${s.owner ? "you already have" : `${s.name} already has`} a truck`;
  if (onTheBus(s)) return `${s.owner ? "you're" : "they're"} already on the bus`;
  if (s.homeUntilDay !== null && s.homeUntilDay > dayOf(w.t, w.cfg)) return `${s.owner ? "you're" : `${s.name} is`} on days off`;
  if (dueHome(c, s)) return `${s.owner ? "you're" : `${s.name} is`} due for days off first`;
  if (truck.companyId !== c.id) return "not your truck";
  if (s.lastHub === undefined || s.lastHub === truck.hub) return `${who} can take that seat without a bus`;
  if (crewed(truck)) return "that truck already has a driver";
  if (!(truck.status === "idle" || truck.status === "parked" || truck.status === "repair")) return "the truck must be at a hub";
  const held = heldFor(w, truck);
  if (held && held.id !== s.id) return `that seat is held for ${held.name}, who's on the bus`;
  return null;
}

/**
 * §19: starts the ride to `truck` from where `s` stands, the fare paid by `c` now, the seat held while they ride. The
 * notice names the day they arrive, the day the seat is taken (the writer's §15 item 7), and says auto-staff sent them
 * when it did (`by`).
 */
function startRide(w: World, c: Company, s: Staff, truck: Truck, by: "player" | "auto" = "player"): void {
  const from = s.lastHub!;
  const r = busRide(w, from, truck.hub);
  w.ledger.post(w.t, companyAccount(c.id), "sink:per_diem", r.fareFd, `bus:${s.id}`);
  c.operating.costFd += r.fareFd;
  s.bus = { from, miles: r.miles, fareFd: r.fareFd, leftT: w.t, arriveDay: dayOf(w.t, w.cfg) + r.arriveDays, to: truck.id, toHub: truck.hub, toPlace: truck.place };
  s.trucklessDays = 0;
  const arriving = weekdayName(s.bus.arriveDay * w.cfg.time.gameMinutesPerDay, w.cfg).slice(0, 3);
  const ride = `from ${whereOff(w, s)} to Truck ${truck.id} at ${w.net.places[truck.place]!.name}, arriving ${arriving}, for ${fmtInt(r.fareFd)} FD.`;
  const text = by === "auto" ? `Auto-staff sent ${s.owner ? "you" : label(s)} by bus ${ride}` : `${s.owner ? "You take" : `${label(s)} takes`} the bus ${ride}`;
  notice(w, c.id, text, "info", truck.id);
}

/** §19: the player's Send (send_driver), or auto-staff's. */
export function sendByBus(w: World, c: Company, s: Staff, truck: Truck): string | null {
  const why = sendBlock(w, c, s, truck);
  if (why) return why;
  startRide(w, c, s, truck);
  return null;
}

/** §20: the ride a pool driver let go within poolWeeks needs before a seat in `truck` at another hub (at the hirer's cost), or null. */
export function poolRide(w: World, s: Staff, truck: Truck | null): ReturnType<typeof busRide> | null {
  if (!busToTruckOn(w) || !truck || s.pooledDay === undefined || s.lastHub === undefined) return null;
  if (dayOf(w.t, w.cfg) - s.pooledDay >= w.cfg.labor.busToTruck.poolWeeks * 7) return null;
  return s.lastHub === truck.hub ? null : busRide(w, s.lastHub, truck.hub);
}

/** §19: arriving, the rider takes the held seat if the truck still stands there empty; else they stand there with none. */
function arriveAtTruck(w: World, c: Company, s: Staff, today: number): boolean {
  const b = s.bus!;
  if (today < b.arriveDay) return true;
  b.done = true;
  s.lastHub = b.toHub!;
  s.lastPlace = b.toPlace!;
  s.trucklessDays = 0;
  const t = w.trucks[b.to! - 1];
  const town = w.net.places[b.toPlace!]!.name;
  if (t && t.companyId === c.id && !crewed(t) && t.hub === b.toHub && (t.status === "idle" || t.status === "parked" || t.status === "repair")) {
    seatDriver(w, s, t);
    notice(w, c.id, `${s.owner ? "You're" : `${label(s)} is`} off the bus at ${town} and in Truck ${t.id}.`, "good", t.id);
  } else notice(w, c.id, `${s.owner ? "You're" : `${label(s)} is`} off the bus at ${town}, but the truck there is gone, so there's no truck for ${s.owner ? "you" : "them"} now.`, "bad");
  return true; // the fare covers the day they arrive
}

/** Where a driver with no truck stands, by its town (QA's 0.25.3 replay: towns, never codes or a market's hub for a town in it). */
export const whereOff = (w: World, s: Staff): string => (s.lastPlace !== undefined ? w.net.places[s.lastPlace]!.name : s.lastHub !== undefined ? w.net.hubs[s.lastHub]!.name : "");

/**
 * Whether a driver can reach a truck to sit in it now (assign_driver): on the bus home, or standing at another hub (R12's
 * clocks, off a truck where they left it), they can't. The refusal names towns. Reads only.
 */
export function seatReach(w: World, s: Staff, truck: Truck): string | null {
  if (onTheBus(s)) return s.bus!.to !== undefined ? `they're on the bus to ${w.net.places[s.bus!.toPlace!]!.name}` : "they're on the bus home";
  if (!clocksFollowDriver(w)) return null;
  const town = (t: Truck) => w.net.places[t.place]!.name;
  if (s.truckId && s.truckId !== truck.id && truckById(w, s.truckId).hub !== truck.hub) return `their truck is at ${town(truckById(w, s.truckId))}, and that one is at ${town(truck)}`;
  if (!s.truckId && s.lastHub !== undefined && s.lastHub !== truck.hub) return `they're at ${whereOff(w, s)}, and that truck is at ${town(truck)}`;
  return null;
}

/**
 * Why a driver of `c` can't take this seat (assign_driver; `team`, the co-driver's), or null. QA's 0.25.3 replay (R7): the
 * page offers only the seats this allows, and every refusal names towns, never codes. Reads only.
 */
export function seatBlock(w: World, c: Company, s: Staff, truck: Truck, team: boolean): string | null {
  const atHub = (st: string) => st === "idle" || st === "parked" || st === "repair";
  if (s.companyId !== c.id || s.status !== "employed" || s.kind !== "driver") return "not one of your drivers";
  if (s.truckId && !atHub(truckById(w, s.truckId).status)) return "their truck is on the road";
  if (truck.companyId !== c.id) return "not your truck";
  if (!atHub(truck.status)) return "the truck must be at a hub";
  const reach = seatReach(w, s, truck);
  if (reach) return reach;
  const held = heldFor(w, truck);
  if (held && held.id !== s.id) return `that seat is held for ${held.name}, who's on the bus`;
  if (team) {
    if (!crewed(truck)) return "that truck needs a driver before a co-driver";
    if (truck.coDriverId) return "that truck already runs as a team";
    if (truck.driverId === s.id) return "they already drive it";
  } else if (crewed(truck) && truck.driverId !== s.id) return "that truck already has a driver";
  return null;
}

/**
 * labor.busHome (ruleset 0.25.3; the director's sprint §9, the economy's sizes), from dailyDrivers for each employed
 * driver before the day is read: true while the driver rides. Seated, the wait and any trip end. Off the truck outside
 * the home radius, the driver waits a day if the company staffs by hand (a seat swap or a same-day relay at that hub),
 * or none for a bot or an auto-staffed company, unless an empty truck of theirs at that hub needs a driver; then rides
 * home hub to hub at miPerDay, for fareDays of per diem plus the per diem of each day on the bus, told as they leave.
 * Arriving (from the start of the arrival day): the last hub is the home hub, and the days off start if due.
 */
function busHome(w: World, c: Company, s: Staff, t: Truck | null, today: number): boolean {
  if (t) {
    if (s.trucklessDays) s.trucklessDays = 0;
    if (s.bus && !s.bus.done) s.bus.done = true; // seated on the way, by hand (auto-staff seats a rider only once home)
    return false;
  }
  const k = w.cfg.labor.busHome;
  if (s.bus && !s.bus.done && s.bus.to !== undefined) return arriveAtTruck(w, c, s, today); // labor.busToTruck (§19)
  if (s.bus && !s.bus.done) {
    if (today < s.bus.arriveDay) return true;
    s.bus.done = true;
    s.lastHub = c.homeHub;
    delete s.lastPlace; // home: the home market's own name
    s.trucklessDays = 0;
    // Home: the days off start if due (the company's home-time order, or a Send home that was waiting).
    const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
    const off = s.homeUntilDay === null || s.homeUntilDay <= today;
    if (off && (s.wantsHome || (hm !== undefined && s.awayDays >= hm.afterDays))) {
      const days = hm?.restDays ?? w.cfg.fatigue.resetDays;
      s.wantsHome = false;
      s.homeUntilDay = today + days;
      if (s.daysOffFromT !== undefined) delete s.daysOffFromT; // not kept for days off begun off the bus (offAtHomeTrucks)
      notice(w, c.id, `${s.owner ? "You're" : `${label(s)} is`} off the bus and home for ${days} days off${s.fatigue >= w.cfg.fatigue.tiredAt ? " (much needed)" : ""}.`, "info");
    }
    return false;
  }
  if (s.lastHub === undefined || s.lastHub === c.homeHub || (s.homeUntilDay !== null && s.homeUntilDay > today)) return false;
  const miles = hubMiles(w, s.lastHub, c.homeHub);
  if (miles <= w.cfg.map.nearbyRadiusMi) return false;
  s.trucklessDays = (s.trucklessDays ?? 0) + 1;
  const automatic = !c.human || c.autoStaff;
  const wait = automatic ? 0 : k.waitDays;
  if (s.trucklessDays <= wait) return false;
  if (automatic && (w.trucksByCompany.get(c.id) ?? []).some((x) => !crewed(x) && x.hub === s.lastHub && (x.status === "idle" || x.status === "repair"))) return false;
  const days = miles / k.miPerDay;
  const fareFd = w.cfg.labor.driver.perDiemFd * (k.fareDays + days);
  w.ledger.post(w.t, companyAccount(c.id), "sink:per_diem", fareFd, `bus:${s.id}`);
  c.operating.costFd += fareFd;
  s.bus = { from: s.lastHub, miles, fareFd, leftT: w.t, arriveDay: today + Math.ceil(days) };
  const who = s.owner ? "you" : label(s);
  notice(w, c.id, `There's no truck for ${who} at ${whereOff(w, s)}, so ${s.owner ? "you're" : "they're"} taking the bus home: about ${Math.round(days * 24)} hours, ${fmtInt(fareFd)} FD.`, "info");
  return true;
}

/**
 * The director's rule I (labor.seatPaidDrivers; director-playtest-rulings-2026-11-10.md): for a company that staffs by hand,
 * a hired driver with no truck takes an empty one at the hub where they stand, idle trucks before ones in the shop, told in
 * the feed. A parked truck is the player's to restart, and the owner keeps their own choice of seat (Staff), so neither
 * moves here; the owner's empty truck counts as empty.
 */
export function seatPaidDrivers(w: World, c: Company): void {
  if (c.authority.status === "revoked" || c.liquidatingSince !== null) return;
  const promised = new Set<number>();
  for (const s of w.staff) if (s.offer && s.offer.companyId === c.id && s.offer.truckId) promised.add(s.offer.truckId);
  if (busToTruckOn(w)) for (const t of w.trucksByCompany.get(c.id) ?? []) if (heldFor(w, t)) promised.add(t.id); // §19: held for a rider
  const empty = w.trucksByCompany
    .get(c.id)!
    .filter((t) => !crewed(t) && (t.status === "idle" || t.status === "repair") && !promised.has(t.id))
    .sort((a, b) => Number(a.status === "repair") - Number(b.status === "repair") || a.id - b.id);
  if (!empty.length) return;
  for (const s of driversOf(w, c.id)) {
    if (s.owner || s.status !== "employed" || s.truckId !== 0 || s.offer) continue;
    if (s.homeUntilDay !== null && s.homeUntilDay > dayOf(w.t, w.cfg)) continue; // on days off (the red team's finding 8)
    const i = empty.findIndex((t) => s.lastHub === undefined || s.lastHub === t.hub);
    if (i < 0) continue;
    const t = empty.splice(i, 1)[0]!;
    seatDriver(w, s, t);
    notice(w, c.id, `${label(s)} took the empty truck at ${w.net.hubs[t.hub]!.name}: a paid driver doesn't sit beside an empty truck.`, "info", t.id);
  }
}

/**
 * Keeps seats filled for a company that lets the engine do it (every bot; humans
 * by default): idle drivers onto empty trucks, then the cheapest decent hire from
 * the pool, and a dispatcher once the fleet outgrows the owner's span.
 */
export function autoStaff(w: World, c: Company, minDriverSkill = 0, minDispatcherSkill = 0): void {
  if (c.authority.status === "revoked" || c.liquidatingSince !== null) return;
  autoManagers(w, c);
  // R8 (guard.hireCoverWeeks; 0 is no guard): no hire while cash covers less than that many weeks of the new wages
  // of this pass. The first hire held back is left on the company for the Needs-you line.
  const g = w.cfg.guard;
  const cover = c.human || !g.hireCoverHumansOnly ? g.hireCoverWeeks : 0;
  let added = 0;
  if (c.hireBlock) c.hireBlock = null; // only touched once the guard has held something, so a world without it is unchanged
  const affordable = (s: Staff): boolean => {
    if (cover <= 0) return true;
    const weekly = weeklyWage(w, s, askOf(w, c, s));
    const needFd = cover * (added + weekly);
    if (w.ledger.balance(companyAccount(c.id)) + 1e-9 >= needFd) {
      added += weekly;
      return true;
    }
    // The pass's first hold is the one the player sees (a seat before the dispatcher).
    if (!c.hireBlock) {
      c.hireBlockedDays = (c.hireBlockedDays ?? 0) + 1;
      c.hireBlock = { staffId: s.id, kind: s.kind, weeklyFd: weekly, needFd, day: dayOf(w.t, w.cfg) };
    }
    return false;
  };
  const fleet = w.trucksByCompany.get(c.id)!;
  // labor.busHome (the red team's 0.25.3 pass, findings 4 and 5): with the bus, a driver with no truck is seated only where
  // they stand (lastHub; a new hire from the pool anywhere) and never while riding the bus home, until the bus to a truck
  // is built, so the bus home and a seat anywhere aren't a free ride back; and an owner beside an empty truck of theirs takes it.
  const here = (s: Staff, t: Truck): boolean => !busOn(w) || (!onTheBus(s) && (s.lastHub === undefined || s.lastHub === t.hub));
  // The owner drives for free: if they have no truck, they take over from a hire at a hub.
  const owner = fleet.length ? w.staffByCompany.get(c.id)!.find((s) => s.owner && s.status === "employed" && s.truckId === 0) : undefined;
  if (owner) {
    const open = busOn(w) ? fleet.find((t) => !crewed(t) && (t.status === "idle" || t.status === "parked" || t.status === "repair") && here(owner, t)) : undefined;
    const seat = open ?? fleet.find((t) => (t.status === "idle" || t.status === "parked" || t.status === "repair") && crewed(t) && t.coDriverId === 0 && !staffById(w, t.driverId).owner && here(owner, t));
    if (seat) seatDriver(w, owner, seat);
  }
  // Seats to fill: trucks on the road first, parked ones last; a seat promised to someone we're hiring away is kept for them.
  const promised = new Set<number>();
  for (const s of w.staff) if (s.offer && s.offer.companyId === c.id && s.offer.truckId) promised.add(s.offer.truckId);
  if (busToTruckOn(w)) for (const t of fleet) if (heldFor(w, t)) promised.add(t.id); // §19: held for a rider
  const empty = fleet
    .filter((t) => !crewed(t) && (t.status === "idle" || t.status === "parked" || t.status === "repair") && !promised.has(t.id))
    .sort((a, b) => Number(a.status === "parked") - Number(b.status === "parked") || a.id - b.id);
  if (empty.length > 0) {
    const spare = driversOf(w, c.id).filter((s) => s.truckId === 0 && !s.offer);
    if (busOn(w)) {
      // Each spare driver onto an empty truck where they stand (or anywhere, fresh from the pool), the trucks in order.
      for (const s of spare) {
        const i = empty.findIndex((t) => here(s, t));
        if (i >= 0) seatDriver(w, s, empty.splice(i, 1)[0]!);
      }
    } else while (empty.length > 0 && spare.length > 0) seatDriver(w, spare.shift()!, empty.shift()!);
    // labor.busToTruck (§19): before a hire, a driver of theirs with no truck rides to an empty seat on the road: the
    // nearest who can go, within maxDays on the bus (the fare and the days counted against a hire's).
    if (busToTruckOn(w)) {
      const riders = [...spare, ...(owner ? [owner] : [])].filter((s) => s.truckId === 0);
      for (const t of [...empty]) {
        if (t.status === "parked") continue;
        let best: { s: Staff; days: number } | null = null;
        for (const s of riders) {
          if (sendBlock(w, c, s, t) !== null) continue;
          const days = busRide(w, s.lastHub!, t.hub).days;
          if (days <= w.cfg.labor.busToTruck.maxDays && (!best || days < best.days)) best = { s, days };
        }
        if (!best) continue;
        startRide(w, c, best.s, t, "auto");
        riders.splice(riders.indexOf(best.s), 1);
        empty.splice(empty.indexOf(t), 1);
      }
    }
    // Parked trucks don't need a driver until they're back on the road.
    const needed = empty.filter((t) => t.status !== "parked");
    if (needed.length > 0) {
      // Best value: what they ask, less roughly what their skill saves in fuel and repairs.
      const value = (s: Staff) => askingPay(w, s) - 0.35 * s.skill;
      const pool = poolOf(w, "driver")
        .filter((s) => s.skill >= minDriverSkill)
        .sort((a, b) => value(a) - value(b) || a.id - b.id);
      for (const t of needed) {
        let s: Staff | undefined;
        if (busToTruckOn(w)) {
          // labor.busToTruck (§20): a driver let go at another hub within poolWeeks rides here first, at this company's
          // cost: the fare, over a week's miles, counts against their ask, and a ride past maxDays rules them out.
          const cost = (x: Staff): number => {
            const r = poolRide(w, x, t);
            return r === null ? value(x) : r.days > w.cfg.labor.busToTruck.maxDays ? Infinity : value(x) + r.fareFd / w.cfg.labor.hiring.milesPerWeek;
          };
          let at = -1;
          let best = Infinity;
          pool.forEach((x, i) => {
            const v = cost(x);
            if (v < best) {
              best = v;
              at = i;
            }
          });
          s = at >= 0 ? pool.splice(at, 1)[0] : undefined;
        } else s = pool.shift();
        if (!s || !affordable(s)) break;
        hire(w, c, s, askOf(w, c, s), t);
      }
    }
  }
  const operating = operatingCount(w, c.id);
  const profile = dispatchProfile(w, c, operating);
  if (profile.coverage < 1) {
    const pool = poolOf(w, "dispatcher")
      .filter((s) => s.skill >= minDispatcherSkill)
      .sort((a, b) => askingPay(w, a) / spanOf(w, a) - askingPay(w, b) / spanOf(w, b) || a.id - b.id);
    if (pool[0] && affordable(pool[0])) hire(w, c, pool[0], askingPay(w, pool[0]), null);
    return;
  }
  // A dispatcher the fleet no longer needs (it shrank) is let go: the least skilled one whose span isn't needed.
  const team = dispatchersOf(w, c.id).sort((a, b) => a.skill - b.skill || a.id - b.id);
  for (const d of team) {
    if (profile.span - spanOf(w, d) >= operating) {
      releaseStaff(w, d);
      return;
    }
  }
}

/** A week of a hire's wage at this pay: a driver's at labor.hiring.milesPerWeek (the sign-on and severance week), anyone else's the quoted weekly pay. */
export const weeklyWage = (w: World, s: Staff, pay: number): number => (s.kind === "driver" ? pay * w.cfg.labor.hiring.milesPerWeek : pay);

/** Fraction of a year someone has worked here. */
const tenureYears = (w: World, s: Staff) => (dayOf(w.t, w.cfg) - s.hiredDay) / w.cfg.time.daysPerSeason;

/** Pushed to break the rules: the company runs illegal hours or speed. */
export const pushesRules = (c: Company) => c.policy.hos !== "legal" || c.policy.speed !== "legal";

/**
 * Weekly: experience turns into skill, dispatchers draw their salaries, morale
 * drifts toward what the job deserves, unhappy people quit, and the pool takes in
 * new people and loses retirees.
 */
export function weeklyLabor(w: World): void {
  const { labor } = w.cfg;
  const { morale } = labor;
  const rng = w.rng.labor;
  for (const c of w.companies) {
    const od = c.ownerDispatch;
    const learned = od.experience - od.learned;
    if (learned > 0) {
      od.skill = clamp(od.skill + (od.potential - od.skill) * (learned / labor.dispatcher.learnLoads), 0, 1);
      od.learned = od.experience;
    }
  }
  for (const s of w.staff) {
    if (s.status !== "employed") continue;
    if (isManager(s.kind)) s.pending += 1; // a week on the job
    if (s.pending > 0) {
      const learn = s.kind === "driver" ? labor.driver.learnMiles : s.kind === "dispatcher" ? labor.dispatcher.learnLoads : learnWeeks(w, s.kind);
      s.skill = clamp(s.skill + (s.potential - s.skill) * (s.pending / learn), 0, 1);
      s.experience += s.pending;
      s.pending = 0;
      if (s.truckId) syncTruck(w, truckById(w, s.truckId));
    }
    if (s.owner) continue;
    const c = companyById(w, s.companyId);
    // What counts as "lately" fades over a couple of months.
    s.peakPay = Math.max(s.pay, s.peakPay * 0.97);

    // Morale: pay against what they could get elsewhere, how they're treated, how long they've stayed.
    const truck = s.truckId ? truckById(w, s.truckId) : null;
    let target = 0.6 + morale.payWeight * (s.pay / marketPay(w, s.kind, s.skill) - 1);
    if (pushesRules(c)) target -= morale.pushedPenalty * s.integrity * opsPushedMult(w, c); // an operations manager makes it bearable
    if (truck && truck.lease === "owned" && condition(w.cfg, truck) < 0.35) target -= morale.wornTruckPenalty;
    if (c.safety.rating === "conditional" || c.safety.rating === "unsatisfactory") target -= morale.badRatingPenalty;
    target += Math.min(morale.tenureCap, morale.tenurePerYear * tenureYears(w, s));
    s.morale = clamp(s.morale + morale.adjust * (clamp(target, 0, 1) - s.morale), 0, 1);

    // A driver without a truck, or on one that's parked or for sale, isn't working.
    if (s.kind === "driver" && (s.truckId === 0 || truck?.status === "parked" || truck?.status === "listed")) s.unseatedWeeks++;
    else if (s.kind === "driver") s.unseatedWeeks = 0;
    if (s.offer) continue;
    const quits = rng.next() < morale.quitBase + morale.quitSlope * Math.max(0, 0.5 - s.morale) || s.unseatedWeeks >= morale.unseatedWeeks;
    const retires = rng.next() < labor.pool.retireWeekly;
    if (retires) {
      notice(w, c.id, `${label(s)} is retiring.`, "info", s.truckId || undefined);
      if (free(w, s)) removeStaff(w, s);
      else s.offer = { companyId: 0, pay: 0, truckId: 0, day: dayOf(w.t, w.cfg) - morale.noticeDays };
    } else if (quits) {
      if (s.morale < morale.unhappyBelow) rememberUnderpay(w, c);
      if (free(w, s)) {
        notice(w, c.id, `${label(s)} quit${s.unseatedWeeks >= morale.unseatedWeeks ? ": no truck to drive" : s.morale < 0.3 ? ", unhappy with their pay or how they're treated" : ""}.`, "bad", s.truckId || undefined);
        releaseStaff(w, s);
      } else s.offer = { companyId: 0, pay: 0, truckId: 0, day: dayOf(w.t, w.cfg) - morale.noticeDays };
    }
  }

  // The pool: retirements, then new entrants sized to the gap and the open seats.
  // The pool: people leave faster when work is scarce, and newcomers only come while wages are worth it.
  const drivers = w.staff.filter((s) => s.kind === "driver" && s.status === "employed" && !s.owner).length;
  const slack = drivers > 0 && poolOf(w, "driver").length / drivers > labor.wageIndex.slackPool;
  const leave = labor.pool.retireWeekly * (slack ? labor.pool.slackAttrition : 2);
  for (const s of w.staff) if (s.status === "pool" && rng.next() < leave) s.status = "gone";
  const wagesDraw = w.labor.wageIndex > labor.wageIndex.range[0] + 1e-9;
  for (const kind of poolKinds(w)) {
    const employed = w.staff.filter((s) => s.kind === kind && s.status === "employed" && !s.owner).length;
    const inPool = poolOf(w, kind).length;
    const target = Math.max(labor.pool.minTarget[kind], employed * labor.pool.targetShare[kind]);
    const open = kind === "driver" ? openSeats(w) : 0;
    const n = Math.round((wagesDraw ? labor.pool.baseEntrants[kind] : 0) + labor.pool.fillShare * Math.max(0, target + open - inPool));
    for (let i = 0; i < n; i++) entrant(w, kind);
  }
}

/**
 * Weekly dispatch bills: a dispatcher's pay is quoted for a full span of trucks
 * and billed for the trucks they actually run (past the owner's own), with a
 * quarter of it as a retainer, so a fleet of four pays for one truck's worth.
 */
export function payDispatchers(w: World): void {
  const ownerSpan = w.cfg.labor.owner.span;
  for (const c of w.companies) {
    const team = dispatchersOf(w, c.id).sort((a, b) => b.skill - a.skill || a.id - b.id);
    if (team.length === 0) continue;
    let left = Math.max(0, operatingCount(w, c.id) - ownerSpan);
    for (const d of team) {
      const span = spanOf(w, d);
      const run = Math.min(span, left);
      left -= run;
      w.ledger.post(w.t, companyAccount(c.id), "sink:dispatch", d.pay * Math.max(DISPATCH_RETAINER, run / span), `dispatch:${d.id}`);
    }
  }
  // Managers draw a full week's pay (labor.managers), a sink.
  for (const s of w.staff) {
    if (s.status !== "employed" || !isManager(s.kind)) continue;
    const c = companyById(w, s.companyId);
    w.ledger.post(w.t, companyAccount(c.id), "sink:management", s.pay, `manager:${s.id}`);
    c.operating.costFd += s.pay;
  }
}

export const DISPATCH_RETAINER = 0.25;

export function operatingCount(w: World, companyId: number): number {
  let n = 0;
  for (const t of w.trucksByCompany.get(companyId) ?? []) if (t.status !== "parked" && t.status !== "listed" && t.status !== "retired") n++;
  return n;
}

/** Operating trucks without a driver, across the world. */
function openSeats(w: World): number {
  let n = 0;
  for (const t of w.trucks) {
    if (t.companyId === 0 || crewed(t) || t.status === "parked" || t.status === "listed" || t.status === "retired") continue;
    const c = companyById(w, t.companyId);
    if (c.authority.status === "revoked" || c.liquidatingSince !== null) continue;
    n++;
  }
  return n;
}

/** Monthly: a thin driver pool pushes the market wage up, a deep one lets it ease. */
export function monthlyLabor(w: World): void {
  const wi = w.cfg.labor.wageIndex;
  const employed = w.staff.filter((s) => s.kind === "driver" && s.status === "employed" && !s.owner).length;
  if (employed === 0) return;
  const share = poolOf(w, "driver").length / employed;
  const step = share < wi.tightPool ? wi.stepPerMonth : share > wi.slackPool ? -wi.stepPerMonth : 0;
  w.labor.wageIndex = clamp(w.labor.wageIndex + step, wi.range[0], wi.range[1]);
}

/** The company folded: everyone but the owner goes back to the pool. */
export function releaseAll(w: World, c: Company): void {
  for (const s of [...companyStaff(w, c.id)]) if (!s.owner) releaseStaff(w, s);
}

/** Miles driven this hour count toward the crew's experience. */
export function creditMiles(w: World, truck: Truck, miles: number): void {
  if (truck.driverId) staffById(w, truck.driverId).pending += miles;
  if (truck.coDriverId) staffById(w, truck.coDriverId).pending += miles;
}

// --- Managers (Jeff, 2026-10-29/30; TODO.md 12): people from the labor pool -----------------------
// Operations managers (a must past `requiredAbove` operating trucks, one for every `span` beyond; the
// trucks over that park after the grace period, staking.ts) and maintenance managers, hired like
// dispatchers: skill, asking pay, poaching, morale, a week's experience a week. The edge they give
// scales with the best one's skill. Pay is weekly (payDispatchers), a sink.

export type ManagerRole = "ops" | "maint";
const kindOf = (role: ManagerRole): "opsManager" | "maintManager" => (role === "ops" ? "opsManager" : "maintManager");

/** Operating trucks the operations managers on staff cover (the threshold plus a span each; on the ladder, a span each, the threshold at least); no limit when managers are off. */
export function opsCap(w: World, c: Company): number {
  const k = w.cfg.labor.managers;
  if (!k.enabled) return Infinity;
  const n = managersOf(w, c.id, "opsManager").length;
  return w.cfg.labor.ladder.enabled ? Math.max(k.ops.requiredAbove, k.ops.span * n) : k.ops.requiredAbove + k.ops.span * n;
}

/** Managers of a role a fleet of this size needs (on the ladder the whole fleet counts against the span). */
export function managersNeeded(w: World, role: ManagerRole, operating: number): number {
  const k = w.cfg.labor.managers[role];
  if (operating <= k.requiredAbove) return 0;
  return Math.ceil((w.cfg.labor.ladder.enabled ? operating : operating - k.requiredAbove) / k.span);
}

/**
 * The staff ladder (labor.ladder): how well someone works with this share of their span in use. Full
 * strength up to `fullUpTo`, sliding to `atFull` at the span; their skill takes back part of the slide.
 */
export function loadFactor(w: World, load: number, skill: number): number {
  const k = w.cfg.labor.ladder;
  if (!k.enabled || load <= k.fullUpTo) return 1;
  const over = Math.min(1, (load - k.fullUpTo) / (1 - k.fullUpTo));
  return 1 - (1 - k.atFull) * over * (1 - k.skillCushion * skill);
}

/** The span of a manager kind on the ladder (none for a CEO or sales). */
const spanFor = (w: World, kind: ManagerKind): number => {
  const m = w.cfg.labor.managers;
  return kind === "opsManager" ? m.ops.span : kind === "maintManager" ? m.maint.span : kind === "securityManager" ? m.security.span : Infinity;
};

/**
 * The edge a role gives a company, 0 to 1: the best one's skill, and on the ladder how full their spans
 * are and how much a CEO lifts them. Off the ladder and without a CEO, just the best one's skill.
 */
export function managerEffect(w: World, c: Company, kind: ManagerKind): number {
  const skill = managerSkill(w, c.id, kind);
  if (skill <= 0) return 0;
  let effect = skill;
  if (w.cfg.labor.ladder.enabled) {
    const n = managersOf(w, c.id, kind).length;
    effect *= loadFactor(w, operatingCount(w, c.id) / (spanFor(w, kind) * n), skill);
  }
  const m = w.cfg.labor.managers;
  if (m.roles && kind !== "ceo") effect *= 1 + m.ceo.boost * managerSkill(w, c.id, "ceo");
  return Math.min(1, effect);
}

/** Breakdown odds: more without a maintenance manager past the threshold, fewer with one, by their skill (on the ladder, the trucks past their spans count as without). */
export function managerBreakdownMult(w: World, c: Company): number {
  const k = w.cfg.labor.managers;
  if (!k.enabled) return 1;
  const operating = operatingCount(w, c.id);
  const n = managersOf(w, c.id, "maintManager").length;
  if (n > 0) {
    const withMult = 1 - (1 - k.maint.breakdownWith) * managerEffect(w, c, "maintManager");
    if (!w.cfg.labor.ladder.enabled) return withMult;
    const covered = Math.min(1, (k.maint.span * n) / Math.max(1, operating));
    return covered * withMult + (1 - covered) * k.maint.breakdownWithout;
  }
  return operating > k.maint.requiredAbove ? k.maint.breakdownWithout : 1;
}

/** Maintenance per mile: leaner with a maintenance manager, by their skill. */
export function managerMaintenanceMult(w: World, c: Company): number {
  const k = w.cfg.labor.managers;
  return k.enabled ? 1 - (1 - k.maint.maintenanceWith) * managerEffect(w, c, "maintManager") : 1;
}

/** With an operations manager, by their skill: fewer crashes, fewer pull-ins, and drivers pushed past the rules mind it less. */
export const opsCrashMult = (w: World, c: Company): number => (w.cfg.labor.managers.enabled ? 1 - (1 - w.cfg.labor.managers.ops.crashMult) * managerEffect(w, c, "opsManager") : 1);
export const opsPullInMult = (w: World, c: Company): number => (w.cfg.labor.managers.enabled ? 1 - (1 - w.cfg.labor.managers.ops.pullInMult) * managerEffect(w, c, "opsManager") : 1);
export const opsPushedMult = (w: World, c: Company): number => (w.cfg.labor.managers.enabled ? 1 - (1 - w.cfg.labor.managers.ops.pushedPenaltyMult) * managerEffect(w, c, "opsManager") : 1);

/** A security manager's cut to cargo and yard theft odds (1 without one, or with the roles off). */
export function securityTheftMult(w: World, c: Company): number {
  const m = w.cfg.labor.managers;
  return m.roles ? 1 - m.security.theftCut * managerEffect(w, c, "securityManager") : 1;
}

/** A security manager's cut to the insurance premium. */
export function securityPremiumMult(w: World, c: Company): number {
  const m = w.cfg.labor.managers;
  return m.roles ? 1 - m.security.premiumCut * managerEffect(w, c, "securityManager") : 1;
}

/** Sales reps (contracts.direct): how many direct contracts a company can carry, and the rate premium they win. */
export function salesContracts(w: World, c: Company): number {
  return managersOf(w, c.id, "salesRep").length * w.cfg.labor.managers.sales.contractsEach;
}
export function salesRatePremium(w: World, c: Company): number {
  return w.cfg.labor.managers.sales.ratePremium * managerEffect(w, c, "salesRep");
}

/** Bots (and the auto-staff order): hire the managers the fleet needs from the pool, best value first, when the cash is there; let the weakest go when the fleet has shrunk well below. */
export function autoManagers(w: World, c: Company): void {
  const k = w.cfg.labor.managers;
  if (!k.enabled || c.liquidatingSince !== null) return;
  const operating = operatingCount(w, c.id);
  for (const role of ["ops", "maint"] as const) {
    const kind = kindOf(role);
    const have = managersOf(w, c.id, kind).length;
    const need = managersNeeded(w, role, operating);
    if (have < need) {
      // Value: what they ask, discounted by what their skill is worth.
      const value = (s: Staff) => askingPay(w, s) * (1 - 0.4 * s.skill);
      const pool = poolOf(w, kind).sort((a, b) => value(a) - value(b) || a.id - b.id);
      let hired = 0;
      for (const s of pool) {
        if (have + hired >= need) break;
        const ask = askingPay(w, s);
        if (w.ledger.balance(companyAccount(c.id)) < ask * 8) break;
        hire(w, c, s, ask, null);
        hired++;
      }
    } else if (have > need && (need > 0 || operating <= k[role].requiredAbove - 2)) {
      const go = managersOf(w, c.id, kind).sort((a, b) => a.skill - b.skill || a.id - b.id)[0]!;
      releaseStaff(w, go);
    }
  }
  // The optional roles (labor.managers.roles): a sales rep once there's direct freight to win, a security
  // manager past fifteen trucks, a CEO past twenty-five, each when the cash covers two months of pay.
  if (!k.roles) return;
  const want: [ManagerKind, number][] = [
    ["salesRep", w.cfg.contracts.direct.enabled && operating >= 5 ? Math.ceil(Math.floor(operating / 5) / k.sales.contractsEach) : 0],
    ["securityManager", operating >= 15 ? Math.ceil(operating / k.security.span) : 0],
    ["ceo", operating >= 25 ? 1 : 0],
  ];
  for (const [kind, need] of want) {
    const have = managersOf(w, c.id, kind).length;
    if (have < need) {
      const value = (s: Staff) => askingPay(w, s) * (1 - 0.4 * s.skill);
      const s = poolOf(w, kind).sort((a, b) => value(a) - value(b) || a.id - b.id)[0];
      if (s && w.ledger.balance(companyAccount(c.id)) >= askingPay(w, s) * 8) hire(w, c, s, askingPay(w, s), null);
    } else if (have > need) releaseStaff(w, managersOf(w, c.id, kind).sort((a, b) => a.skill - b.skill || a.id - b.id)[0]!);
  }
}
