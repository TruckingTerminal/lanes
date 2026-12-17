import { bumpData, S } from "./state.js";

/**
 * The round's results for bids by hand (S5), one card at a time: a result that arrives before the one standing was seen
 * waits behind it, and the card says how many more there are; OK or "Next result" shows the next. Page memory, as the
 * result card is.
 */
type Result = NonNullable<(typeof S)["result"]>;
const queue: Result[] = [];

/**
 * A result arrives: while the one standing is unseen and from the same round (`at`), it waits behind it; otherwise it
 * takes the card's place, and what waited goes (a replay's or an earlier round's results are not news).
 */
export function pushResult(r: Result): void {
  if (S.result && !S.result.seen && S.result.at === r.at) {
    queue.push(r);
    return;
  }
  queue.length = 0;
  S.result = r;
}
/** How many results wait behind the one standing. */
export const resultsWaiting = (): number => queue.length;
/** The next result in the card's place, or none. */
export function nextResult(): void {
  S.result = queue.shift() ?? null;
  bumpData();
}
/** A new bid closes the results (as the card did before). */
export function dropResults(): void {
  queue.length = 0;
}
