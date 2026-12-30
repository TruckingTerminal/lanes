import { canFormBrokerage, companyAccount, crewed, dayOf, type Company, type Truck, type World } from "@lanes/engine";
import type { Equipment } from "@lanes/config";
import { OFFICE } from "./copy-office.js";
import { PLACE } from "./copy-place.js";
import { cashDipAhead, firstTruckLine } from "./figures.js";
import { loanRows, monthOfCosts, ownsATruck } from "./finance.js";
import { defaultedLoans } from "./ruleslines.js";
import { fdFull, grouped, weekdayDate } from "./format.js";
import { GAME_CONFIG } from "./game.js";
import { bestMarkets } from "./marketlens.js";
import { frontPage } from "./news.js";
import { worldMark } from "./onboard.js";
import { sinceYesterday, spotOf } from "./ranks.js";
import { resultOf, rivalsOf, thisWeek } from "./rivals.js";
import { weekSpec } from "./replay.js";
import { moveGroups, nextReviewT, standingShown } from "./standingui.js";
import { trophiesOf } from "./trophies.js";
import { walkProgress } from "./walkthrough.js";
import { yardStep } from "./yardstep.js";
import { brokeredLoads } from "./books.js";
import { deskMoney, deskToday } from "./brokerdesk.js";
import type { Tab } from "./tabs.js";
import { startRefusal } from "./ui/panels/Brokerage.js";
import { DEVICE } from "./copy-server.js";
import { partlyCounted, sinceDate, weekCountedFrom } from "./server/notes.js";

/**
 * More as the office: each screen a tile with its painting, its name and one live line worth knowing before it opens. Every
 * figure is the screen's own (the same function its first card reads), so the tile and the screen never disagree. Worked
 * out once a game hour per company (and per truck in view, for Rates), never on every draw.
 */

/** The tiles in their one order (it never changes by itself): the business first, then the market, then Julia and Help. */
export const OFFICE_TABS: readonly Tab[] = ["company", "ranks", "intel", "standing", "staff", "market", "finance", "business", "rates", "economy", "brokerage", "iuliia", "guide"];
/** Teasers that stay small under Coming soon until they open. */
export const OFFICE_SMALL: readonly Tab[] = ["logbook", "backlot"];

/** Each tile's painting: the screen's own window where it has one (screenwindows.ts), else the nearest painted room. */
export const TILE_WINDOW: Partial<Record<Tab, { name: string; fallback?: string }>> = {
  company: { name: "brk-corner-office", fallback: "office" },
  ranks: { name: "plan-skyline", fallback: "office" },
  intel: { name: "lounge" },
  standing: { name: "shp-office", fallback: "office" },
  staff: { name: "plan-hiring", fallback: "lounge" },
  market: { name: "dealer" },
  finance: { name: "mkt-loan", fallback: "bank" },
  business: { name: "yard" },
  rates: { name: "report-rates", fallback: "office" },
  economy: { name: "report-demand", fallback: "office" },
  brokerage: { name: "brk-stage1-kitchen", fallback: "office" },
  iuliia: { name: "bg-iuliia-s2", fallback: "guide" },
  guide: { name: "guide" },
  logbook: { name: "blt-logbook", fallback: "office" },
  backlot: { name: "blt-nightlot", fallback: "yard" },
};

/** What the page knows beside the world: the carrier, its brokerage if any, and the truck Rates has in view. */
export interface OfficeCtx {
  carrier: Company;
  brokerage: Company | null;
  /** Rates' truck in view (marketlens.ts truckInView) and the trailer its screen reads. */
  truck: Truck | undefined;
  eq: Equipment;
  /** With two companies, the one in view: Company and Finance are each company's own. */
  view?: "carrier" | "brokerage";
}

const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

/** One tile's live line, or null where its screen has nothing worth saying before it opens. */
export function tileLine(w: World, x: OfficeCtx, id: Tab): string | null {
  const c = x.carrier;
  const day = dayOf(w.t, w.cfg);
  const desk = x.view === "brokerage" ? x.brokerage : null;
  if (desk && id === "company") {
    const m = deskToday(w, desk, 7);
    if (!(m.covered + m.lost)) return null;
    const margin = `${m.fd < -0.5 ? "−" : "+"}${fdFull(Math.abs(m.fd))}`;
    const from = partlyCounted(w, desk, day - 6);
    return from !== null ? DEVICE.marginTile(margin, sinceDate(from)) : OFFICE.margin(margin);
  }
  if (desk && id === "finance") {
    const dip = cashDipAhead(w, desk);
    if (dip) return OFFICE.dipOn(weekdayDate(dip.day));
    const due = deskMoney(w, desk).fromShippersFd;
    return due >= 1 ? OFFICE.shippersOwe(fdFull(due)) : null;
  }
  switch (id) {
    case "company": {
      const won = trophiesOf(w, c).filter((t) => t.day !== null && !t.before && day - t.day <= 1).sort((a, b) => b.day! - a.day!)[0];
      if (won) return OFFICE.trophy(won.name);
      const s = weekSpec(w, c);
      // The week's film shows from six hours of notes (Company.tsx WeekFilm); its figure the same.
      if (s.toT - s.fromT < 360) return null;
      const days = Math.max(1, Math.round((s.toT - s.fromT) / 1440));
      return OFFICE.week(`${s.totalFd < -0.5 ? "−" : "+"}${fdFull(Math.abs(s.totalFd))}`, days);
    }
    case "ranks": {
      if (c.delivered <= 0) return null;
      const s = spotOf(w, c, "miles");
      return s ? OFFICE.place(grouped(s.rank), sinceYesterday(w, c, "miles")) : null;
    }
    case "intel": {
      if (c.role !== "carrier") return null;
      const ids = rivalsOf(w, c, worldMark(w, c, "rivals"));
      if (!ids.length) return null;
      const a = thisWeek(w, c);
      let ahead = 0;
      let behind = 0;
      let any = false;
      for (const id of ids) {
        const r = w.companies[id - 1];
        if (!r) continue;
        const b = thisWeek(w, r);
        if (a.loads + b.loads + a.miles + b.miles <= 0) continue;
        any = true;
        const res = resultOf(a, b);
        if (res === "won") ahead++;
        else if (res === "lost") behind++;
      }
      const from = weekCountedFrom(w);
      if (from !== null) return any ? DEVICE.raceTile(ahead, behind, ids.length, sinceDate(from)) : DEVICE.raceNoneTile(sinceDate(from));
      if (!any) return OFFICE.raceNone;
      return OFFICE.race(ahead, behind, ids.length);
    }
    case "standing": {
      if (!standingShown(w, c)) return null;
      const { soon, cards } = moveGroups(w, c);
      const keep = cards.filter((m) => m.kind === "keep").length;
      if (keep) return OFFICE.onNotice(keep);
      if (soon.length) return OFFICE.upAtReview(soon.length, weekdayDate(Math.floor(nextReviewT(w) / w.cfg.time.gameMinutesPerDay)));
      return cards.length ? OFFICE.nearTier(cards.length) : null;
    }
    case "staff": {
      const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired" && t.status !== "listed");
      if (trucks.some((t) => !crewed(t))) return OFFICE.seatEmpty;
      const team = (w.staffByCompany.get(c.id) ?? []).filter((s) => !s.owner);
      return OFFICE.team(team.filter((s) => s.kind === "driver").length, team.filter((s) => s.kind === "dispatcher").length);
    }
    case "market": {
      const f = firstTruckLine(w, c);
      if (!f) return null;
      if (f.ordered) return f.figure;
      if (f.met) return OFFICE.truckInReach;
      if (f.progress === null) return null;
      const first = (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
      return OFFICE.toTruck(`${Math.floor(f.progress * 100)}%`, first);
    }
    case "finance": {
      if (defaultedLoans(w, c).length) return OFFICE.loanDefault;
      const loans = loanRows(w, c);
      if (loans.length) return OFFICE.loansWeek(fdFull(loans.reduce((s, l) => s + l.weeklyFd, 0)));
      if (!ownsATruck(w, c)) {
        const short = monthOfCosts(w, c) - cashOf(w, c);
        return short > 0 ? OFFICE.monthShort(fdFull(short)) : OFFICE.monthHeld;
      }
      const dip = cashDipAhead(w, c);
      return dip ? OFFICE.dipOn(weekdayDate(dip.day)) : null;
    }
    case "business": {
      const s = yardStep(w, c);
      if (!s) return null;
      const name = s.item === "trailerSpace" ? PLACE.name.trailerSpace(w.cfg.assets.yard.spacePerPurchase) : PLACE.name[s.item];
      if (s.shortFd <= 0) return OFFICE.placeInReach(name);
      const share = s.totalFd > 0 ? Math.max(0, s.cashFd) / s.totalFd : 1;
      return OFFICE.toPlace(`${Math.floor(share * 100)}%`, name.charAt(0).toLowerCase() + name.slice(1));
    }
    case "rates": {
      const p = bestMarkets(w, c, x.truck, x.truck?.trailer ?? x.eq)[0];
      // Only a market that pays: on a week when none clears its costs, the tile stays quiet.
      return p && Math.round(p.perDay) > 0 ? OFFICE.bestDay(w.net.hubs[p.m.i]!.name, grouped(Math.round(p.perDay))) : null;
    }
    case "economy": {
      const f = frontPage(w);
      return f ? (f.headline.split(":")[0] ?? f.headline) : null;
    }
    case "brokerage": {
      if (x.brokerage) return OFFICE.brokered(brokeredLoads(w, x.brokerage));
      // Why it's shut, in the start sheet's own words (Brokerage.tsx startRefusal).
      const why = canFormBrokerage(w, c);
      return why === null ? OFFICE.brokerReady : startRefusal(w, why.charAt(0).toLowerCase() + why.slice(1));
    }
    case "iuliia": {
      const p = walkProgress(GAME_CONFIG, w, c);
      return OFFICE.lessons(p.done, p.total);
    }
    default:
      return null;
  }
}

/** The tiles' lines, kept for the game hour (and the company, its brokerage and Rates' truck in view): working them out is never felt. */
const KEPT = new WeakMap<World, { key: string; lines: Map<Tab, string | null> }>();
export function officeLines(w: World, x: OfficeCtx, tabs: readonly Tab[]): Map<Tab, string | null> {
  const key = `${Math.floor(w.t / 60)}|${x.carrier.id}|${x.brokerage?.id ?? 0}|${x.truck?.id ?? 0}|${x.eq}|${x.carrier.delivered}|${x.view ?? ""}`;
  const kept = KEPT.get(w);
  if (kept && kept.key === key && tabs.every((t) => kept.lines.has(t))) return kept.lines;
  const lines = kept && kept.key === key ? kept.lines : new Map<Tab, string | null>();
  for (const t of tabs) {
    if (lines.has(t)) continue;
    lines.set(t, tileLine(w, x, t));
  }
  KEPT.set(w, { key, lines });
  return lines;
}
