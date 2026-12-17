/**
 * A test world's copies of itself in this browser, so Continue opens it without replaying it from the first day. The saved
 * log (state.ts persistTest) stays the truth: a copy is the world as it stood after the log's first orders, with the page's
 * own notes (cuts.ts localExtras), and a restore takes the newest copy of the same world (the log's identity, both builds)
 * whose orders are still the log's first ones, then replays the rest of the log as a restore from the first day would. Any
 * doubt passes to the next older copy, then to the first day. Kept in IndexedDB beside the live page's local cuts, gzipped,
 * a few per world; every call fails soft, so a browser without storage opens its world as before.
 */

import { decodeWorld, encodeWorld } from "@lanes/engine";
import { idbCuts, localExtras, NOTES_BUILD, REPLAY_BUILD, restoreCutExtras, sha256, type CutHead, type CutStore, type LocalExtras, type TestCopyHead } from "./cuts.js";
import { newWorld, type TestGame, type TestLog, type TestStart } from "./game.js";

/** How many copies of a test world a browser keeps. */
export const TEST_COPIES_KEPT = 3;
/** The store's world for every test copy: one browser profile holds one test world (state.ts). */
const WORLD = "test";

/** What makes two logs one world: the seed, the rules, the warm start, the company's name, start, hub and look. */
export const logIdentity = (log: Pick<TestLog, "seed" | "ruleset" | "warm" | "name" | "start" | "hub" | "look">): string =>
  JSON.stringify([log.seed, log.ruleset ?? "", log.warm ?? 0, log.name, log.start, log.hub, log.look ?? "m"]);

/** The orders as a copy's digest reads them: the log's first `n`, as text. */
const actsText = (acts: TestLog["acts"], n: number): string => JSON.stringify(acts.slice(0, n));

/** The page's store of test copies (its own IndexedDB database, apart from the live page's cuts). */
export const testCopyStore = (): CutStore => idbCuts("lanes.testcuts.v1");

/** A copy taken and not yet written: its head without the digest, its text, and its orders as text. */
export interface TakenCopy {
  head: Omit<CutHead, "digest"> & { game: TestCopyHead };
  text: string;
  acts: string;
}

/**
 * The world as it stands, as a copy: the encoding is synchronous (the stall: about 0.2 s for an 80-day world on a fast
 * desktop's Chrome, 3 MB gzipped), the digest and the write come after (writeCopy). Null for a world that can't be copied
 * now: no company yet, broken, an order that threw partway (TestGame.halfDone), or one the encoding refuses.
 */
export function takeCopy(g: TestGame): TakenCopy | null {
  if (!g.carrier || g.broken || g.halfDone) return null;
  let text: string;
  try {
    text = encodeWorld(g.w, localExtras(g.w));
  } catch (e) {
    console.error(e);
    return null;
  }
  const t = g.w.t;
  const n = g.log.acts.length;
  const id = logIdentity(g.log);
  const game: TestCopyHead = { id, n, refused: g.refusedOnRestore, carrier: g.carrier.id, warm: g.log.warm ?? 0 };
  return { head: { key: `${WORLD}|${REPLAY_BUILD}|${NOTES_BUILD}|${t}|${n}|${id}`, world: WORLD, build: REPLAY_BUILD, notes: NOTES_BUILD, t, game }, text, acts: actsText(g.log.acts, n) };
}

/** Writes a copy taken, then keeps the newest few of its world and builds and drops every other copy in the store. */
export async function writeCopy(store: CutStore, c: TakenCopy): Promise<void> {
  const digest = await sha256(c.acts);
  await store.put({ ...c.head, digest, text: c.text, companies: [] });
  const heads = await store.list(WORLD);
  const same = (h: CutHead) => h.game?.id === c.head.game.id && h.build === REPLAY_BUILD && h.notes === NOTES_BUILD;
  const mine = heads.filter(same).sort(newestFirst);
  for (const h of [...heads.filter((h) => !same(h)), ...mine.slice(TEST_COPIES_KEPT)]) await store.delete(h.key);
}

const newestFirst = (a: CutHead, b: CutHead): number => b.t - a.t || (b.game?.n ?? 0) - (a.game?.n ?? 0);

/**
 * Where the saved log's restore may start: the newest copy of this world and both builds, no later than the log, whose
 * orders are exactly the log's first ones and after which the log has nothing stamped earlier, read and restored with its
 * notes. Null: the first day. Never throws.
 */
export async function startFor(store: CutStore, log: TestLog): Promise<(TestStart & { t: number }) | null> {
  let heads: CutHead[];
  try {
    heads = await store.list(WORLD);
  } catch {
    return null;
  }
  const id = logIdentity(log);
  const fits = heads.filter((h) => h.game && h.game.id === id && h.build === REPLAY_BUILD && h.notes === NOTES_BUILD && h.t <= log.t && h.game.n <= log.acts.length).sort(newestFirst);
  for (const h of fits) {
    try {
      const g = h.game!;
      if (!log.acts.slice(g.n).every((a) => a[0] >= h.t)) continue;
      if ((await sha256(actsText(log.acts, g.n))) !== h.digest) continue;
      const cut = await store.get(h.key);
      if (!cut || cut.digest !== h.digest || cut.t !== h.t) continue;
      const fresh = newWorld(log.seed);
      const { w, extras } = decodeWorld(cut.text, { cfg: fresh.cfg, net: fresh.net, feeds: fresh.feeds });
      const x = extras as LocalExtras | null;
      if (w.t !== h.t || !x || !Array.isArray(x.notes)) continue;
      restoreCutExtras(w, x);
      return { w, t: h.t, n: g.n, refused: g.refused, carrier: g.carrier, warm: g.warm };
    } catch (e) {
      console.error(e);
    }
  }
  return null;
}
