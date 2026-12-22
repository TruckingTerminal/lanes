import type { JSX } from "preact";
import { dockHoursAt, dutyResetAt, hubMiles, nextOpen, type Company, type Truck, type World } from "@lanes/engine";
import { attentionItems, needs, wallAt } from "../logic.js";
import { RETURN } from "../copy.js";
import { cls, fdFull, hhmm, pct, shortDate, weekdayDate } from "../format.js";
import { PAYDAY } from "../copy-payday.js";
import { CountUp } from "./CountUp.js";
import { play, paySize } from "../sound.js";
import { PENDING } from "../copy-pending.js";
import { drivingLeftMin, etaMin, weekHeldUntil } from "../rolling.js";
import { bumpData, S, setTab, truckNo } from "../state.js";
import { Btn } from "./bits.js";
import { Julia } from "./Walkthrough.js";
import { AnswerButton, WhatNowChip, whatNowWords } from "./WhatNow.js";
import { hasMonthReport, openMonthReport } from "./MonthReport.js";
import { awayCureLines, awayIsHere } from "../returncard.js";
import { FIXES } from "../copy-fixes.js";
import { STANDING_UX } from "../copy-standing.js";
import { awayStanding } from "../standingui.js";
import { TierBadge } from "./Standing.js";
import { ReplayButton } from "./Replay.js";
import { awaySpec, filmOf } from "../replay.js";
import { owedTo } from "../books.js";
import { help } from "../helplines.js";

/**
 * The return card (the director's R21, player5-ux.md section 2; the writer's copy-player5.md): after a long absence,
 * Julia's caption on the Truck tab says where the trucks are, what they're doing and why, what happened while the player
 * was away, a month that closed, and What now?'s top action. It goes when that action runs, on OK, or when the player
 * leaves the Truck tab (R10's rule for a line with a button); never on a timer.
 */
const placeName = (w: World, p: number): string => {
  const pl = w.net.places[p]!;
  return pl.state ? `${pl.name}, ${pl.state}` : pl.name;
};
const when = (t: number): string => `${shortDate(Math.floor(t / 1440))} ${hhmm(t)}`;

/** Where one truck is and what it's doing, in the writer's words; `who` names it in a fleet ("Truck 2"). */
function truckLines(w: World, c: Company, t: Truck, who?: string): string[] {
  if (t.status === "idle") {
    const where = t.hub === c.homeHub ? RETURN.whereHome(w.net.hubs[t.hub]!.name, who) : RETURN.whereIdle(placeName(w, t.place), Math.round(hubMiles(w, c.homeHub, t.hub)).toLocaleString("en-US"), who);
    // The wall only when every load in reach is blocked, in R22's one reason (logic.ts wallAt, the board's own chip).
    const wall = wallAt(t);
    const why = wall.pays > 0 ? RETURN.whyIdlePays(wall.pays) : wall.reason ? RETURN.whyIdle(wall.reason) : null;
    return why ? [where, why] : [where];
  }
  // At a dock that isn't open yet (docks.ts, read only): the writer's return.doingDock.
  const load = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (load && (t.status === "loading" || t.status === "unloading")) {
    const hours = dockHoursAt(w, load, t.status === "loading" ? "pickup" : "delivery");
    const opens = hours ? nextOpen(w, w.t, hours) : w.t;
    if (opens > w.t) return [RETURN.doingDock(placeName(w, t.place), when(opens))];
  }
  if (t.status === "loading") return [RETURN.doingLoading(placeName(w, t.place), hhmm(w.t + t.dwellMin))];
  const dest = placeName(w, t.targetPlace);
  const lines = [RETURN.whereMoving(Math.round(t.remainingMi).toLocaleString("en-US"), dest, when(etaMin(w, t, c)), who)];
  const reset = dutyResetAt(w, t);
  // Page batch P26, item 3: where the week's hours hold the truck, the minute they come back (rolling.ts weekHeldUntil).
  const week = weekHeldUntil(w, t, c);
  if (week !== null) lines.push(PENDING.doingWeekRest(placeName(w, t.place), when(week)));
  else if (drivingLeftMin(w, t, c) <= 0 && reset !== null) lines.push(RETURN.doingResting(placeName(w, t.place), hhmm(reset)));
  return lines;
}

/** The fleet's trucks in the badge's order (R9's rank: the one with most at stake first), then the rest in fleet order. */
function rankedTrucks(trucks: Truck[]): Truck[] {
  const order: number[] = [];
  for (const n of needs()) {
    const id = Number(/:(\d+)$/.exec(n.key)?.[1]);
    if (trucks.some((t) => t.id === id) && !order.includes(id)) order.push(id);
  }
  return [...trucks].sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib) || a.id - b.id;
  });
}

/** The one line the card keeps at the phone's strip height (the UX spec): the first truck's state. */
function stripLine(w: World, c: Company, t: Truck | undefined): string {
  if (!t) return RETURN.hello;
  const n = truckNo(t.id);
  if (t.status === "idle") return t.hub === c.homeHub ? RETURN.stripHome(n) : RETURN.stripIdle(n, w.net.places[t.place]!.name);
  return RETURN.stripMoving(n, w.net.places[t.targetPlace]!.name);
}

/** Opens the Truck tab's Today list, from the card's "while you were away" row. */
function seeToday(): void {
  requestAnimationFrame(() => {
    // Today's lines fold under one line: open them, then bring the card up.
    const fold = document.querySelector<HTMLDetailsElement>(".todaycard details.todayfold");
    if (fold) fold.open = true;
    document.querySelector<HTMLElement>(".todaycard")?.scrollIntoView({ block: "start" });
  });
}

/** Empty miles a delivered load may run before the card counts them as something that went wrong. */
const EMPTY_MI_A_LOAD = 150;

export function ReturnCard(): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  const away = S.returnCard;
  if (!g || !c || !away) return null;
  const w = g.w;
  // Another world's or company's card never shows here; it goes, and so does its timeline row.
  if (!awayIsHere(away, w, c)) {
    S.returnCard = null;
    if (S.lastReturn && !awayIsHere(S.lastReturn, w, c)) S.lastReturn = null;
    return null;
  }
  const close = () => {
    S.returnCard = null;
    bumpData();
  };
  // R10: a line with a button holds until answered or the player leaves its tab.
  if (S.tab !== "fleet") {
    queueMicrotask(close);
    return null;
  }
  // It stays in More › Julia's timeline as "Back {date}", where a tap reopens it as it was.
  S.lastReturn = away;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const ranked = rankedTrucks(trucks);
  const day = Math.floor(away.backT / w.cfg.time.gameMinutesPerDay);
  // What needs the player, each with its button (at most three in view, What now?'s first), and the rest for the fold.
  type Line = { text: string; go?: () => void; button?: string; badge?: { tier: number; band: "approved" | "preferred" | "core" } };
  const needsYou: Line[] = [];
  const lines: Line[] = [];
  let wrongLine: string | null = null;
  // Client batch 8b item 60 (the director's E): the time away, then what went wrong, the money, on time; the next step is
  // What now?'s, below. Julia's line from the worst item, else the best, never the same twice running.
  const e = away.e;
  if (e) {
    lines.push({ text: PENDING.awayFor(Math.floor(e.awayMin / 1440), Math.floor((e.awayMin % 1440) / 60)) });
    const wrong = [
      ...(e.taken ? [PENDING.awayTaken(e.taken)] : []),
      ...(e.missed ? [PENDING.awayMissed(e.missed)] : []),
      ...(e.claims ? [PENDING.awayClaims(e.claims, fdFull(e.claimsFd))] : []),
      ...(away.late ? [PENDING.awayLate(away.late)] : []),
      // A short hop to the next pickup is the trade; it goes wrong past EMPTY_MI_A_LOAD for each load delivered.
      ...(e.emptyMi > EMPTY_MI_A_LOAD * Math.max(1, away.delivered) ? [PENDING.awayEmpty(Math.round(e.emptyMi).toLocaleString("en-US"))] : []),
      ...(away.breakdowns ? [PENDING.awayBreakdowns(away.breakdowns)] : []),
      ...(e.finesFd >= 0.5 ? [PENDING.awayFines(fdFull(e.finesFd))] : []),
    ];
    // What went wrong stays in view, under the figure; nothing wrong is said in the fold.
    if (wrong.length) wrongLine = PENDING.awayWrong(wrong.join(", "));
    else lines.push({ text: PENDING.awayNothingWrong });
    // A loan in default inside its week is Needs you's first row on this tab (logic.tsx attentionItems, loanCures): said
    // once, there, with its button; the card no longer repeats it.
    lines.push({ text: PENDING.awayMoney(away.delivered, fdFull(away.inFd), fdFull(e.keptFd), fdFull(e.cashThen), fdFull(e.cashNow)), go: seeToday, button: RETURN.seeToday });
    // UX §1.3: standing's tier changes while away, a line each with the badge at 24; a hero owed adds "See it" (§1.6).
    for (const x of awayStanding(w, c, away.backT - e.awayMin, away.backT)) (x.seeIt ? needsYou : lines).push({ text: x.text, badge: x.badge, ...(x.seeIt ? { go: () => setTab("standing"), button: STANDING_UX.returnSeeIt } : {}) });
    // labor.busHome (the director's §9): a driver who took the bus home while the player was away.
    for (const s of w.staffByCompany.get(c.id) ?? []) {
      const b = s.bus;
      if (!b || b.leftT <= away.backT - e.awayMin || b.leftT > away.backT) continue;
      lines.push({ text: FIXES.awayBus(s.owner ? "you" : s.name, w.net.hubs[b.from]!.name, Math.round((b.miles / w.cfg.labor.busHome.miPerDay) * 24), fdFull(b.fareFd), weekdayDate(b.arriveDay)) });
    }
  }
  if (trucks.length === 1) lines.push(...truckLines(w, c, trucks[0]!).map((text) => ({ text })));
  else if (trucks.length > 1) {
    const idle = trucks.filter((t) => t.status === "idle");
    const home = idle.filter((t) => t.hub === c.homeHub).length;
    lines.push({ text: RETURN.whereFleet(trucks.length, trucks.length - idle.length, idle.length - home, home) });
    // Up to three trucks, the one with most at stake first, then "and n more on Truck".
    for (const t of ranked.slice(0, 3)) lines.push(...truckLines(w, c, t, `Truck ${truckNo(t.id)}`).map((text) => ({ text })));
    if (trucks.length > 3) lines.push({ text: RETURN.more(trucks.length - 3) });
  }
  if (e) {
    /* the interval said above, in the director's order */
  } else if (!away.live) lines.push({ text: RETURN.awayTest });
  else if (away.delivered > 0 || away.inFd > 0.5 || away.outFd > 0.5) {
    lines.push({ text: RETURN.awayLive(away.delivered, fdFull(away.inFd), fdFull(away.outFd)), go: seeToday, button: RETURN.seeToday });
    const trouble = [...(away.breakdowns ? [RETURN.breakdown(away.breakdowns)] : []), ...(away.late ? [RETURN.late(away.late)] : []), ...(away.tickets ? [RETURN.ticket(away.tickets)] : [])];
    if (trouble.length) wrongLine = RETURN.awayTrouble(trouble.join(" and "));
  } else lines.push({ text: RETURN.awayQuiet });
  if (away.month) (hasMonthReport() ? needsYou : lines).push({ text: RETURN.month(away.month.name, fdFull(away.month.keptFd)), ...(hasMonthReport() ? { go: () => (close(), openMonthReport()), button: RETURN.readMonth } : {}) });
  // What now?'s answer, unless Needs you's card under this one already holds what needs the player: once is enough (the
  // chip in the strip still answers).
  const next = attentionItems().length ? null : whatNowWords();
  // At most three things in view: What now?'s answer first, then the rest in order; the others go to the fold.
  const room = 3 - (next ? 1 : 0);
  lines.unshift(...needsYou.slice(room));
  const shownNeeds = needsYou.slice(0, room);
  // The figure: what the trucks made while away (the interval's kept), else the money in less the money out.
  const made = e ? e.keptFd : away.live && (away.delivered > 0 || away.inFd > 0.5 || away.outFd > 0.5) ? away.inFd - away.outFd : null;
  // The one sound of a return: its figure's, once (sound.ts holds every other cue while this card is up).
  if (made !== null) play(made < -0.5 ? "loss" : "pay", { size: paySize(made), key: `away:${away.backT}`, returning: true });
  const line = (l: Line, i: number) => (
    <span class="small" key={i}>
      {l.badge ? <TierBadge tier={l.badge.tier} band={l.badge.band} size={24} /> : null}
      {l.text}
      {l.go ? (
        <>
          {" "}
          <button type="button" class="linkish" {...help("ret.go", { arg: l.button })} onClick={l.go}>
            {l.button} ›
          </button>
        </>
      ) : null}
    </span>
  );
  return (
    <div class="caption iuliia returncard">
      <span class="small stripline">{stripLine(w, c, ranked[0])}</span>
      <Julia mood="wave" size={64} />
      <div class="stack full">
        <span class="small muted">{RETURN.helloAt(`${weekdayDate(day)}, ${hhmm(away.backT)}`)}</span>
        {e ? <i class="small">{awayLine(away)}</i> : null}
        {made !== null ? (
          <p class={cls("payfig awayfig", made < -0.5 && "bad")}>
            <CountUp value={made} id={`away:${away.backT}`} format={(x) => `${x < -0.5 ? "−" : "+"}${fdFull(Math.abs(Math.round(x)))}`} />
            <span class="payunit">{made < -0.5 ? PAYDAY.awayLost : PAYDAY.awayMade}</span>
          </p>
        ) : null}
        {away.delivered > 0 ? <span class="small">{PAYDAY.awayLoads(away.delivered)}{e ? ` · ${PENDING.awayOnTime(pct(Math.max(0, away.delivered - away.late) / away.delivered)).replace(/\.$/, "")}` : ""}</span> : null}
        {wrongLine ? <span class="small bad">{wrongLine}</span> : null}
        {/* The time away as a film (replay.ts): it plays once by itself as the card opens, and again from here. */}
        {e ? <ReplayButton make={() => { const sp = awaySpec(away, w.t - away.backT < 60 ? owedTo(w, c) : undefined); return sp ? filmOf(w, c, sp) : null; }} name={`lanes-away-${day}`} autoplay={`away:${away.scope}:${away.backT}`} class="awayreplay" /> : null}
        {next || shownNeeds.length ? (
          <div class="awayneeds">
            <span class="label">{PAYDAY.awayNeeds}</span>
            {next ? (
              <div class="awayneed">
                <span class="small">
                  <b class={next.red ? "bad" : ""}>{next.action}</b> {next.reason}
                </span>
                {/* Page batch P10, item 1: What now?'s button, with its second tap where the answer sends a truck home empty. */}
                <AnswerButton view={next} done={close} />
              </div>
            ) : null}
            {shownNeeds.map((l, i) => (
              <div class="awayneed" key={i}>
                <span class="small">
                  {l.badge ? <TierBadge tier={l.badge.tier} band={l.badge.band} size={24} /> : null}
                  {l.text}
                </span>
                <Btn sm help="ret.need" helpArg={l.button} onClick={l.go}>
                  {l.button}
                </Btn>
              </div>
            ))}
          </div>
        ) : null}
        <details class="fold cockfold awayfold">
          <summary class="tap40" {...help("ret.rest")}>{PAYDAY.awayRest}</summary>
          {lines.map(line)}
        </details>
        <div class="row">
          <Btn sm ghost help="ret.ok" onClick={close}>
            {RETURN.ok}
          </Btn>
        </div>
      </div>
      <span class="stripline">
        <WhatNowChip />
      </span>
    </div>
  );
}

/**
 * Julia's line for a return (the director's E): from the interval's worst item, else its best; never the line she said
 * last time (kept in this browser), so the next kind down speaks instead.
 */
const AWAY_LINE_KEY = "lanes.awayLine";
const lineMemo = new WeakMap<object, string>();
function awayLine(a: NonNullable<typeof S.returnCard>): string {
  const hit = lineMemo.get(a);
  if (hit) return hit;
  const e = a.e!;
  const g = S.game;
  const inCureWeek = g?.player ? awayCureLines(g.w, g.player, truckNo).length > 0 : false;
  const kinds = [
    ...(e.taken ? ["taken"] : []),
    // Page batch P32: a loan already in default, inside its week to restore it (returncard.ts awayCureLines).
    ...(inCureWeek ? ["cure"] : e.missed ? ["missed"] : []),
    ...(e.claims ? ["claims"] : []),
    ...(a.breakdowns ? ["breakdowns"] : []),
    ...(a.late ? ["late"] : []),
    ...(e.emptyMi >= 100 ? ["empty"] : []),
    ...(e.finesFd >= 0.5 ? ["fines"] : []),
    ...(e.keptFd >= 0.5 ? ["kept"] : []),
    ...(a.delivered > 0 ? ["delivered"] : []),
    "quiet",
  ];
  let last: string | null = null;
  try {
    last = localStorage.getItem(AWAY_LINE_KEY);
  } catch {
    last = null;
  }
  const all = kinds.flatMap((k) => PENDING.awayLines[k] ?? []);
  const line = all.find((x) => x !== last) ?? all[0] ?? "";
  try {
    localStorage.setItem(AWAY_LINE_KEY, line);
  } catch {
    /* a private window: no memory of the last line */
  }
  lineMemo.set(a, line);
  return line;
}

/** More › Julia's timeline: the last return's card, reopened as it was (the UX spec). */
export function reopenReturn(): void {
  const g = S.game;
  if (!S.lastReturn || !g?.player || !awayIsHere(S.lastReturn, g.w, g.player)) return;
  S.returnCard = S.lastReturn;
  setTab("fleet");
  bumpData();
}
