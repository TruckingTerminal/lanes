import type { EconomyConfig, Equipment } from "@lanes/config";
import { COMMODITIES } from "@lanes/data";
import { newEmissionState, openBookNow, reserveFactor, type World } from "@lanes/engine";
import { guidePages } from "../guide.js";
import type { SectionId } from "./sections.js";

/**
 * The writers' kit: everything an article is made of. An article is a function of the config that returns an Article;
 * its body is HTML built from the helpers below, so a figure always comes from the config the world runs on and a link
 * or a glossary term is checked by the wiki's guard tests (apps/web/test/wiki*.test.ts). Text arguments are HTML, as in
 * the Guide's pages: <b>, <i> and the inline helpers (link, term) may go inside them.
 *
 * Write an article: add `articles/<section>/<id>.ts` with `export default (cfg: EconomyConfig) => article({...})`, then
 * one line in articles/index.ts. articles/from-zero/what-a-load-is.ts uses every helper.
 */

export type { SectionId } from "./sections.js";
export { bars, flow, stack, timeline, type Bar, type FlowStep, type Mark, type Part, type Tone } from "./diagrams.js";

/** A run of HTML. */
export type Html = string;

/**
 * Who an article is for. basics: trucking itself, for someone new to it. game: how LANES does it. strategy: how to do it
 * well. reference: tables and lists to look things up in.
 */
export type Level = "basics" | "game" | "strategy" | "reference";
export const LEVELS: Record<Level, string> = { basics: "Trucking basics", game: "How LANES works", strategy: "Playing well", reference: "Reference" };

/** One article: one page of the wiki. */
export interface Article {
  /** Its address: wiki/<id>.html. Lower case, words joined by "-". */
  id: string;
  section: SectionId;
  title: string;
  /** One sentence: what the reader will know after reading it. Shown on the home page, the section's page and in search. */
  summary: string;
  level: Level;
  body: Html;
  /**
   * A system designed and written up but not in the game yet. The page shows a banner at the article's top, a badge
   * beside it in the side list and in search, and the home page lists it apart. Every article in a section marked
   * `future` (sections.ts) is one too, without saying so here.
   */
  future?: boolean;
}

/** The banner at the top of a future-season article. */
export const FUTURE_BANNER = "Coming in a future season. Not in the game yet; details may change before it ships.";
/** The badge beside a future-season section or article. */
export const FUTURE_BADGE = "Future season";

/** What an article file exports by default. */
export type ArticleSource = (cfg: EconomyConfig) => Article;

/** Makes an article; its body may be given as a list of blocks, which are joined in order. */
export function article(a: Omit<Article, "body"> & { body: Html | Html[] }): Article {
  return { ...a, body: Array.isArray(a.body) ? a.body.join("") : a.body };
}

// --- Words and blocks -------------------------------------------------------------------------------------------------

/** A heading's address inside its page: lower case, words joined by "-". */
export const slug = (s: string): string =>
  s
    .replace(/<[^>]*>/g, "")
    .toLowerCase()
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** A heading: the contents list shows it, search opens at it, and link() can point at it by `id` (default: slug(text)). */
export const h2 = (text: string, id?: string): Html => `<h2 id="${id ?? slug(text)}">${text}</h2>`;
/** A smaller heading inside an h2's part. */
export const h3 = (text: string, id?: string): Html => `<h3 id="${id ?? slug(text)}">${text}</h3>`;
/** A paragraph. */
export const p = (html: Html): Html => `<p>${html}</p>`;
/** A list with bullets. */
export const list = (items: Html[]): Html => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
/** A numbered list, for steps done in order. */
export const steps = (items: Html[]): Html => `<ol>${items.map((i) => `<li>${i}</li>`).join("")}</ol>`;
/** A table: its column heads, its rows, and a caption under it if given. Wide tables scroll sideways on a phone. */
export const table = (head: Html[], rows: (Html | number)[][], caption?: string): Html =>
  `<div class="tablewrap"><table>${caption ? `<caption>${caption}</caption>` : ""}<thead><tr>${head.map((x) => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;

// --- Boxes ------------------------------------------------------------------------------------------------------------

/** "From zero": the real-world idea behind the game's, for someone who has never thought about trucking. */
export const fromZero = (html: Html | Html[], title?: string): Html =>
  `<aside class="box zero"><span class="boxlabel">From zero</span>${title ? `<b class="boxtitle">${title}</b>` : ""}${[html].flat().join("")}</aside>`;

/** "In LANES": where this is in the game: the screen, and the control on it (both as the player sees them). */
export const inLanes = (where: { screen: string; control?: string }, html: Html | Html[]): Html =>
  `<aside class="box lanes"><span class="boxlabel">In LANES</span><p class="where"><b>${where.screen}</b>${where.control ? ` <span aria-hidden="true">›</span> ${where.control}` : ""}</p>${[html].flat().join("")}</aside>`;

/** One line of a worked example: what it is, its figure, and the sign in front of it if any. */
export interface ExampleLine {
  say: Html;
  fig: string;
  op?: "+" | "−" | "×" | "÷" | "=";
}

/**
 * A worked example: lines of figures, each computed from the config in the article's own code, and the result under a
 * rule. `note` is a sentence after it, such as what the example leaves out.
 */
export function example(e: { title: string; lines: ExampleLine[]; result?: ExampleLine; note?: Html }): Html {
  const row = (l: ExampleLine, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><td class="op">${l.op ?? ""}</td><td>${l.say}</td><td class="fig">${l.fig}</td></tr>`;
  return `<aside class="box example"><span class="boxlabel">Worked example</span><b class="boxtitle">${e.title}</b><table class="sum"><tbody>${e.lines.map((l) => row(l)).join("")}${
    e.result ? row(e.result, "result") : ""
  }</tbody></table>${e.note ? `<p class="small">${e.note}</p>` : ""}</aside>`;
}

/** Julia's faces that ship with the game (assets/people): at rest, proud for good news, concerned for a warning. */
export type JuliaMood = "calm" | "proud" | "concerned";
const JULIA: Record<JuliaMood, string> = { calm: "iuliia.png", proud: "iuliia-proud.png", concerned: "iuliia-concerned.png" };
/** Where the game's shipped art sits, seen from a wiki page (dist/site/wiki/ beside dist/site/assets/). */
export const ASSETS = "../assets/";

/** A note from Julia, in her voice, with her small portrait: a tip, a warning, a dry aside. One to three sentences. */
export const julia = (html: Html, mood: JuliaMood = "calm"): Html =>
  `<aside class="box julia"><img class="px" src="${ASSETS}people/${JULIA[mood]}" alt="" width="56" height="56" loading="lazy"><div><span class="boxlabel">Julia</span><p>${html}</p></div></aside>`;

// --- Links and terms --------------------------------------------------------------------------------------------------

/**
 * A link to another article, or to a heading in it (the heading's id, as h2/h3 gave it). Without `text` the link reads
 * as the article's title (or the heading's words). The guard tests fail on a link to an article or heading that isn't.
 */
export const link = (articleId: string, text?: Html, heading?: string): Html =>
  `<a class="wl" data-wiki="${articleId}"${heading ? ` data-wiki-h="${heading}"` : ""}>${text ?? ""}</a>`;

/**
 * A glossary term (glossary.ts, by its id). Its first use in each part of an article shows the plain definition on
 * hover, focus and tap; later ones are plain words. Without `text` it reads as the glossary's word.
 */
export const term = (termId: string, text?: Html): Html => `<span class="term" data-term="${termId}">${text ?? ""}</span>`;

// --- Figures: write each from the config, never by hand ---------------------------------------------------------------

const EN = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const fixed = (x: number, d: number) => (d === 0 ? EN.format(Math.round(x)) : x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const minus = (s: string) => s.replace(/^-/, "−");
/** A number, with thousands separators: num(1234.5) "1,235"; num(0.125, 3) "0.125". */
export const num = (x: number, digits = 0): string => minus(fixed(x, digits));
/** Freight Dollars: fd(1347.5) "1,348 FD"; fd(4, 2) "4.00 FD". */
export const fd = (x: number, digits = 0): string => `${num(x, digits)} FD`;
/** A share as a percent: pct(0.15) "15%"; pct(0.125, 1) "12.5%". */
export const pct = (x: number, digits = 0): string => `${num(x * 100, digits)}%`;
/** FD a mile: perMile(2.45) "2.45 FD/mi". */
export const perMile = (x: number, digits = 2): string => `${num(x, digits)} FD/mi`;
/** Miles: mi(550) "550 mi". */
export const mi = (x: number): string => `${num(x)} mi`;
/** Speed: mph(50) "50 mph". */
export const mph = (x: number): string => `${num(x)} mph`;
/** Hours: hours(11) "11 h"; hours(1.5, 1) "1.5 h". */
export const hours = (x: number, digits = 0): string => `${num(x, digits)} h`;
/** Days: days(1) "1 day"; days(3) "3 days". */
export const days = (x: number): string => `${num(x)} day${Math.round(x) === 1 ? "" : "s"}`;
/** Gallons: gal(84.6, 1) "84.6 gal". */
export const gal = (x: number, digits = 0): string => `${num(x, digits)} gal`;
/** An hour of the day on the game's 24-hour clock: clock(6) "06:00"; clock(13.5) "13:30". */
export const clock = (h: number): string => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

// --- What the engine pays ----------------------------------------------------------------------------------------------

/** What the engine pays a loaded mile, at the settings a player meets, in a new world: enginePay(cfg) gives these. */
export interface EnginePay {
  /**
   * The rate level a new world opens with: the three dials freight.ts generateRoundFreight multiplies every NPC
   * reference by (its `rf`), each at a new world's start. The reserve factor as the engine's reserveFactor reads it with
   * the Reserve at its genesis allocation; the balance dial at rateStabilizer.start (world.ts); the emission cap's rate
   * lever as newEmissionState opens it. The dials move as the world runs, the balance dial only
   * where it isn't held (rateset.ts balanceDialHeld).
   */
  level: number;
  /**
   * A shipper's own load on the board (freight.ts refRate, newLoad, openBookNow): the reference, the ceiling and Book now
   * as it opens. `ratio`, the origin's loads a truck (1, an even market); `reload`, the destination's reload factor (1, an
   * average city); `season`, the origin's season factor (1, the year's middle); `exit`, the way-out charge a loaded mile
   * (0), added after the dials as refRate adds it. Fuel at its base price (no surcharge); the weather and the lane's tolls,
   * hills and theft at their middle. `base`, the reference before the dials and the way out.
   */
  board(o: { miles: number; ratio?: number; eq?: Equipment; reload?: number; season?: number; exit?: number }): { base: number; ref: number; ceiling: number; bookNow: number };
  /**
   * A shipper's contract (contracts.ts contractRate): the lane's base, the emission cap's rate lever (the reserve factor
   * and the balance dial don't reach it), the trailing contract level (`level`: 1 when the market it trails was even),
   * the trailer, the destination's reload and contracts.rateVsIndex. A sales rep's premium is the offer's, on top.
   */
  contract(o: { miles: number; level?: number; eq?: Equipment; reload?: number }): number;
  /**
   * The loads a truck at which the board's reference reaches a contract signed when the market was even: under it the
   * contract pays more, over it the board does (any lane and trailer: both carry the same base, trailer and reload). Null
   * when the ratio's clamp keeps one above the other at every ratio.
   */
  boardMeetsContractAt: number | null;
}

const enginePays = new WeakMap<EconomyConfig, EnginePay>();

/** What the engine pays, in a new world (EnginePay). Every rate, pay or revenue figure in an article comes from here. */
export function enginePay(cfg: EconomyConfig): EnginePay {
  const known = enginePays.get(cfg);
  if (known) return known;
  const circ = cfg.token.circular;
  const genesis = { cfg, ledger: { reserve: () => circ.capFd * circ.shares.reserve } } as unknown as World;
  const balance = circ.enabled && circ.rateStabilizer.enabled ? circ.rateStabilizer.start : 1;
  const emission = newEmissionState(cfg, 0).rateMult;
  const level = reserveFactor(genesis) * balance * emission;
  const win = cfg.windows;
  const ex = win?.enabled ? win.ratioExponent : cfg.rates.ratioExponent;
  const [lo, top] = cfg.rates.ratioClamp;
  const hi = win?.enabled ? (win.ratioClampTop ?? top) : top;
  const lift = (ratio: number) => Math.pow(Math.min(hi, Math.max(lo, ratio)), ex);
  // A lane's base rate a loaded mile (data lanes.ts): the base rate plus the short-haul bonus spread over the miles.
  const lane = (miles: number) => cfg.rates.baseRatePerMile + cfg.rates.shortHaulBonus / miles;
  const contractLevel = emission * cfg.contracts.rateVsIndex;
  const meets = Math.pow(contractLevel / level, 1 / ex);
  const pay: EnginePay = {
    level,
    board(o) {
      const ratio = o.ratio ?? 1;
      const base = lane(o.miles) * lift(ratio) * cfg.rates.equipmentPremium[o.eq ?? "van"] * (o.season ?? 1) * (o.reload ?? 1);
      const ref = base * level + (o.exit ?? 0);
      const ceiling = ref * cfg.rates.npcCeilingMarkup;
      return { base, ref, ceiling, bookNow: openBookNow({ cfg } as unknown as World, ref, ceiling, ratio) };
    },
    contract: (o) => lane(o.miles) * contractLevel * (o.level ?? 1) * cfg.rates.equipmentPremium[o.eq ?? "van"] * (o.reload ?? 1),
    boardMeetsContractAt: meets >= lo && meets <= hi ? meets : null,
  };
  enginePays.set(cfg, pay);
  return pay;
}

// --- The game's own names and page constants --------------------------------------------------------------------------

/** A commodity's name as the screens show it, by its id: COMMODITY_NAME.grocery "Packaged groceries" (packages/data). */
export const COMMODITY_NAME: Readonly<Record<string, string>> = Object.fromEntries(COMMODITIES.map((c) => [c.id, c.name]));
/** The demand dial's words on Company's market report: over DEMAND_BOOM_AT a boom, under DEMAND_SLUMP_AT a slump (demandwords.ts). */
export { DEMAND_BOOM_AT, DEMAND_SLUMP_AT } from "../demandwords.js";

// --- The Guide ---------------------------------------------------------------------------------------------------------

/**
 * A Guide page (guide/*.ts, by id), for an article to open with, so the wiki and the in-game Guide never disagree: its
 * title and its HTML, with its links to other Guide pages turned into wiki links (an article of the same id).
 */
export function fromGuide(cfg: EconomyConfig, guideId: string): { title: string; section: string; html: Html } {
  const page = guidePages(cfg).find((g) => g.id === guideId);
  if (!page) throw new Error(`No Guide page "${guideId}"`);
  const html = page.html
    .replace(/<a href="#([^"]+)" data-act="guide" data-page="[^"]*"(?: data-help="[^"]*")?>/g, (_m, id: string) => `<a class="wl" data-wiki="${id}">`)
    .replace(/ data-act="guide" data-page="[^"]*"(?: data-help="[^"]*")?/g, "");
  return { title: page.title, section: page.section, html: `<div class="fromguide">${html}</div>` };
}
