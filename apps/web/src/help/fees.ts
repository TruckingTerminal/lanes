import { AHEAD_ON_TODAY } from "../copy-fees.js";
import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for the fees: the notice under the top bar and its sheet (ui/FeeNotice.tsx), the card on Money
 * (ui/FeeCard.tsx) and the Fees page (ui/panels/Fees.tsx). How a line is written: helplines.ts. A press that pays is said
 * plainly, with no aside; a figure comes in as the line's word.
 */
export const HELP_FEES = {
  // --- The notice and its sheet (ui/FeeNotice.tsx) -----------------------------------------------------------------
  "fees.payNow": (usd: string) => `Asks once, then pays the ${usd} due: your FD first, dollars from your wallet for the rest. The stop ends at once.`,
  "fees.payNowUsd": (usd: string) => `Asks once, then pays the ${usd} due from your wallet's dollars. The stop ends at once.`,
  "fees.payWind": (usd: string) => `Asks once, then pays the ${usd} due from your brokerage's FD or your wallet, never from the company being wound up.`,
  "fees.payWeek": (usd: string) => `Asks once, then pays ${usd} as credit. ${AHEAD_ON_TODAY}`,
  "fees.comeBack": (usd: string) => `Asks once, then brings the company back for ${usd}: the weeks it left unpaid, with interest. What it owes stays owed.`,
  "fees.more": "Opens the rest: what is stopped or lost, what still runs, what a close takes, and where money can come from.",
  "fees.moreWind": "Opens the rest: what is due, what pays it, and what comes next.",
  "fees.raise": "Opens the Fees page at the places your own money can come from, each with what it would bring, and when if it takes time.",
  "fees.load": "Opens Loads, where you pick the work that earns the bill's money. Opening it books nothing and costs nothing.",
  "fees.fold": "Opens or closes this part of the sheet. It only shows words; no money moves.",
  "fees.see": "Opens the Fees page: this week's bill, when it's due, your credit, paying ahead and what happens if a fee waits.",

  // --- Where the money can come from, on the stopped sheet and the Fees page (ui/FeeNotice.tsx MoneyFrom) -------------
  "fees.fromReserve": "Opens the Reserve's withdraw sheet on Money. What you take out reaches your cash as the next day begins, ready for the fee.",
  "fees.fromInvoices": "Opens your invoices on Money, where each can be cashed now for a fee. The FD lands in your cash today.",
  "fees.fromCashouts": "Opens your waiting cash-outs on Money. Taking them back returns the FD to your cash, less the burn it says.",
  "fees.fromBuy": "Opens the FD exchange on Money, where your dollars buy FD for your cash, so the bill finds it there.",
  "fees.fromBrokerage": "Opens Move money on Money, so your brokerage's cash can come over to the carrier that owes the fee.",
  "fees.fromStake": (burn: string) => `Opens your stake on Finance. Taken back now it's in your cash at once, with ${burn} burned; the usual way takes longer.`,
  "fees.fromAirdrop": "Opens the FD exchange on Money, where the rest of your airdrop can be claimed now into your cash. Claiming early gives up a share of it.",
  // --- The card on Money (ui/FeeCard.tsx) ---------------------------------------------------------------------------
  "fees.card": "Opens the Fees page, with the whole bill laid out, the day it falls due and the ways to pay it.",

  // --- The Fees page (ui/panels/Fees.tsx) ---------------------------------------------------------------------------
  "fees.cashOn": "Lets each bill take what credit doesn't cover from the company's cash. It moves no money itself.",
  "fees.cashOff": "Moves no money. A bill past your credit then stops the company at midnight until you press Pay. In FD, that takes the company's cash first.",
  "fees.weeks": (n: string) => `Picks ${n} to pay ahead. The price and the FD for it show below before anything is paid.`,
  "fees.ahead": (usd: string) => `Asks once, then pays ${usd} of weeks ahead as credit. Each bill draws on it first. Credit isn't refunded.`,
  "fees.payIn.fd": "Pays fees in FD at today's price, from your account. Short of FD, a bill due takes the rest from your wallet's dollars.",
  "fees.payIn.usd": "Pays fees from your dollars instead. The dollar figure is what leaves your wallet.",
} satisfies Record<string, HelpEntry>;
