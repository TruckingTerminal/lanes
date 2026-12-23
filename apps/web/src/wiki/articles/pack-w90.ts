import type { ArticleSource } from "../kit.js";
import headhaulsAndBackhauls from "./market/headhauls-and-backhauls.js";

/**
 * Pack W90 (docs batch W90): M18, "Headhauls, backhauls and the way out of a slow town", in the market section after
 * M17. Its worked example (wiki/slowtown.ts) is shared with the School's lesson "The way out of a slow town".
 */
export const PACK_W90: ArticleSource[] = [headhaulsAndBackhauls];
