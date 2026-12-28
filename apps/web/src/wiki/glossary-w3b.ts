import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { glossaryHaul } from "../guide/reference.js";
import { hours, pct } from "./kit.js";

/** Pack W3B's terms: the dispatcher in depth (D3 to D5), strategy (S1 to S5) and the radio and news (K4). */
export const terms = (cfg: EconomyConfig): Term[] => [
  { id: "limits", word: "Limits", def: "The rules you set for your dispatcher: the least a load has to pay, how far a truck can drive empty to a pickup, where loads can end and when it can move a truck empty.", article: "the-owners-limits" },
  { id: "reach", word: "Reach", def: `How far your dispatcher can send a truck empty to a pickup. It gets longer for a truck that has sat for ${hours(cfg.bookNow.desperation.idleHours)} without a load.`, article: "the-owners-limits", heading: "reach" },
  { id: "home-region", word: "Home region", def: "How far from home your dispatcher can send a truck. A load is okay if it ends within that distance, or if it ends closer to home than where the truck starts.", article: "the-owners-limits", heading: "home-region" },
  // Docs batch W90: with dispatcher.backhaul on, the box switches on the backhaul rule (standingOrders.ts backhaulOn).
  {
    id: "cheap-way-out",
    word: "Cheap way out",
    def:
      cfg.dispatcher.backhaul?.enabled === true
        ? glossaryHaul(cfg).cheapOut
        : `A box on the dispatcher's sheet. With it checked, a truck can take a load a little under break-even, ${pct(cfg.dispatcher.limits.cheapOutShare)} at most, to get to a busier market. It's for a truck that has been sitting, or one whose driver has been away from home a long time.`,
    article: "the-owners-limits",
    heading: "cheap-way-out",
  },
  { id: "empty-run", word: "Empty run", def: "Driving an idle truck to another market without a load, because you ordered it or because of the home rule. It costs fuel and doesn't pay anything.", article: "the-owners-limits", heading: "notice" },
  { id: "book-now-first", word: "Book now first", def: "Your dispatcher never bids less than a load's Book now price. If a load's Book now price meets your floor, the dispatcher can book it on the spot between rounds.", article: "the-owners-limits", heading: "book-now-first" },
  { id: "fair-turn", word: "Fair turn", def: "When several trucks want the same load in the same minute, the one that has waited longest for a load picks first.", article: "the-owners-limits", heading: "fair-turn" },
  { id: "round-line", word: "Round line", def: "The line under your dispatcher's name after a round it bid in. It tells you what it won, and who took the loads it lost.", article: "the-dispatcher-at-work", heading: "the-round-line" },
  { id: "call-slip", word: "Call slip", def: "The slip for Your call, on the Truck tab. Between rounds, it gives you one decision to make. It shows what the dispatcher plans to do next to one other choice, with a button for each.", article: "the-dispatcher-at-work", heading: "your-call" },
  { id: "call-off", word: "Call off", def: "Canceling the days off you ordered for a driver before they start. If the driver has been out longer than the home rule allows, they're still due to go home.", article: "home-time-rules", heading: "call-off" },
  { id: "cb-radio", word: "CB radio", def: "Citizens band radio, the short-range radio truckers talk on. In LANES, it's the short lines that show up over the map when something happens on the road.", article: "radio-and-news" },
];
