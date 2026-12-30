import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ActionResult, Company, GameEvent, World } from "@lanes/engine";
import { hearRecords } from "../src/hear.js";
import type { ActRecord } from "../src/live.js";
import { dayHash, Replica } from "../src/shared/replica.js";
import type { LiveSession } from "../src/shared/session.js";
import { S } from "../src/state.js";
import { TAB_IDS } from "../src/tabs.js";
import { Nav, RackBody } from "../src/ui/Rack.js";
import { TopBar } from "../src/ui/TopBar.js";
import { play, PLAYERS, smallWorld } from "../../server/test/kit.js";
import { all, draw, MiniEl, settle, withMiniDom } from "./minidom.js";

/**
 * A page that draws its screens over the shared world, all through the day, has the world of one that draws nothing: every
 * tab, for a player's company, between the entries of two game days.
 */

// The icons paint on a canvas: here a canvas takes the paint and keeps none of it (as school-kit.test.ts).
const ctx2d: unknown = new Proxy(
  {},
  {
    get: (_t, k) =>
      k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : typeof k === "string" && /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop: () => undefined }) : () => undefined,
    set: () => true,
  },
);
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const glob = globalThis as Record<string, unknown>;
for (const k of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) glob[k] ??= class {};
glob.addEventListener ??= () => undefined;
glob.removeEventListener ??= () => undefined;
const mem = new Map<string, string>();
beforeAll(() => {
  glob.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
});

/** The least of a session: a replica's world, seen by one of its players. It sends nothing. */
class Watching implements LiveSession {
  readonly kind = "live";
  inView: "carrier" | "brokerage" = "carrier";
  readonly replaying = false;
  readonly writer = true;
  readonly lease = "held";
  readonly needRebuild = false;
  readonly quietRebuild = false;
  readonly broken = null;
  readonly earlyStamps = [];
  onReplayed: ((w: World, e: GameEvent) => void) | null = null;
  onHour: ((w: World) => void) | null = null;
  onOwnResult: ((r: ActRecord, res: ActionResult) => void) | null = null;
  onJoin: ((player: string, c: Company) => void) | null = null;
  constructor(
    private readonly r: Replica,
    private readonly p: string,
  ) {}
  get w(): World {
    return this.r.w;
  }
  get carrier(): Company | null {
    return this.r.carrier(this.p);
  }
  get brokerage(): Company | null {
    const id = this.carrier?.partnerId;
    return id ? this.w.companies[id - 1]! : null;
  }
  get player(): Company | null {
    return this.inView === "brokerage" ? this.brokerage : this.carrier;
  }
  gameMinute = (): number => this.w.t;
  msUntil = (m: number): number => (m - this.w.t) * 15_000;
  pending = (): ActRecord[] => [];
  advance = (): boolean => true;
  rebuild = async (): Promise<void> => undefined;
  submit = (): Promise<ActRecord> => Promise.reject(new Error("it only watches"));
  retakeLease = async (): Promise<boolean> => true;
  report = async (): Promise<void> => undefined;
  onEvent = (): void => undefined;
  close = (): void => undefined;
}

const was = { game: S.game, tab: S.tab, screen: S.screen };
afterAll(() => Object.assign(S, was));

describe("the screens over the shared world", () => {
  it("draw every tab four times a game day and change nothing in it", async () => {
    const plain = Replica.fresh(smallWorld());
    const want: Promise<string>[] = [];
    const entries = play(plain, { hours: 48, each: (_e, d) => void (d.k === "hour" && d.day !== null && want.push(dayHash(plain.cutText()))) });

    const seen = Replica.fresh(smallWorld());
    seen.listen(hearRecords);
    const got: Promise<string>[] = [];
    const drawn = new Map<string, number>();
    const said: unknown[] = [];
    const log = console.error;
    console.error = (...x: unknown[]) => void said.push(x[0]);
    try {
      await withMiniDom(
        async (root) => {
          S.game = new Watching(seen, PLAYERS[0]!) as never;
          S.screen = { kind: "game" };
          for (const e of entries) {
            const d = seen.apply(e);
            if (d.k !== "hour") continue;
            if (d.day !== null) got.push(dayHash(seen.cutText()));
            if (e.k !== "hour" || e.t % 360 !== 60) continue;
            for (const tab of TAB_IDS) {
              S.tab = tab;
              draw(root, h("div", null, h(TopBar, null), h(Nav, null), h(RackBody, null)));
              await settle();
              drawn.set(tab, Math.max(drawn.get(tab) ?? 0, all(root).length));
            }
          }
        },
        { width: 1440 },
      );
    } finally {
      console.error = log;
    }
    expect(said).toEqual([]);
    expect([...drawn.keys()]).toEqual([...TAB_IDS]);
    for (const [tab, n] of drawn) expect(n, tab).toBeGreaterThan(40);
    expect(await Promise.all(got)).toEqual(await Promise.all(want));
  }, 120_000);
});
