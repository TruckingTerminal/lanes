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
    { id: "cargo-theft", word: "Cargo theft", def: "Stealing freight, or the truck and trailer carrying it. Thieves take it from a parked rig, a yard or a dock, or they get it with a trick.", article: "theft-and-fraud" },
    { id: "fictitious-pickup", word: "Fictitious pickup", def: "A theft by trickery. Someone poses as the carrier that was hired, and the shipper's dock hands them the load. Shippers guard against it by checking the driver and the truck against the booking.", article: "theft-and-fraud", heading: "theft-by-trickery" },
    { id: "double-brokering", word: "Double brokering", def: "When a carrier books a load and hands it off to another carrier without the shipper's or broker's okay. Too often, the carrier that hauls it never gets paid.", article: "theft-and-fraud", heading: "theft-by-trickery" },
    { id: "seal", word: "Seal", def: "A numbered tag that locks a loaded trailer's doors. The number goes on the paperwork, so if the seal is broken or doesn't match, you know someone opened the load.", article: "theft-and-fraud", heading: "how-carriers-protect-themselves" },
    { id: "tracker", word: "Tracker", def: "A GPS device that reports where a truck or trailer is, so you can find it if it's stolen.", article: "defending-your-fleet" },
    // The Back Lot (a future season).
    { id: "back-lot", word: "The Back Lot", def: "A player-against-player system planned for a future season. You'd hire crews to rob other companies' trucks, and defend your own. It's not in the game yet.", article: "the-back-lot" },
    { id: "crew", word: "Crew", def: "A team of thieves for hire on the Back Lot's board. You hire one to go after one truck, and it gets one try.", article: "hiring-a-crew" },
    { id: "crew-board", word: "Crew board", def: `The Back Lot's list of crews for hire. It shows ${L.crews.count} at a time, with new ones every ${L.crews.refreshDays} days. Each crew has a skill, a discretion and a price.`, article: "hiring-a-crew", heading: "the-crew-board" },
    { id: "discretion", word: "Discretion", def: "How well a crew keeps quiet if it gets caught. A crew without discretion gives up the name of whoever hired it.", article: "hiring-a-crew", heading: "the-crew-board" },
    { id: "strike", word: "Strike", def: "A crew's one try at the truck it was hired to hit. It happens on a night when the truck is within reach, and it either hits or misses.", article: "the-night-of-a-strike" },
    { id: "fence", word: "Fence", def: "Someone who buys stolen cargo. On the Back Lot, the game itself runs the fence, and it pays what the demand board says.", article: "the-fence-and-the-chop-shop" },
    { id: "chop-shop", word: "Chop shop", def: "A shop that buys a stolen rig, takes it apart and sells the parts. On the Back Lot, the game itself runs it.", article: "the-fence-and-the-chop-shop" },
    { id: "demand-board", word: "Demand board", def: "The Back Lot's public price list. It shows what the fence pays for each kind of cargo and what the chop shop pays for each truck. A price drops as more stolen goods of that kind pour in.", article: "the-fence-and-the-chop-shop", heading: "the-demand-board" },
    { id: "wash-fee", word: "Wash fee", def: `The cut that comes off a crew's take before the money gets to whoever hired it. It's ${pct(cfg.robbery.washFee)}.`, article: "the-fence-and-the-chop-shop", heading: "the-wash-fee" },
    { id: "heat", word: "Heat", def: "How interested the law is in a company on the Back Lot. Hiring crews raises it, and it slowly fades with time. No screen shows it.", article: "heat-and-the-law" },
    { id: "investigation", word: "Investigation", def: "What a compliance review turns into when a company's heat gets high enough. The auditor goes looking for the Back Lot's books.", article: "heat-and-the-law", heading: "investigations" },
    { id: "conviction", word: "Conviction", def: `An investigation that finds the books. The company pays a fine of ${L.heat.fineMultOfFees} times its crew fees from the last 90 days. Its authority is suspended for ${L.heat.suspendDays} days, which ends every contract it has running, and it loses the locked share of its Logbook.`, article: "heat-and-the-law", heading: "a-conviction" },
    { id: "channel-19", word: "Channel 19", def: "A forum for the Back Lot's road gossip. It hears about hits and caught crews after they happen. It never reports that a crew has been hired.", article: "channel-19-and-bounties" },
    { id: "notoriety", word: "Notoriety", def: `How many crews a company hired in the last ${cfg.robbery.notorietyDays} days. There's no penalty for it in the game. Heat is what the law watches.`, article: "channel-19-and-bounties", heading: "notoriety" },
    { id: "fittings", word: "Fittings", def: "Security you put on one truck: a tracker, locks and a camera. Each one cuts a crew's odds of hitting it.", article: "defending-your-fleet", heading: "fittings" },
    { id: "locks", word: "Locks", def: "Heavy locks on a truck's doors and coupling. They're one of the three fittings.", article: "defending-your-fleet", heading: "fittings" },
    { id: "camera", word: "Camera", def: "A camera that watches a truck and its trailer. It's one of the three fittings.", article: "defending-your-fleet", heading: "fittings" },
    { id: "yard-security", word: "Yard security", def: "A gate, cameras, lighting and a guard for your own yard. You buy each one once, except the guard, who's paid every week. They cut a crew's odds of hitting trucks parked at home.", article: "defending-your-fleet", heading: "yard-security" },
  ];
}
