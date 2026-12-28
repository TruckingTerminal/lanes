import { course } from "../../kit.js";
import { FILING_YOUR_AUTHORITY } from "./filing-your-authority.js";
import { IF_A_FEE_GOES_UNPAID } from "./if-a-fee-goes-unpaid.js";
import { PAYING_THE_FEE } from "./paying-the-fee.js";
import { THE_MONEY_TAB } from "./the-money-tab.js";
import { THE_WEEKLY_FEE } from "./the-weekly-fee.js";

/** The Money course: reading the Money tab, and the company's own fees from the first bill to the authority. Lessons in the order taken. */
export const MONEY = course({
  id: "money",
  title: "Money",
  blurb: "What you have, what you're owed and what's due, and the one weekly bill you never want to miss.",
  lessons: [THE_MONEY_TAB, THE_WEEKLY_FEE, PAYING_THE_FEE, IF_A_FEE_GOES_UNPAID, FILING_YOUR_AUTHORITY],
});
