import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { askingPay, askOf, crewed, marketPay, payFloor, poolOf, type Company, type Staff, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { cls, fd, fdFull, grouped, pct, shortDate, TRAILER_NAME } from "../format.js";
import { GAME_CONFIG } from "../game.js";
import { moraleClass, moraleWord, staffPay, Stars, statusText, truckDayCostFd } from "../logic.js";
import { act, bumpData, me, openPerson as openPersonPage, S, selectTruck, setTab, truckNo, useData } from "../state.js";
import { help } from "../helplines.js";
import { Btn, Card } from "./bits.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { staffFace } from "../assets.js";
import { ASSETS, MAP_H, MAP_W, mapLevel, seasonOf } from "../mapart.js";
import { Loop } from "./Loop.js";
import { ProgressBar } from "./panels/Rolling.js";
import { HoursGauge, SendHomeActions } from "./panels/Fleet.js";
import { confirmAct } from "./Confirm.js";
import { driverWeekMiles, MILES_PER_MONTH } from "../finance.js";
import { PEOPLE } from "../copy-people.js";
import { STAFF } from "../copy-staff.js";
import { bookedBetween, colourOf, dispatcherBill, milesWith, moodTerms, nextStar, payForTarget, personLog, poachRaise, quitOdds, roadOf, weeksWith, workBetween, type MoodTerm } from "../people.js";
import { homeDaysOf } from "../sitsui.js";
import { busRowLine } from "../busui.js";
import { DEVICE } from "../copy-server.js";
import { partlyCounted, sinceDate } from "../server/notes.js";
import { CountedSince } from "./CountedSince.js";

const dayNow = (w: World): number => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
const TONE: Record<string, string> = { good: "var(--accent-success)", warn: "var(--accent-warn)", bad: "var(--accent-danger)" };

/** A week's pay as Staff's cards say it: a driver's per-mile pay at a month's miles, anyone else's weekly pay. */
export const weekPay = (w: World, s: Staff, pay: number): number => (s.kind === "driver" ? (pay * MILES_PER_MONTH) / (w.cfg.time.daysPerMonth / 7) : pay);

/** The days out the company holds a driver to: its home rule's, else the days past which they tire (fatigue.roadDays). */
export function daysOutLimit(w: World, c: Company): { days: number; rule: boolean } {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  return hm ? { days: hm.afterDays, rule: true } : { days: w.cfg.fatigue.roadDays, rule: false };
}

/** A painted face: its idle loop at `px`. */
function Face({ s, px, still }: { s: Staff; px: number; still?: boolean }): JSX.Element {
  const file = staffFace(s);
  const src = `${ASSETS}people/${file}.png`;
  return still ? <img class="face" src={src} alt="" style={{ width: `${px}px`, height: `${px}px` }} /> : <Loop name={`people/${file}`} still={src} w={128} h={128} scale={px / 128} smooth class="face" alt="" />;
}

function goTruck(id: number): void {
  selectTruck(id);
  setTab("fleet");
}

/** The page's head: the face large, the name, the handle and hometown, the line, and the truck. */
export function Hero({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  const col = colourOf(w, s);
  const t = s.truckId ? w.trucks[s.truckId - 1] : undefined;
  return (
    <Card class="phero">
      <div class="pheadrow">
        <Face s={s} px={112} />
        <div class="pwho">
          <span class="label">{s.owner ? PEOPLE.youRole : PEOPLE.role[s.kind]}</span>
          <span class="ptitle">
            <b class="pname">{s.owner ? `${PEOPLE.you} · ${c.name}` : s.name}</b>
            <HelpQ id="person" />
          </span>
          <span class="phandle">{PEOPLE.handleFrom(col.handle, col.hometown)}</span>
          <span class="pline small muted">{col.line}</span>
        </div>
      </div>
      {s.kind === "driver" ? (
        t ? (
          <button type="button" class="ptruck" {...help("person.truck", { arg: `Truck ${truckNo(t.id)}` })} onClick={() => goTruck(t.id)}>
            <span>
              <b>{PEOPLE.truckOf(truckNo(t.id), TRAILER_NAME[t.trailer])}</b>
              <span class="small muted">{statusText(t)}</span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ) : s.owner ? (
          <p class="small muted">{PEOPLE.ownerOff}</p>
        ) : busRowLine(w, s) ? (
          <p class="small warn">{busRowLine(w, s)}</p>
        ) : (
          <p class="small bad">{PEOPLE.noTruck}</p>
        )
      ) : null}
    </Card>
  );
}

/** How a driver is now: hours left today, days out against the limit, tired or fresh, from the engine's own state. */
export function NowCard({ s, c }: { s: Staff; c: Company }): JSX.Element | null {
  const w = S.game!.w;
  if (s.kind !== "driver") return null;
  const t = s.truckId ? w.trucks[s.truckId - 1] : undefined;
  const lim = daysOutLimit(w, c);
  const tiredAt = GAME_CONFIG.fatigue.tiredAt;
  const f = s.fatigue;
  const fword = f >= tiredAt ? PEOPLE.tiredWord(pct(f)) : f >= tiredAt / 2 ? PEOPLE.tiringWord(pct(f)) : f >= 0.005 ? PEOPLE.restedWord(pct(f)) : PEOPLE.fullyRested;
  const ftone = f >= tiredAt ? "bad" : f >= tiredAt / 2 ? "warn" : "good";
  const out = s.awayDays;
  const otone = out >= lim.days ? "bad" : out >= lim.days * 0.75 ? "warn" : "good";
  // On days off as the engine reads it (standingOrders.ts resting).
  const home = s.homeUntilDay !== null && s.homeUntilDay > dayNow(w);
  return (
    <Card class="pnow" title={PEOPLE.nowTitle}>
      {t ? <HoursGauge t={t} /> : null}
      <div class="pmeter">
        <span class="label">{PEOPLE.daysOut}</span>
        <ProgressBar share={home ? 0 : out / Math.max(1, lim.days)} tone={TONE[otone]} label={PEOPLE.daysOut} />
        <span class={cls("small num", otone !== "good" && otone)}>{home ? PEOPLE.homeUntil(shortDate(s.homeUntilDay!)) : out === 0 ? PEOPLE.daysOutHome : PEOPLE.daysOutOf(out, lim.days)}</span>
      </div>
      <div class="pmeter">
        <span class="label">{PEOPLE.fresh}</span>
        <ProgressBar share={1 - f} tone={TONE[ftone]} label={PEOPLE.fresh} />
        <span class={cls("small", ftone !== "good" && ftone)}>{fword}</span>
      </div>
      {f >= tiredAt ? <p class="small bad">{PEOPLE.tiredWhy}</p> : out > w.cfg.fatigue.roadDays * 0.8 ? <p class="small muted">{lim.rule ? PEOPLE.daysOutRule(lim.days) : PEOPLE.daysOutWhy(w.cfg.fatigue.roadDays)}</p> : null}
    </Card>
  );
}

/** One mood term in words. */
function termWords(w: World, s: Staff, t: MoodTerm, payRatio: number): string {
  if (t.key === "pay") return payRatio > 1.015 ? PEOPLE.paidOver(pct(payRatio - 1)) : payRatio < 0.985 ? PEOPLE.paidUnder(pct(1 - payRatio)) : PEOPLE.paidAt;
  if (t.key === "pushed") return PEOPLE.pushed;
  if (t.key === "worn") return PEOPLE.worn(truckNo(s.truckId));
  if (t.key === "rating") return PEOPLE.rating(me().safety.rating);
  if (t.key === "tenure") return PEOPLE.tenure(weeksWith(w, s));
  return PEOPLE.tired(pct(s.fatigue));
}

/**
 * The mood with its reasons: each term of the engine's weekly morale target (labor.ts weeklyLabor) as a line that lifts or
 * drags, the word it is heading for, and under them the one or two things that would help, as buttons, with what each
 * costs a week before it is pressed.
 */
export function MoodCard({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  const { terms, target, payRatio } = moodTerms(w, c, s);
  const shown = terms.filter((t) => Math.abs(t.pull) >= 0.005 || t.key === "pay");
  const lifts = shown.filter((t) => t.pull > 0.0005 || (t.key === "pay" && Math.abs(payRatio - 1) <= 0.015 && t.pull >= 0));
  const drags = shown.filter((t) => !lifts.includes(t));
  const tone = moraleClass(s.morale);
  const moving = Math.abs(target - s.morale) >= 0.03 && moraleWord(target) !== moraleWord(s.morale);
  // What would help, most pressing first: an offer to match, a notice to answer, pay under what keeps them settled, home time.
  const helps: JSX.Element[] = [];
  const t = s.truckId ? w.trucks[s.truckId - 1] : undefined;
  const raise = (pay: number, label: string, ev: MouseEvent) => {
    const week = weekPay(w, s, pay) - weekPay(w, s, s.pay);
    const after = moodTerms(w, c, { ...s, pay } as Staff).target;
    confirmAct({ verb: PEOPLE.raiseVerb, item: PEOPLE.raiseItem(s.name), costFd: null, costLine: PEOPLE.raiseCost(fd(week), s.kind === "driver" ? grouped(driverWeekMiles(w.cfg)) : null), does: PEOPLE.raiseDoes(s.name, moraleWord(after)), risk: null, go: label, run: () => act({ type: "set_staff_pay", staffId: s.id, pay }, PEOPLE.raised) }, ev);
  };
  const cent = (x: number) => (s.kind === "driver" ? Math.ceil(x * 100 - 1e-6) / 100 : Math.ceil(x));
  if (s.offer && s.offer.companyId > 0) {
    const pay = s.offer.pay;
    helps.push(
      <Btn primary help="person.match" act="set_staff_pay" onClick={(ev) => raise(pay, PEOPLE.matchTo(staffPay(s, pay)), ev)}>
        {PEOPLE.matchTo(staffPay(s, pay))} · +{fd(weekPay(w, s, pay) - weekPay(w, s, s.pay))} FD/wk
      </Btn>,
    );
  } else if (s.unhappyNotice) {
    const pay = cent(Math.max(askingPay(w, s), payFloor(w, s, c)));
    helps.push(
      <Btn primary help="person.keep" act="set_staff_pay" onClick={(ev) => raise(pay, PEOPLE.keepTo(staffPay(s, pay)), ev)}>
        {PEOPLE.keepTo(staffPay(s, pay))} · +{fd(weekPay(w, s, pay) - weekPay(w, s, s.pay))} FD/wk
      </Btn>,
    );
  } else {
    // The pay that brings the target to "settled" with the rest as it is, and never under market.
    const pay = cent(Math.max(marketPay(w, s.kind, s.skill), payForTarget(w, c, s, 0.5)));
    const cap = s.kind === "driver" ? 20 : 50_000;
    if (pay > s.pay + (s.kind === "driver" ? 0.005 : 0.5) && pay <= cap && (target < 0.5 || payRatio < 0.985)) {
      const label = PEOPLE.raiseTo(staffPay(s, pay), fd(weekPay(w, s, pay) - weekPay(w, s, s.pay)));
      helps.push(
        <Btn primary={helps.length === 0} help="person.raise" act="set_staff_pay" onClick={(ev) => raise(pay, label, ev)}>
          {label}
        </Btn>,
      );
    }
  }
  const lim = daysOutLimit(w, c);
  const homeWanted = s.kind === "driver" && t && crewed(t) && (s.fatigue >= GAME_CONFIG.fatigue.tiredAt / 2 || s.awayDays >= lim.days * 0.75);
  const homeBtns = homeWanted && t ? SendHomeActions({ t }) : null;
  const notes: string[] = [];
  if (homeBtns) notes.push(PEOPLE.homeHelp(homeDaysOf(w, c)));
  if (terms.some((x) => x.key === "worn") && t) notes.push(PEOPLE.truckHelp(truckNo(t.id)));
  if (terms.some((x) => x.key === "pushed")) notes.push(PEOPLE.pushedHelp);
  if (terms.some((x) => x.key === "rating")) notes.push(PEOPLE.ratingHelp);
  return (
    <Card class="pmood" title={PEOPLE.moodTitle}>
      <div class="pmoodtop">
        <b class={cls("pmoodword", tone)}>{moraleWord(s.morale)}</b>
        <span class="pmoodbar">
          <ProgressBar share={s.morale} tone={TONE[tone]} label={PEOPLE.moodTitle} />
          <i class="pmoodaim" style={{ left: `${(Math.max(0, Math.min(1, target)) * 100).toFixed(1)}%` }} aria-hidden="true" />
        </span>
        <span class="small num">{pct(s.morale)}</span>
      </div>
      <p class="small muted">{moving ? PEOPLE.heading(moraleWord(target)) : PEOPLE.holding}</p>
      <ul class="pterms">
        {lifts.map((x) => (
          <li key={x.key} class="up">
            <span aria-hidden="true">+</span> {termWords(w, s, x, payRatio)}
          </li>
        ))}
        {drags.map((x) => (
          <li key={x.key} class="down">
            <span aria-hidden="true">−</span> {termWords(w, s, x, payRatio)}
          </li>
        ))}
      </ul>
      {helps.length || homeBtns || notes.length ? (
        <>
          <span class="label">{PEOPLE.helps}</span>
          {notes.map((n) => (
            <p class="small muted" key={n}>
              {n}
            </p>
          ))}
          <div class="row phelps">
            {helps}
            {homeBtns}
            {terms.some((x) => x.key === "worn") && t ? <Btn help="person.seeTruck" onClick={() => goTruck(t.id)}>{PEOPLE.seeTruck}</Btn> : null}
          </div>
        </>
      ) : (
        <p class="small muted">{PEOPLE.nothingNeeded}</p>
      )}
    </Card>
  );
}

/** Their record with the company: loads, miles, on time, the best haul, breakdowns, weeks, and the next star. */
export function RecordCard({ s }: { s: Staff }): JSX.Element {
  const w = S.game!.w;
  const L = personLog(w, s);
  const loads = L?.loads ?? 0;
  const late = L?.late ?? 0;
  const ns = nextStar(w, s);
  const day = dayNow(w);
  const lastFour = L ? workBetween(L, day - 28, day + 1) : null;
  const known = L ? Math.max(1, Math.min(28, day - Math.floor(L.seenT / w.cfg.time.gameMinutesPerDay))) : 1;
  const perWeek = lastFour ? (milesPace(w, s, L!) ?? (lastFour.mi / known) * 7) : 0;
  const starLine = !ns ? PEOPLE.topStar : ns.miles === null ? PEOPLE.nextStarOut : ns.miles === 0 ? PEOPLE.nextStarNow(ns.star) : PEOPLE.nextStar(ns.star, fdFull(ns.miles), perWeek > 100 ? PEOPLE.weeksWord(Math.ceil(ns.miles / perWeek)) : null);
  const cells: [string, string, string?][] = [
    [PEOPLE.loads, String(loads)],
    [PEOPLE.onTime, loads ? pct((loads - late) / loads) : "–", loads && late ? "warn" : undefined],
    [PEOPLE.miles, fdFull(milesWith(s, L))],
    [PEOPLE.profit, L ? fdFull(L.profitFd) : "0", L && L.profitFd < 0 ? "bad" : undefined],
    [PEOPLE.breakdowns, String(L?.breakdowns ?? 0), L && L.breakdowns ? "warn" : undefined],
    [PEOPLE.weeks, String(weeksWith(w, s))],
  ];
  return (
    <Card class="precord" title={PEOPLE.recordTitle}>
      <div class="pgrid">
        {cells.map(([k, v, tone]) => (
          <span class="pcell" key={k}>
            <b class={cls("num", tone)}>{v}</b>
            <span class="label">{k}</span>
          </span>
        ))}
      </div>
      {L?.best ? (
        <p class="small pbest">
          <span class="label">{PEOPLE.best}</span> {PEOPLE.bestValue(fdFull(L.best.profitFd), L.best.from, L.best.to)}
        </p>
      ) : null}
      <p class="small pstar">
        <Stars skill={s.skill} /> {starLine}
      </p>
      {L && L.seenT > s.hiredDay * w.cfg.time.gameMinutesPerDay + 1440 ? <p class="small muted">{PEOPLE.sinceSeen(shortDate(Math.floor(L.seenT / w.cfg.time.gameMinutesPerDay)))}</p> : null}
    </Card>
  );
}
/** Miles a week from the miles driven these four weeks (experience grows by the mile), null until a week is known. */
function milesPace(w: World, s: Staff, L: NonNullable<ReturnType<typeof personLog>>): number | null {
  const days = (w.t - L.seenT) / w.cfg.time.gameMinutesPerDay;
  if (days < 7) return null;
  return (milesWith(s, L) / days) * 7;
}

/** Their road: the country small and dark, with the lanes they drove for the company these five weeks. */
function RoadCard({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  // The road is read once a game hour at most: the replay's strokes are worked out from five weeks of notes.
  const memo = useRef<{ t: number; id: number; strokes: ReturnType<typeof roadOf> } | null>(null);
  const hour = Math.floor(w.t / 60);
  if (!memo.current || memo.current.t !== hour || memo.current.id !== s.id) memo.current = { t: hour, id: s.id, strokes: roadOf(w, c, s) };
  const strokes = memo.current.strokes;
  const day = dayNow(w);
  const from = partlyCounted(w, c, Math.max(day - 35, s.hiredDay));
  const season = seasonOf(Math.min(11, Math.floor((day % 365) / 30)) + 1);
  const art = mapLevel(season, 1);
  const pts = (k: (typeof strokes)[number]) => {
    const out: string[] = [];
    for (let i = 0; i < k.pts.length; i += 2) out.push(`${k.pts[i]!.toFixed(1)},${k.pts[i + 1]!.toFixed(1)}`);
    return out.join(" ");
  };
  return (
    <Card class="proad" title={PEOPLE.roadTitle}>
      <svg class="proadmap" viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={PEOPLE.roadTitle}>
        <rect width={MAP_W} height={MAP_H} fill="#1c2236" />
        {art ? <image href={art.img.src} width={MAP_W} height={MAP_H} opacity="0.32" preserveAspectRatio="none" /> : null}
        {strokes.map((k, i) => (
          <polyline key={i} class={k.loaded ? "plane loaded" : "plane empty"} points={pts(k)} style={{ "--i": String(Math.min(i, 40)) }} />
        ))}
      </svg>
      {strokes.length ? (
        <p class="small muted proadkey">
          <i class="loaded" aria-hidden="true" /> {PEOPLE.roadLoaded} <i class="empty" aria-hidden="true" /> {PEOPLE.roadEmpty} · {PEOPLE.roadSince}
        </p>
      ) : (
        <p class="small muted">{from !== null ? DEVICE.roadNone(sinceDate(from)) : PEOPLE.roadNone}</p>
      )}
    </Card>
  );
}

/** If they left: how likely by the engine's rule, what it would cost, and the offers they had. */
export function LeaveCard({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  const k = w.cfg.labor;
  const p = quitOdds(w, s);
  const L = personLog(w, s);
  const t = s.truckId ? w.trucks[s.truckId - 1] : undefined;
  const hall = s.kind === "driver" ? poolOf(w, "driver").sort((a, b) => askOf(w, c, a) - askOf(w, c, b) - 0.35 * (a.skill - b.skill) || a.id - b.id)[0] : poolOf(w, s.kind).sort((a, b) => askOf(w, c, a) - askOf(w, c, b) || a.id - b.id)[0];
  const ask = hall ? Math.max(askOf(w, c, hall), payFloor(w, hall, c)) : 0;
  const vs = hall ? (ask > s.pay * 1.005 ? PEOPLE.vsMore(pct(ask / s.pay - 1)) : ask < s.pay * 0.995 ? PEOPLE.vsLess(pct(1 - ask / s.pay)) : PEOPLE.vsSame) : "";
  const rival = s.pay * (1 + poachRaise(w, s));
  const lines: { text: string; tone?: string }[] = [];
  if (s.offer) lines.push({ text: PEOPLE.onNotice, tone: "bad" });
  else {
    lines.push({ text: PEOPLE.leaveOdds(PEOPLE.oddsWord(p), String(Math.max(1, Math.round(1 / p)))), tone: p >= 0.03 ? "warn" : undefined });
    if (k.unhappyNoticeDays > 0) lines.push({ text: PEOPLE.noticeAt(pct(k.morale.unhappyBelow), k.unhappyNoticeDays, String(Math.max(0, Math.round((s.morale - k.morale.unhappyBelow) * 100)))) });
  }
  lines.push({ text: PEOPLE.rivalNeeds(pct(poachRaise(w, s)), staffPay(s, rival)) });
  if (t) {
    lines.push({ text: PEOPLE.emptyCost(truckNo(t.id), fd(truckDayCostFd(w, c, t))) });
    // What they make a day these four weeks, on the pay cards, from the days the page has known them.
    if (L) {
      const day = dayNow(w);
      const from = Math.max(day - 27, Math.floor(L.seenT / w.cfg.time.gameMinutesPerDay));
      const made = workBetween(L, day - 27, day + 1).profitFd / Math.max(1, day + 1 - from);
      // Where this device saw only a part of those weeks: from its first day on, once it has a week.
      const since = partlyCounted(w, c, Math.max(day - 27, s.hiredDay));
      if (made >= 0.5 && (since === null || day - since >= 7)) lines.push({ text: since === null ? PEOPLE.lostProfit(fdFull(made)) : DEVICE.lostProfit(fdFull(made), sinceDate(since)) });
    }
  }
  lines.push({ text: hall ? PEOPLE.hallAsks(hall.name, staffPay(hall, ask), vs) : PEOPLE.hallNone });
  return (
    <details class="fold cockfold crewfold pleave">
      <summary {...help("person.leave")}>{PEOPLE.leaveTitle}</summary>
      {lines.map((x) => (
        <p class={cls("small", x.tone)} key={x.text}>
          {x.text}
        </p>
      ))}
      {L && L.offers.length ? (
        <>
          <span class="label">{PEOPLE.offers}</span>
          {L.offers.map((o, i) => (
            <p class="small" key={i}>
              {PEOPLE.offer(shortDate(o.day), o.from, o.pay)}
            </p>
          ))}
        </>
      ) : null}
    </details>
  );
}

/**
 * What a manager does, from the config (labor.ts managerEffect and its readers: theftMult, premiumMult, salesRatePremium,
 * contractSlots; a CEO's dispatchBonus): Staff's hall cards and rows, and a manager's own page. Empty for a driver or a
 * dispatcher, whose lines are their own.
 */
export function roleDoes(w: World, k: Staff["kind"]): string {
  const mg = w.cfg.labor.managers;
  const lad = w.cfg.labor.ladder;
  return k === "opsManager"
    ? STAFF.runsUpTo(mg.ops.span)
    : k === "maintManager"
      ? STAFF.runsShop
      : k === "salesRep"
        ? STAFF.salesDoes(mg.sales.contractsEach, pct(mg.sales.ratePremium))
        : k === "securityManager"
          ? STAFF.securityDoes(pct(mg.security.theftCut), pct(mg.security.premiumCut), lad.enabled ? Math.floor(mg.security.span * lad.fullUpTo) : null)
          : k === "ceo"
            ? STAFF.ceoDoes(pct(mg.ceo.boost))
            : "";
}

/** A dispatcher's or a manager's week: what the world says they did, and what they were paid. */
export function WeekCard({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  const day = dayNow(w);
  if (s.kind === "dispatcher") {
    const b = bookedBetween(w, c, day - 6, day + 1).disp;
    const bill = dispatcherBill(w, c, s);
    return (
      <Card class="pweek" title={PEOPLE.weekTitle}>
        <b class="pbig num">{PEOPLE.booked(b.loads)}</b>
        <p class="small muted">{PEOPLE.dispTeam}</p>
        <CountedSince day={partlyCounted(w, c, day - 6)} />
        {b.loads ? (
          <p class="small">
            <span class={b.profitFd < 0 ? "bad" : "good"}>{PEOPLE.bookedProfit(fdFull(b.profitFd))}</span>
            {b.late ? <span class="warn"> · {PEOPLE.bookedLate(b.late)}</span> : null}
          </p>
        ) : null}
        <p class="small">
          {PEOPLE.paidWeek(fdFull(bill.fd))} · {bill.trucks ? PEOPLE.runs(bill.trucks) : PEOPLE.retainer}
        </p>
      </Card>
    );
  }
  return (
    <Card class="pweek" title={PEOPLE.weekTitle}>
      {roleDoes(w, s.kind) ? <p class="small proledoes">{roleDoes(w, s.kind)}</p> : null}
      <p class="small">{PEOPLE.officeWeek(fdFull(s.pay))}</p>
    </Card>
  );
}

/** The owner's two jobs, and who booked this week's loads. */
export function JobsCard({ s, c }: { s: Staff; c: Company }): JSX.Element {
  const w = S.game!.w;
  const day = dayNow(w);
  const b = bookedBetween(w, c, day - 6, day + 1);
  return (
    <Card class="pjobs" title={PEOPLE.twoJobs}>
      <p class="small">
        <span class="label">{PEOPLE.drivingJob}</span> <Stars skill={s.skill} />
      </p>
      <p class="small">
        <span class="label">{PEOPLE.dispatchJob}</span> <Stars skill={c.ownerDispatch.skill} />
      </p>
      <p class="small">
        {PEOPLE.youBooked(b.you.loads)} · {PEOPLE.dispBooked(b.disp.loads)}
      </p>
      <CountedSince day={partlyCounted(w, c, day - 6)} />
    </Card>
  );
}

/** Where a person's page goes back to, as its Back names it: Staff, or the tab it was opened from. */
export const personBackTo = (): string => (S.person.back && S.person.back !== "staff" ? PEOPLE.backTo(TAB_WORD[S.person.back] ?? PEOPLE.back) : PEOPLE.back);
/** A person's page's way back (its Back in ui/Rack.tsx, and Esc): to Staff, or to the tab it was opened from. */
export function personBack(): void {
  const to = S.person.back;
  S.person = { id: null, back: null };
  if (to && to !== "staff") setTab(to);
  else bumpData();
}

/** A person's own page, in the Staff tab. */
export function PersonPage({ id }: { id: number }): JSX.Element | null {
  useData();
  const w = S.game!.w;
  const c = me();
  const s = w.staff[id - 1];
  const top = useRef<HTMLDivElement>(null);
  // Its Back stands just above it, at the frame's top left (ui/Rack.tsx): bring that into view with the page.
  useEffect(() => {
    const page = top.current;
    (page?.closest(".panelbox")?.querySelector<HTMLElement>(".backrow") ?? page)?.scrollIntoView({ block: "start" });
  }, [id]);
  if (!s || s.companyId !== c.id || s.status !== "employed") {
    // Gone since the page opened: back to Staff.
    queueMicrotask(personBack);
    return null;
  }
  return (
    <div class="stack ppage" key={id} ref={top}>
      <Hero s={s} c={c} />
      <HelpNote id="person" />
      {s.kind === "driver" ? <NowCard s={s} c={c} /> : <WeekCard s={s} c={c} />}
      {s.owner ? <JobsCard s={s} c={c} /> : <MoodCard s={s} c={c} />}
      {s.kind === "driver" ? <RecordCard s={s} /> : null}
      {s.kind === "driver" ? <RoadCard s={s} c={c} /> : null}
      {s.owner ? null : <LeaveCard s={s} c={c} />}
    </div>
  );
}
const TAB_WORD: Record<string, string> = { fleet: "Trucks", loads: "Loads", money: "Money", staff: "Staff" };

/** A seated crew on a truck's card, each a button to their page: the face, the name, the mood's chip. */
export function CrewChips({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const crew = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!).filter(Boolean);
  if (!crew.length) return null;
  return (
    <div class="row crewchips">
      {crew.map((d) => (
        <button
          type="button"
          class="crewchip"
          key={d.id}
          aria-label={d.owner ? PEOPLE.openYourPage : PEOPLE.openPage(d.name)}
          {...(d.owner ? help("person.openYou") : help("person.open", { arg: d.name }))}
          onClick={(ev) => {
            ev.stopPropagation();
            openPersonPage(d.id);
          }}
        >
          <img class="face" src={`${ASSETS}people/${staffFace(d)}.png`} alt="" />
          <span>{d.owner ? PEOPLE.you : d.name}</span>
          {d.owner ? null : <i class={cls("pdot", moraleClass(d.morale))} aria-hidden="true" />}
          <span aria-hidden="true">›</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Driver of the week on Staff: the best by profit a day over the last seven days (the pay cards' profit, a day counted
 * from when they joined inside the seven), with what they did; with one driver, how their week went against their last.
 */
export function DriverOfWeek({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const day = dayNow(w);
  const drivers = (w.staffByCompany.get(c.id) ?? []).filter((s) => s.kind === "driver" && s.status === "employed");
  const rows = drivers
    .map((s) => {
      const L = personLog(w, s);
      if (!L) return null;
      const from = Math.max(day - 6, Math.floor(L.seenT / w.cfg.time.gameMinutesPerDay));
      const x = workBetween(L, day - 6, day + 1);
      const days = Math.max(1, day + 1 - from);
      return { s, L, x, perDay: x.profitFd / days, days };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null && r.x.loads > 0)
    .sort((a, b) => b.perDay - a.perDay || a.s.id - b.s.id);
  const best = rows[0];
  if (!best) return null;
  const one = drivers.length === 1;
  const last = one ? workBetween(best.L, day - 13, day - 6) : null;
  const lastFrom = Math.floor(best.L.seenT / w.cfg.time.gameMinutesPerDay);
  const from = partlyCounted(w, c, Math.max(day - 13, best.s.hiredDay));
  const lastDays = Math.max(0, day - 6 - Math.max(day - 13, lastFrom));
  return (
    <button type="button" class="card dotw" aria-label={best.s.owner ? PEOPLE.openYourPage : PEOPLE.openPage(best.s.name)} {...(best.s.owner ? help("person.openYou") : help("person.dotw", { arg: best.s.name }))} onClick={() => openPersonPage(best.s.id)}>
      <img class="face" src={`${ASSETS}people/${staffFace(best.s)}.png`} alt="" />
      <div class="crewwho">
        <span class="label">{PEOPLE.dotwTitle}</span>
        <b>{best.s.owner ? PEOPLE.you : best.s.name}</b>
        <b class={cls("dotwfig num", best.perDay < 0 ? "bad" : "good")}>{PEOPLE.dotwFig(`${best.perDay >= 0 ? "+" : "−"}${fdFull(Math.abs(best.perDay))}`)}</b>
        <span class="small">{PEOPLE.dotwDid(best.x.loads, fdFull(best.x.mi), best.x.late)}</span>
        {one ? <span class="small muted">{last && lastDays > 0 ? PEOPLE.weekVs(`${last.profitFd / lastDays >= 0 ? "+" : "−"}${fdFull(Math.abs(last.profitFd / lastDays))}`) : from !== null ? DEVICE.counted(sinceDate(from)) : PEOPLE.firstWeek}</span> : <span class="small muted">{PEOPLE.dotwKey}</span>}
      </div>
      <span class="dotwgo" aria-hidden="true">
        ›
      </span>
    </button>
  );
}
