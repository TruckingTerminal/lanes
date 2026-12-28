import { course } from "../../kit.js";
import { BOOK_OR_BID } from "./book-or-bid.js";
import { BREAK_EVEN } from "./break-even.js";
import { BROKERS_AND_VETTING } from "./brokers-and-vetting.js";
import { CONTRACTS } from "./contracts.js";
import { DOCKS } from "./docks.js";
import { RATES_AND_THE_LENS } from "./rates-and-the-lens.js";
import { RELOAD_ODDS } from "./reload-odds.js";
import { SEASONS_AND_CYCLES } from "./seasons-and-cycles.js";
import { STANDING } from "./standing.js";
import { THE_ROUND } from "./the-round.js";
import { THE_WAY_OUT } from "./the-way-out.js";
import { WINDOWS_AND_CLAIMS } from "./windows-and-claims.js";

/** The second course: the market. How sealed bids clear, what a load really costs, when to wait and when to take. */
export const MARKET = course({
  id: "market",
  title: "The market",
  blurb: "How bids clear, what a load really costs you, when to wait and when to take one, and the shippers, seasons and docks behind every load.",
  lessons: [THE_ROUND, BREAK_EVEN, BOOK_OR_BID, RELOAD_ODDS, THE_WAY_OUT, SEASONS_AND_CYCLES, RATES_AND_THE_LENS, WINDOWS_AND_CLAIMS, DOCKS, BROKERS_AND_VETTING, CONTRACTS, STANDING],
});
