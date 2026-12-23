import type { ArticleSource } from "../kit.js";
import howRatesAreSet from "./market/how-rates-are-set.js";
import reloadOdds from "./market/reload-odds.js";
import seasons from "./market/seasons.js";
import boomsAndBusts from "./market/booms-and-busts.js";
import fuel from "./market/fuel.js";
import brokers from "./market/brokers.js";
import contractsAndTenders from "./market/contracts-and-tenders.js";
import standing from "./market/standing.js";
import vetting from "./market/vetting.js";
import readingTheMarket from "./market/reading-the-market.js";

/** Pack W3A: the rest of loads and the market (M8–M17), in the outline's order. */
const W3A: ArticleSource[] = [howRatesAreSet, reloadOdds, seasons, boomsAndBusts, fuel, brokers, contractsAndTenders, standing, vetting, readingTheMarket];
export default W3A;
