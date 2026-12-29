import { AHEAD_ON_TODAY } from "../copy-fees.js";
import type { HelpEntry } from "../helplines.js";

/**
 * Julia's help lines for the fees: the notice under the top bar and its sheet (ui/FeeNotice.tsx), the card on Money
 * (ui/FeeCard.tsx) and the Fees page (ui/panels/Fees.tsx). How a line is written: helplines.ts. A press that pays is said
 * plainly, with no aside; a figure comes in as the line's word.
 */
export const HELP_FEES = {
  // --- The notice and its sheet (ui/FeeNotice.tsx) -----------------------------------------------------------------
  "fees.payNow": (usd: string) => `Asks you first, then pays the ${usd} you owe: your FD first, then your wallet's dollars. The stop ends right away.`,
  "fees.payNowUsd": (usd: string) => `Asks you first, then pays the ${usd} you owe with dollars from your wallet. The stop ends right away.`,
  "fees.payWind": (usd: string) => `Asks you first, then pays the ${usd} from your brokerage's FD or your wallet, never from the company being liquidated.`,
  "fees.payWeek": (usd: string) => `Asks you first, then pays ${usd} as credit. ${AHEAD_ON_TODAY}`,
  "fees.comeBack": (usd: string) => `Asks you first, then brings the company back for ${usd}: its unpaid weeks, plus interest. It still owes its debts.`,
  "fees.more": "Opens the rest: what's stopped or lost, what's still running, what a close takes, and where you can get the money.",
  "fees.moreWind": "Opens the rest: what's due, what pays it, and what happens next.",
  "fees.raise": "Opens the Fees page to the places you can get your own money from: how much each one brings, and when, if it takes time.",
  "fees.load": "Opens Loads, where you can pick work that earns the money for the bill. Opening it doesn't book or cost anything.",
  "fees.fold": "Opens or closes this part of the sheet. It only shows you text. No money moves.",
  "fees.see": "Opens the Fees page: this week's bill, when it's due, your credit, how to pay ahead and what happens if you don't pay a fee.",

  // --- Where the money can come from, on the stopped sheet and the Fees page (ui/FeeNotice.tsx MoneyFrom) -------------
  "fees.fromReserve": "Opens the Reserve's withdrawal sheet on Money. What you take out reaches your cash at the start of the next day, ready for the fee.",
  "fees.fromInvoices": "Opens your invoices on Money, where you can cash any of them now for a fee. The FD lands in your cash today.",
  "fees.fromCashouts": "Opens your waiting cash-outs on Money. Taking them back returns the FD to your cash, minus the burn shown there.",
  "fees.fromBuy": "Opens the FD exchange on Money, where you can buy FD with your dollars. It goes to your cash, so it's there for the bill.",
  "fees.fromBrokerage": "Opens Move money on Money, so you can move your brokerage's cash to the carrier that owes the fee.",
  "fees.fromStake": (burn: string) => `Opens your stake on Finance. You can have it in cash right now with ${burn} burned. The usual way takes longer.`,
  "fees.fromAirdrop": "Opens the FD exchange on Money, where you can claim the rest of your airdrop into your cash now. Claiming early gives up part of it.",
  // --- The card on Money (ui/FeeCard.tsx) ---------------------------------------------------------------------------
  "fees.card": "Opens the Fees page, where you'll see the whole bill, the day it's due and the ways to pay it.",

  // --- The Fees page (ui/panels/Fees.tsx) ---------------------------------------------------------------------------
  "fees.cashOn": "Lets each bill take whatever your credit doesn't cover from the company's cash. Turning this on doesn't move any money.",
  "fees.cashOff": "Moves no money. Bills past your credit will stop the company at midnight until you press Pay. Paying in FD takes the company's cash first.",
  "fees.weeks": (n: string) => `Picks ${n} to pay ahead. You'll see the price and the FD it takes below before you pay anything.`,
  "fees.ahead": (usd: string) => `Asks you first, then pays ${usd} ahead as credit. Each bill uses the credit first. You can't get a refund on it.`,
  "fees.payIn.fd": "Pays fees in FD from your account, at today's price. If you're short on FD, a bill that's due takes the rest from your wallet's dollars.",
  "fees.payIn.usd": "Pays fees with your dollars instead. The dollar amount shown is what leaves your wallet.",
} satisfies Record<string, HelpEntry>;
