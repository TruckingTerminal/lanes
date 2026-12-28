/** One section: its id (its folder under articles/), title and one line; `future` for a system not in the game yet. */
export interface SectionDef {
  readonly id: string;
  readonly title: string;
  readonly blurb: string;
  /** Designed and written up, not in the game yet: every article in it carries the future-season banner and badge. */
  readonly future?: boolean;
}

/**
 * The wiki's sections, in reading order: the side list, the home page and previous/next all follow it. An article names
 * its section by id and lives in `articles/<section id>/`. A new section is one more line here.
 */
export const SECTIONS = [
  { id: "from-zero", title: "Trucking from zero", blurb: "How freight trucking works in the real world, for someone who has never thought about it." },
  { id: "start", title: "Getting started", blurb: "Your first minutes and your first week: the worlds, the screen, your home hub, your first load." },
  { id: "market", title: "Loads and the market", blurb: "The load board, bids, book-now, rates, windows, shippers, brokers and contracts." },
  { id: "trucks", title: "Running trucks", blurb: "A trip from start to delivery: hours, roads, wear, trailers, and what to do when a truck sits." },
  { id: "dispatcher", title: "The dispatcher", blurb: "Your dispatcher's orders and limits, how it works each round, and when doing it by hand still works better." },
  { id: "staff", title: "People", blurb: "Drivers, dispatchers and managers: hiring them, keeping them and getting them home." },
  { id: "money", title: "Money", blurb: "Freight Dollars, getting paid, the weekly bill, insurance, credit, Miles and the token." },
  { id: "growth", title: "Growing the company", blurb: "Leasing, your first truck, buying new and used, businesses, facilities and your own brokerage." },
  { id: "safety", title: "Safety and the law", blurb: "The safety record, inspections, reviews, crashes, shutdowns and your reputation." },
  { id: "companies", title: "Among other companies", blurb: "Rivals and ranks, Intel, your company's page, the CB and the news." },
  { id: "strategy", title: "Strategy", blurb: "Playing well: pricing bids, reading markets, timing growth, running a big fleet." },
  { id: "reference", title: "Reference", blurb: "Numbers at a glance, the glossary, every screen, game time, and common questions." },
  { id: "back-lot", title: "The Back Lot", blurb: "Crews, strikes, fences and defenses: the shady side of the freight world, coming in a future season.", future: true },
  { id: "later", title: "Later, not now", blurb: "Things we've planned that don't have a date yet.", future: true },
] as const satisfies readonly SectionDef[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export type Section = SectionDef & { readonly id: SectionId };

export const sectionOf = (id: string): Section | undefined => (SECTIONS as readonly Section[]).find((s) => s.id === id);
/** Whether a section is marked as a future season. */
export const sectionFuture = (id: string): boolean => sectionOf(id)?.future === true;
