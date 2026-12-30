import type { ActionResult, Company, GameEvent, World } from "@lanes/engine";
import type { ActRecord, EarlyStamp, LiveAction, Report } from "../live.js";

/**
 * A shared world as the page's screens use it: the world, the player's companies in it, its clock and its orders. live.ts
 * LiveWorld fits it as it stands. The screens read a session through this and nothing under it.
 *
 * A record's `s` names an order: `submit` settles with it, `pending` lists it until the world has the order, and
 * `onOwnResult` gives the engine's answer to it.
 */
export interface LiveSession {
  readonly kind: "live";
  /** The world on this page. A session may put another in its place when it rebuilds, so it is read afresh each time. */
  readonly w: World;

  /** The company in view (what the screens show and orders act for), the player's carrier, and its brokerage once formed. */
  readonly player: Company | null;
  readonly carrier: Company | null;
  readonly brokerage: Company | null;
  /** Which of the two is in view. The screens set it; it changes nothing in the world. */
  inView: "carrier" | "brokerage";

  /** True while the page is catching up with the clock rather than keeping up with it. */
  readonly replaying: boolean;
  /** This page may send the player's orders. */
  readonly writer: boolean;
  /** Why it may or may not: this page has the company, another does, this viewer can't, or neither is settled yet. */
  readonly lease: "held" | "busy" | "denied" | "none";
  /** The page's world has to be computed again (`rebuild`); quietly, when nothing is to be said of it. */
  readonly needRebuild: boolean;
  readonly quietRebuild: boolean;
  /** Set once the world can't go on: the game minute it stopped at and why. `reload`: opening the page again may clear it. */
  readonly broken: { at: number; reason: string; reload?: boolean } | null;
  /** Orders that arrived stamped in the past, for the world's owner; empty where that can't happen. */
  readonly earlyStamps: readonly EarlyStamp[];

  /** The game minute now, by the shared clock, and the real milliseconds until a game minute. */
  gameMinute(): number;
  msUntil(gameMin: number): number;

  /** The player's orders sent and not yet in the world. */
  pending(): ActRecord[];
  /** Runs the world on for at most `budgetMs`. True once it has caught up. */
  advance(budgetMs: number): boolean;
  /** Computes the world again; `onProgress` hears how far it is, from 0 to 1. */
  rebuild(onProgress?: (share: number) => void): Promise<void>;
  /** Sends an order for the company in view, or for the one named. Rejects, with words for the player, when it can't be sent. */
  submit(a: LiveAction, as?: "brokerage" | "carrier"): Promise<ActRecord>;
  /** Makes this page the one that sends the player's orders. False when it can't be. */
  retakeLease(): Promise<boolean>;
  /** Sends the player's report of a bug or an idea. */
  report(r: Omit<Report, "acts" | "ruleset">): Promise<void>;

  /** Hears the world's events in play. */
  onEvent(fn: (e: GameEvent) => void): void;
  /** Hears the events of a catch-up, for the page's own records. */
  onReplayed: ((w: World, e: GameEvent) => void) | null;
  /** Sees the world after every hour it steps, a catch-up's too. It only reads. */
  onHour: ((w: World) => void) | null;
  /** The engine's answer to one of this player's orders. */
  onOwnResult: ((r: ActRecord, res: ActionResult) => void) | null;
  /** A company joined the world: its player and the company. */
  onJoin: ((player: string, c: Company) => void) | null;

  /** Ends the session: it hears and sends nothing more. */
  close(): void;
}
