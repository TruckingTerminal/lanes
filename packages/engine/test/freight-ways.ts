import { applyLevers, withLiveLevers, type EconomyConfig } from "@lanes/config";

/**
 * The two ways a world of people's companies places its freight, each as the levers that set it, so a test says which one
 * its world runs whichever way the live levers stand: the map opens one city at a time and the country's freight follows the
 * country's trucks (freight.openMap), or every city is open and each city's freight follows its own trucks
 * (freight.localFreight). Both run with freight.followTrucks on.
 */
export const MAP_OPENS = { "freight.openMap.enabled": true, "freight.localFreight.enabled": false } as const;
export const EVERY_CITY_OPEN = { "freight.openMap.enabled": false, "freight.localFreight.enabled": true } as const;
/** Every city open and the freight the country's: neither rule runs (freight.followTrucks as the config has it). */
export const NEITHER_WAY = { "freight.openMap.enabled": false, "freight.localFreight.enabled": false } as const;

/** Both ways, for a test of what is true under each. */
export const WAYS = [
  ["the map opens city by city", MAP_OPENS],
  ["every city open", EVERY_CITY_OPEN],
] as const;

/** The live levers with the freight placed one way. */
export const liveWith = (way: typeof MAP_OPENS | typeof EVERY_CITY_OPEN | typeof NEITHER_WAY): EconomyConfig => applyLevers(withLiveLevers(), way);
