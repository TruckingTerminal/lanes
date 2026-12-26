import type { ArticleSource } from "../kit.js";
import prepaying from "./money/prepaying.js";
import sellingFdAndTheAllowance from "./money/selling-fd-and-the-allowance.js";
import theWeeklyFeeAndAuthorityFee from "./money/the-weekly-fee-and-authority-fee.js";
import whenAFeeGoesUnpaid from "./money/when-a-fee-goes-unpaid.js";

/**
 * Pack W93 (docs batch W93): the company fees, in the money section. X1, the weekly fee and the authority fee; X2, when a
 * fee goes unpaid; X3, paying fees ahead (token.fees, engine fees.ts); and X7, the allowance on FD sold and the haulers'
 * pot (token.exchange.allowance, engine allowance.ts). With the switches off each says so and stays short.
 */
export const PACK_W93: ArticleSource[] = [theWeeklyFeeAndAuthorityFee, prepaying, whenAFeeGoesUnpaid, sellingFdAndTheAllowance];
