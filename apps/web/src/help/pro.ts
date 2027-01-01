import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for LANES Pro: its doors in the menu and on More, the Pro page (ui/pro/ProPage.tsx), and what Pro has on
 * other screens: the fold and the row (ui/pro/ProFold.tsx, LockedRow.tsx), the log's pick of a truck and the cash line. How a line is written: helplines.ts. A press
 * that pays is said plainly, with no aside; a figure comes in as the line's word.
 */
export const HELP_PRO = {
  "pro.door": "Opens the Pro page: what's in LANES Pro, what it costs, and when yours ends. You can look around for free.",
  "pro.pay": (cost: string) => `Asks you first, with the cost and the day Pro ends. If you say yes, it pays ${cost} from the company's cash for this week.`,
  "pro.hand": "Switches Pro on or off in this test world, for free. Flip it to see the game both ways.",
  "pro.see": "Opens the Pro page, which shows what's in Pro and what it costs. Back brings you right back to this spot.",
  "pro.didTruck": "Shows the notes about one truck at a time. Choose All trucks to see the whole log again.",
  "pro.cash": "Your cash at the end of each day, as far back as the line goes.",
  "pro.fold": (title: string) => `Opens or closes ${title}. This one comes with Pro, and looking at it never changes anything in the game.`,
} satisfies Record<string, HelpEntry>;
