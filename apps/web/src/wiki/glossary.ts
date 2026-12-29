import type { EconomyConfig } from "@lanes/config";
import { fd, pct } from "./kit.js";
import { glossaryHaul } from "../guide/reference.js";
import { dutyDayWords } from "../guide/operations.js";

/**
 * The wiki's glossary: one entry a term, its plain definition (one or two sentences, no links: it shows in a small box
 * over the article), and the article that explains it, with a heading in it if one fits. An article marks a term with
 * kit.ts term(id); its first use in each part of the article shows this definition. A definition's figures come from the
 * config, like an article's. The glossary page (wiki/glossary.html) lists every entry, A to Z.
 *
 * The first entries are the in-game Guide's glossary (guide/reference.ts), with its words.
 */
export interface Term {
  /** How articles name it: term("deadhead"). Lower case, words joined by "-". */
  id: string;
  /** The word as a reader sees it. */
  word: string;
  /** Plain words, no links. */
  def: string;
  /** The article that explains it, and a heading in it if one fits. */
  article: string;
  heading?: string;
  /** A near term to read beside this one (its id): the glossary page links it, the definition's box names it. Page batch P84. */
  seeAlso?: string;
}

/**
 * The writers' glossary packs (glossary-<pack>.ts, each exporting (cfg) => Term[] or a Term[] under any name), one line
 * each: `import * as gw1 from "./glossary-w1.js"; GLOSSARY_PACKS.push(gw1);`.
 */
export const GLOSSARY_PACKS: Record<string, unknown>[] = [];

const isTerm = (x: unknown): x is Term => typeof x === "object" && x !== null && typeof (x as Term).id === "string" && typeof (x as Term).word === "string" && typeof (x as Term).def === "string";
/** A pack's terms, whatever it named its export. */
export function packTerms(mod: Record<string, unknown>, cfg: EconomyConfig): Term[] {
  const out: Term[] = [];
  for (const v of Object.values(mod)) {
    const got = typeof v === "function" ? (v as (c: EconomyConfig) => unknown)(cfg) : v;
    if (Array.isArray(got) && got.length > 0 && got.every(isTerm)) out.push(...got);
  }
  return out;
}

/**
 * Every term: the first entries below, each replaced by a pack's term of the same id, then the packs' own. `problems`:
 * two packs giving one id.
 */
export function glossaryOf(cfg: EconomyConfig): { terms: Term[]; problems: string[]; replaced: string[] } {
  const base = firstTerms(cfg);
  const fromPacks = new Map<string, Term>();
  const problems: string[] = [];
  for (const mod of GLOSSARY_PACKS)
    for (const t of packTerms(mod, cfg)) {
      if (fromPacks.has(t.id)) problems.push(`Two glossary packs give the term "${t.id}"`);
      fromPacks.set(t.id, t);
    }
  const replaced = base.filter((t) => fromPacks.has(t.id)).map((t) => t.id);
  const terms = [...base.map((t) => fromPacks.get(t.id) ?? t), ...[...fromPacks.values()].filter((t) => !base.some((b) => b.id === t.id))];
  return { terms, problems, replaced };
}

/** Every term (glossaryOf's). */
export const glossary = (cfg: EconomyConfig): Term[] => glossaryOf(cfg).terms;

/** The first entries: the Guide's glossary and the words the kit's example leans on. */
function firstTerms(cfg: EconomyConfig): Term[] {
  const terms: Term[] = [
    // The Guide's glossary (guide/reference.ts).
    // Docs batch W90: the three trucking words as the Guide's glossary gives them (guide/reference.ts glossaryHaul).
    { id: "backhaul", word: "Backhaul", def: glossaryHaul(cfg).backhaul, article: "headhauls-and-backhauls" },
    { id: "break-even", word: "Break-even", def: "The rate per mile that just covers a load's costs, including the empty miles before and after.", article: "break-even" },
    { id: "ceiling", word: "Ceiling", def: "The most the company posting a load will pay per mile.", article: "bidding" },
    { id: "claim", word: "Claim", def: "What a carrier pays when a load goes wrong because it was late, a no-show, released or spoiled. It also leaves a mark on your record.", article: "delivery-windows" },
    { id: "deadhead", word: "Deadhead", def: glossaryHaul(cfg).deadhead, article: "lanes-and-empty-miles" },
    { id: "delivery-window", word: "Delivery window", def: "A load's times: when it's ready, when its pickup closes, and the deadline to deliver it.", article: "delivery-windows" },
    // Page batch P84 (wiki item 2): the Guide's own words, which follow hos.restHours (guide/operations.ts dutyDayWords).
    { id: "duty-day", word: "Duty day", def: `${dutyDayWords(cfg)}.`, article: "hours-and-nights" },
    { id: "fd", word: "FD", def: "Freight Dollars, the game's money.", article: "where-fd-goes" },
    { id: "fsc", word: "FSC", def: "Fuel surcharge, paid on top of the linehaul rate.", article: "how-freight-is-priced" },
    { id: "garaging", word: "Garaging", def: "Where a carrier is based, as far as its insurance is concerned.", article: "insurance" },
    { id: "headhaul", word: "Headhaul", def: glossaryHaul(cfg).headhaul, article: "headhauls-and-backhauls" },
    { id: "hot-load", word: "Hot load", def: "Freight with a tight delivery window that pays extra.", article: "hot-loads-and-teams" },
    { id: "load-to-truck-ratio", word: "Load-to-truck ratio", def: "How many loads are posted compared with how many trucks are available nearby. A higher number means trucks are harder to find and loads pay better.", article: "lanes-and-empty-miles" },
    { id: "miles", word: "Miles", def: "Points you earn for hauling well. They're converted to the airdrop at launch.", article: "miles" },
    { id: "out-of-service", word: "Out of service", def: "Ordered off the road at an inspection until a problem is fixed.", article: "inspections" },
    { id: "reload-odds", word: "Reload odds", def: "How easily a truck finds its next load after delivering at a hub.", article: "reload-odds" },
    { id: "span", word: "Span", def: "How many trucks a dispatcher can run.", article: "dispatchers" },
    { id: "standing-orders", word: "Standing orders", def: "Your dispatcher's rules for bidding and moving trucks.", article: "standing-orders" },
    { id: "vetting", word: "Vetting", def: "What a company posting a load requires of the carrier that hauls it.", article: "vetting" },
    // Words the trucking-from-zero articles lean on.
    { id: "load", word: "Load", def: "One shipment, hauled by one truck from a pickup to a delivery for an agreed price.", article: "who-moves-freight" },
    { id: "shipper", word: "Shipper", def: "The business whose goods need moving, and who pays for it.", article: "who-moves-freight" },
    { id: "broker", word: "Broker", def: "A middleman who takes a shipper's load and finds a carrier to haul it, keeping part of the pay.", article: "who-moves-freight" },
    { id: "carrier", word: "Carrier", def: "A trucking company. It owns or leases the trucks and hauls the loads. In LANES, that's you.", article: "who-moves-freight" },
    { id: "rate-per-mile", word: "Rate per mile", def: "A load's pay divided by its loaded miles. It's how truckers compare one load with another.", article: "how-freight-is-priced" },
    { id: "linehaul", word: "Linehaul", def: "The pay for moving the freight from pickup to delivery, before any surcharge.", article: "how-freight-is-priced" },
    { id: "lessor", word: "Lessor", def: `The company that leases you your first truck. It takes ${pct(cfg.costs.npcLeaseShareOfGross)} of each load's pay.`, article: "leasing" },
    { id: "hub", word: "Hub", def: "A freight market on the map. It's a city where loads start and end.", article: "home-hub" },
    { id: "dispatcher", word: "Dispatcher", def: "The person who finds loads for trucks and tells them where to go next.", article: "dispatchers" },
    { id: "dry-van", word: "Dry van", def: "A closed box trailer for goods that don't need to stay cold. It's the most common trailer on the road.", article: "trucks-and-trailers" },
    { id: "reefer", word: "Reefer", def: "A refrigerated trailer, for food and anything else that must stay cold.", article: "trucks-and-trailers" },
    { id: "flatbed", word: "Flatbed", def: "An open trailer with no walls, for steel, lumber and machines.", article: "trucks-and-trailers" },
    { id: "tractor", word: "Tractor", def: "The truck itself, with the engine and the cab, that pulls a trailer.", article: "trucks-and-trailers" },
    { id: "hours-of-service", word: "Hours of service", def: "The limit on how long a driver can drive before resting.", article: "hours-of-service" },
  ];
  terms.push({
    id: "detention",
    word: "Detention",
    def:
      cfg.detention.enabled && cfg.detention.fromOpening !== true
        ? `Pay for waiting at a closed dock. After the first ${cfg.detention.freeHours} free hours, the company that posted the load pays you ${fd(cfg.detention.fdPerHour)} an hour.`
        : "In real trucking, this is hourly pay for a truck that's held at a dock past its free time. LANES pays none today, so time at a dock just costs you the hours.",
    article: "docks-and-detention",
    heading: "detention",
  });
  if (cfg.token.payment.enabled) {
    terms.push({ id: "net-terms", word: `Net ${cfg.token.payment.termsDays}`, def: `You get paid ${cfg.token.payment.termsDays} days after delivery. That's how shippers pay when you haul with a truck you own.`, article: "getting-paid" });
    terms.push({ id: "quick-pay", word: "Quick pay", def: `You get paid for each load on delivery, minus ${pct(cfg.token.payment.quickPayPct)}.`, article: "getting-paid" });
    if (cfg.token.payment.factoring.contract.enabled)
      terms.push({ id: "factoring", word: "Factoring", def: "A contract with an outside company that pays every invoice on delivery and keeps a share.", article: "getting-paid" });
  }
  if (cfg.token.settlementFee?.enabled)
    terms.push({ id: "settlement-fee", word: "Settlement fee", def: `A fee of ${pct(cfg.token.settlementFee.share)} of a carrier's pay for each load, and of every sale between companies. That FD is gone for good.`, article: "taxes-and-fees" });
  if (cfg.standing.enabled)
    terms.push({ id: "standing", word: "Standing", def: `A market's scorecard on you, from tier 1 to ${cfg.standing.loadFloors.length}, based on its shippers' own loads that you've hauled, not a broker's.`, article: "standing" });
  return terms;
}

// --- The packs, one line each -----------------------------------------------------------------------------------------
import * as gw1a from "./glossary-w1a.js"; GLOSSARY_PACKS.push(gw1a);
import * as gw1b from "./glossary-w1b.js"; GLOSSARY_PACKS.push(gw1b);
import * as gw2a from "./glossary-w2a.js"; GLOSSARY_PACKS.push(gw2a);
import * as gw2b from "./glossary-w2b.js"; GLOSSARY_PACKS.push(gw2b);
import * as gw7 from "./glossary-w7.js"; GLOSSARY_PACKS.push(gw7);
import * as gw3a from "./glossary-w3a.js"; GLOSSARY_PACKS.push(gw3a);
import * as gw3b from "./glossary-w3b.js"; GLOSSARY_PACKS.push(gw3b);
import * as gw4a from "./glossary-w4a.js"; GLOSSARY_PACKS.push(gw4a);
import * as gw4b from "./glossary-w4b.js"; GLOSSARY_PACKS.push(gw4b);
import * as gw6a from "./glossary-w6a.js"; GLOSSARY_PACKS.push(gw6a);
import * as gw6b from "./glossary-w6b.js"; GLOSSARY_PACKS.push(gw6b);
import * as gw90 from "./glossary-w90.js"; GLOSSARY_PACKS.push(gw90);
import * as gw92 from "./glossary-w92.js"; GLOSSARY_PACKS.push(gw92);
import * as gw93 from "./glossary-w93.js"; GLOSSARY_PACKS.push(gw93);
import * as gtok1 from "./glossary-tok1.js"; GLOSSARY_PACKS.push(gtok1);
import * as gstory1 from "./glossary-story1.js"; GLOSSARY_PACKS.push(gstory1);
