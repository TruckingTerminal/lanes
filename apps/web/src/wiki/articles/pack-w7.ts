import type { ArticleSource } from "../kit.js";
import channel19AndBounties from "./back-lot/channel-19-and-bounties.js";
import defendingYourFleet from "./back-lot/defending-your-fleet.js";
import heatAndTheLaw from "./back-lot/heat-and-the-law.js";
import hiringACrew from "./back-lot/hiring-a-crew.js";
import theBackLot from "./back-lot/the-back-lot.js";
import theFenceAndTheChopShop from "./back-lot/the-fence-and-the-chop-shop.js";
import theLogbooksOtherRoad from "./back-lot/the-logbooks-other-road.js";
import theNightOfAStrike from "./back-lot/the-night-of-a-strike.js";
import whenYoureHit from "./back-lot/when-youre-hit.js";
import theftAndFraud from "./from-zero/theft-and-fraud.js";

/**
 * Pack W7: Z16 (in from-zero, after Z15) and the Back Lot's section, B1 to B9 in reading order. B10 is left out. Z16 is
 * about real trucking and today's game and carries no future-season mark; every Back Lot article carries it. The Back
 * Lot's articles name the section `back-lot`, which sections.ts needs as a line marked `future: true` before the site
 * lists them. B8 keeps its outline id, channel-19-and-bounties, with bounties left out until the owner decides.
 */
export const PACK_W7: ArticleSource[] = [
  // Trucking from zero (Z16)
  theftAndFraud,
  // The Back Lot (B1 to B9)
  theBackLot,
  hiringACrew,
  theNightOfAStrike,
  theFenceAndTheChopShop,
  heatAndTheLaw,
  whenYoureHit,
  defendingYourFleet,
  channel19AndBounties,
  theLogbooksOtherRoad,
];
