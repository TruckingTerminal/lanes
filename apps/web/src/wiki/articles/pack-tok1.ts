import type { ArticleSource } from "../kit.js";
import burnedFdAndBuybacks from "./money/burned-fd-and-buybacks.js";
import buyingAndSellingFd from "./money/buying-and-selling-fd.js";
import miles from "./money/miles.js";
import theToken from "./money/the-token.js";
import whereFdGoes from "./money/where-fd-goes.js";

/**
 * Pack TOK1 (round tok1, 2026-12-29): FD as the game's crypto token, in the money section. F1, where FD comes from and goes;
 * F11, Miles; F12, the token and its launch; X8, buying and selling FD; X9, burned FD and buybacks. Figures: wiki/tokenfacts.ts.
 */
export const PACK_TOK1: ArticleSource[] = [whereFdGoes, miles, theToken, buyingAndSellingFd, burnedFdAndBuybacks];
