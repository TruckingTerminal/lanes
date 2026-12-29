import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";

/**
 * How the world's freight is spread over its cities, as the page's words read it from the config (engine localFreight.ts,
 * openMap.ts): whether the map opens one city at a time, or every city is open and each city's freight follows the trucks
 * there, and the figures a sentence says for the second.
 */

/** Whether every city is open and each city's freight follows its own trucks (engine openMap.ts localFreightOn). */
export const localFreightRuns = (cfg: EconomyConfig): boolean => cfg.freight.localFreight?.enabled === true && cfg.freight.followTrucks?.enabled === true;

/** Whether the map opens one city at a time (engine openMap.ts openMapOn). */
export const opensCityByCity = (cfg: EconomyConfig): boolean => cfg.freight.openMap?.enabled === true && !localFreightRuns(cfg);

type City = (typeof hubs)[number];

/** The figures the words say with localFreightRuns; every one before the seasons, the weather, the cycle and the dials. */
export interface LocalFigures {
  /** The loads a day a truck counted for a city calls for, at the middle of the slow wave and at its two ends. */
  perTruck: number;
  perTruckRange: readonly [number, number];
  /** The part of a truck that counts for its company's home city; the rest is for the city it is next free in. */
  homeShare: number;
  /** The loads a day a city of the average size aims for with no truck counted, and one city by its size. */
  floorAverage: number;
  floorOf: (city: City) => number;
  /** The most loads a day a city aims for, whatever trucks it has (the volume dial at its start). */
  mostOf: (city: City) => number;
  /** What a city aims for with this many trucks counted there (engine localFreight.ts `wanted`). */
  aimOf: (city: City, trucks: number) => number;
  /** The loads a day a city's freight may move by in a day, in every city but the very largest. */
  stepLoads: number;
  /** The days from a city's first truck in which its freight grows without that limit; 0, none. */
  firstDays: number;
  /** The fewest places a city ships from and receives at. */
  leastPlaces: number;
}

/** localFreightRuns' figures, or null where the freight follows the country's trucks or none. */
export function localFigures(cfg: EconomyConfig): LocalFigures | null {
  if (!localFreightRuns(cfg)) return null;
  const f = cfg.freight;
  const k = f.localFreight!;
  const ft = f.followTrucks;
  const held = (x: number): number => Math.max(ft.band[0], Math.min(ft.band[1], x));
  const perTruck = held(ft.perTruckDay);
  const all = hubs.reduce((s, h) => s + h.weight, 0);
  const average = all / hubs.length;
  const floorAverage = Math.max(0, k.floorLoadsDay);
  const mostOf = (c: City): number =>
    Math.max(0, k.fullWorld) * ((f.baseLoadsPerRound * c.weight) / all) * (["van", "reefer", "flatbed"] as const).reduce((s, eq) => s + f.equipmentShare[eq] * c.imbalance[eq], 0) * cfg.time.boardRoundHours.length;
  const floorOf = (c: City): number => Math.min(mostOf(c), (floorAverage * c.weight) / average);
  const aimOf = (c: City, trucks: number): number => Math.min(mostOf(c), k.floorAdds ? floorOf(c) + perTruck * trucks : Math.max(floorOf(c), perTruck * trucks));
  return {
    perTruck,
    perTruckRange: [held(ft.perTruckDay * (1 - ft.cycleAmp)), held(ft.perTruckDay * (1 + ft.cycleAmp))],
    homeShare: Math.max(0, Math.min(1, k.homeShare)),
    floorAverage,
    floorOf,
    mostOf,
    aimOf,
    stepLoads: k.stepLoadsDay,
    firstDays: Math.max(0, Math.round(k.openingDays)),
    leastPlaces: k.leastPlaces,
  };
}

/** A city by its hub id; throws on an id the map doesn't have, so a renamed one fails the build. */
export function cityOf(id: string): City {
  const c = hubs.find((h) => h.id === id);
  if (!c) throw new Error(`no city ${id} on the map`);
  return c;
}

/**
 * The share of the shippers' freight offered to brokers first (freight.npcBrokerOnlyShare), to open a sentence: "About 50%",
 * or "Up to 50%" where each city offers its own part of that (engine localFreight.ts cityBrokered), which tenderMost says.
 */
export const brokeredSaid = (cfg: EconomyConfig, middle = false): string => {
  const share = `${Math.round(cfg.freight.npcBrokerOnlyShare * 100)}%`;
  const word = localFreightRuns(cfg) ? "up to" : "about";
  return `${middle ? word : word[0]!.toUpperCase() + word.slice(1)} ${share}`;
};
/** After brokeredSaid: when a city offers that much. Empty where every city offers the same share. */
export const tenderMost = (cfg: EconomyConfig): string =>
  localFreightRuns(cfg) ? " That's the most any city offers, and only when its own trucks call for all the freight it posts. A quiet city offers brokers far less." : "";

/** Beside a city's loads per truck: why the figure isn't the open loads over the trucks in town. Empty where it is said another way. */
export const ratioLeans = (cfg: EconomyConfig): string =>
  localFreightRuns(cfg) ? "Loads per truck covers the area around a city, and it stays near normal where few trucks work. It won't match the open loads you count." : "";

/** A count of loads in a sentence: "one load", "1.5 loads". */
export const loadsWord = (x: number): string => (x === 1 ? "one load" : `${String(Math.round(x * 10) / 10)} loads`);
