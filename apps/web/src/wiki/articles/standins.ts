import type { EconomyConfig } from "@lanes/config";
import { guidePages } from "../../guide.js";
import { glossaryArticle } from "../glossarypage.js";
import { article, fromGuide, type Article, type ArticleSource, type Level } from "../kit.js";
import { guideHome } from "../outline.js";
import whatALoadIs from "./from-zero/what-a-load-is.js";

/**
 * Stand-ins: what the wiki shows where a planned article isn't written yet. Each Guide page stands in, whole, for the
 * planned article that grows from it (outline.ts guideHome), under that article's id and in its section; the glossary
 * page stands in for R2; the kit's example stands in for Z1. A written article of the same id (or the one named in
 * `replacedBy`) takes its place, and the stand-in's own address then leads there.
 */
export interface StandIn {
  source: ArticleSource;
  /** The written article that replaces it, when that isn't its own id. */
  replacedBy?: string;
  /** The Guide page it shows, if one. */
  guide?: string;
}

/** One sentence for each Guide page, by its id: what the reader will know after it. */
const SUMMARY: Record<string, string> = {
  feedback: "How to send the team a bug or an idea, and what to put in it.",
  roadmap: "What's live in the beta now, and what opens on which day.",
  start: "What your first game week looks like, from your first leased truck to getting paid for your first load.",
  worlds: "The difference between the shared live world, which never stops, and a private test world you can pause and break.",
  screen: "What's on the screen, where each tab takes you and which keys move the map.",
  overhead: "What a bigger fleet costs each week beyond its trucks, and where they park.",
  leasing: "How the first truck's lease works, what the lessor takes, and when extra leases make sense.",
  facilities: "How buying a facility makes your company a shipper that posts its own freight.",
  used: "How buying and selling used trucks between companies works.",
  home: "What your home hub decides, and how to choose one.",
  finance: "How purchase loans and equipment finance let you buy trucks on credit.",
  buying: "The trucks and trailers you can buy, what they cost and how they differ.",
  shutdowns: "What it takes to lose your authority, and what you lose with it.",
  record: "How your company's safety record is scored, like a real carrier's.",
  vetting: "How brokers and shippers decide who can haul their freight, tier by tier.",
  crashes: "What makes a crash more likely, and what one costs.",
  inspections: "Where weigh stations are, who gets inspected and what an inspection can find.",
  reviews: "When you get a compliance review, and how it sets your safety rating.",
  miles: "How Miles are earned for hauling well, and what they become at launch.",
  fd: "Where Freight Dollars enter the game, where they leave it, and what moves between companies.",
  paid: "When you get paid for a load, and how to get paid sooner.",
  insurance: "How your insurance is priced, billed and renewed, and what raises it.",
  holding: "Why cash above your working capital costs a little each week.",
  broke: "When a company has run out of money for good, and what happens next.",
  token: "What happens to FD and Miles during the beta, at the token's launch and after it.",
  standing: "How each market keeps a scorecard on you, and what a better tier opens up.",
  rates: "How a shipper's posted rate starts from the lane's base rate, and what moves it up and down.",
  leverage: "Why shippers pick nearby carriers when there are plenty of trucks and take anyone when there aren't, and how contracts work.",
  commodities: "Where freight comes from: the towns under each market, what they ship and buy, and dock appointments.",
  booknow: "What a book-now price is, how the company posting the load sets it, and when to take it instead of bidding.",
  fuel: "How the diesel price is set, how your fuel bill is worked out, and what the fuel surcharge pays back.",
  seasons: "How each market's freight season builds, peaks, falls and goes quiet over the year.",
  brokers: "How brokers take on freight under contract and post it again, and what that means for the rate you see.",
  reload: "Why freight going into some markets pays well while freight coming out pays badly, and how easily a truck finds its next load.",
  board: "How the load board works: book a load right away at its posted price, or bid for more and wait for the round.",
  cycle: "How the country's freight demand goes through booms and busts, and what keeps the money in the game steady.",
  hometime: "How drivers tire on the road, why they need home time, and what per diem pays for.",
  people: "How hiring, poaching and keeping people work in the shared labor market.",
  autostaff: "What auto-staff does each day to keep drivers in your trucks, and when to turn it on.",
  drivers: "Why every truck needs a driver, what drivers cost and how their skill changes a trip.",
  dispatchers: "How many trucks you can dispatch yourself, and what a hired dispatcher adds.",
  wear: "How a truck you own wears out as the miles add up, breaks down and gets rebuilt.",
  orders: "Every standing order your dispatcher follows, and what each one does.",
  dispatch: "How your own bids compare with a hired dispatcher's, and when each one is worth it.",
  reputation: "How brokers and shippers rate your on-time record, and how much it counts when you bid.",
  hours: "How many hours a driver can drive, how long docks take, and what you have to do to meet a delivery window.",
  roads: "How trucks follow the real road network, and what tolls and weather do to a trip.",
  faq: "Short answers to the questions new players ask most.",
  numbers: "The game's key numbers in one table, taken straight from the rules it runs on.",
};

const LEVEL = (section: string): Level => (section === "strategy" ? "strategy" : section === "reference" ? "reference" : "game");

function guideStandIn(guideId: string): StandIn | null {
  const home = guideHome(guideId);
  if (!home || guideId === "glossary") return null;
  return {
    guide: guideId,
    source: (cfg: EconomyConfig): Article => {
      const g = fromGuide(cfg, guideId);
      return article({ id: home.id, section: home.section, title: g.title, summary: SUMMARY[guideId] ?? `The Guide's page on ${g.title.toLowerCase()}.`, level: LEVEL(home.section), body: [g.html] });
    },
  };
}

/** Every stand-in, for the config the world runs on (a Guide page switched off by the config has none). */
export function standIns(cfg: EconomyConfig): StandIn[] {
  const fromGuidePages = guidePages(cfg)
    .map((g) => guideStandIn(g.id))
    .filter((x): x is StandIn => x !== null);
  return [{ source: whatALoadIs, replacedBy: "who-moves-freight" }, { source: glossaryArticle, guide: "glossary" }, ...fromGuidePages];
}
