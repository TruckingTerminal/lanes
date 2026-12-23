import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { glossaryHaul } from "../guide/reference.js";
import { hours, pct } from "./kit.js";

/** Pack W3B's terms: the dispatcher in depth (D3 to D5), strategy (S1 to S5) and the radio and news (K4). */
export const terms = (cfg: EconomyConfig): Term[] => [
  { id: "limits", word: "Limits", def: "The rules you set for your dispatcher: the least a load must pay, how far empty it may go, where loads may end, and when it may run a truck empty.", article: "the-owners-limits" },
  { id: "reach", word: "Reach", def: `How far empty your dispatcher may send a truck to a pickup. It grows for a truck that has sat ${hours(cfg.bookNow.desperation.idleHours)} with no load.`, article: "the-owners-limits", heading: "reach" },
  { id: "home-region", word: "Home region", def: "How far from home your dispatcher may send a truck: a load passes if it ends inside that distance, or nearer home than where the truck starts.", article: "the-owners-limits", heading: "home-region" },
  // Docs batch W90: with dispatcher.backhaul on, the box switches on the backhaul rule (standingOrders.ts backhaulOn).
  {
    id: "cheap-way-out",
    word: "Cheap way out",
    def:
      cfg.dispatcher.backhaul?.enabled === true
        ? glossaryHaul(cfg).cheapOut
        : `A box on the dispatcher's sheet: a truck that has sat, or whose driver is long from home, may take a load a little under break-even, at most ${pct(cfg.dispatcher.limits.cheapOutShare)}, to reach a busier market.`,
    article: "the-owners-limits",
    heading: "cheap-way-out",
  },
  { id: "empty-run", word: "Empty run", def: "Driving an idle truck with no load to another market, on your order or the home rule's. It costs fuel and pays nothing.", article: "the-owners-limits", heading: "notice" },
  { id: "book-now-first", word: "Book now first", def: "Your dispatcher never bids under a load's Book now price, and can book outright between rounds a load whose Book now pays your floor.", article: "the-owners-limits", heading: "book-now-first" },
  { id: "fair-turn", word: "Fair turn", def: "When several trucks want the same load in the same minute, the one that has waited longest for a load picks first.", article: "the-owners-limits", heading: "fair-turn" },
  { id: "round-line", word: "Round line", def: "The one line under your dispatcher's name after a round it bid in: what it won, and who took what it lost.", article: "the-dispatcher-at-work", heading: "the-round-line" },
  { id: "call-slip", word: "Call slip", def: "Your call: one decision a round window on the Truck tab, what the dispatcher will do beside one other road, with a button for each.", article: "the-dispatcher-at-work", heading: "your-call" },
  { id: "call-off", word: "Call off", def: "Cancelling a driver's ordered days off before they start. A driver past the home rule's days out stays due.", article: "home-time-rules", heading: "call-off" },
  { id: "cb-radio", word: "CB radio", def: "Citizens band radio, the short-range radio truckers talk on. In LANES, short lines over the map from what just happened on the road.", article: "radio-and-news" },
];
