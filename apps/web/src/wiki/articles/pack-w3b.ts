import theOwnersLimits from "./dispatcher/the-owners-limits.js";
import theDispatcherAtWork from "./dispatcher/the-dispatcher-at-work.js";
import homeTimeRules from "./dispatcher/home-time-rules.js";
import outDispatch from "./strategy/out-dispatch-your-dispatcher.js";
import readAMarket from "./strategy/read-a-market.js";
import priceABid from "./strategy/price-a-bid.js";
import playTheSeasons from "./strategy/play-the-seasons.js";
import contractsOrSpot from "./strategy/contracts-or-spot.js";
import radioAndNews from "./companies/radio-and-news.js";

/** Pack W3B: the dispatcher in depth (D3 to D5), strategy (S1 to S5) and the radio and news (K4). */
export default [theOwnersLimits, theDispatcherAtWork, homeTimeRules, outDispatch, readAMarket, priceABid, playTheSeasons, contractsOrSpot, radioAndNews];
