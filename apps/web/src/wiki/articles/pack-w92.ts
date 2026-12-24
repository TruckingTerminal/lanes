import type { ArticleSource } from "../kit.js";
import aWorldOfPlayers from "./start/a-world-of-players.js";
import theMapOpensCityByCity from "./start/the-map-opens-city-by-city.js";

/**
 * Pack W92 (docs batch W92): G6, "A world of players" (population.humansOnly, freight.followTrucks and
 * freight.workingTrucks), and G7, "The map opens city by city" (freight.openMap), in the start section. Each reads its
 * switches and says plainly where one is off.
 */
export const PACK_W92: ArticleSource[] = [aWorldOfPlayers, theMapOpensCityByCity];
