import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for LANES Pro: its doors in the menu and on More, the Pro page (ui/pro/ProPage.tsx), and what Pro has on
 * other screens: the fold and the row (ui/pro/ProFold.tsx, LockedRow.tsx), the log's pick of a truck, the cash line, and the
 * two folds' pickers and figures (MarketsPro.tsx, BidsPro.tsx). How a line is written: helplines.ts. A press
 * that pays is said plainly, with no aside; a figure comes in as the line's word.
 */
export const HELP_PRO = {
  "pro.door": "Opens the Pro page: what's in LANES Pro, what it costs, and when yours ends. You can look around for free.",
  "pro.pay": (cost: string) => `Asks you first, with the cost and the day Pro ends. If you say yes, it pays ${cost} from the company's cash for this week.`,
  "pro.hand": "Switches Pro on or off in this test world, for free. Flip it to see the game both ways.",
  "pro.see": "Opens the Pro page, which shows what's in Pro and what it costs. Back brings you right back to this spot.",
  "pro.didTruck": "Shows the notes about one truck at a time. Choose All trucks to see the whole log again.",
  "pro.cash": "Your cash at the end of each day, as far back as the line goes.",
  "pro.city": "Picks the city these figures are for, and marks it on the map.",
  "pro.rate": "The average price loads out of this city were first posted at. Tap to see how it's counted.",
  "pro.ratio": "Loads for each truck looking here. Above 1, there's more freight than trucks. Tap to see how it's counted.",
  "pro.way": "Which way loads per truck have been going here lately. Tap to see how I decide.",
  "pro.laneRate": "What loads on this lane went for, on average. Tap to see which days count.",
  "pro.round": "How many of your bids won at this round. Tap to see how a round picks its winners.",
  "pro.older": "Shows the rounds before these.",
  "pro.newer": "Goes back toward your newest rounds.",
  "pro.span": (n) => `Counts your bids over the last ${n} game days.`,
  "pro.win": "How often a bid won when its truck was still free to take the load. Tap to see what counts.",
  "pro.fold": (title: string) => `Opens or closes ${title}. This one comes with Pro, and looking at it never changes anything in the game.`,
} satisfies Record<string, HelpEntry>;
