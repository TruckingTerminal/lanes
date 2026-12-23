import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { pct } from "./kit.js";

/**
 * Pack W7's glossary: the terms Z16 (theft and fraud in real trucking) and the Back Lot's articles (B1 to B9) introduce,
 * in glossary.ts's shape. The Back Lot's terms describe a future season: their definitions say so where it matters. The
 * Back Lot's figures are the design of record's (`robbery.lot`), read from the config like an article's. Heat carries no
 * figure; bounties are left out until the owner decides whether they're in the season.
 */
export function glossaryW7(cfg: EconomyConfig): Term[] {
  const L = cfg.robbery.lot;
  return [
    // Real trucking (Z16).
    { id: "cargo-theft", word: "Cargo theft", def: "Stealing freight, or the truck and trailer that carry it, from a parked rig, a yard or a dock, or by trickery.", article: "theft-and-fraud" },
    { id: "fictitious-pickup", word: "Fictitious pickup", def: "A theft by trickery: the load is handed over at the shipper's dock to someone posing as the hired carrier. Shippers guard against it by checking the driver and truck against the booking.", article: "theft-and-fraud", heading: "theft-by-trickery" },
    { id: "double-brokering", word: "Double brokering", def: "A load one carrier booked, passed on to another without the shipper's or broker's say-so; too often the carrier who hauls it is never paid.", article: "theft-and-fraud", heading: "theft-by-trickery" },
    { id: "seal", word: "Seal", def: "A numbered tag that locks a loaded trailer's doors; its number goes on the paperwork, so a broken or changed seal shows the load was opened.", article: "theft-and-fraud", heading: "how-carriers-protect-themselves" },
    { id: "tracker", word: "Tracker", def: "A GPS device on a truck or trailer that reports where it is, so a stolen rig can be found.", article: "defending-your-fleet" },
    // The Back Lot (a future season).
    { id: "back-lot", word: "The Back Lot", def: "A future season's player-against-player system: hiring crews to rob other companies' trucks, and defending your own. Not in the game yet.", article: "the-back-lot" },
    { id: "crew", word: "Crew", def: "A team of thieves for hire on the Back Lot's board. You hire one against one truck; it makes one try at it.", article: "hiring-a-crew" },
    { id: "crew-board", word: "Crew board", def: `The Back Lot's list of crews for hire: ${L.crews.count} at a time, new ones every ${L.crews.refreshDays} days, each with a skill, a discretion and a price.`, article: "hiring-a-crew", heading: "the-crew-board" },
    { id: "discretion", word: "Discretion", def: "How well a crew keeps quiet if it is caught. A crew without it gives up its hirer's name.", article: "hiring-a-crew", heading: "the-crew-board" },
    { id: "strike", word: "Strike", def: "A crew's one try at the truck it was hired for, made on a night the truck is in reach. It hits or it misses.", article: "the-night-of-a-strike" },
    { id: "fence", word: "Fence", def: "The buyer of stolen cargo. On the Back Lot it is the game's own, and it pays by the demand board.", article: "the-fence-and-the-chop-shop" },
    { id: "chop-shop", word: "Chop shop", def: "The buyer of a stolen rig, which it takes apart and sells as parts. On the Back Lot it is the game's own.", article: "the-fence-and-the-chop-shop" },
    { id: "demand-board", word: "Demand board", def: "The Back Lot's public price list: what the fence pays for each kind of cargo and the chop shop for each truck, falling as stolen goods of a kind pour in.", article: "the-fence-and-the-chop-shop", heading: "the-demand-board" },
    { id: "wash-fee", word: "Wash fee", def: `The cut taken off a crew's take before it reaches the hirer: ${pct(cfg.robbery.washFee)}.`, article: "the-fence-and-the-chop-shop", heading: "the-wash-fee" },
    { id: "heat", word: "Heat", def: "The law's interest in a company on the Back Lot. Hiring crews raises it, time slowly fades it, and no screen shows it.", article: "heat-and-the-law" },
    { id: "investigation", word: "Investigation", def: "What a compliance review becomes when the company's heat is high enough: the auditor goes looking for the Back Lot's books.", article: "heat-and-the-law", heading: "investigations" },
    { id: "conviction", word: "Conviction", def: `An investigation that finds the books: a fine of ${L.heat.fineMultOfFees} times the last 90 days' crew fees, the authority suspended ${L.heat.suspendDays} days (every running contract ends), and the Logbook's locked share forfeited.`, article: "heat-and-the-law", heading: "a-conviction" },
    { id: "channel-19", word: "Channel 19", def: "The Back Lot's road gossip, as a forum: it hears of hits and caught crews after the fact, never of a hire.", article: "channel-19-and-bounties" },
    { id: "notoriety", word: "Notoriety", def: `The count of crews a company hired in the last ${cfg.robbery.notorietyDays} days. The game puts no penalty on it; heat is what the law watches.`, article: "channel-19-and-bounties", heading: "notoriety" },
    { id: "fittings", word: "Fittings", def: "Security fitted to one truck: a tracker, locks and a camera. Each cuts a crew's odds against it.", article: "defending-your-fleet", heading: "fittings" },
    { id: "locks", word: "Locks", def: "Heavy locks on a truck's doors and coupling: one of the three fittings.", article: "defending-your-fleet", heading: "fittings" },
    { id: "camera", word: "Camera", def: "A camera watching a truck and its trailer: one of the three fittings.", article: "defending-your-fleet", heading: "fittings" },
    { id: "yard-security", word: "Yard security", def: "A gate, cameras, lighting and a guard for your own yard, bought once each (the guard paid weekly). They cut a crew's odds against trucks at home.", article: "defending-your-fleet", heading: "yard-security" },
  ];
}
