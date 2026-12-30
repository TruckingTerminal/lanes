import type { PlayerId } from "../../../web/src/shared/wire.js";

/**
 * Who may play. An account is one invited person. An invite's code and a session's token are given out once, as this
 * interface returns them; only their hashes are kept.
 */

export type AccountStatus = "active" | "suspended";

/** Why a code doesn't sign anyone in: no such code, used once already, past its days, or its account is suspended. */
export type InviteRefusal = "unknown" | "used" | "expired" | "suspended";

/** An account as its owner's list shows it. */
export interface AccountRow {
  account: number;
  /** The owner's own note of who it is. */
  label: string;
  status: AccountStatus;
  /** Why it was suspended; null while it is active. */
  why: string | null;
  madeMs: number;
  /** When one of its sessions was last used; null before the first. */
  seenMs: number | null;
  /** How many of its sessions are signed in. */
  sessions: number;
  /** The version of the terms it accepted; null for none. */
  terms: string | null;
}

/** What a session's token is good for now (Accounts.session). */
export type SessionNow = { status: "active"; account: number } | { status: "suspended"; account?: undefined } | null;

export interface Accounts {
  /** A new invite: for a new account named `label`, or for `account`, another way in to one there is. `days`: how long it is good for. */
  invite(o: { label: string; days?: number; account?: number }): { code: string; expiresMs: number };
  /**
   * Uses an invite's code, once: a session's token and its account, or why not. `terms`: the version of the terms the player
   * accepted with it, which the account then has; without it the account keeps the one it had.
   */
  redeem(code: string, terms?: string): { token: string; caller: { account: number } } | { refused: InviteRefusal };
  /** Ends the days of an account's unused invites, whose codes read "expired" from then on; how many there were. */
  cancelInvites(account: number): number;
  /**
   * Who a session's token is for; null for a token that is no session or one that ended. One that ended because its account was
   * suspended says so until the account is restored. It names no account: there is nobody in it who may play.
   */
  session(token: string): SessionNow;
  /** The same for many tokens at once, in their order. What is written of their last use is one write for all of them. */
  sessions(tokens: readonly string[]): SessionNow[];
  /** Ends one session. A token that is none is no error. */
  signOut(token: string): void;
  /** Ends every session of an account, which stays as it is. */
  signOutAll(account: number): void;
  /** Suspends an account and ends its sessions; `restore` lets it in again, by a new invite. */
  suspend(account: number, why: string): void;
  restore(account: number): void;
  /** The account's player in a world: a random id, made the first time it is asked for and the same from then on. */
  playerIn(world: string, account: number): PlayerId;
  list(): AccountRow[];
  close(): void;
}
