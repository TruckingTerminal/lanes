import type { ArticleSource } from "../kit.js";
import aTrucksLife from "./growth/a-trucks-life.js";
import playerLeases from "./growth/player-leases.js";
import fleetScale from "./growth/fleet-scale.js";
import yardsAndUpgrades from "./growth/yards-and-upgrades.js";
import businesses from "./growth/businesses.js";
import facilities from "./growth/facilities.js";
import yourBrokerage from "./growth/your-brokerage.js";
import theUnlockLadder from "./growth/the-unlock-ladder.js";
import rivalsAndRanks from "./companies/rivals-and-ranks.js";
import intel from "./companies/intel.js";

/** Pack W6A: growing the company (C5–C12) and among other companies (K1, K2), in the outline's order. */
const W6A: ArticleSource[] = [aTrucksLife, playerLeases, fleetScale, yardsAndUpgrades, businesses, facilities, yourBrokerage, theUnlockLadder, rivalsAndRanks, intel];
export default W6A;
