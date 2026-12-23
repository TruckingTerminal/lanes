import type { HelpEntry } from "../helplines.js";

/** Julia's help lines for the used lot's falling prices and the truck limit before filing (ui/panels/Showroom.tsx). How a line is written: helplines.ts. */
export const HELP_LOT = {
  // --- The lot's listings (Showroom.tsx LotBar, ShutLine) -----------------------------------------------------------
  "lot.sortPrice": "Puts the cheapest ask first. The bargain hunter's view of the lot.",
  "lot.sortDrop": "Puts first the trucks about to leave the lot, then the cheapest after the next drop. For the patient ones.",
  "lot.fileDoor": (n: string) => `Opens the Fees page, where you file your authority. Filing pays its fee and lifts the ${n}-truck limit.`,
} satisfies Record<string, HelpEntry>;
