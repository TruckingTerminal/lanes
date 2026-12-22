/**
 * The round's one line (roundresult.ts roundLine): what the dispatcher's bids at the last board round won and lost, with
 * the carrier that took a load named, and how often that carrier has lately. Every figure is the dispatcher's log's own:
 * the rates as the log keeps them, the profit the entry's.
 */
export const ROUNDLINE = {
  /** Every bid of the round won, two or more. `hh`, the round's hour. */
  allWon: (hh: string, n: number) => `${hh} round: won ${n} of ${n}.`,
  /** The one bid of the round won: its lane, rate and profit, signed ("+228"); null, a profit that rounds to 0. */
  oneWon: (hh: string, lane: string, rate: string, profit: string | null) => `${hh} round: won ${lane} at ${rate}/mi, ${profit ?? "no profit"}.`,
  /** A load another carrier took: the one with the most profit at stake, their rate and the dispatcher's. */
  lostTo: (hh: string, won: number, n: number, who: string, lane: string, theirs: string, ours: string) =>
    `${hh} round: won ${won} of ${n}. ${who} took ${lane} at ${theirs}; your dispatcher bid ${ours}.`,
  /** A load no carrier took at the round (the log keeps no winner). */
  open: (hh: string, won: number, n: number, lane: string) => `${hh} round: won ${won} of ${n}. No carrier took ${lane} at the round.`,
  /** Under the toast: a carrier that has taken two or more loads the dispatcher bid on within the log's days. */
  taker: (who: string, n: number, since: string) => `${who} has taken ${n} loads you bid on since ${since}.`,
  /** On Ranks, the kept rival's line: the loads it took from the player's bids, and the newest one's lane where kept. */
  ranksMany: (n: number, since: string, from: string | null, to: string | null) => `Took ${n} loads you bid on since ${since}${from && to ? `, the last ${from} to ${to}` : ""}.`,
  /** On Ranks, one load: as the line read before. */
  ranksOne: (date: string, from: string | null, to: string | null) => `Took a load you bid on${from && to ? `, ${from} to ${to}` : ""}, ${date}.`,
};
