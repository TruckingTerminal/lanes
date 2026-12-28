import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { num } from "./kit.js";
import { standInsArrive } from "../copy.js";

/** Pack W6B's glossary: the terms its articles (K3, R1, R3, R4, R5, R7, R8, R11, R12, R13) introduce. */
export const glossaryW6b = (cfg: EconomyConfig): Term[] => [
  {
    id: "trophy",
    word: "Trophy",
    def: "Something a trucker would brag about, from a first load to a long career's worth of miles. Trophies show up on the wall on the Company screen. A trophy doesn't pay anything.",
    article: "your-company-page",
    heading: "the-trophy-wall",
  },
  {
    id: "postcard",
    word: "Postcard",
    def: "A painted picture of a record, a trophy, a month or a week's film. It's made on your device, and you can save it, copy it or send it. Nothing leaves your device unless you send it.",
    article: "your-company-page",
    heading: "moments-and-postcards",
  },
  {
    id: "rule-bot",
    word: "Rule bot",
    def: "A simple program that runs a company for the game. It bids on loads, books them and posts them by the same rules as a company run by a person.",
    article: "who-else-is-out-there",
  },
  {
    id: "stand-in",
    word: "Stand-in",
    def: `A one-truck carrier run by a rule bot in a private test world. It gives you some competition on the board when the shared world only has companies run by people. ${cfg.population.humansOnly.enabled ? `A test world opens with ${num(cfg.population.humansOnly.standIns)}.${standInsArrive(cfg)}` : `Stand-ins aren't in the game yet. When the shared world works that way, a test world will open with ${num(cfg.population.humansOnly.standIns)} of them. Today's test worlds open with the game's own companies instead.`}`,
    article: "a-world-of-players",
  },
];
