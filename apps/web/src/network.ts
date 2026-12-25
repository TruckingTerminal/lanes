import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, type Economy, type Network } from "@lanes/data";
import { DISTRICT } from "./copy-district.js";
import { placeLabel, sectionOf } from "./placewords.js";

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

const freight = new WeakMap<object, Float64Array>();
/** Each place's freight: its share of all the country ships and of all it receives, added (as the engine's docks weigh a place). */
export function freightOf(eco: Pick<Economy, "places" | "production" | "consumption">): Float64Array {
  let out = freight.get(eco);
  if (out) return out;
  const n = eco.places.length;
  out = new Float64Array(n);
  for (const table of [eco.production, eco.consumption]) {
    const kinds = table.length / n;
    let all = 0;
    for (const x of table) all += x;
    if (all > 0) for (let i = 0; i < table.length; i++) out[Math.floor(i / kinds)]! += table[i]! / all;
  }
  freight.set(eco, out);
  return out;
}

/** What the pages written from the config alone say of its network's places. */
export interface PlaceFacts {
  /** How many places it has. */
  count: number;
  /** Its busiest district of a big city, by its label and as the side of the city it is: "Memphis (Southeast), TN", "the southeast side of Memphis"; null without districts. */
  district: { at: string; side: string } | null;
}
function factsOf(net: Network): PlaceFacts {
  const f = freightOf(net.economy);
  let best = -1;
  net.places.forEach((p, i) => {
    if (p.city !== undefined && sectionOf(net, i)!.side && (best < 0 || f[i]! > f[best]!)) best = i;
  });
  const s = best < 0 ? null : sectionOf(net, best)!;
  return { count: net.places.length, district: s ? { at: placeLabel(net, best), side: DISTRICT.theSide(s.side!, s.city) } : null };
}
const facts = new Map<string, PlaceFacts>();
/** Keeps the facts of a network just built from a config (game.ts newWorld). */
export const notePlaces = (cfg: EconomyConfig, net: Network): void => void facts.set(keyOf(cfg), factsOf(net));
export const placeFacts = (cfg: EconomyConfig): PlaceFacts => facts.get(keyOf(cfg)) ?? factsOf(networkOf(cfg));
/** How many places a config's network has. */
export const placeCount = (cfg: EconomyConfig): number => placeFacts(cfg).count;

/** A line on freight in cities' districts (copy-district.ts) with this config's own example; "" with freight.districts off. */
export function districtLine(cfg: EconomyConfig, line: (at: string, side: string) => string): string {
  const d = cfg.freight.districts?.enabled === true ? placeFacts(cfg).district : null;
  return d ? line(d.at, d.side) : "";
}

/**
 * The share of the first-come stops whose docks never close, as the engine's docks.ts aroundTheClock takes it: the
 * districts' own while freight.districts is on, else the docks'. Every text that gives it reads it here.
 */
export function alwaysOpenShare(cfg: EconomyConfig): number {
  const d = cfg.freight.districts;
  return (d?.enabled === true ? d.aroundTheClockShare : undefined) ?? cfg.docks.fcfsAroundTheClockShare;
}
