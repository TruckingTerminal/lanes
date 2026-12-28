import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for selling FD under the fees (ui/FdSale.tsx): filing authority, the allowance, the sale's quote and
 * the haulers' pot. How a line is written: helplines.ts. Where a press spends money or can't be undone, no aside.
 */
export const HELP_SALE = {
  "sale.field": "Type how much FD you want to sell. You'll see the fee and what you'd get below as you type, before you send anything.",
  "sale.sellUnfiled": "You can't sell until you file your authority. Press this and I'll show you where to file and what it costs today.",
  "sale.fileDoor": "Opens the Fees page to your authority: today's price, what changes when you file, and the button to do it. You don't pay yet.",
  "sale.fit": "Sets the amount to your allowance, so the whole sale pays the normal fee and none of it pays the high one.",
  "sale.file": "Files your authority and pays its fee in FD, for the amount on the button. I'll check with you first. You can't undo this.",
  "sale.fileUsd": "Files your authority and pays its fee from your dollars, for the amount on the button. I'll check with you first. You can't undo this.",
  "sale.howFold": "Shows how loaded miles earn your allowance, and how far up the ramp your trucks have climbed.",
  "sale.potFold": "Opens the haulers' pot: what fills it, what it pays per loaded mile, and what your trucks have made from it.",
} satisfies Record<string, HelpEntry>;
