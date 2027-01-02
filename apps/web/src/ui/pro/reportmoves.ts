import type { Company, Truck, World } from "@lanes/engine";
import { FEES } from "../../copy-fees.js";
import { NEEDS, NOW } from "../../copy.js";
import { PENDING } from "../../copy-pending.js";
import { PRO } from "../../copy-pro.js";
import { billCovered, fdPay, feeView } from "../../feeview.js";
import { cashDipAhead } from "../../figures.js";
import { dateLabel, fdFull } from "../../format.js";
import { GAME_CONFIG } from "../../game.js";
import { goLoads, idleHours, idleTitle, needCardOf, satTitle, satTruck, stuckTrucks, wallLine, wallTrucks } from "../../logic.js";
import { placeWithState } from "../../limitsui.js";
import { nextAction, type NextAction } from "../../nextstep.js";
import { leftOf, nextGoal, storedChoice, toGoOf } from "../../nexttruck.js";
import { SIT_FIGURE_HOURS, sitFigure } from "../../sitsui.js";
import { REPORT } from "../../pro/report.js";
import { markKey, myTrucks, S,selectTruck, setTab, truckNo } from "../../state.js";
import { TAB_NAME, tabOpen, type Tab } from "../../tabs.js";
import { skippedSteps, walkSteps } from "../../walkthrough.js";
import { noticeWords, openFees, partFor } from "../FeeNotice.js";
import { openFinanceAt } from "../panels/Finance.js";
import { goalThin } from "../panels/Money.js";
import { walkTop } from "../Walkthrough.js";
import { answerWords, goStep } from "../WhatNow.js";
import { phoneNow, toCard } from "./route.js";

/**
 * The newest letter's next steps (ReportPro.tsx), up to REPORT.moves of them, the most urgent first. Each is something a
 * free screen says of the company in the same state, in that screen's own words: What now?'s answer (nextstep.ts), a weekly
 * fee the cash doesn't cover (FeeNotice.tsx), cash on its way under zero (figures.ts cashDipAhead), the idle card's truck
 * and its reason (sitsui.ts sitFigure), and Money's goal (nexttruck.ts). `go` opens the screen where the step is taken, at its
 * row where it has one: it never sends an order, and it picks no load, price or truck, even where What now?'s own button does.
 */
export interface ReportMove {
  key: string;
  action: string;
  reason: string;
  button: string;
  go: () => void;
}

const goTo = (tab: Tab): string => NOW.stepButton(TAB_NAME[tab]);
/** A tab at the first of these cards it has, landed on as the Needs list lands on one (logic.tsx openNeed), and marked. */
const at = (tab: Tab, ...targets: string[]): (() => void) => () => {
  if (phoneNow() && S.sheet === "strip") S.sheet = "half";
  setTab(tab);
  toCard(targets, (el) => {
    walkTop(needCardOf(el));
    el.classList.add("flash");
  });
};
/** A truck's card on the Truck tab: the one that says why it sits where it has one, else its own. */
const seeTruck = (id: number): Pick<ReportMove, "button" | "go"> => ({
  button: NEEDS.seeTruck,
  go: () => {
    selectTruck(id);
    at("fleet", ...[`wall:${id}`, `idle:${id}`, `tired:${id}`, `truck:${id}`].map((k) => `[data-need="${k}"]`))();
  },
});
const openTab = (tab: Tab): Pick<ReportMove, "button" | "go"> => ({ button: goTo(tab), go: () => setTab(tab) });

/** A truck standing idle: the title its card on the Truck tab has, and that card's reason once it gives one. One that has only just come free has no such card: it is empty, and Loads has what it can reach. */
function sits(w: World, t: Truck): ReportMove {
  const key = `truck:${t.id}`;
  const wall = wallTrucks().some((x) => x.id === t.id);
  const long = idleHours(t) >= SIT_FIGURE_HOURS;
  if (!wall && !long) return { key, action: PRO.reportEmpty(truckNo(t.id), placeWithState(w, t.place)), reason: PRO.reportEmptyWhy, button: goTo("loads"), go: () => goLoads(t.id) };
  return { key, action: satTruck(t) ? satTitle(t) : wall ? wallLine(t) : idleTitle(t), reason: long ? (sitFigure(w, t) ?? "") : "", ...seeTruck(t.id) };
}

/** What now?'s answer as a step, or null where it asks for nothing (a statement, a wait) or another part of the list says it. */
function answer(w: World, c: Company, a: NextAction): ReportMove | null {
  const say = (x: Pick<ReportMove, "button" | "go">, key: string = a.kind): ReportMove => {
    const v = answerWords(a);
    return { key, action: v.action, reason: v.reason, ...x };
  };
  switch (a.kind) {
    case "idle":
    case "lost":
      return sits(w, w.trucks[a.truckId - 1]!);
    // No driver is named in a letter, and no load to book: these say the rest of the answer.
    case "driver": {
      const key = `truck:${a.truckId}`;
      const why = NOW.driverReasonNone(truckNo(a.truckId));
      if (a.freeId) return { key, action: why, reason: PRO.reportFree, ...seeTruck(a.truckId) };
      return { key, action: NOW.driverAction(truckNo(a.truckId)), reason: a.parked ? answerWords(a).reason : why, button: goTo("staff"), go: at("staff", `[data-need="seat:${a.truckId}"]`) };
    }
    case "parkedCrew":
      return { ...say(seeTruck(a.truckId), `truck:${a.truckId}`), reason: PRO.reportParked(w.cfg.labor.morale.unseatedWeeks) };
    case "homeDue":
      return { ...say(seeTruck(a.truckId), `truck:${a.truckId}`), reason: "" };
    case "stranded":
    case "handOver":
    case "atRisk":
    case "loadRisk":
    case "waitLong":
      return say(seeTruck(a.truckId), `truck:${a.truckId}`);
    case "tender":
      return say({ button: NOW.tenderButton, go: at("fleet", `[data-need="tender:${a.loadId}"]`) });
    case "liquidating":
      return say({ button: NOW.liquidatingButton, go: () => answerWords(a).go() });
    case "feeDue":
    case "feeClosed":
      return say({ button: FEES.seeFees, go: () => openFees(partFor(feeView(w, c)!)) });
    case "loanCure":
      return say({ button: PENDING.cureNowButton, go: () => openFinanceAt("fin-default") });
    case "loanDefault":
    case "cushion":
      return say(openTab("money"));
    case "danger": {
      const l = a.lever;
      if (l?.kind === "book") return say({ button: NOW.bookButton, go: () => goLoads(l.truckId) });
      if (l?.kind === "lease" || l?.kind === "sell") return say(seeTruck(l.truckId));
      if (l?.kind === "collect") return say(openTab("finance"));
      return say(openTab(l ? "money" : "guide"));
    }
    case "factoringEnds":
      return say({ button: NOW.factoringEndsButton, go: () => openFinanceAt("fin-paid") });
    case "step": {
      const step = walkSteps(GAME_CONFIG, w.net.hubs[c.homeHub]?.name)[a.index]!;
      return say({ button: goTo(step.tab), go: () => goStep(step.tab, step.id) });
    }
    default:
      return null;
  }
}

/** The next weekly bill, while it is close and neither credit nor cash covers it: the band's own head. */
function fee(w: World, c: Company, soon: boolean): ReportMove | null {
  const v = feeView(w, c);
  if (!v || v.state !== (soon ? "dueSoon" : "coming") || billCovered(v)) return null;
  const { head, lines } = noticeWords(v, c.name);
  return { key: "fee", action: head, reason: v.lacksFd >= 0.5 ? FEES.cardStoppedShort(fdPay(v.lacksFd)) : (lines[0] ?? ""), button: FEES.seeFees, go: () => openFees(partFor(v)) };
}

/** Money's goal, the truck or what comes after the trucks; "keep hauling" only where a truck does (`hauls`). */
function goal(w: World, c: Company, hauls: boolean): ReportMove | null {
  const g = nextGoal(w, c, storedChoice(markKey("nexttruck"))).goal;
  if (!g) return null;
  const to = { key: "goal", button: goTo("money"), go: at("money", ".goalcard") };
  if (g.kind !== "truck") return { ...to, action: PRO.reportRoom, reason: PRO.reportRoomWhy };
  if (leftOf(g) <= 0) return { ...to, action: PRO.reportReady, reason: goalThin(w, c, g) ?? PRO.reportReadyWhy };
  if (!hauls) return null;
  return { ...to, action: (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned") ? PENDING.gapActionNext : NOW.gapAction, reason: PENDING.gapReason(fdFull(toGoOf(g))) };
}

/** A truck's step: the first sentence of its card's title is the step's, and what the title goes on to say stands with the reason under it. A full stop inside the city's name ends no sentence. */
function headed(w: World, m: ReportMove): ReportMove {
  if (!m.key.startsWith("truck:")) return m;
  const city = w.net.places[w.trucks[Number(m.key.slice(6)) - 1]!.place]!.name;
  const i = m.action.indexOf(city);
  const end = m.action.indexOf(". ", i < 0 ? 0 : i + city.length);
  return end < 0 ? m : { ...m, action: m.action.slice(0, end + 1), reason: `${m.action.slice(end + 2)} ${m.reason}`.trim() };
}

/** The steps now, for the carrier in view. */
export function reportMoves(w: World, c: Company): ReportMove[] {
  // Without the last hand bid's result (`lost`), which only this page knows: the same world says the same on any copy.
  const a = nextAction(GAME_CONFIG, w, c, null, skippedSteps(S.onboard.seen, w, c), (tab) => tabOpen(tab, w, c), S.hintsSeen);
  const top = answer(w, c, a);
  // Stopped, closed or being wound up: nothing else can be done first.
  if (a.kind === "liquidating" || a.kind === "feeClosed" || a.kind === "feeDue") return top ? [top] : [];
  const dip = a.kind === "danger" ? null : cashDipAhead(w, c);
  const trucks = [...wallTrucks(), ...stuckTrucks()].sort((x, y) => idleHours(y) - idleHours(x) || x.id - y.id);
  // Where What now?'s truck is one of these, it has its place among them: the longest idle first.
  const among = (a.kind === "idle" || a.kind === "lost") && trucks.some((t) => t.id === a.truckId);
  const all: (ReportMove | null)[] = [
    a.rule <= 1 ? top : null,
    fee(w, c, true),
    dip && { key: "dip", action: PENDING.net30Warn(dateLabel(dip.day), fdFull(dip.lowFd), dateLabel(dip.landsDay)), reason: "", button: goTo("money"), go: at("money", ".net30") },
    a.rule > 1 && a.rule <= 5 && !among ? top : null,
    ...trucks.map((t) => sits(w, t)),
    fee(w, c, false),
    a.rule > 5 ? top : null,
    goal(w, c, myTrucks().some((t) => t.driverId > 0 && !trucks.includes(t))),
  ];
  const keys = new Set<string>();
  return all.filter((m): m is ReportMove => m !== null && !keys.has(m.key) && !!keys.add(m.key)).slice(0, REPORT.moves).map((m) => headed(w, m));
}
