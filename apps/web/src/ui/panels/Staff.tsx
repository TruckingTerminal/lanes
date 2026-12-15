import { Fragment, type JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { askingPay, askOf, crewed, fmtPay, holdsFd, onTheBus, payFloor, dispatchProfile, poolOf, poolRide, seatBlock, severance, signOnBonus, spanOf, weeklyWage, type Company, type Staff as StaffT, type Truck, type World } from "@lanes/engine";
import { fd, fdFull, hhmm, pct, shortDate, TRAILER_NAME, weekdayDate } from "../../format.js";
import { GAME_CONFIG } from "../../game.js";
import { atHub, marketPayOf, moraleClass, moraleWord, staffPay, Stars } from "../../logic.js";
import { act, me, myTrucks, order, S, toast, truckNo, useData } from "../../state.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { staffFace } from "../../assets.js";
import { Portrait } from "../Loop.js";
import { PendingCard } from "./Fleet.js";
import { confirmAct } from "../Confirm.js";
import { hire as hireLines, weeklyKept } from "../../confirmspecs.js";
import { ANSWER, CONFIRM } from "../../copy.js";
import { MILES_PER_MONTH } from "../../finance.js";
import { PENDING } from "../../copy-pending.js";
import { FIXES } from "../../copy-fixes.js";
import { busRowLine, rideWords, riderLine, ridingToSeat, seatHeld, sendTargets } from "../../busui.js";
import { useHeldRows } from "../fields.js";
import { dispatchTrade, heldHireLines, homeFirst } from "../../ruleslines.js";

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
  let othersFd = 0;
  for (const x of w.staff) if (x !== s && x.status === "employed" && x.offer && x.offer.companyId === c.id) othersFd += signOnBonus(w, x, x.offer.pay);
  const h = holdsFd(w, c.id);
  const up = (x: number) => fdFull(Math.ceil(x - 0.005));
  return { bonusFd, othersFd, holdsFd: h, short: h + 0.005 < bonusFd + othersFd, line: PENDING.poachBonus(s.name, up(bonusFd), othersFd >= 0.005 ? up(othersFd) : null, fdFull(Math.floor(Math.max(0, h) + 0.005))) };
}

export function Staff(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const trucks = myTrucks();
  const operating = trucks.filter((t) => t.status !== "parked" && t.status !== "listed").length;
  const prof = dispatchProfile(w, c, operating);
  const team = w.staffByCompany.get(c.id) ?? [];
  const owner = team.find((s) => s.owner);
  const hired = team.filter((s) => !s.owner);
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
  const byIds = (ids: readonly number[]): StaffT[] => ids.map((id) => w.staff[id - 1]).filter((x): x is StaffT => x !== undefined);
  const poolDrivers = byIds(driversHeld.rows(poolOf(w, "driver").sort((a, b) => value(a) - value(b) || a.id - b.id).slice(0, 10).map((x) => x.id)));
  const poolDispatchers = poolOf(w, "dispatcher").sort((a, b) => askingPay(w, a) / spanOf(w, a) - askingPay(w, b) / spanOf(w, b) || a.id - b.id).slice(0, 6);
  const managersOn = w.cfg.labor.managers.enabled;
  const poolManagers = (kind: "opsManager" | "maintManager") => poolOf(w, kind).sort((a, b) => askingPay(w, a) * (1 - 0.4 * a.skill) - askingPay(w, b) * (1 - 0.4 * b.skill) || a.id - b.id).slice(0, 4);
  const kindLabel = (k: StaffT["kind"]) => (k === "driver" ? "Driver" : k === "dispatcher" ? "Dispatcher" : k === "opsManager" ? "Operations manager" : "Maintenance manager");
  const poachable = byIds(
    poachHeld.rows(
      w.staff
        .filter((s) => s.status === "employed" && !s.owner && s.companyId !== c.id && s.skill >= 0.55 && !s.offer)
        .sort((a, b) => b.skill - a.skill || a.id - b.id)
        .slice(0, 8)
        .map((x) => x.id),
    ),
  );

  const offerLine = (s: StaffT) => {
    if (!s.offer) return null;
    if (s.offer.companyId === 0) return <p class="bad">Leaving once their truck is at a hub.</p>;
    const from = w.companies[s.offer.companyId - 1]!;
    const pay = s.offer.pay;
    return (
      <div class="row">
        <span class="bad">
          {from.name} offered {staffPay(s, pay)}. They go unless you match.
        </span>
        <Btn primary onClick={() => act({ type: "set_staff_pay", staffId: s.id, pay }, "Pay changed")}>
          Match
        </Btn>
      </div>
    );
  };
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
    act({ type: "assign_driver", staffId: s.id, truckId, team }, team ? "Co-driver seated: the truck runs as a team" : "Driver seated");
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
  const hire = (s: StaffT, pay: number, kind: "hire" | "poach", ev?: MouseEvent) => {
    if (kind === "poach") return void poach(s, pay);
    const v = sel(`${kind}-${s.id}`);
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
    const hireNow = () => S.handHires.add(s.id) && act({ type: "offer_staff", staffId: s.id, pay, truckId: v ? Number(v) : undefined }, kind === "hire" ? "Hired" : "Offer made: their employer has two days to match", kind === "hire" ? (s.kind === "driver" ? "staff:hireDriver" : s.kind === "dispatcher" ? "staff:hireDispatcher" : "staff:hireManager") : undefined);
    // Client batch 8a item 24 (the borrower: a driver confirmed in one session and not the next, a dispatcher never, and a
    // second tap on a shifting list hired a second dispatcher): every hire asks first, with its weekly cost (a driver's
    // per-mile pay at a month's miles). The risk line, what the company kept in a week lately, only when the wage passes it.
    const weekly = s.kind === "driver" ? (pay * MILES_PER_MONTH) / (w.cfg.time.daysPerMonth / 7) : pay;
    const kept = weeklyKept(w, me());
    if (kind === "hire") {
      const lines = hireLines(s.name, weekly, kept, s.kind === "driver");
      // labor.busToTruck (§20): let go at another hub within the weeks, they ride here first, at this company's cost.
      const ride = v ? poolRide(w, s, w.trucks[Number(v) - 1] ?? null) : null;
      const rideLine = ride && s.lastHub !== undefined ? ` ${FIXES.hireRides(s.name, s.lastPlace !== undefined ? w.net.places[s.lastPlace]!.name : w.net.hubs[s.lastHub]!.name, FIXES.rideDays(ride.arriveDays), fd(ride.fareFd))}` : "";
      // The player round of 2026-11-24 (items 6 and 7): a dispatcher's trade in figures, before the tap; a driver past the
      // home rule goes home first, said with the days off and the day the truck rolls.
      const trade = s.kind === "dispatcher" ? dispatchTrade(w, me(), s) : [];
      const home = homeFirst(w, me(), s, v ? w.trucks[Number(v) - 1] : undefined, truckNo);
      const does = [`${parked ? `${lines.does} ${PENDING.hireUnparks(truckNo(Number(v)))}` : lines.does}${rideLine}`, ...trade.slice(0, 1)].join(" ");
      const risks = [weekly > kept ? lines.risk : null, home, ...trade.slice(1)].filter((x): x is string => !!x);
      confirmAct({ verb: "Hire", item: s.name, costFd: null, costLine: CONFIRM.hireCost(fd(weekly)), does, risk: risks.length ? risks.join(" ") : null, go: `Hire ${s.name}`, run }, ev);
    } else run();
  };

  // Client batch 8a item 11 (the exploit hunter: the hire list redrew about every second, even paused, so taps missed
  // and the laptop table wrapped names): these rows were components declared inside the panel, a new type on every
  // render, so Preact remounted every row each second. They're called as functions now, so a redraw changes nothing in
  // the page unless the row's data did.
  const PersonCard = ({ s }: { s: StaffT }) => {
    const seatText =
      s.kind === "dispatcher" ? (
        <>runs up to {spanOf(w, s)} trucks</>
      ) : s.kind === "opsManager" || s.kind === "maintManager" ? (
        <>{s.kind === "opsManager" ? "runs the office" : "runs the shop"}</>
      ) : s.truckId ? (
        <>
          truck {truckNo(s.truckId)}
          {w.trucks[s.truckId - 1]!.coDriverId === s.id ? " (co-driver)" : ""}
        </>
      ) : onTheBus(s) ? (
        <span class="warn">{busRowLine(w, s)}</span>
      ) : (
        <span class="bad">no truck</span>
      );
    // Client batch 8b item 27: a driver paid with no truck is said plainly, with the wage.
    // QA's 0.25.5 replay (item 3): not while they ride to a seat held for them; the row says where and when instead.
    const idlePay = s.kind === "driver" && !s.truckId && !ridingToSeat(s) ? PENDING.paidNoTruck(fd(weeklyWage(w, s, s.pay))) : null;
    // QA's 0.25.3 replay (R7): only the seats the engine would give (labor.ts seatBlock): not a truck at another hub, nor
    // while they ride the bus home.
    const seatFor = (t: Truck) => openSeat(t) && seatBlock(w, c, s, t, false) === null;
    const teamFor = (t: Truck) => teamSeat(t) && t.driverId !== s.id && seatBlock(w, c, s, t, true) === null;
    const canSeat = s.kind === "driver" && trucks.some(seatFor);
    const canTeam = s.kind === "driver" && trucks.some(teamFor);
    // labor.busToTruck (§19): where DRIVE IT would reach a truck at another hub, Send by bus, with the fare and the time,
    // only where the engine allows it (labor.ts sendBlock).
    const sendable = s.kind === "driver" ? sendTargets(w, c, s, trucks) : [];
    return (
      <Card key={s.id} need={s.unhappyNotice ? `notice:${s.id}` : undefined}>
        <div class="row">
          <Portrait file={staffFace(s)} />
          <b>{s.name}</b>{idlePay ? <span class="bad small"> {idlePay}</span> : null}
          <Stars skill={s.skill} />
          <span class="muted">{kindLabel(s.kind)}</span>
          <span class={moraleClass(s.morale)}>{moraleWord(s.morale)}</span>
          {s.kind === "driver" ? (
            <span class="muted">
              {s.homeUntilDay !== null ? "on home time" : s.awayDays ? `${s.awayDays} d out` : ridingToSeat(s) ? FIXES.busChip : "home"}
              {s.fatigue >= GAME_CONFIG.fatigue.tiredAt / 2 ? (
                <>
                  {" · "}
                  <span class={s.fatigue >= GAME_CONFIG.fatigue.tiredAt ? "bad" : "warn"}>fatigue {pct(s.fatigue)}</span>
                </>
              ) : null}
            </span>
          ) : null}
        </div>
        <p>
          {seatText} · paid {staffPay(s, s.pay)} · market {staffPay(s, marketPayOf(s))}
          {s.violations || s.crashes ? (
            <span class="warn">
              {" "}
              · {driverRecord(s.violations, s.crashes)} on record
            </span>
          ) : null}
        </p>
        {offerLine(s)}
        {!s.owner && payFloorWords(w, c, s) ? <p class="small muted payfloor">{payFloorWords(w, c, s)}</p> : null}
        <div class="row">
          {/* Page batch P30, item 7: the least the control takes is the engine's floor for this person at this company
              (labor.ts payFloor, every kind of staff), said under it (payFloorWords). */}
          <input type="number" id={`pay-${s.id}`} step={s.kind === "driver" ? "0.01" : "10"} min={floorMin(s)} defaultValue={s.kind === "driver" ? s.pay.toFixed(2) : String(Math.round(s.pay))} aria-label="Pay" />
          <Btn onClick={() => setPay(s)}>Set pay</Btn>
          {canSeat ? (
            <>
              <select id={`seat-${s.id}`} aria-label="Truck to drive">
                <TruckOptions pick={seatFor} />
              </select>
              <Btn onClick={() => seat(s, false)}>Drive it</Btn>
            </>
          ) : null}
          {canTeam ? (
            <>
              <select id={`team-${s.id}`} aria-label="Truck to co-drive">
                <TruckOptions pick={teamFor} />
              </select>
              <Btn onClick={() => seat(s, true)}>Co-drive</Btn>
            </>
          ) : null}
          {sendable.length ? (
            <>
              <select id={`send-${s.id}`} aria-label={FIXES.sendSelect}>
                {sendable.map((t) => {
                  const r = rideWords(w, s, t);
                  return (
                    <option value={t.id} key={t.id}>
                      {FIXES.sendOption(truckNo(t.id), w.net.places[t.place]!.name, r.time, r.fare)}
                    </option>
                  );
                })}
              </select>
              <Btn
                onClick={() => {
                  const t = w.trucks[Number(sel(`send-${s.id}`)) - 1]!;
                  act({ type: "send_driver", staffId: s.id, truckId: t.id }, FIXES.sentToast(s.owner ? null : s.name, w.net.places[t.place]!.name));
                }}
              >
                {FIXES.sendByBus}
              </Btn>
            </>
          ) : null}
          <Btn
            onClick={(ev) =>
              // QA's 0.25.3 replay: let go within the hiring month, the engine charges severance (labor.ts severance); the Confirm says it.
              confirmAct({ verb: "Let go", item: s.name, costFd: severance(w, s) >= 0.5 ? severance(w, s) : null, ...(severance(w, s) >= 0.5 ? { costLine: (w.cfg.labor.hiring.severanceFromPeak === true && c.human && s.peakPay > s.pay + 1e-9 ? PENDING.letGoSeverancePeak : FIXES.letGoSeverance)(fd(severance(w, s)), w.cfg.labor.hiring.severanceWeeks, w.cfg.labor.hiring.severanceWithinDays) } : {}), does: PENDING.letGoDoes(s.name, s.truckId > 0), risk: PENDING.letGoRisk, go: PENDING.letGoGo(s.name), destructive: true, run: () => act({ type: "release_staff", staffId: s.id }, "Let go") }, ev)
            }
          >
            Let go
          </Btn>
        </div>
      </Card>
    );
  };

  // What this company is asked (labor.ts askOf: the ask, plus the premium after a driver left it unhappy), never under
  // the pay floor. The player may offer more, up to the clamp (the gamer's soft lock: Hire offered the bare ask, which
  // the engine refused after a quit).
  // A held list draws its rows as they were (fields.tsx heldView), so their buttons call the hire of this drawing, not of
  // the one the hold began on.
  const hireRef = useRef(hire);
  hireRef.current = hire;
  const PoolRow = ({ s }: { s: StaffT }) => {
    const ask = Math.max(askOf(w, c, s), payFloor(w, s, c)); // page batch P30, item 7: the floor this company would pay
    const cap = s.kind === "driver" ? 20 : 50_000;
    const offer = () => Math.min(cap, Math.max(ask, num(`offer-${s.id}`) || ask));
    const driver = s.kind === "driver";
    const can = !driver || seatsOpen;
    return (
      <tr key={s.id}>
        <td>
          <span class="row">
            <Portrait file={staffFace(s)} sm />
            {s.name}
          </span>
        </td>
        <td>
          <Stars skill={s.skill} />
        </td>
        <td class="num">{staffPay(s, ask)}</td>
        {/* QA item 8: "0/0" said nothing on a phone, where the header doesn't show; the record in words. */}
        {/* Client batch 8b item 25: a candidate's days out and fatigue from the last job, which the hire carries. */}
        <td>{driver ? `${driverRecord(s.violations, s.crashes)}${s.awayDays > 0 || s.fatigue >= 0.005 ? ` · ${PENDING.candidateTired(s.awayDays, pct(s.fatigue))}` : ""}` : s.kind === "dispatcher" ? `${spanOf(w, s)} trucks` : s.kind === "opsManager" ? `${w.cfg.labor.managers.ops.span} trucks` : "the shop"}</td>
        <td>
          {can ? (
            <div class="row">
              {driver ? (
                <select id={`hire-${s.id}`} aria-label="Truck">
                  <TruckOptions pick={openSeat} />
                </select>
              ) : null}
              <input type="number" class="payin" id={`offer-${s.id}`} inputMode="decimal" step={driver ? "0.01" : "10"} min={driver ? ask.toFixed(2) : String(Math.ceil(ask))} max={String(cap)} defaultValue={driver ? (Math.ceil(ask * 100) / 100).toFixed(2) : String(Math.ceil(ask))} aria-label="Pay offered" />
              <Btn sm onClick={(ev) => hireRef.current(s, offer(), "hire", ev)}>
                Hire
              </Btn>
            </div>
          ) : (
            <span class="muted">no open seat</span>
          )}
        </td>
      </tr>
    );
  };
  // A card per person, not a table row: two lines that fit 375 px without scrolling (QA: the table ran 520 px wide).
  const PoachRow = ({ s }: { s: StaffT }) => {
    const lo = w.cfg.labor.morale.loyalty[0];
    const hi = w.cfg.labor.morale.loyalty[1];
    // Page batch P30, item 7: never under what they ask of this company nor under its floor for them (labor.ts offerStaff).
    const needed = Math.max(askOf(w, c, s), payFloor(w, s, c), s.pay * (1 + lo + (hi - lo) * s.morale));
    const driver = s.kind === "driver";
    const bonus = poachBonusOf(w, c, s, needed);
    const can = (!driver || seatsOpen) && !bonus?.short;
    return (
      <div class="stack poachrow">
        <span class="row">
          <span>
            {s.name} <span class="muted">· {w.companies[s.companyId - 1]!.name}</span>
          </span>
          <span class="grow" />
          <Stars skill={s.skill} />
        </span>
        <span class="row small">
          <span>{staffPay(s, s.pay)}</span>
          <span class={moraleClass(s.morale)}>{moraleWord(s.morale)}</span>
          <span class="grow" />
          {can ? (
            <>
              {driver ? (
                <select id={`poach-${s.id}`} aria-label="Truck">
                  <TruckOptions pick={openSeat} />
                </select>
              ) : null}
              <Btn sm onClick={() => hireRef.current(s, needed, "poach")}>
                Offer {staffPay(s, needed)}
              </Btn>
            </>
          ) : bonus?.short ? null : (
            <span class="muted">no open seat</span>
          )}
        </span>
        {/* Page batch P30, item 7: the sign-on bonus due at the move, what the other open offers need and what is held. */}
        {bonus ? <span class={bonus.short ? "small warn poachbonus" : "small muted poachbonus"}>{bonus.line}</span> : null}
      </div>
    );
  };

  return (
    <Panel title="Staff">
      <PendingCard />
      <Card title="You">
        <div class="row">
          {/* The owner's own face, the look picked at first entry (QA's Dealer replay: it was always the man's). */}
          <Portrait file={owner ? staffFace(owner) : "driver-m1"} />
          <Portrait file={`dispatcher-${owner?.look ?? "m"}`} />
          <span class="muted small">You drive and you dispatch, until you hire.</span>
        </div>
        {/* Client batch 8b item 27: what the game does with the owner's seat, and the owner off the road said so. */}
        <p class="muted small">{PENDING.ownerSeat}</p>
        {owner && !owner.truckId && trucks.length ? <p class="bad small">{PENDING.ownerOffRoad}</p> : null}
        <Kv
          rows={[
            ["Driving", owner ? <><Stars skill={owner.skill} /> · {owner.truckId ? `truck ${truckNo(owner.truckId)}` : "not driving"} · {fd(owner.experience + owner.pending)} mi driven</> : "–"],
            ["Dispatching", <><Stars skill={c.ownerDispatch.skill} /> · {PENDING.dispatchedByRules(Math.round(c.ownerDispatch.experience))} · you can run {w.cfg.labor.owner.span} trucks</>],
          ]}
        />
      </Card>
      <Card title="Dispatch">
        <Kv
          rows={[
            ["Coverage", <span class={prof.coverage < 1 ? "bad" : "good"}>{prof.span} trucks for the {operating} you run{prof.coverage < 1 ? ` · about ${Math.round((1 - prof.coverage) * 100)}% of idle trucks sit out each round` : ""}</span>],
            ["Skill", <><Stars skill={prof.skill} /> · costs misread by ~{Math.round(prof.noise * 100)}% · {prof.reloadWeight.toFixed(2)}× the reload run priced in · {prof.foresightDays} days of season foresight</>],
          ]}
        />
        <p class="muted small">Your bids by hand aren't limited by any of this.</p>
        <label class="row">
          <input type="checkbox" checked={c.autoStaff} onChange={(ev) => act({ type: "set_auto_staff", on: (ev.currentTarget as HTMLInputElement).checked }, (ev.currentTarget as HTMLInputElement).checked ? "Auto-staff on" : "Auto-staff off")} /> Auto-staff: fill empty seats and hire or let go a dispatcher as the fleet changes
        </label>
      </Card>
      {/* The player round of 2026-11-24 (item 3): the hire auto-staff held, why in figures, and the way. */}
      {(() => {
        const held = heldHireLines(w, c, truckNo);
        return held ? (
          <Card alert need={held.key}>
            <p class="small">{held.text}</p>
            <p class="small">{held.way}</p>
          </Card>
        ) : null;
      })()}
      {hired.length ? hired.map((s) => <Fragment key={s.id}>{PersonCard({ s })}</Fragment>) : <p class="muted">Nobody on the payroll yet. You drive your own truck and dispatch it yourself.</p>}
      <Card title="Hire a driver">
        <p class="muted small">Market pay rises with skill (wage index {w.labor.wageIndex.toFixed(2)}). Drivers improve with every mile, and expect a raise as they do.</p>
        <table class="pooltable" {...driversHeld.on}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Skill</th>
              <th>Asks</th>
              <th>Viol./crashes</th>
              <th></th>
            </tr>
          </thead>
          {/* Held, the rows are drawn as they were when the hold began, words and all (fields.tsx heldView). */}
          <tbody>
            {driversHeld.view(() =>
              poolDrivers.map((s) => (
                <Fragment key={s.id}>{PoolRow({ s })}</Fragment>
              )),
            )}
          </tbody>
        </table>
      </Card>
      <Card title="Hire a dispatcher">
        <p class="muted small">Pay is quoted for a full span and billed for the trucks they run past your own {w.cfg.labor.owner.span}, with a quarter as a retainer.</p>
        <table class="pooltable">
          <thead>
            <tr>
              <th>Name</th>
              <th>Skill</th>
              <th>Asks</th>
              <th>Runs</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {poolDispatchers.map((s) => (
              <Fragment key={s.id}>{PoolRow({ s })}</Fragment>
            ))}
          </tbody>
        </table>
      </Card>
      {managersOn ? (
        <Card title="Hire a manager">
          <p class="muted small">
            Past {w.cfg.labor.managers.ops.requiredAbove} trucks you need an operations manager, one for every {w.cfg.labor.managers.ops.span} beyond, or the extra trucks park after {w.cfg.token.staking.graceDays} days. A maintenance manager past {w.cfg.labor.managers.maint.requiredAbove}. Their skill sets the edge; pay is a full week's.
          </p>
          <table class="pooltable">
            <thead>
              <tr>
                <th>Name</th>
                <th>Skill</th>
                <th>Asks</th>
                <th>Runs</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {poolManagers("opsManager").map((s) => (
                <Fragment key={s.id}>{PoolRow({ s })}</Fragment>
              ))}
              {poolManagers("maintManager").map((s) => (
                <Fragment key={s.id}>{PoolRow({ s })}</Fragment>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
      <Card title="Hire away from other companies">
        <p class="muted small">Their employer gets {w.cfg.labor.morale.noticeDays} days to match. Unhappy people come cheaper.</p>
        <div class="stack poachrows" {...poachHeld.on}>
          {poachHeld.view(() =>
            poachable.map((s) => (
              <Fragment key={s.id}>{PoachRow({ s })}</Fragment>
            )),
          )}
        </div>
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
      </Card>
    </Panel>
  );
}

/** A driver's record in the hire list, in words (the writer may reword it in item 7). */
function driverRecord(violations: number, crashes: number): string {
  if (violations === 0 && crashes === 0) return "Clean record";
  const v = violations === 0 ? null : violations === 1 ? "1 violation" : `${violations} violations`;
  const k = crashes === 0 ? null : crashes === 1 ? "1 crash" : `${crashes} crashes`;
  return [v, k].filter(Boolean).join(", ");
}
