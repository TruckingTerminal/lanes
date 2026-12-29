import { tabLocked } from "../../../tutorial.js";
import type { Ctx, Opener } from "../../kit.js";
import { go } from "../../kit.js";

/**
 * What the token's lessons share: the opener of Money's token section, and what a step says when its place there isn't on
 * screen. Whether the world has launched its token, and has the fees and the allowance, is feewords.ts's to say.
 */

/** Money's front with the token section open, only where `can` holds: elsewhere the step says at once why it isn't there. */
export const tokenSection = (id: string, can: (x: Ctx) => boolean): Opener => {
  const o = go.fees("front", "money.tokenFold");
  return { ...o, id: `token:${id}`, open: (x) => can(x) && o.open(x) };
};

/** What a step on Money says where its control isn't on screen: what comes first (a company, a first load), then what the place is. */
export const onMoneyLater =
  (what: string | ((x: Ctx) => string)) =>
  (x: Ctx): string => {
    const words = typeof what === "string" ? what : what(x);
    if (!x.w || !x.c) return `You'll get Money along with your company. ${words}`;
    return tabLocked(x.w, x.c, "money") ? `Money opens once you've booked or bid on your first load. ${words}` : words;
  };
