import { BUDGET, type LiveAction } from "../../../web/src/live.js";

/**
 * How many orders an account may give: live.ts BUDGET's numbers in a game day (all of them, the lists of standing orders
 * among them, and the joins), and PER_MINUTE in a real minute. Every order that went into the world's list counts, one the
 * engine refused too. An order's length is wire.ts checkOrder's.
 */

/** The most orders of one account in a real minute. */
export const PER_MINUTE = 60;
const MINUTE_MS = 60_000;

/** An account's orders in the game day so far. */
export interface DayCount {
  all: number;
  lists: number;
  joins: number;
}

export interface Limits {
  /** Why this order of the account goes no further, or null when it may. */
  over(account: number, a: LiveAction, nowMs: number): string | null;
  /** The order went into the list. */
  took(account: number, a: LiveAction, nowMs: number): void;
  /** The game day's counts start again: each is read anew at its account's next order. */
  newDay(): void;
}

/** `today`: an account's orders since the game day began, from the list, so the counts are the same after a restart. */
export function limits(today: (account: number) => DayCount): Limits {
  const days = new Map<number, DayCount>();
  /** The real times of each account's orders in the last minute. */
  const minutes = new Map<number, number[]>();

  const dayOf = (account: number): DayCount => {
    let n = days.get(account);
    if (!n) days.set(account, (n = { ...today(account) }));
    return n;
  };
  /** Only the last minute's: neither older ones, nor ones ahead of a clock that was set back. */
  const recent = (account: number, nowMs: number): number[] => (minutes.get(account) ?? []).filter((t) => t <= nowMs && nowMs - t < MINUTE_MS);

  return {
    over: (account, a, nowMs) => {
      const n = dayOf(account);
      if (n.all >= BUDGET.perDay) return `you've sent ${BUDGET.perDay.toLocaleString("en-US")} orders today, and that's the most one player can send in a game day. You can send more after midnight, game time.`;
      if (a.type === "set_standing_orders" && n.lists >= BUDGET.lists) return `you've changed your standing orders ${BUDGET.lists} times today, and that's the most in one game day. You can change them again after midnight, game time.`;
      if (a.type === "join" && n.joins >= BUDGET.joins) return `you've tried to start a company ${BUDGET.joins} times today, and that's the most in one game day. You can try again after midnight, game time.`;
      if (recent(account, nowMs).length >= PER_MINUTE) return `you've sent ${PER_MINUTE} orders in the last minute, and that's the most the game takes from one player. Wait a moment, and then send this one again.`;
      return null;
    },
    took: (account, a, nowMs) => {
      const n = days.get(account); // with no count yet, the list has it, this order among them
      if (n) {
        n.all++;
        if (a.type === "set_standing_orders") n.lists++;
        if (a.type === "join") n.joins++;
      }
      minutes.set(account, [...recent(account, nowMs), nowMs]);
    },
    newDay: () => days.clear(),
  };
}
