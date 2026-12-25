import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, type Network } from "@lanes/data";

/**
 * The network a config's worlds are built over, for pages written from the config alone (the Guide, the wiki). Built once for
 * each set of the rules read from it here: the routing rules and the circuity set its road miles, freight.districts its
 * places. A world the page made has told its count of places already, so the Guide builds no network of its own beside it.
 */
const keyOf = (cfg: EconomyConfig): string => JSON.stringify([cfg.roads.routing, cfg.map.circuity, cfg.freight.districts?.enabled === true]);

const nets = new Map<string, Network>();
export function networkOf(cfg: EconomyConfig): Network {
  const key = keyOf(cfg);
  let net = nets.get(key);
  if (!net) nets.set(key, (net = buildNetwork(hubs, cfg)));
  return net;
}

const counts = new Map<string, number>();
/** Keeps the count of places in a network just built from a config (game.ts newWorld). */
export const notePlaces = (cfg: EconomyConfig, net: Network): void => void counts.set(keyOf(cfg), net.places.length);
/** How many places a config's network has. */
export const placeCount = (cfg: EconomyConfig): number => counts.get(keyOf(cfg)) ?? networkOf(cfg).places.length;
