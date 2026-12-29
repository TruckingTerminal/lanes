import type { EconomyConfig } from "@lanes/config";
import { localFreightRuns, opensCityByCity } from "../localfreight.js";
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
    def: `A city where a new company can make its home.${opensCityByCity(cfg) ? " It has to be a starter city the map has already opened." : ""} Once you choose, you can't change it.`,
    article: "home-hub",
  },
  {
    id: "closed-city",
    word: "Closed city",
    def:
      opensCityByCity(cfg)
        ? "A city the map hasn't opened yet. The game's shippers don't post any freight to or from it, nobody can be based there, you can't buy anything there and trucks don't run empty to it. It opens when its turn comes, and it never closes again."
        : "In a world whose map opens city by city, a city that isn't open yet. There's no freight, nobody can be based there and you can't buy anything there. In this world, every city is open.",
    article: "the-map-opens-city-by-city",
  },
  {
    id: "working-truck",
    word: "Truck at work",
    def:
      cfg.freight.workingTrucks?.enabled === true
        ? `How the game counts a truck when it compares trucks with freight. A truck with a load counts as one. An idle truck counts as its loaded miles over the last ${days(cfg.freight.workingTrucks.days)} divided by ${mi(cfg.freight.workingTrucks.barMiles)}, and never as more than one.`
        : "A way of counting trucks by how much they've worked lately instead of counting each one as one. It's switched off in this world, so here every truck in service counts as one.",
    article: "the-map-opens-city-by-city",
    ...(localFreightRuns(cfg) ? { heading: "how-trucks-bring-freight" } : opensCityByCity(cfg) ? { heading: "what-opens-the-next-city" } : {}),
  },
];
