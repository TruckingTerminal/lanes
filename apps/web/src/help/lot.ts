import type { HelpEntry } from "../helplines.js";

/** Julia's help lines for the used lot's falling prices and the truck limit before filing (ui/panels/Showroom.tsx). How a line is written: helplines.ts. */
export const HELP_LOT = {
  // --- The lot's listings (Showroom.tsx LotBar, ShutLine) -----------------------------------------------------------
  "lot.sortPrice": "Puts the lowest price first. It's the bargain hunter's view of the lot.",
  "lot.sortDrop": "Puts the trucks about to leave the lot first, then the ones that will be cheapest after the next price drop.",
  "lot.fileDoor": (n: string) => `Opens the Fees page, where you can file your authority. Filing costs a fee and lifts the ${n}-truck limit.`,
} satisfies Record<string, HelpEntry>;
