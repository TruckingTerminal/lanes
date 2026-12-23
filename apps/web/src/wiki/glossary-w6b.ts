import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { num } from "./kit.js";
import { standInsArrive } from "../copy.js";

/** Pack W6B's glossary: the terms its articles (K3, R1, R3, R4, R5, R7, R8, R11, R12, R13) introduce. */
export const glossaryW6b = (cfg: EconomyConfig): Term[] => [
  {
    id: "trophy",
    word: "Trophy",
    def: "One of the things a trucker would brag about, from a first load to a long career's miles, shown on the Company screen's wall. A trophy pays nothing.",
    article: "your-company-page",
    heading: "the-trophy-wall",
  },
  {
    id: "postcard",
    word: "Postcard",
    def: "A painted picture of a record, a trophy, a month or a week's film, made on your device to save, copy or send. Nothing leaves the device unless you send it.",
    article: "your-company-page",
    heading: "moments-and-postcards",
  },
  {
    id: "rule-bot",
    word: "Rule bot",
    def: "A simple program that runs a company for the game: it bids, books and posts loads by the same rules as a person's company.",
    article: "who-else-is-out-there",
  },
  {
    id: "stand-in",
    word: "Stand-in",
    def: `A one-truck carrier run by a rule bot in a private test world, so the board has competition when the shared world has only people's companies. ${cfg.population.humansOnly.enabled ? `A test world opens with ${num(cfg.population.humansOnly.standIns)}.${standInsArrive(cfg)}` : `Planned for a world of people's companies only, where a test world would open with ${num(cfg.population.humansOnly.standIns)}; today's test worlds open with the game's own companies instead.`}`,
    article: "who-else-is-out-there",
  },
];
