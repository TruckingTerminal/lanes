import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { days, mi } from "./kit.js";

/**
 * Pack W92's terms (docs batch W92): the starter city (game.ts joinCompany: only a starter hub can be home), the closed
 * city (engine openMap.ts, freight.openMap) and the truck at work (engine workingTrucks.ts, freight.workingTrucks), each
 * said with its switch.
 */
export const terms = (cfg: EconomyConfig): Term[] => [
  {
    id: "starter-city",
    word: "Starter city",
    def: `A city a new company may make its home.${cfg.freight.openMap?.enabled === true ? " Only a starter city the map has opened can be home." : ""} The choice is for good.`,
    article: "home-hub",
  },
  {
    id: "closed-city",
    word: "Closed city",
    def:
      cfg.freight.openMap?.enabled === true
        ? "A city the map hasn't opened yet. The game's shippers post no freight from or to it, nobody can be based there, nothing can be bought there and no truck runs empty there. It opens in its turn, and never closes again."
        : "In a world whose map opens city by city, a city not open yet: no freight, no homes, nothing bought there. This world has every city open.",
    article: "the-map-opens-city-by-city",
  },
  {
    id: "working-truck",
    word: "Truck at work",
    def:
      cfg.freight.workingTrucks?.enabled === true
        ? `How the game counts a truck where it counts trucks against freight: one with a load in hand counts as one, an idle one as its loaded miles over the last ${days(cfg.freight.workingTrucks.days)} divided by ${mi(cfg.freight.workingTrucks.barMiles)}, at most one.`
        : "A way of counting trucks by their recent work instead of one each, switched off in this world: here every truck in service counts as one.",
    article: "the-map-opens-city-by-city",
    ...(cfg.freight.openMap?.enabled === true ? { heading: "what-opens-the-next-city" } : {}),
  },
];
