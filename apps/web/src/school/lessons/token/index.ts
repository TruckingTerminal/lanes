import { course } from "../../kit.js";
import { FEES_AND_BURNED_FD } from "./fees-and-burned-fd.js";
import { LAUNCH_DAY } from "./launch-day.js";
import { MILES_AND_THE_AIRDROP } from "./miles-and-the-airdrop.js";
import { SELLING_FD } from "./selling-fd.js";
import { WHAT_FD_IS } from "./what-fd-is.js";
import { WHERE_FD_COMES_FROM } from "./where-fd-comes-from.js";

/** FD as a crypto token: what it is, where it comes from, Miles, the launch, selling it, and what the fees do to it. */
export const TOKEN = course({
  id: "token",
  title: "FD, the token",
  blurb: "What FD is, where it comes from, how Miles help decide who gets some of it, and what changes once it can be sold for dollars.",
  lessons: [WHAT_FD_IS, WHERE_FD_COMES_FROM, MILES_AND_THE_AIRDROP, LAUNCH_DAY, SELLING_FD, FEES_AND_BURNED_FD],
});
