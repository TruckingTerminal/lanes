import type { EconomyConfig } from "@lanes/config";
import { glossaryHaul } from "../guide/reference.js";
import type { Term } from "./glossary.js";
import { hours } from "./kit.js";

/**
 * Pack W90's terms (docs batch W90): the Reload word (freight.ts reloadGrade), as the Guide's glossary gives it, and the
 * cash floor (dispatcher.limits.cashFloor: standingOrders.ts dispatcherFloorBasis, cashBreakEven), said with its switch.
 */
export const terms = (cfg: EconomyConfig): Term[] => [
  { id: "reload", word: "Reload", def: glossaryHaul(cfg).reload, article: "headhauls-and-backhauls", heading: "reading-it", seeAlso: "reload-odds" },
  {
    id: "cash-floor",
    word: "Cash floor",
    def:
      cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.cashFloor?.enabled === true && cfg.labor.owner.drawStays
        ? `For a truck its owner drives, after ${hours(cfg.bookNow.desperation.idleHours)} with no load: the dispatcher's floor drops to the load's cash cost a mile (fuel${cfg.costs.fuelTax.enabled ? " and its tax" : ""}, upkeep, repairs and tolls; not the owner's own pay or the week's insurance), so the truck takes any load that adds cash.`
        : cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.cashFloor?.enabled === true
          ? `A rule switched on in this world but with no truck on it, since here a driver's pay leaves the company, the owner's too. Where the owner's pay stays: after ${hours(cfg.bookNow.desperation.idleHours)} with no load, a truck its owner drives is priced on the load's cash cost, not on the card's break-even, and takes any load that adds cash.`
          : `A rule this world has switched off: after ${hours(cfg.bookNow.desperation.idleHours)} with no load, a truck its owner drives would be priced on the load's cash cost, not on the card's break-even, and take any load that adds cash.`,
    article: "the-owners-limits",
    heading: "cash-floor",
  },
];
