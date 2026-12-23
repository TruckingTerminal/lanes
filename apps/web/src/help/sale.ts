import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for selling FD under the fees (ui/FdSale.tsx): filing authority, the allowance, the sale's quote and
 * the haulers' pot. How a line is written: helplines.ts. Where a press spends money or can't be undone, no aside.
 */
export const HELP_SALE = {
  "sale.field": "Type how much FD to sell. The fee and what lands show below as you type, before anything is sent.",
  "sale.sellUnfiled": "Selling waits for your authority. Press it and I'll show you where to file and what it costs today.",
  "sale.fileDoor": "Opens the Fees page at your authority: today's price, what filing changes and its button. Nothing is paid yet.",
  "sale.fit": "Sets the amount to your allowance, so the whole sale pays the normal fee and none of it the high one.",
  "sale.file": "Files your authority and pays its fee in FD, the sum on the button. I ask once first; it can't be undone.",
  "sale.fileUsd": "Files your authority and pays its fee from your dollars, the sum on the button. I ask once first; it can't be undone.",
  "sale.howFold": "Opens how loaded miles earn your allowance, and how far up the ramp your trucks have climbed.",
  "sale.potFold": "Opens the haulers' pot: what fills it, the rate it pays a loaded mile, and what your trucks drew from it.",
} satisfies Record<string, HelpEntry>;
