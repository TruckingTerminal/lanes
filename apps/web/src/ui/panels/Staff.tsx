import { Fragment, type JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { askingPay, askOf, condition, crewed, fmtPay, holdsFd, hubMiles, limitsOn, marketPay, onTheBus, openBonusesOf, payFloor, dispatchProfile, poolOf, poolRide, pushesRules, seatBlock, severance, signOnBonus, spanOf, type Company, type DispatchProfile, type Staff as StaffT, type Truck, type World } from "@lanes/engine";
import { cls, dateLabel, fd, fdFull, grouped, hhmm, pct, shortDate, TRAILER_NAME } from "../../format.js";
import { GAME_CONFIG } from "../../game.js";
import { atHub, marketPayOf, moraleClass, moraleWord, staffPay, Stars, statusText } from "../../logic.js";
import { act, me, myTrucks, openPerson, order, S, toast, truckNo, useData } from "../../state.js";
import { DriverOfWeek, PersonPage, roleDoes } from "../Person.js";
import { PEOPLE } from "../../copy-people.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { staffFace } from "../../assets.js";
import { ASSETS } from "../../mapart.js";
import { Loop } from "../Loop.js";
import { PendingCard } from "./Fleet.js";
import { ProgressBar } from "./Rolling.js";
import { confirmAct } from "../Confirm.js";
import { hire as hireLines, weeklyKept } from "../../confirmspecs.js";
import { ANSWER, CONFIRM, NEEDS, TRUCK } from "../../copy.js";
import { STAFF } from "../../copy-staff.js";
import { driverWeekMiles, MILES_PER_MONTH } from "../../finance.js";
import { PENDING } from "../../copy-pending.js";
import { FIXES } from "../../copy-fixes.js";
import { moving } from "../../motion.js";
import { busRowLine, rideWords, riderLine, ridingToSeat, seatHeld, sendTargets } from "../../busui.js";
import { useHeldRows } from "../fields.js";
import { help } from "../../helplines.js";
import { feeShutFor } from "../feeshut.js";
import { dispatchTrade, heldHireLines, homeFirst } from "../../ruleslines.js";
import { HaulsPro } from "../pro/HaulsPro.js";

const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);
const sel = (id: string): string | undefined => (document.getElementById(id) as HTMLSelectElement | null)?.value;

function TruckOptions({ pick }: { pick: (t: Truck) => boolean }): JSX.Element {
  return (
    <>
      {myTrucks().map((t, i) =>
        pick(t) ? (
          <option value={t.id} key={t.id}>
            Truck {truckNo(t.id)} · {TRAILER_NAME[t.trailer]}
          </option>
        ) : null,
      )}
    </>
  );
}

/**
 * A hire-away offer's answer, from the engine's own staff notice to the offering company (labor.ts: "{name} stayed: their
 * employer matched your offer." when they match, "{label} joined you from {from}." at the deadline), in the writer's words.
 * Read from the event, not from watching the row, so it lands whether or not Staff was open (QA's R7 part-two replay).
 */
export function poachResult(w: World, c: Company, text: string): void {
  const stayed = /^(.+) stayed: their employer matched your offer\.$/.exec(text);
  const s = stayed
    ? w.staff.find((x) => x.name === stayed[1] && x.companyId !== c.id && x.status === "employed")
    : / joined you from .+\.$/.test(text)
      ? w.staff.find((x) => x.companyId === c.id && text.includes(` ${x.name} (`))
      : undefined;
  if (!s) return;
  const line = stayed ? ANSWER.poachStayed(s.name, w.companies[s.companyId - 1]!.name) : ANSWER.poachAccepted(s.name, s.truckId ? truckNo(s.truckId) : null);
  S.poachResults = [{ staffId: s.id, text: line }, ...S.poachResults.filter((r) => r.staffId !== s.id)].slice(0, 5);
}

/**
 * Page batch P30, item 7: the least someone may be paid at this company (labor.ts payFloor with the company, every kind of
 * staff for a person's company), in their pay's unit (fmtPay), with the share of their market rate; null with no floor.
 */
export function payFloorWords(w: World, c: Company, s: StaffT): string | null {
  const floor = payFloor(w, s, c);
  return floor > 0 ? PENDING.payFloorLine(fmtPay(s, floor), pct(w.cfg.labor.payFloorShareOfMarket)) : null;
}

/**
 * Page batch P30, item 7: a poach offer at `pay`, with labor.hiring.bonusHeld binding the company: its sign-on bonus
 * (labor.ts signOnBonus), due when the person moves, the bonuses of the company's other open poach offers, and what it holds
 * (solvency.ts holdsFd); `short` when it holds less than the two, which the engine refuses. Null where the rule doesn't bind.
 */
export function poachBonusOf(w: World, c: Company, s: StaffT, pay: number): { bonusFd: number; othersFd: number; holdsFd: number; short: boolean; line: string } | null {
  if (w.cfg.labor.hiring.bonusHeld !== true || !c.human) return null;
  const bonusFd = signOnBonus(w, s, pay);
  const othersFd = openBonusesOf(w, c, s);
  const h = holdsFd(w, c.id);
  const up = (x: number) => fdFull(Math.ceil(x - 0.005));
  return { bonusFd, othersFd, holdsFd: h, short: h + 0.005 < bonusFd + othersFd, line: PENDING.poachBonus(s.name, up(bonusFd), othersFd >= 0.005 ? up(othersFd) : null, fdFull(Math.floor(Math.max(0, h) + 0.005)), s.kind === "driver" ? PENDING.bonusBasis(w.cfg.labor.hiring.signOnWeeks, grouped(w.cfg.labor.hiring.milesPerWeek)) : null) };
}

/** A skill or mood bar: five segments, the stars' own steps, filled by a transform (Rolling.tsx ProgressBar). */
function SkillBar({ label, share, tone }: { label: string; share: number; tone?: string }): JSX.Element {
  return (
    <span class="stepbar">
      <span class="stepbarl">{label}</span>
      <ProgressBar share={share} tone={tone} label={`${label} ${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`} />
    </span>
  );
}

/** A painted face (assets/people): its idle loop on a person's own card, the first frame on the hall's cards. */
function Face({ file, still }: { file: string; still?: boolean }): JSX.Element {
  const src = `${ASSETS}people/${file}.png`;
  return still ? <img class="face" src={src} alt="" /> : <Loop name={`people/${file}`} still={src} w={128} h={128} scale={0.5} smooth class="face" alt="" />;
}

const TONE_FILL: Record<string, string> = { good: "var(--accent-success)", warn: "var(--accent-warn)", bad: "var(--accent-danger)" };

/** One sign on a person's card: a word and the engine's reason for it. */
export interface Mood {
  tone: "good" | "warn" | "bad";
  word: string;
  why: string;
}

/**
 * The one sign for someone on the payroll, most urgent first: an offer from another company (labor.ts offerStaff), notice
 * or retiring (the offer with company 0, labor.ts weeklyLabor and dailyLabor), fatigue against GAME_CONFIG.fatigue.tiredAt,
 * a driver paid with no truck (`idlePay`), else the morale word (logic.tsx moraleWord) with the term of the engine's morale
 * target that weighs most: pay against the market, the rules pushed, a worn owned truck, the safety rating.
 */
export function moodOf(w: World, c: Company, s: StaffT, idlePay: string | null): Mood {
  if (s.offer && s.offer.companyId > 0) return { tone: "bad", word: STAFF.leaving, why: `${w.companies[s.offer.companyId - 1]!.name} offered ${staffPay(s, s.offer.pay)}. They'll leave unless you match it.` };
  if (s.offer) return { tone: "bad", word: STAFF.leaving, why: s.unhappyNotice ? NEEDS.notice(s.name, dateLabel(s.offer.day + w.cfg.labor.morale.noticeDays)) : "They'll leave once their truck is at a hub." };
  const tiredAt = GAME_CONFIG.fatigue.tiredAt;
  if (s.kind === "driver" && s.fatigue >= tiredAt) return { tone: "bad", word: STAFF.tired, why: STAFF.fatigue(pct(s.fatigue)) };
  if (idlePay) return { tone: "bad", word: STAFF.noTruck, why: idlePay };
  if (s.kind === "driver" && s.fatigue >= tiredAt / 2) return { tone: "warn", word: STAFF.tiring, why: STAFF.fatigue(pct(s.fatigue)) };
  const r = s.pay / Math.max(1e-9, marketPay(w, s.kind, s.skill));
  const payWhy = r < 0.985 ? STAFF.paidUnder(pct(1 - r)) : r > 1.015 ? STAFF.paidOver(pct(r - 1)) : STAFF.paidAt;
  const tone = moraleClass(s.morale) as Mood["tone"];
  let why = payWhy;
  if (s.morale < 0.45 && r >= 0.985) {
    const truck = s.truckId ? w.trucks[s.truckId - 1] : undefined;
    if (pushesRules(c)) why = STAFF.pushed;
    else if (truck && truck.lease === "owned" && condition(w.cfg, truck) < 0.35) why = STAFF.wornTruck;
    else if (c.safety.rating === "conditional" || c.safety.rating === "unsatisfactory") why = STAFF.rating;
  }
  return { tone, word: moraleWord(s.morale), why };
}

/** Where a hire's card set off (the candidate's card when Hire was tapped), and the hire on its way into the seat. */
let aimed: { id: number; from: DOMRect } | null = null;
let flight: { id: number; from: DOMRect; at: number } | null = null;
/** People hired from this page, the latest first: their cards stand first among your people, where the seat was. */
const landed: number[] = [];
function aimFrom(s: StaffT, ev?: MouseEvent): void {
  const btn = ev?.currentTarget as HTMLElement | null;
  const el = btn?.closest?.(".cand") ?? btn?.closest?.(".seatcard")?.querySelector(".seatcand");
  aimed = el ? { id: s.id, from: el.getBoundingClientRect() } : null;
}
function takeOff(s: StaffT): void {
  flight = aimed && aimed.id === s.id ? { ...aimed, at: performance.now() } : null;
  aimed = null;
  landed.splice(0, landed.length, s.id, ...landed.filter((id) => id !== s.id).slice(0, 7));
}
/** The new card flies from the candidate's card into its place, 250 ms, under Full only (motion.ts). */
function landHere(el: HTMLElement, id: number): void {
  if (!flight || flight.id !== id) return;
  const f = flight;
  flight = null;
  if (performance.now() - f.at > 15_000) return;
  el.scrollIntoView({ block: "nearest" });
  if (!moving() || typeof el.animate !== "function") return;
  const to = el.getBoundingClientRect();
  const k = f.from.width / Math.max(1, to.width);
  el.animate([{ transform: `translate(${f.from.left - to.left}px, ${f.from.top - to.top}px) scale(${k})`, opacity: 0.8 }, { transform: "none", opacity: 1 }], { duration: 250, easing: "cubic-bezier(.2,.8,.2,1)" });
}

type Role = "driver" | "dispatcher" | "manager" | "poach";
/** The hall shows this many cards of a role before its "more" card. */
const HALL_FIRST = 5;

/** Staff: a person's own page when one is open (ui/Person.tsx), else the roster and the hall. */
export function Staff(): JSX.Element {
  useData();
  return S.person.id !== null ? <PersonPage id={S.person.id} /> : <Roster />;
}

function Roster(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const trucks = myTrucks();
  const operating = trucks.filter((t) => t.status !== "parked" && t.status !== "listed").length;
  const prof = dispatchProfile(w, c, operating);
  const autoShut = feeShutFor("set_auto_staff");
  const team = w.staffByCompany.get(c.id) ?? [];
  const owner = team.find((s) => s.owner);
  const kindOrder = (k: StaffT["kind"]): number => ["driver", "dispatcher", "opsManager", "maintManager", "salesRep", "securityManager", "ceo"].indexOf(k) >>> 0;
  const lastIn = (id: number) => (landed.includes(id) ? landed.indexOf(id) : landed.length);
  // Drivers by their truck's number, then the office; anyone hired from this page leads, the latest first.
  const hired = team
    .filter((s) => !s.owner)
    .slice()
    .sort((a, b) => lastIn(a.id) - lastIn(b.id) || kindOrder(a.kind) - kindOrder(b.kind) || (a.truckId ? truckNo(a.truckId) : 1e9) - (b.truckId ? truckNo(b.truckId) : 1e9) || a.id - b.id);
  // QA's 0.25.5 replay (item 1): a seat held for a rider on the bus to it isn't open: the engine refuses a hire or another
  // driver for it (labor.ts offerStaff, seatBlock).
  const openSeat = (t: Truck) => !crewed(t) && atHub(t) && !seatHeld(w, t);
  const teamSeat = (t: Truck) => crewed(t) && t.coDriverId === 0 && atHub(t);
  const seatsOpen = trucks.some(openSeat);
  const value = (s: StaffT) => askingPay(w, s) - (s.kind === "driver" ? 0.35 * s.skill : 0);
  // The player round of 2026-11-24: the hire lists hold their rows still while the pointer or the focus is in them (rows
  // moved under the pointer as the pool changed); a row whose person has gone stays, and Hire gets the engine's refusal.
  const driversHeld = useHeldRows();
  const poachHeld = useHeldRows();
  const [shownRole, setRole] = useState<Role>("driver");
  // A role asked for once (a lesson's opener, school/kit.ts go.hall): shown as a press on its filter shows it.
  let role = shownRole;
  if (S.hallRole) {
    role = S.hallRole;
    S.hallRole = null;
    if (role !== shownRole) setRole(role);
  }
  const [all, setAll] = useState(false);
  const byIds = (ids: readonly number[]): StaffT[] => ids.map((id) => w.staff[id - 1]).filter((x): x is StaffT => x !== undefined);
  const poolDrivers = byIds(driversHeld.rows(poolOf(w, "driver").sort((a, b) => value(a) - value(b) || a.id - b.id).slice(0, 10).map((x) => x.id)));
  const poolDispatchers = poolOf(w, "dispatcher").sort((a, b) => askingPay(w, a) / spanOf(w, a) - askingPay(w, b) / spanOf(w, b) || a.id - b.id).slice(0, 6);
  const managersOn = w.cfg.labor.managers.enabled;
  type ManagerKindT = "opsManager" | "maintManager" | "salesRep" | "securityManager" | "ceo";
  const poolManagers = (kind: ManagerKindT) => poolOf(w, kind).sort((a, b) => askingPay(w, a) * (1 - 0.4 * a.skill) - askingPay(w, b) * (1 - 0.4 * b.skill) || a.id - b.id).slice(0, 4);
  // Page batch P84, part 2 (f): the optional roles (labor.managers.roles), hired by hand like the two managers (labor.ts
  // offerStaff takes any kind from the pool); a sales rep only where it has contracts to win (contracts.direct).
  const optionalKinds: ManagerKindT[] = managersOn && w.cfg.labor.managers.roles ? [...(w.cfg.contracts.direct.enabled ? ["salesRep" as const] : []), "securityManager", "ceo"] : [];
  // With the optional roles, the best of each role leads, so the first cards of the hall show every role; then the rest.
  const managerKinds: ManagerKindT[] = ["opsManager", "maintManager", ...optionalKinds];
  const managerPools = managersOn ? managerKinds.map((k) => poolManagers(k)) : [];
  const managers = optionalKinds.length ? [...managerPools.flatMap((l) => l.slice(0, 1)), ...managerPools.flatMap((l) => l.slice(1))] : managerPools.flat();
  const kindLabel = (k: StaffT["kind"]) => (k === "driver" ? "Driver" : k === "dispatcher" ? "Dispatcher" : k === "opsManager" ? "Operations manager" : k === "maintManager" ? "Maintenance manager" : k === "salesRep" ? "Sales rep" : k === "securityManager" ? "Security manager" : "Chief executive");
  // What a manager does, from the config (ui/Person.tsx roleDoes).
  const roleLine = (k: StaffT["kind"]): string => roleDoes(w, k);
  const poachable = byIds(
    poachHeld.rows(
      w.staff
        .filter((s) => s.status === "employed" && !s.owner && s.companyId !== c.id && s.skill >= 0.55 && !s.offer)
        .sort((a, b) => b.skill - a.skill || a.id - b.id)
        .slice(0, 8)
        .map((x) => x.id),
    ),
  );

  // The pay control's least value: the floor for this person here, held to the control's step (page batch P30, item 7).
  const floorMin = (s: StaffT): string => {
    const f = payFloor(w, s, c);
    return f > 0 ? (s.kind === "driver" ? (Math.ceil(f * 100 - 1e-6) / 100).toFixed(2) : String(Math.ceil(f))) : "0";
  };
  const setPay = (s: StaffT) => {
    const pay = Math.min(s.kind === "driver" ? 20 : 50_000, Math.max(0.01, num(`pay-${s.id}`)));
    act({ type: "set_staff_pay", staffId: s.id, pay }, "Pay changed");
  };
  const seat = (s: StaffT, team: boolean) => {
    const truckId = Number(sel(`${team ? "team" : "seat"}-${s.id}`));
    act({ type: "assign_driver", staffId: s.id, truckId, team }, team ? "Co-driver seated. The truck now runs as a team." : "Driver seated");
  };
  // R20: a poach answers under its card: the offer sent and when it's answered, or the engine's reason in the writer's words.
  const [poachAnswer, setPoachAnswer] = useState<{ text: string; bad: boolean } | null>(null);
  const poach = async (s: StaffT, pay: number) => {
    const v = sel(`poach-${s.id}`);
    S.handHires.add(s.id);
    const r = await order({ type: "offer_staff", staffId: s.id, pay, truckId: v ? Number(v) : undefined }, "Offer made");
    const by = shortDate(Math.floor(w.t / w.cfg.time.gameMinutesPerDay) + w.cfg.labor.morale.noticeDays);
    setPoachAnswer(r.ok ? { text: r.at === null ? ANSWER.poach(s.name, by) : `Sent · in effect ${hhmm(r.at)}`, bad: false } : { text: /would move for/.test(r.reason) ? ANSWER.poachLow(s.name, s.pay.toFixed(2)) : r.reason, bad: true });
  };
  // Offers of ours waiting on the other employer: a pending line each until they match or let them go; then the answer
  // (poachResult, from the engine's notice) lands here, where the offer was made.
  const pending = w.staff.filter((s) => s.offer && s.offer.companyId === c.id && s.companyId !== c.id);
  // A week's pay as the hire's Confirm says it: a driver's per-mile pay at a month's miles, anyone else's weekly pay.
  const weekCost = (s: StaffT, pay: number): number => (s.kind === "driver" ? (pay * MILES_PER_MONTH) / (w.cfg.time.daysPerMonth / 7) : pay);
  // `truckId`: the seat's own truck (the empty seat's card); otherwise the truck picked in the card's terms.
  const hire = (s: StaffT, pay: number, kind: "hire" | "poach", ev?: MouseEvent, truckId?: number) => {
    if (kind === "poach") return void poach(s, pay);
    aimFrom(s, ev);
    const v = truckId !== undefined ? String(truckId) : sel(`${kind}-${s.id}`);
    // Client batch 8d, fail 1 (QA's 8b replay): a hire for a parked truck's seat brings the truck back on the road first
    // (the engine seats a hire only in a truck on the road), so What now?'s "Hire a driver" for a parked truck works.
    const parked = kind === "hire" && v ? w.trucks[Number(v) - 1]?.status === "parked" : false;
    const run = () => {
      // QA's 0.25.5 replay (item 1): a seat held for a rider since the Confirm opened (auto-staff's send, say) takes no hire,
      // so nothing runs: not the unpark, which would put the truck back on the road for a hire the engine refuses.
      const target = v ? w.trucks[Number(v) - 1] : undefined;
      if (kind === "hire" && target && seatHeld(w, target)) return void toast(riderLine(w, target)!, true);
      if (parked) act({ type: "unpark_truck", truckId: Number(v) }, "Back on the road");
      hireNow();
    };
    const hireNow = () => {
      takeOff(s);
      return S.handHires.add(s.id) && act({ type: "offer_staff", staffId: s.id, pay, truckId: v ? Number(v) : undefined }, kind === "hire" ? "Hired" : "Offer made. Their employer has two days to match it.", kind === "hire" ? (s.kind === "driver" ? "staff:hireDriver" : s.kind === "dispatcher" ? "staff:hireDispatcher" : s.kind === "opsManager" || s.kind === "maintManager" ? "staff:hireManager" : "staff:hireRole") : undefined);
    };
    // Client batch 8a item 24 (the borrower: a driver confirmed in one session and not the next, a dispatcher never, and a
    // second tap on a shifting list hired a second dispatcher): every hire asks first, with its weekly cost (a driver's
    // per-mile pay at a month's miles). The risk line, what the company kept in a week lately, only when the wage passes it.
    const weekly = weekCost(s, pay);
    const kept = weeklyKept(w, me());
    if (kind === "hire") {
      const lines = hireLines(s.name, weekly, kept, s.kind === "driver", grouped(driverWeekMiles(w.cfg)));
      // labor.busToTruck (§20): let go at another hub within the weeks, they ride here first, at this company's cost.
      const ride = v ? poolRide(w, s, w.trucks[Number(v) - 1] ?? null) : null;
      const rideLine = ride && s.lastHub !== undefined ? ` ${FIXES.hireRides(s.name, s.lastPlace !== undefined ? w.net.places[s.lastPlace]!.name : w.net.hubs[s.lastHub]!.name, FIXES.rideDays(ride.arriveDays), fd(ride.fareFd))}` : "";
      // The player round of 2026-11-24 (items 6 and 7): a dispatcher's trade in figures, before the tap; a driver past the
      // home rule goes home first, said with the days off and the day the truck rolls.
      const trade = s.kind === "dispatcher" ? dispatchTrade(w, me(), s) : [];
      const home = homeFirst(w, me(), s, v ? w.trucks[Number(v) - 1] : undefined, truckNo);
      const does = [`${parked ? `${lines.does} ${PENDING.hireUnparks(truckNo(Number(v)))}` : lines.does}${rideLine}`, ...trade.slice(0, 1)].join(" ");
      const ceoNow = s.kind === "ceo" ? hired.filter((x) => x.kind === "ceo" && x.status === "employed").sort((a, b) => b.skill - a.skill)[0] : undefined;
      const risks = [ceoNow ? STAFF.secondCeo(ceoNow.name) : null, weekly > kept ? lines.risk : null, home, ...trade.slice(1)].filter((x): x is string => !!x);
      confirmAct({ verb: "Hire", item: s.name, costFd: null, costLine: CONFIRM.hireCost(fd(weekly)), does, risk: risks.length ? risks.join(" ") : null, go: `Hire ${s.name}`, run }, ev);
    } else run();
  };

  // The driver a candidate is held against: your best hired driver, or you; a dispatcher, your best hired one, or you.
  const bestHired = (k: StaffT["kind"]) => hired.filter((x) => x.kind === k).sort((a, b) => b.skill - a.skill)[0];
  const versus = (s: StaffT): string | null => {
    const ref = s.kind === "driver" ? bestHired("driver") ?? owner : s.kind === "dispatcher" ? bestHired("dispatcher") ?? { name: STAFF.youWord, skill: c.ownerDispatch.skill } : undefined;
    if (!ref) return null;
    const who = ref === owner || ref.name === STAFF.youWord ? STAFF.youWord : ref.name;
    const d = s.skill - ref.skill;
    return Math.abs(d) < 0.05 ? STAFF.level(who) : d > 0 ? STAFF.better(who) : STAFF.worse(who);
  };
  // The one comparison that matters: against the person you have, then the ask against the market's pay for this skill.
  const compareLine = (s: StaffT, ask: number): string => {
    const r = ask / Math.max(1e-9, marketPay(w, s.kind, s.skill));
    const pay = r > 1.015 ? STAFF.asksOver(pct(r - 1)) : r < 0.985 ? STAFF.asksUnder(pct(1 - r)) : STAFF.asksAt;
    const vs = versus(s);
    return vs ? `${vs} · ${pay}` : pay.charAt(0).toUpperCase() + pay.slice(1);
  };
  // The one thing that stands out about a candidate, in a few words: the record, the miles still in their legs, the bus
  // ride to the seat, then the best skill or the lowest ask among those shown.
  const standout = (s: StaffT, among: readonly StaffT[], ask: (x: StaffT) => number): { text: string; tone: string } => {
    if (s.kind === "driver" && (s.violations || s.crashes)) return { text: `${driverRecord(s.violations, s.crashes)} on record`, tone: "warn" };
    if (s.kind === "driver" && s.fatigue >= GAME_CONFIG.fatigue.tiredAt / 2) return { text: PENDING.candidateTired(s.awayDays, pct(s.fatigue)), tone: "warn" };
    const seatT = s.kind === "driver" ? trucks.find(openSeat) : undefined;
    const ride = seatT ? poolRide(w, s, seatT) : null;
    if (ride) return { text: STAFF.ridesIn(FIXES.rideDays(ride.arriveDays)), tone: "warn" };
    if (among.length > 1 && s.skill >= Math.max(...among.map((x) => x.skill))) return { text: STAFF.mostSkilled, tone: "good" };
    if (among.length > 1 && ask(s) <= Math.min(...among.map(ask))) return { text: STAFF.lowestAsk, tone: "good" };
    if (s.kind === "driver") return { text: STAFF.cleanRecord, tone: "" };
    return { text: s.kind === "dispatcher" ? "" : roleLine(s.kind), tone: "" };
  };
  // Page batch P30, item 7: the floor this company would pay. A driver's is to the cent above, the pay the hire is made
  // at, so the card, its week and the Confirm say one figure.
  const askHere = (s: StaffT) => {
    const x = Math.max(askOf(w, c, s), payFloor(w, s, c));
    return s.kind === "driver" ? Math.ceil(x * 100 - 1e-6) / 100 : x;
  };

  // Client batch 8a item 11 (the exploit hunter: the hire list redrew about every second, even paused, so taps missed
  // and the laptop table wrapped names): these cards are called as functions, not declared as components inside the
  // panel, so a redraw changes nothing in the page unless the card's data did.
  // On days off as the engine reads it (standingOrders.ts resting): until the day the days off end. The day is kept after
  // they end until a day off at home clears it, so a driver back at work read "on home time".
  // Page batch P85a, item 6: off the truck past the home radius of where they stepped off, as the engine reads it (labor.ts
  // dailyLabor, labor.truckLessHomeByHub): each day away costs per diem.
  const strayed = (s: StaffT): boolean => w.cfg.labor.truckLessHomeByHub === true && s.lastHub !== undefined && hubMiles(w, s.lastHub, c.homeHub) > w.cfg.map.nearbyRadiusMi;
  const offNow = (s: StaffT): boolean => s.homeUntilDay !== null && s.homeUntilDay > Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const PersonCard = ({ s }: { s: StaffT }) => {
    const t = s.truckId ? w.trucks[s.truckId - 1] : undefined;
    const doing =
      s.kind === "dispatcher" ? (
        STAFF.runsUpTo(spanOf(w, s))
      ) : s.kind === "opsManager" ? (
        STAFF.runsOffice
      ) : s.kind !== "driver" ? (
        roleLine(s.kind)
      ) : t ? (
        `Truck ${truckNo(t.id)}${t.coDriverId === s.id ? " (co-driver)" : ""} · ${offNow(s) ? STAFF.homeTime : statusText(t, true)}`
      ) : onTheBus(s) ? (
        <span class="warn">{busRowLine(w, s)}</span>
      ) : (
        <span class="bad">{STAFF.noTruck}</span>
      );
    // Client batch 8b item 27: a driver paid with no truck is said plainly, with the wage.
    // QA's 0.25.5 replay (item 3): not while they ride to a seat held for them; the row says where and when instead.
    const idlePay = s.kind === "driver" && !s.truckId && !ridingToSeat(s) ? PENDING.paidNoTruck(strayed(s) ? fd(w.cfg.labor.driver.perDiemFd) : null) : null;
    const m = moodOf(w, c, s, idlePay);
    // QA's 0.25.3 replay (R7): only the seats the engine would give (labor.ts seatBlock): not a truck at another hub, nor
    // while they ride the bus home.
    const seatFor = (t: Truck) => openSeat(t) && seatBlock(w, c, s, t, false) === null;
    const teamFor = (t: Truck) => teamSeat(t) && t.driverId !== s.id && seatBlock(w, c, s, t, true) === null;
    const canSeat = s.kind === "driver" && trucks.some(seatFor);
    const canTeam = s.kind === "driver" && trucks.some(teamFor);
    // labor.busToTruck (§19): where DRIVE IT would reach a truck at another hub, Send by bus, with the fare and the time,
    // only where the engine allows it (labor.ts sendBlock).
    const sendable = s.kind === "driver" ? sendTargets(w, c, s, trucks) : [];
    // A notice for pay, or a driver with no truck and a seat to go to, waits for the player: the fold stands open.
    const waits = !!s.unhappyNotice || (s.kind === "driver" && !s.truckId && (canSeat || sendable.length > 0));
    const facts = [
      kindLabel(s.kind),
      s.kind === "driver" ? (offNow(s) ? STAFF.homeTime : s.awayDays ? STAFF.daysOut(s.awayDays) : ridingToSeat(s) ? FIXES.busChip : STAFF.atHome) : null,
      s.kind === "driver" && s.fatigue >= 0.005 ? STAFF.fatigue(pct(s.fatigue)) : null,
      `paid ${staffPay(s, s.pay)}`,
      `market ${staffPay(s, marketPayOf(s))}`,
      s.violations || s.crashes ? `${driverRecord(s.violations, s.crashes)} on record` : null,
    ].filter(Boolean);
    return (
      <section key={s.id} class="card crewcard" data-need={s.unhappyNotice ? `notice:${s.id}` : undefined} ref={(el: HTMLElement | null) => el && landHere(el, s.id)}>
        {/* A tap on the person opens their own page (ui/Person.tsx). */}
        <button type="button" class="crewtop crewopen" aria-label={PEOPLE.openPage(s.name)} {...help("person.open", { arg: s.name })} onClick={() => openPerson(s.id)}>
          <Face file={staffFace(s)} />
          <div class="crewwho">
            <span class="crewname">
              <b>{s.name}</b>
              <span class="crewcost">{s.kind === "driver" ? STAFF.perWeek(fd(weekCost(s, s.pay)), grouped(driverWeekMiles(w.cfg))) : staffPay(s, s.pay)}</span>
            </span>
            <span class="crewdoing small">{doing}</span>
            <span class="crewbars">
              <SkillBar label={STAFF.skill} share={s.skill} />
              <SkillBar label={STAFF.mood} share={s.morale} tone={TONE_FILL[moraleClass(s.morale)]} />
            </span>
          </div>
          <span class="crewgo" aria-hidden="true">›</span>
        </button>
        <div class="crewsign small">
          <span class={cls("chip", m.tone)}>{m.word}</span>
          <span class={m.tone === "good" ? "muted" : m.tone}>{m.why}</span>
          {s.offer && s.offer.companyId > 0 ? (
            <Btn act="set_staff_pay" primary sm help="staff.match" helpArg={s.name} onClick={() => act({ type: "set_staff_pay", staffId: s.id, pay: s.offer!.pay }, "Pay changed")}>
              Match
            </Btn>
          ) : null}
        </div>
        <details class="fold cockfold crewfold" open={waits || undefined}>
          <summary {...help("staff.manage")}>{STAFF.manage}</summary>
          <p class="small muted">{facts.join(" · ")}</p>
          {!s.owner && payFloorWords(w, c, s) ? <p class="small muted payfloor">{payFloorWords(w, c, s)}</p> : null}
          <div class="row crewctl">
            {/* Page batch P30, item 7: the least the control takes is the engine's floor for this person at this company
                (labor.ts payFloor, every kind of staff), said under it (payFloorWords). */}
            <input type="number" id={`pay-${s.id}`} class="payin" step={s.kind === "driver" ? "0.01" : "10"} min={floorMin(s)} defaultValue={s.kind === "driver" ? s.pay.toFixed(2) : String(Math.round(s.pay))} aria-label="Pay" {...help("staff.pay")} />
            <Btn help="staff.setPay" act="set_staff_pay" onClick={() => setPay(s)}>Set pay</Btn>
          </div>
          {canSeat ? (
            <div class="row crewctl">
              <select id={`seat-${s.id}`} aria-label="Truck to drive" {...help("staff.seatPick")}>
                <TruckOptions pick={seatFor} />
              </select>
              <Btn help="staff.drive" act="assign_driver" onClick={() => seat(s, false)}>Drive it</Btn>
            </div>
          ) : null}
          {canTeam ? (
            <div class="row crewctl">
              <select id={`team-${s.id}`} aria-label="Truck to co-drive" {...help("staff.teamPick")}>
                <TruckOptions pick={teamFor} />
              </select>
              <Btn help="staff.coDrive" act="assign_driver" onClick={() => seat(s, true)}>Co-drive</Btn>
            </div>
          ) : null}
          {sendable.length ? (
            <div class="row crewctl">
              <select id={`send-${s.id}`} aria-label={FIXES.sendSelect} {...help("staff.sendPick")}>
                {sendable.map((t) => {
                  const r = rideWords(w, s, t);
                  return (
                    <option value={t.id} key={t.id}>
                      {FIXES.sendOption(truckNo(t.id), w.net.places[t.place]!.name, r.time, r.fare)}
                    </option>
                  );
                })}
              </select>
              <Btn act="send_driver"
                help="staff.send"
                onClick={() => {
                  const t = w.trucks[Number(sel(`send-${s.id}`)) - 1]!;
                  act({ type: "send_driver", staffId: s.id, truckId: t.id }, FIXES.sentToast(s.owner ? null : s.name, w.net.places[t.place]!.name));
                }}
              >
                {FIXES.sendByBus}
              </Btn>
            </div>
          ) : null}
          <div class="row crewctl">
            <Btn
              danger
              help="staff.letGo"
              act="release_staff"
              helpArg={s.name}
              onClick={(ev) =>
                // QA's 0.25.3 replay: let go within the hiring month, the engine charges severance (labor.ts severance); the Confirm says it.
                confirmAct({ verb: "Let go", item: s.name, costFd: severance(w, s) >= 0.5 ? severance(w, s) : null, ...(severance(w, s) >= 0.5 ? { costLine: (w.cfg.labor.hiring.severanceFromPeak === true && c.human && s.peakPay > s.pay + 1e-9 ? PENDING.letGoSeverancePeak : FIXES.letGoSeverance)(fd(severance(w, s)), w.cfg.labor.hiring.severanceWeeks, w.cfg.labor.hiring.severanceWithinDays, s.kind === "driver" ? grouped(w.cfg.labor.hiring.milesPerWeek) : null) } : {}), does: PENDING.letGoDoes(s.name, s.truckId > 0), risk: PENDING.letGoRisk, go: PENDING.letGoGo(s.name), destructive: true, run: () => act({ type: "release_staff", staffId: s.id }, "Let go") }, ev)
              }
            >
              Let go
            </Btn>
          </div>
        </details>
      </section>
    );
  };

  // The owner's card: the face picked at first entry, the truck being driven, and both jobs as bars.
  const ownerTruck = owner?.truckId ? w.trucks[owner.truckId - 1] : undefined;
  const youCard = (
    <section class="card crewcard you">
      <button type="button" class="crewtop crewopen" aria-label={PEOPLE.openYourPage} {...help("person.openYou")} onClick={() => owner && openPerson(owner.id)} disabled={!owner}>
        {/* The owner's own face, the look picked at first entry (QA's Dealer replay: it was always the man's). */}
        <Face file={owner ? staffFace(owner) : "driver-m1"} />
        <div class="crewwho">
          <span class="crewname">
            <b>{STAFF.you}</b>
          </span>
          <span class="crewdoing small">{ownerTruck ? `Truck ${truckNo(ownerTruck.id)} · ${statusText(ownerTruck, true)}` : STAFF.notDriving}</span>
          <span class="crewbars">
            <SkillBar label={STAFF.driving} share={owner?.skill ?? 0} />
            <SkillBar label={STAFF.dispatching} share={c.ownerDispatch.skill} />
          </span>
        </div>
        <span class="crewgo" aria-hidden="true">›</span>
      </button>
      {/* Client batch 8b item 27: the owner off the road, said so. */}
      {owner && !owner.truckId && trucks.length ? <p class="bad small">{PENDING.ownerOffRoad}</p> : null}
      <details class="fold cockfold crewfold">
        <summary {...help("staff.youFold")}>{STAFF.youFold}</summary>
        <p class="muted small">You do the driving and the dispatching until you hire someone. {PENDING.ownerSeat}</p>
        <Kv
          rows={[
            ["Driving", owner ? <><Stars skill={owner.skill} /> · {owner.truckId ? `truck ${truckNo(owner.truckId)}` : "not driving"} · {fd(owner.experience + owner.pending)} mi driven</> : "–"],
            ["Dispatching", <><Stars skill={c.ownerDispatch.skill} /> · {PENDING.dispatchedByRules(Math.round(c.ownerDispatch.experience))} · you can run {w.cfg.labor.owner.span} trucks</>],
          ]}
        />
      </details>
    </section>
  );

  // What this company is asked (labor.ts askOf: the ask, plus the premium after a driver left it unhappy), never under
  // the pay floor. The player may offer more, up to the clamp (the gamer's soft lock: Hire offered the bare ask, which
  // the engine refused after a quit).
  // A held list draws its cards as they were (fields.tsx heldView), so their buttons call the hire of this drawing, not
  // of the one the hold began on.
  const hireRef = useRef(hire);
  hireRef.current = hire;

  // An empty seat: the truck, what it costs to leave it, and the best driver in the hall for it with one button.
  const seatTrucks = trucks.filter((t) => !crewed(t) && atHub(t) && t.status !== "listed");
  const SeatCard = ({ t, s }: { t: Truck; s: StaffT | undefined }) => {
    const rider = seatHeld(w, t) ? riderLine(w, t) : null;
    const ask = s ? askHere(s) : 0;
    const st = s ? standout(s, poolDrivers, askHere) : null;
    return (
      <section key={`seat-${t.id}`} class="card seatcard" data-need={`seat:${t.id}`}>
        <span class="seathead">
          <span class="label">{STAFF.emptySeat}</span>
          <span class="small">{STAFF.seatTruck(truckNo(t.id), TRAILER_NAME[t.trailer], w.net.places[t.place]!.name)}</span>
        </span>
        {rider ? (
          <p class="small warn">{rider}</p>
        ) : (
          <>
            <p class="small bad">{TRUCK.noDriver(truckNo(t.id))}</p>
            {s && st ? (
              <>
                <div class="seatcand">
                  <Face file={staffFace(s)} still />
                  <div class="crewwho">
                    <b>{s.name}</b>
                    <span class="crewbars">
                      <SkillBar label={STAFF.skill} share={s.skill} />
                      <SkillBar label={STAFF.fresh} share={1 - s.fatigue} />
                    </span>
                    <span class={cls("small", st.tone)}>{st.text}</span>
                  </div>
                  <div class="crewcost">
                    <b>{staffPay(s, ask)}</b>
                    <span class="muted small">{STAFF.perWeek(fd(weekCost(s, ask)), grouped(driverWeekMiles(w.cfg)))}</span>
                  </div>
                </div>
                <p class="small muted">{compareLine(s, ask)}</p>
                <Btn primary class="seathire" help="staff.seatHire" act="offer_staff" helpArg={s.name} onClick={(ev) => hireRef.current(s, ask, "hire", ev, t.id)}>
                  {STAFF.hireWho(s.name)}
                </Btn>
                <button
                  type="button"
                  class="linkish"
                  {...help("staff.seeAll")}
                  onClick={() => {
                    setRole("driver");
                    setAll(true);
                    document.getElementById("hirehall")?.scrollIntoView({ behavior: moving() ? "smooth" : "auto", block: "start" });
                  }}
                >
                  {STAFF.seeAll}
                </button>
              </>
            ) : (
              <p class="small muted">{STAFF.nobodyForSeat}</p>
            )}
          </>
        )}
      </section>
    );
  };

  // A candidate in the hall: the face, the bars, the ask, the one standout and the one comparison, and Hire; the truck and
  // the pay offered are one tap away under Terms.
  const CandCard = ({ s, i, among }: { s: StaffT; i: number; among: readonly StaffT[] }) => {
    const ask = askHere(s);
    const cap = s.kind === "driver" ? 20 : 50_000;
    const offer = () => Math.min(cap, Math.max(ask, num(`offer-${s.id}`) || ask));
    const driver = s.kind === "driver";
    const can = !driver || seatsOpen;
    const st = standout(s, among, askHere);
    // QA item 8: "0/0" said nothing on a phone; the record in words. Client batch 8b item 25: a candidate's days out and
    // fatigue from the last job, which the hire carries.
    const record = driver ? `${driverRecord(s.violations, s.crashes)}${s.awayDays > 0 || s.fatigue >= 0.005 ? ` · ${PENDING.candidateTired(s.awayDays, pct(s.fatigue))}` : ""}` : s.kind === "dispatcher" ? STAFF.runsUpTo(spanOf(w, s)) : roleLine(s.kind);
    // The line under the name (a dispatcher's reach, a manager's role); the Terms fold repeats no line the card already draws.
    const whoLine = driver ? null : s.kind === "dispatcher" ? STAFF.runsUpTo(spanOf(w, s)) : kindLabel(s.kind);
    return (
      <article key={s.id} class="cand" style={{ "--i": String(i) }}>
        <div class="candtop">
          <Face file={staffFace(s)} still />
          <div class="crewwho">
            <b class="candname">{s.name}</b>
            {whoLine ? <span class="muted small">{whoLine}</span> : null}
            <SkillBar label={STAFF.skill} share={s.skill} />
            {driver ? <SkillBar label={STAFF.fresh} share={1 - s.fatigue} /> : null}
          </div>
        </div>
        <span class="candpay">
          <b>{staffPay(s, ask)}</b>
          {driver ? <span class="muted small">{STAFF.perWeek(fd(weekCost(s, ask)), grouped(driverWeekMiles(w.cfg)))}</span> : null}
        </span>
        {st.text ? <span class={cls("small candstand", st.tone)}>{st.text}</span> : null}
        <span class="small muted">{compareLine(s, ask)}</span>
        {can ? (
          <div class="row candgo">
            <Btn sm help="staff.hire" act="offer_staff" helpArg={s.name} onClick={(ev) => hireRef.current(s, offer(), "hire", ev)}>
              Hire
            </Btn>
            <details class="fold candterms">
              <summary {...help("staff.terms")}>{STAFF.terms}</summary>
              {record !== st.text && record !== whoLine ? <p class="small muted">{record}</p> : null}
              {driver ? (
                <select id={`hire-${s.id}`} aria-label="Truck" {...help("staff.hireTruck")}>
                  <TruckOptions pick={openSeat} />
                </select>
              ) : null}
              <input type="number" class="payin" id={`offer-${s.id}`} inputMode="decimal" step={driver ? "0.01" : "10"} min={driver ? ask.toFixed(2) : String(Math.ceil(ask))} max={String(cap)} defaultValue={driver ? (Math.ceil(ask * 100) / 100).toFixed(2) : String(Math.ceil(ask))} aria-label="Pay offered" {...help("staff.offerPay")} />
            </details>
          </div>
        ) : (
          <div class="row candgo">
            <Btn sm disabled help="staff.hire" helpArg={s.name} shut={`${STAFF.noOpenSeat.charAt(0).toUpperCase()}${STAFF.noOpenSeat.slice(1)}: every truck here has its driver.`}>
              Hire
            </Btn>
            <span class="muted small">{STAFF.noOpenSeat}</span>
          </div>
        )}
      </article>
    );
  };
  // Someone at another company: what they're paid there and how they feel, the offer it takes, and its sign-on bonus.
  const PoachCard = ({ s, i }: { s: StaffT; i: number }) => {
    const lo = w.cfg.labor.morale.loyalty[0];
    const hi = w.cfg.labor.morale.loyalty[1];
    // Page batch P30, item 7: never under what they ask of this company nor under its floor for them (labor.ts offerStaff).
    const needed = Math.max(askOf(w, c, s), payFloor(w, s, c), s.pay * (1 + lo + (hi - lo) * s.morale));
    const driver = s.kind === "driver";
    const bonus = poachBonusOf(w, c, s, needed);
    const can = (!driver || seatsOpen) && !bonus?.short;
    return (
      <article key={s.id} class="cand poachrow" style={{ "--i": String(i) }}>
        <div class="candtop">
          <Face file={staffFace(s)} still />
          <div class="crewwho">
            <b class="candname">{s.name}</b>
            <span class="muted small">{STAFF.atCompany(moraleWord(s.morale), w.companies[s.companyId - 1]!.name)}</span>
            <SkillBar label={STAFF.skill} share={s.skill} />
            <SkillBar label={STAFF.mood} share={s.morale} tone={TONE_FILL[moraleClass(s.morale)]} />
          </div>
        </div>
        <span class="candpay">
          <b>{staffPay(s, s.pay)}</b>
        </span>
        <span class="small muted">{STAFF.offerOver(pct(needed / Math.max(1e-9, s.pay) - 1))}</span>
        {/* Page batch P30, item 7: the sign-on bonus due at the move, what the other open offers need and what is held. */}
        {bonus ? <span class={bonus.short ? "small warn poachbonus" : "small muted poachbonus"}>{bonus.line}</span> : null}
        {can ? (
          <div class="row candgo">
            <Btn sm help="staff.poach" act="offer_staff" helpArg={s.name} onClick={() => hireRef.current(s, needed, "poach")}>
              Offer {staffPay(s, needed)}
            </Btn>
            {driver ? (
              <details class="fold candterms">
                <summary {...help("staff.poachTerms")}>{STAFF.terms}</summary>
                <select id={`poach-${s.id}`} aria-label="Truck" {...help("staff.hireTruck")}>
                  <TruckOptions pick={openSeat} />
                </select>
              </details>
            ) : null}
          </div>
        ) : bonus?.short ? null : (
          <div class="row candgo">
            <Btn sm disabled help="staff.poach" helpArg={s.name} shut={`${STAFF.noOpenSeat.charAt(0).toUpperCase()}${STAFF.noOpenSeat.slice(1)}: every truck here has its driver.`}>
              Offer {staffPay(s, needed)}
            </Btn>
            <span class="muted small">{STAFF.noOpenSeat}</span>
          </div>
        )}
      </article>
    );
  };

  // The empty seats, each with its own best candidate (a different one per seat, in the hall's order).
  const seatCands = new Map<number, StaffT | undefined>();
  {
    let k = 0;
    for (const t of seatTrucks) seatCands.set(t.id, seatHeld(w, t) ? undefined : poolDrivers[k++]);
  }
  const roles: { id: Role; label: string; n: number }[] = [
    { id: "driver", label: STAFF.drivers, n: poolDrivers.length },
    { id: "dispatcher", label: STAFF.dispatchers, n: poolDispatchers.length },
    ...(managersOn ? [{ id: "manager" as Role, label: STAFF.managers, n: managers.length }] : []),
    { id: "poach", label: STAFF.hireAway, n: poachable.length },
  ];
  const moreCard = (list: readonly StaffT[]) =>
    list.length > HALL_FIRST && !all ? (
      <button type="button" class="cand candmore" {...help("staff.more")} onClick={() => setAll(true)}>
        {STAFF.more(list.length - HALL_FIRST)}
      </button>
    ) : null;
  const held = heldHireLines(w, c, truckNo);

  return (
    <Panel title="Staff" screen="staff">
      <PendingCard />
      {/* The player round of 2026-11-24 (item 3): the hire auto-staff held, why in figures, and the way. */}
      {held ? (
        <Card alert need={held.key}>
          <p class="small">{held.text}</p>
          <p class="small">{held.way}</p>
        </Card>
      ) : null}
      {/* The best driver by profit a day this week, a tap from their page (ui/Person.tsx). */}
      <DriverOfWeek c={c} />
      {/* Those hired from this page first, where the seat stood; then the empty seats, you, and the rest of your people. */}
      {hired
        .filter((s) => landed.includes(s.id))
        .map((s) => (
          <Fragment key={s.id}>{PersonCard({ s })}</Fragment>
        ))}
      {seatTrucks.map((t) => (
        <Fragment key={`seat-${t.id}`}>{SeatCard({ t, s: seatCands.get(t.id) })}</Fragment>
      ))}
      {youCard}
      {hired
        .filter((s) => !landed.includes(s.id))
        .map((s) => (
          <Fragment key={s.id}>{PersonCard({ s })}</Fragment>
        ))}
      {prof.coverage < 1 ? (
        <p class="bad small">
          You run {operating} trucks, but you and any dispatchers you've hired can only cover {prof.span}. About {Math.round((1 - prof.coverage) * 100)}% of your idle trucks sit out each round.
        </p>
      ) : null}
      <section class="hall" id="hirehall">
        <h3 class="label">{STAFF.hall}</h3>
        <div class="row rolefilters" role="group" aria-label={STAFF.hall}>
          {roles.map((r) => (
            <Btn
              key={r.id}
              sm
              on={role === r.id}
              help={`staff.role.${r.id}` as const}
              onClick={() => {
                setRole(r.id);
                setAll(false);
              }}
            >
              <b>{r.n}</b>
              <span>{r.label}</span>
            </Btn>
          ))}
        </div>
        {role === "driver" ? (
          <div class={cls("candrow", all && "all")} {...driversHeld.on}>
            {/* Held, the cards are drawn as they were when the hold began, words and all (fields.tsx heldView); the ones
                past the first few hide by the row's class, which isn't held, so "more" opens at once. */}
            {driversHeld.view(() => poolDrivers.map((s, i) => <Fragment key={s.id}>{CandCard({ s, i, among: poolDrivers })}</Fragment>))}
            {moreCard(poolDrivers)}
          </div>
        ) : role === "dispatcher" ? (
          <div class={cls("candrow", all && "all")}>
            {poolDispatchers.map((s, i) => (
              <Fragment key={s.id}>{CandCard({ s, i, among: poolDispatchers })}</Fragment>
            ))}
            {moreCard(poolDispatchers)}
          </div>
        ) : role === "manager" ? (
          <>
            {c.autoStaff ? <p class="small muted mgrauto">{STAFF.autoStaffManagers}</p> : null}
            <div class={cls("candrow", all && "all")}>
              {managers.map((s, i) => (
                <Fragment key={s.id}>{CandCard({ s, i, among: managers.filter((x) => x.kind === s.kind) })}</Fragment>
              ))}
              {moreCard(managers)}
            </div>
          </>
        ) : (
          <div class={cls("candrow poachrows", all && "all")} {...poachHeld.on}>
            {poachHeld.view(() =>
              poachable.map((s, i) => (
                <Fragment key={s.id}>{PoachCard({ s, i })}</Fragment>
              )),
            )}
            {moreCard(poachable)}
          </div>
        )}
        {pending.map((s) => (
          <p class="small" key={`offer-${s.id}`}>
            {s.name} · {!w.cfg.labor.hiring.settleAtStop && Math.floor(w.t / w.cfg.time.gameMinutesPerDay) - s.offer!.day > w.cfg.labor.morale.noticeDays ? ANSWER.poachRowLate : ANSWER.poachRow(shortDate(s.offer!.day + w.cfg.labor.morale.noticeDays))}
          </p>
        ))}
        {S.poachResults.map((r) => (
          <p class="small" key={`result-${r.staffId}`}>
            {r.text}
          </p>
        ))}
        {poachAnswer ? <p class={poachAnswer.bad ? "bad small" : "small"}>{poachAnswer.text}</p> : null}
      </section>
      <details class="fold mfold">
        <summary {...help("staff.fold.dispatch")}>
          <b>{STAFF.dispatchFold}</b>
          <span class="muted">{STAFF.dispatchShort(prof.span, operating, c.autoStaff)}</span>
        </summary>
        <Kv
          rows={[
            ["Coverage", <span class={prof.coverage < 1 ? "bad" : "good"}>covers {prof.span} trucks, and you run {operating}{prof.coverage < 1 ? ` · about ${Math.round((1 - prof.coverage) * 100)}% of idle trucks sit out each round` : ""}</span>],
            ["Skill", <><Stars skill={prof.skill} /> · {teamReads(prof, limitsOn(w, c))}</>],
          ]}
        />
        <p class="muted small">None of this limits the bids you place by hand.</p>
        <label class="row switchrow">
          {/* While the fees refuse set_auto_staff (the company closed for fees) the box is shut beforehand with their words,
              aria-disabled and still in the keyboard's reach (ui/feeshut.ts), as a Switch with `act` is. */}
          {autoShut ? (
            <input type="checkbox" checked={c.autoStaff} aria-disabled="true" {...help("staff.autoStaff", { shut: autoShut })} onClick={(ev) => ev.preventDefault()} />
          ) : (
            <input type="checkbox" checked={c.autoStaff} {...help("staff.autoStaff")} onChange={(ev) => act({ type: "set_auto_staff", on: (ev.currentTarget as HTMLInputElement).checked }, (ev.currentTarget as HTMLInputElement).checked ? "Auto-staff on" : "Auto-staff off")} />
          )}{" "}
          {STAFF.autoStaffTick(w.cfg.labor.managers.enabled)}
        </label>
      </details>
      <details class="fold mfold">
        <summary {...help("staff.fold.market")}>
          <b>{STAFF.marketFold}</b>
          <span class="muted">{STAFF.marketShort(w.labor.wageIndex.toFixed(2))}</span>
        </summary>
        <p class="muted small">Market pay goes up with skill (the wage index is {w.labor.wageIndex.toFixed(2)}). Drivers get better with every mile, and they expect a raise as they do.</p>
        <p class="muted small">A dispatcher's pay is quoted for a full span, which is the most trucks they can run. You only pay for the trucks they run beyond the {w.cfg.labor.owner.span} you can handle yourself, but never less than a quarter of the quoted pay. That quarter is their retainer.</p>
        {managersOn ? (
          <p class="muted small">
            {/* Page batch P84, item A12: on the staff ladder a manager covers the whole fleet against its span (labor.ts managersNeeded, opsCap). */}
            Once you run more than {w.cfg.labor.managers.ops.requiredAbove} trucks, you need an operations manager, one for every {w.cfg.labor.managers.ops.span} {w.cfg.labor.ladder.enabled ? "trucks in the fleet" : "trucks past that"}. If you don't have enough of them, the extra trucks park after {w.cfg.token.staking.graceDays} days. Past {w.cfg.labor.managers.maint.requiredAbove} trucks, you also need a maintenance manager, one for every {w.cfg.labor.managers.maint.span} {w.cfg.labor.ladder.enabled ? "trucks" : "trucks past that"}. The better their skill, the more they help. Managers get a full week's pay every week.
            {optionalKinds.length ? ` ${STAFF.optionalRoles(optionalKinds.map((k, i) => `${i ? "a" : "A"} ${kindLabel(k).toLowerCase()}`))}` : ""}
          </p>
        ) : null}
        <p class="muted small">You can hire people away from other companies. Their employer gets {w.cfg.labor.morale.noticeDays} days to match your offer. Unhappy people come cheaper.</p>
      </details>
      <HaulsPro />
    </Panel>
  );
}

/**
 * What the dispatch team's skill does, for the Skill row (labor.ts dispatchProfile): the share of the likely empty miles
 * from a load's end to the next pickup that its break-even counts, and how many days ahead it reads the season there.
 * `exact`: the dispatcher prices on the load card's own break-even (dispatcherLimits.ts limitsOn), so its costs carry no
 * error; otherwise the row leads with how far off they run.
 */
export function teamReads(prof: Pick<DispatchProfile, "noise" | "reloadWeight" | "foresightDays">, exact: boolean): string {
  const days = `${prof.foresightDays} ${prof.foresightDays === 1 ? "day" : "days"} ahead`;
  const season = prof.foresightDays === 0 ? "doesn't read the season ahead" : exact ? `reads the season ${days}` : `looks ${days}`;
  const empty = `counts the empty run after a load at ${Math.round(prof.reloadWeight * 100)}%`;
  return exact ? `${empty} · ${season}` : `costs off by ~${Math.round(prof.noise * 100)}% · ${empty} · ${season}`;
}

/** A driver's record in the hire list, in words (the writer may reword it in item 7). */
function driverRecord(violations: number, crashes: number): string {
  if (violations === 0 && crashes === 0) return "Clean record";
  const v = violations === 0 ? null : violations === 1 ? "1 violation" : `${violations} violations`;
  const k = crashes === 0 ? null : crashes === 1 ? "1 crash" : `${crashes} crashes`;
  return [v, k].filter(Boolean).join(", ");
}
