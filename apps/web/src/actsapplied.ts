/**
 * Page batch P23, item 2: how many actions the page has applied to a world (game.ts TestGame.act, for the test world and its
 * restore; live.ts LiveWorld's apply, for the live world). The readings the page keeps for the game minute are dropped when
 * it has moved: an action inside the minute (an order saved, days off ordered or called off, a hand bid placed or replaced,
 * a load booked by hand) changes what they read while the clock stands on the minute. The live world's clock stands on the
 * hour's minute while the orders stamped inside that hour apply, so it counts there too.
 */
let applied = 0;

/** The count so far; a kept reading holds the count it was read at. */
export const actsApplied = (): number => applied;

/** Called once for each action applied to a world, whether the engine took it or refused it. */
export function noteActApplied(): void {
  applied++;
}
