import { AHEAD_ON_TODAY } from "../copy-fees.js";
import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for the fees: the notice under the top bar and its sheet (ui/FeeNotice.tsx), the card on Money
 * (ui/FeeCard.tsx) and the Fees page (ui/panels/Fees.tsx). How a line is written: helplines.ts. A press that pays is said
 * plainly, with no aside; a figure comes in as the line's word.
 */
export const HELP_FEES = {
  // --- The notice and its sheet (ui/FeeNotice.tsx) -----------------------------------------------------------------
  "fees.payNow": (usd: string) => `Pays the fee that's due, ${usd}, in FD at today's price. Your company starts again at once. It can't be undone.`,
  "fees.payNowUsd": (usd: string) => `Pays the fee that's due, ${usd}, from your dollars. Your company starts again at once. It can't be undone.`,
  "fees.payWeek": (usd: string) => `Pays a week ahead as credit, ${usd}. ${AHEAD_ON_TODAY}`,
  "fees.comeBack": (usd: string) => `Asks once, then brings the company back for ${usd}: the weeks it left unpaid, with interest. What it owes stays owed.`,
  "fees.buyBack": "Opens the FD exchange on Money. Buy what the way back needs and come back the same day; what's left unused that day is lost.",
  "fees.see": "Opens the Fees page: this week's bill, when it's due, your credit, paying ahead and what happens if a fee waits.",

  // --- Where the money can come from, on the stopped sheet and the Fees page (ui/FeeNotice.tsx MoneyFrom) -------------
  "fees.fromReserve": "Opens the Reserve's withdraw sheet on Money. What you take out reaches your cash at the end of the next day; pay the fee once it lands.",
  "fees.fromInvoices": "Opens your invoices on Money, where each can be cashed now for a fee. The FD lands in your cash today.",
  "fees.fromCashouts": "Opens your waiting cash-outs on Money. Taking them back returns the FD to your cash, less the burn it says.",
  "fees.fromBuy": "Opens the FD exchange on Money, where your dollars buy FD for your cash. Then the fee can be paid in FD.",
  "fees.fromBrokerage": "Opens Move money on Money, so your brokerage's cash can come over to the carrier that owes the fee.",
  "fees.fromStake": (burn: string) => `Opens your stake on Finance. Only taking it back now arrives in time for the fee, with ${burn} burned.`,
  "fees.fromAirdrop": "Opens the FD exchange on Money, where the rest of your airdrop can be claimed now, less its haircut, into your cash.",
  // --- The card on Money (ui/FeeCard.tsx) ---------------------------------------------------------------------------
  "fees.card": "Opens the Fees page, with the whole bill laid out and the ways to pay. No surprises; I don't like them either.",

  // --- The Fees page (ui/panels/Fees.tsx) ---------------------------------------------------------------------------
  "fees.weeks": (n: string) => `Picks ${n} to pay ahead. The price and the FD for it show below before anything is paid.`,
  "fees.ahead": (usd: string) => `Asks once, then pays ${usd} of weeks ahead as credit. Each bill draws on it first. Credit isn't refunded.`,
  "fees.payIn.fd": "Pays fees in FD at today's price. The FD figure beside each sum is what leaves your account.",
  "fees.payIn.usd": "Pays fees from your dollars instead. The dollar figure is what leaves your wallet.",
} satisfies Record<string, HelpEntry>;
