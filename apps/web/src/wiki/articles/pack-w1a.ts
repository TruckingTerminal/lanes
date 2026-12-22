import type { ArticleSource } from "../kit.js";
import whoMovesFreight from "./from-zero/who-moves-freight.js";
import lifeOfALoad from "./from-zero/life-of-a-load.js";
import howFreightIsPriced from "./from-zero/how-freight-is-priced.js";
import howCarriersGetPaid from "./from-zero/how-carriers-get-paid.js";
import whatATruckCosts from "./from-zero/what-a-truck-costs.js";
import lanesAndEmptyMiles from "./from-zero/lanes-and-empty-miles.js";
import hoursOfService from "./from-zero/hours-of-service.js";
import trucksAndTrailers from "./from-zero/trucks-and-trailers.js";

/** Pack W1A: Trucking from zero, Z1 to Z8, in the outline's reading order. */
export const PACK_W1A: ArticleSource[] = [whoMovesFreight, lifeOfALoad, howFreightIsPriced, howCarriersGetPaid, whatATruckCosts, lanesAndEmptyMiles, hoursOfService, trucksAndTrailers];
