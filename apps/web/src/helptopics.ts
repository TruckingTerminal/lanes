import type { EconomyConfig } from "@lanes/config";
import { condition, crewed, fuelPrice, layerBlock, NEW_TRUCK, ordersWaitForHand, purchaseTerms, type Company, type Truck, type World } from "@lanes/engine";
import type { BoardRow } from "./board.js";
import { BIDRAIL } from "./copy-bid.js";
import { bestLoad, cushion, downWords, firstTruckLine, freeTrucks, owed } from "./figures.js";
import { leaseDeposit, monthOfCosts, ownsATruck } from "./finance.js";
import { limitsShown, nextThree, slotOpen } from "./limitsui.js";
import { fdFull, shortDate, weekdayDate } from "./format.js";
import { guidePages } from "./guide.js";
import { weekBills } from "./ledger.js";
import { standingShown, nearestLine } from "./standingui.js";
import { TAB_NAME, layerDay, tabDef, tabOpen, type Tab } from "./tabs.js";
import { tabLocked } from "./tutorial.js";

/**
 * Help as something used while playing (the handbook): eight things a player wants to do, each one phone screen: a
 * title, one sentence, three to five steps, each a line with this player's own figure where the game already works one
 * out, and a button that goes there. Under each, folded, the guide's own pages (guide.ts), unchanged. Every number in
 * a line comes from the config, as the guide's do. Search reads the topics and the guide's pages on this device.
 */
export interface HelpStep {
  text: string;
  /** This player's own figure beside the line, from the function the game already uses; null when there's none to show. */
  fig?: (w: World, c: Company) => string | null;
  /** The screen the step's button opens. */
  go?: Tab;
}
export interface HelpTopic {
  id: string;
  title: string;
  /** Its painting: a window (ui/Window.tsx) and the scene it falls back to. */
  art: { name: string; fallback: string };
  line: string;
  steps: HelpStep[];
  /** The guide's pages that hold the whole rule, in order. */
  pages: string[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n = (x: number) => Math.round(x).toLocaleString("en-US");
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const liveTrucks = (w: World, c: Company): Truck[] => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
const trucksWord = (k: number) => (k === 1 ? "truck" : "trucks");

/** The truck a board figure is read for: the first free one, else the first. */
const boardTruck = (w: World, c: Company): Truck | undefined => freeTrucks(w, c)[0] ?? liveTrucks(w, c)[0];
/** The load What now? and the truck's first Next load card name for that truck (nextstep.ts), so all three agree. */
function pickedLoad(w: World, c: Company): BoardRow | null {
  const t = boardTruck(w, c);
  if (!t) return null;
  return (limitsShown(w) && slotOpen(w, t) ? nextThree(w, c, t)[0]?.row : undefined) ?? bestLoad(w, c, t);
}

const TOPICS = new WeakMap<EconomyConfig, HelpTopic[]>();
/** The eight, for a config: built once and kept (they read nothing else). */
export function helpTopics(cfg: EconomyConfig): HelpTopic[] {
  let t = TOPICS.get(cfg);
  if (!t) TOPICS.set(cfg, (t = buildTopics(cfg)));
  return t;
}

function buildTopics(cfg: EconomyConfig): HelpTopic[] {
  const [r1, r2] = cfg.time.boardRoundHours;
  const sw = cfg.board.scoreWeights;
  const pay = cfg.token.payment;
  const fc = pay.factoring.contract;
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const L = cfg.freeEntry.leases;
  const buy = cfg.equipmentFinance.purchase;
  const q = cfg.standing.perks;
  const topics: HelpTopic[] = [
    {
      id: "win",
      title: "Win a load",
      art: { name: "shp-docks", fallback: "dock" },
      line: "Each card on Loads is freight somebody will pay you to move. Take the ones that pay more than they cost you.",
      steps: [
        {
          text: "Loads near your truck come first. The big green number is your profit.",
          fig: (w, c) => {
            const r = pickedLoad(w, c);
            return r ? `Top of your board: +${fdFull(r.profitBook)} FD` : null;
          },
          go: "loads",
        },
        // The trade in the load sheet's own words (copy-bid.ts BIDRAIL.tradeBook, tradeBid).
        { text: BIDRAIL.tradeBook(null) },
        { text: BIDRAIL.tradeBid(`the round at ${hh(r1)} or ${hh(r2)}`) },
        { text: `A bid's score is ${pct(sw.price)} price, ${pct(sw.reputation)} your record and ${pct(sw.deadhead)} the empty miles to the pickup.` },
        {
          text: "Break-even is the rate per mile that covers the trip and nothing more. Below it, you lose money on paper.",
          fig: (w, c) => {
            const r = pickedLoad(w, c);
            return r ? `Your break-even on it: ${r.be.toFixed(2)} per mile` : null;
          },
        },
      ],
      pages: ["board", "booknow", "reload", "commodities", "faq"],
    },
    {
      id: "paid",
      title: "Get paid sooner",
      art: { name: "ledger-desk", fallback: "bank" },
      line: pay.enabled
        ? `On a leased truck, you're paid the day you deliver. On your own truck, shippers pay ${pay.termsDays} days later, but there are three ways to get it sooner.`
        : "Every load pays the day you deliver it. Money shows what came in and what went out.",
      steps: [
        {
          text: pay.enabled ? "What shippers owe you shows up on Money as invoices." : "Money shows each load's pay and this week's costs.",
          fig: (w, c) => {
            if (!ownsATruck(w, c)) return "Leased: paid on delivery";
            const o = owed(w, c);
            return o.fd > 0 ? `Owed to you: ${fdFull(o.fd)} FD` : "Nobody owes you money now";
          },
          go: "money",
        },
        ...(pay.enabled
          ? [
              {
                text: `Quick pay: you get paid for each load on delivery, minus ${pct(pay.quickPayPct)}.`,
                fig: (_w: World, c: Company) => (c.payTerms === "quick" ? "You're on quick pay" : null),
                go: "finance" as Tab,
              },
              ...(pay.cashNow.enabled ? [{ text: `Cash now: sell one invoice today. It costs ${pct(pay.cashNow.spotPct)} of the invoice, plus a little for each day.`, go: "money" as Tab }] : []),
              ...(fc.enabled
                ? [
                    {
                      text: `Factoring: every invoice pays on delivery for ${fc.months} months. With one truck, it costs ${pct(fc.rateByTrucks[0]![1])} of each load.`,
                      fig: (w: World, c: Company) => (c.factoring ? `Factoring until ${shortDate(c.factoring.until)}` : null),
                      go: "finance" as Tab,
                    },
                  ]
                : []),
            ]
          : []),
        {
          text: "Bills come out of your cash every week. Keep enough on hand for them.",
          fig: (w, c) => {
            const b = weekBills(w, c);
            return b.fd > 0 ? `Next bills: ${fdFull(b.fd)} FD on ${weekdayDate(b.day)}` : null;
          },
          go: "money",
        },
      ],
      pages: ["paid", "holding", "broke", "fd"],
    },
    {
      id: "moving",
      title: "Keep the trucks moving",
      art: { name: "road-golden", fallback: "yard" },
      line: "A truck only earns while it's hauling. Line up the next load early, deliver on time, and keep the truck and the driver in good shape.",
      steps: [
        {
          text: "Book the next load while the truck is still on this one.",
          fig: (w, c) => {
            const all = liveTrucks(w, c).length;
            const idle = freeTrucks(w, c).length;
            return all === 0 ? null : idle === 0 ? (all === 1 ? "Your truck is working" : `All ${all} trucks are working`) : `Waiting for a load: ${idle} of ${all} ${trucksWord(all)}`;
          },
          go: "loads",
        },
        {
          text: "Turn your dispatcher on, and it books loads for any truck you don't.",
          fig: (w, c) => (!ordersWaitForHand(w, c) && c.orders.some((o) => o.kind === "bid") ? "Your dispatcher: on" : "Your dispatcher: off"),
          go: "fleet",
        },
        {
          text: `A driver drives ${cfg.hos.drivingHoursPerDay} hours a day, about ${n(cfg.hos.drivingHoursPerDay * cfg.hos.avgMph)} miles, then stops.`,
        },
        {
          text: `Deliver by the deadline. Late costs ${pct(cfg.windows.lateClaimShare)} of the pay and puts a mark on your record.`,
          fig: (_w, c) => `Your reputation: ${pct(c.reputation)}`,
        },
        {
          text: `Worn trucks break down more. Fix defects for ${n(cfg.safety.maintenance.fixFdPerDefect)} FD each.`,
          fig: (w, c) => {
            const own = liveTrucks(w, c).filter((t) => t.lease === "owned");
            if (own.length === 0) return liveTrucks(w, c).length > 0 ? "Leased: the lessor pays for repairs" : null;
            const worst = Math.min(...own.map((t) => condition(w.cfg, t)));
            return `${own.length === 1 ? "Your truck" : "Most worn truck"}: ${pct(worst)} condition`;
          },
          go: "fleet",
        },
      ],
      pages: ["hours", "orders", "dispatch", "wear", "roads", "reputation"],
    },
    {
      id: "buy",
      title: "Buy a truck",
      art: { name: "mkt-usedrow", fallback: "dealer" },
      line: `The lessor, the company that leases you the truck, keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load. That ends when you buy your own truck.`,
      steps: [
        {
          text: "Julia's page tells you what it takes and how close you are.",
          fig: (w, c) => (ownsATruck(w, c) ? null : (firstTruckLine(w, c)?.figure ?? null)),
          go: "iuliia",
        },
        ...(L.byValue.enabled
          ? [
              {
                text: `The lessor holds ${pct(L.byValue.escrowShareOfPay)} of each load as your deposit. It counts toward the price.`,
                fig: (w: World, c: Company) => {
                  const d = leaseDeposit(w, c);
                  return d > 0 ? `Held toward it: ${fdFull(d)} FD` : null;
                },
              },
            ]
          : []),
        {
          text: `The used lot on Dealer sells a worn truck for about a quarter of the ${n(rig)} FD a new one costs.`,
          go: "market",
        },
        ...(buy.enabled
          ? [
              {
                // The test players of 2026-12-21: the range read as the player's own terms; the figure is theirs today.
                text: `A loan covers the rest. You make a payment every week for ${buy.termWeeks} weeks. Your credit sets the down payment.`,
                fig: (w: World, c: Company) => {
                  const t = purchaseTerms(w, c, NEW_TRUCK);
                  return `Your down payment on a new truck today is ${downWords(t.downShare, t.parts ?? null)}.`;
                },
                go: "finance" as Tab,
              },
            ]
          : []),
        ...(pay.enabled
          ? [
              {
                text: `On your own truck, you're paid ${pay.termsDays} days after delivery. Keep a month of costs in cash.`,
                fig: (w: World, c: Company) => `A month of costs: ${fdFull(monthOfCosts(w, c))} FD`,
              },
            ]
          : []),
      ],
      pages: ["buying", "used", "leasing", "finance", "overhead"],
    },
    {
      id: "people",
      title: "Hire and keep people",
      art: { name: "plan-hiring", fallback: "lounge" },
      line: `Every truck needs a driver. Past ${cfg.labor.owner.span} trucks, you need a dispatcher, too. Pay and time at home decide who stays.`,
      steps: [
        {
          text: "You drive the first truck. You hire drivers for the others.",
          fig: (w, c) => {
            const empty = liveTrucks(w, c).filter((t) => !crewed(t) && t.status !== "parked" && t.status !== "listed").length;
            return empty > 0 ? `Without a driver: ${empty} ${trucksWord(empty)}` : "Every truck has a driver";
          },
          go: "staff",
        },
        { text: "A better driver costs more per mile but saves you fuel, repairs and crashes." },
        {
          text: `Pay close to market. Every 10% under costs about ${pct(cfg.labor.morale.payWeight * 0.1)} of morale, and unhappy people quit.`,
        },
        {
          text: `Bring drivers home. After ${cfg.fatigue.roadDays} days away they get tired, and tired drivers crash.`,
          go: "fleet",
        },
        {
          text: `You can dispatch ${cfg.labor.owner.span} trucks yourself. For more, hire a dispatcher.`,
          fig: (w, c) => {
            const k = liveTrucks(w, c).length;
            return k > cfg.labor.owner.span ? `You run ${k} trucks` : null;
          },
        },
      ],
      pages: ["drivers", "hometime", "dispatchers", "people", "autostaff"],
    },
    {
      id: "shippers",
      title: "Work for shippers",
      art: { name: "shp-office", fallback: "office" },
      line: cfg.standing.enabled
        ? "Each market keeps a scorecard on you. Haul its shippers' own loads on time, and they'll pay you sooner and call you first."
        : "Shippers choose carriers by price, record and empty miles. With a clean, on-time record, you can win a load at a price other carriers can't.",
      steps: [
        ...(cfg.standing.enabled
          ? [
              {
                text: "A shipper's own load counts toward your standing. A broker's doesn't.",
                fig: (w: World, c: Company) => (standingShown(w, c) ? nearestLine(w, c) : null),
                go: "standing" as Tab,
              },
              {
                text: `At tier ${q.dockTier} you go first at its docks. Tier ${q.netTier} pays you in ${q.netDays} days. Tier ${q.firstCallTier} gives you first call.`,
              },
              { text: `A late delivery takes ${cfg.standing.hits.late === 1 ? "a load" : `${cfg.standing.hits.late} loads`} off your count there. A no-show or a release takes ${cfg.standing.hits.claim}.` },
            ]
          : []),
        {
          text: `Contracts: local shippers offer good carriers a regular route at a fixed rate for ${cfg.contracts.termDays} days.`,
          go: "company",
        },
        {
          text: `Your record is ${pct(sw.reputation)} of every bid's score. Be on time, avoid claims and pass inspections.`,
          fig: (_w, c) => `Your reputation: ${pct(c.reputation)}`,
        },
      ],
      pages: ["standing", "leverage", "reputation", "vetting", "facilities"],
    },
    ...(cfg.brokerage.enabled
      ? [
          {
            id: "broker",
            title: "Run a brokerage",
            art: { name: "brk-headset", fallback: "office" },
            line: "A brokerage is a second company. It takes freight from shippers, pays carriers to haul it, and keeps the difference.",
            steps: [
              {
                text: "Player brokerages open on a set day.",
                // The door names the day once the first load's lock is off; before it, the day stands here.
                fig: (w: World, c: Company) => (layerBlock(w, "brokerage") && tabLocked(w, c, "brokerage") ? `Opens ${layerDay(w, "brokerage")}` : null),
                go: "brokerage" as Tab,
              },
              {
                text: `You need a carrier that's up and running, and ${n(cfg.token.staking.roles.broker)} FD for the bond.`,
                fig: (w: World, c: Company) => `Your cash: ${fdFull(cushion(w, c).cashFd)} FD`,
              },
              { text: "You post a shipper's load for carriers at a lower rate and keep the difference." },
              { text: `On about ${pct(cfg.brokerRisk.defaultRate)} of loads, the shipper never pays. The broker still has to pay the carrier.` },
            ],
            pages: ["brokers", "vetting"],
          },
        ]
      : []),
    {
      id: "market",
      title: "Read the market",
      art: { name: "report-rates", fallback: "office" },
      line: "Rates go up where there are more loads than trucks, and down where trucks pile up. Be where the freight is going.",
      steps: [
        { text: "Rates shows what each city pays and which way the freight is moving.", go: "rates" },
        { text: "A load into a city with freight to spare pays less, but the next load is easy to find there." },
        { text: "Each city has its own season. Get there before the rates show it." },
        {
          // The page's diesel feed is neutral (game.ts newWorld, @lanes/data neutralFeeds), so the price moves only with the
          // rack spread, at most stabilizers.rackStepPerMonth of the base price a month (economics.ts fuelPrice; step.ts
          // monthlyStabilizers).
          text: `The price of diesel moves slowly here, ${pct(cfg.stabilizers.rackStepPerMonth)} a month at most. Each load's fuel surcharge covers most of a rise.`,
          fig: (w) => `Diesel now: ${fuelPrice(w).toFixed(2)} FD per gallon`,
        },
        { text: "Economy shows you a boom or a slump. Trucks bought in a boom often arrive as it ends.", go: "economy" },
      ],
      pages: ["rates", "reload", "seasons", "cycle", "fuel"],
    },
  ];
  return topics;
}

/**
 * Each screen's "?" (ui/bits.tsx Panel): the topic it opens, or one guide page. A screen not here has none.
 */
export const SCREEN_HELP: Partial<Record<Tab, string>> = {
  fleet: "topic:moving",
  loads: "topic:win",
  money: "topic:paid",
  finance: "topic:paid",
  market: "topic:buy",
  staff: "topic:people",
  standing: "topic:shippers",
  company: "reputation",
  intel: "topic:market",
  rates: "topic:market",
  economy: "topic:market",
  business: "facilities",
  logbook: "miles",
  brokerage: "topic:broker",
  book: "topic:broker",
  carriers: "topic:broker",
};

/** A topic's button: open, or what keeps it shut and when it opens (the first load's lock, a tab that opens later). */
export function doorOf(w: World, c: Company | null, tab: Tab): { open: boolean; label: string } {
  const name = TAB_NAME[tab];
  if (c && tabLocked(w, c, tab)) return { open: false, label: `${name} opens with your first load` };
  if (!tabOpen(tab, w, c)) {
    const t = tabDef(tab).teaser;
    return { open: false, label: t ? `${name} opens ${t.opens(w)}` : `${name} isn't open yet` };
  }
  if (tab === "standing" && c && !standingShown(w, c)) return { open: false, label: "Standing shows after you haul a shipper's own load on time" };
  return { open: true, label: tab === "iuliia" ? "See Julia's page" : `Open ${name}` };
}

// --- Search -------------------------------------------------------------------------------------

export interface HelpHit {
  kind: "topic" | "page";
  id: string;
  title: string;
  /** The sentence it found, as written. */
  sentence: string;
  /** The words in the sentence that matched, as they're written there, for marking. */
  marks: string[];
}

interface Entry {
  kind: "topic" | "page";
  id: string;
  title: string;
  sentence: string;
  words: string[];
  titleStems: Set<string>;
}

const STOP = new Set("a an the i me my you your it its is are was were be been am do does did doing how what when where why who which can could should would will to of in on at for and or but if so as by with from this that these those there here get got have has had not no any some much many".split(" "));

/** A rough stem, the same on both sides of a match: "loads" and "load", "booked" and "book", "losing" and "lose". */
export function stem(word: string): string {
  let s = word.toLowerCase().replace(/'s$/, "").replace(/'/g, "");
  // Each cut leaves four letters at least (three for a plural), so "lose" never meets "Los Angeles".
  if (s.length > 4 && s.endsWith("ies")) s = `${s.slice(0, -3)}y`;
  else if (s.length >= 7 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length >= 6 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length >= 4 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  if (s.length >= 5 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}
const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z0-9']+/g) ?? [];

/** Words a newcomer uses for what the guide calls something else: each group finds the others. */
const ALIKE: string[][] = [
  ["lose", "lost", "losing", "loss", "outbid", "beaten"],
  ["late", "deadline", "overdue", "delay", "delayed"],
  ["fuel", "diesel", "gas", "gallon"],
  ["money", "cash", "fd", "broke", "poor"],
  ["paid", "pay", "payment", "invoice", "invoices", "owed", "net"],
  ["truck", "trucks", "rig", "tractor"],
  ["driver", "drivers", "trucker"],
  ["hire", "hiring", "hired", "recruit"],
  ["quit", "quits", "leave", "leaving", "poach", "poaching"],
  ["breakdown", "breakdowns", "broken", "repair", "repairs"],
  ["loan", "loans", "borrow", "credit", "finance"],
  ["bid", "bids", "bidding", "auction"],
  ["sleep", "night", "rest", "overnight"],
  ["tired", "fatigue", "exhausted"],
  ["cheap", "cheaper", "cheapest", "price", "cost"],
  ["profit", "earn", "earning", "margin"],
  ["idle", "sitting", "stuck", "waiting"],
  ["ticket", "tickets", "fine", "fines"],
  ["crash", "crashes", "accident", "accidents", "wreck"],
];
const ALIKE_OF = new Map<string, Set<string>>();
for (const g of ALIKE) {
  const stems = new Set(g.map(stem));
  for (const s of stems) ALIKE_OF.set(s, new Set([...(ALIKE_OF.get(s) ?? []), ...stems]));
}

const decode = (s: string): string => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
/**
 * A guide page's sentences: its blocks (paragraphs, list items, headings, table rows; a table's head left out), each cut
 * at its full stops. A sentence of three words or fewer ("Tolls.", a heading) runs on into the next, so a find reads.
 */
export function sentencesOf(html: string): string[] {
  const blocks = html
    .replace(/<tr>(?:\s*<th>[^]*?<\/th>)+\s*<\/tr>/g, "")
    .replace(/<\/t[dh]>\s*<t[dh]>/g, " · ")
    .split(/<\/?(?:p|li|ul|h4|tr|table)[^>]*>/)
    .map((b) => decode(b.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter((b) => b.length > 2);
  const out: string[] = [];
  let carry = "";
  for (const b of blocks)
    for (const raw of b.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/)) {
      const x = raw.trim();
      if (!x) continue;
      const s = carry ? `${carry}${/[.!?:]$/.test(carry) ? " " : ": "}${x}` : x;
      carry = "";
      if (wordsOf(s).length <= 3) carry = s;
      else out.push(s);
    }
  if (carry) out.push(carry);
  return out;
}

interface Index {
  entries: Entry[];
  /** In how many entries each stem appears: a rare word says more than a common one. */
  df: Map<string, number>;
}
const INDEX = new WeakMap<EconomyConfig, Index>();
function indexOf(cfg: EconomyConfig): Index {
  let ix = INDEX.get(cfg);
  if (ix) return ix;
  const entries: Entry[] = [];
  const add = (kind: "topic" | "page", id: string, title: string, sentence: string) => entries.push({ kind, id, title, sentence, words: wordsOf(sentence), titleStems: new Set(wordsOf(title).map(stem)) });
  for (const t of helpTopics(cfg)) {
    add("topic", t.id, t.title, t.line);
    for (const s of t.steps) add("topic", t.id, t.title, s.text);
  }
  for (const p of guidePages(cfg)) for (const s of sentencesOf(p.html)) add("page", p.id, p.title, s);
  const df = new Map<string, number>();
  for (const e of entries) for (const st of new Set(e.words.map(stem))) df.set(st, (df.get(st) ?? 0) + 1);
  ix = { entries, df };
  INDEX.set(cfg, ix);
  return ix;
}

/**
 * Search, on this device: the topics and every guide page, by title and text. Each place found once, with its best
 * sentence; the words that matched marked. A rare word weighs more than a common one; a word a newcomer uses for what
 * the guide calls something else (ALIKE) a little less than the guide's own; the last word typed matches as a start.
 */
export function helpSearch(cfg: EconomyConfig, query: string, many = 8): HelpHit[] {
  const raw = wordsOf(query);
  const terms = [...new Set(raw.filter((x) => !STOP.has(x)).map(stem))].filter((s) => s.length > 1);
  if (terms.length === 0) return [];
  const { entries, df } = indexOf(cfg);
  const N = entries.length;
  const weight = (t: string): number => {
    const d = df.get(t) ?? Math.min(...[...(ALIKE_OF.get(t) ?? [])].map((a) => df.get(a) ?? N));
    return Math.log(1 + N / (1 + (Number.isFinite(d) ? d : N)));
  };
  const W = new Map(terms.map((t) => [t, weight(t)]));
  const all = terms.reduce((a, t) => a + W.get(t)!, 0);
  // The word still being typed: "insur" finds "insurance".
  const typing = query.endsWith(" ") ? null : stem(raw[raw.length - 1] ?? "");
  const phrase = raw.join(" ");
  const best = new Map<string, { score: number; e: Entry; marks: string[] }>();
  for (const e of entries) {
    let score = 0;
    let exact = 0;
    let inTitle = 0;
    const marks: string[] = [];
    for (const t of terms) {
      const alike = ALIKE_OF.get(t);
      let hit = 0;
      for (const w of e.words) {
        const s = stem(w);
        if (s === t) hit = Math.max(hit, 1);
        else if (t === typing && t.length >= 3 && s.startsWith(t)) hit = Math.max(hit, 0.8);
        else if (alike?.has(s)) hit = Math.max(hit, 0.6);
        else continue;
        marks.push(w);
      }
      if (hit === 1) exact++;
      if (e.titleStems.has(t) || [...e.titleStems].some((s) => alike?.has(s))) inTitle++;
      score += hit * W.get(t)!;
    }
    if (score <= 0 && inTitle === 0) continue;
    if (inTitle === terms.length) score += 3 * all;
    else score += (0.3 * inTitle * all) / terms.length;
    if (raw.length >= 2 && e.sentence.toLowerCase().includes(phrase)) score += 1.5 * all;
    if (terms.length > 1 && exact === terms.length) score += 0.5 * all;
    if (e.kind === "topic") score += 0.3;
    // A short sentence that says it beats a long one that mentions it.
    score -= Math.min(0.5, e.words.length / 120);
    const key = `${e.kind}:${e.id}`;
    const had = best.get(key);
    if (!had || score > had.score) best.set(key, { score, e, marks });
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title))
    .slice(0, many)
    .map(({ e, marks }) => ({ kind: e.kind, id: e.id, title: e.title, sentence: e.sentence, marks: [...new Set(marks)] }));
}
