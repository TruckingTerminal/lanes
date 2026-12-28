import { withGrammar } from "./format.js";

/**
 * Where a load leaves you (sitlog.ts): a load bound for a market where few loads leave, and the places the company's own
 * trucks sat a day or more. The board's row foot, the load sheet's line under the route and the city pane's line.
 */
export const LEAVES = withGrammar({
  /** The board row, in the market words' small grey: the same city word "market hot" takes. */
  cold: (city: string) => `${city}: few loads out`,
  /** One spell of a day or more there, its length and the day it began. */
  satOnce: (dur: string, date: string) => `You sat there for ${dur} on ${date}`,
  /** Several: how many, since the first began, and the longest. */
  satMany: (n: number, date: string, dur: string) => `You've sat there ${n} times since ${date}, for ${dur} at the longest`,
  /** The load sheet's line: the destination market's loads per truck last round, then the sat words as a sentence. */
  sheet: (place: string, ratio: string) => `Ends in ${place}: ${ratio} loads per truck there last round.`,
  sheetSat: (sat: string) => `${sat}.`,
  /** The city pane's line. */
  cityOnce: (dur: string, date: string) => `Your trucks sat here for ${dur} on ${date}.`,
  cityMany: (n: number, date: string, dur: string) => `Your trucks have sat here ${n} times since ${date}, for ${dur} at the longest.`,
});
