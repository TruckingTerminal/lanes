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
        ? `A lower floor for a truck its owner drives. After ${hours(cfg.bookNow.desperation.idleHours)} with no load, the dispatcher's floor drops to what the load costs in cash per mile. That's fuel${cfg.costs.fuelTax.enabled ? " and its tax" : ""}, upkeep, repairs and tolls, but not the owner's own pay or the week's insurance. So the truck takes any load that adds cash, and once it takes one, its floor goes back to normal.`
        : cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.cashFloor?.enabled === true
          ? `A rule that's on in this world but doesn't affect any trucks, because here a driver's pay leaves the company even when the driver is the owner. In a world where the owner's pay stays in the company, a truck its owner drives gets priced on the load's cash cost instead of the card's break-even after ${hours(cfg.bookNow.desperation.idleHours)} with no load, so it takes any load that adds cash.`
          : `A rule that's switched off in this world. If it were on, a truck its owner drives would be priced on the load's cash cost instead of the card's break-even after ${hours(cfg.bookNow.desperation.idleHours)} with no load, so it would take any load that adds cash.`,
    article: "the-owners-limits",
    heading: "cash-floor",
  },
];
