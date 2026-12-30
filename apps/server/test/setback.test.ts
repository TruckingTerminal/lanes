import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveAction } from "../../web/src/live.js";
import { WORLD_BUILD } from "../../web/src/shared/replica.js";
import { backup, restore } from "../src/store/backup.js";
import { fakeClock } from "./kit.js";
import { Browser, Page } from "./pages.js";
import { folder, later, pause, site, START, takeDown, type Site } from "./web.js";

/**
 * A world put back from a backup with a player's page open all the while: the real server, its files, a real backup and
 * restore, and the page's own link. The page says that the world was set back when orders were lost, wherever the restored
 * world stands by then, and says nothing when none were.
 */

const NIGHT: LiveAction = { type: "set_night_stop", choice: "town" };
afterEach(async () => {
  await takeDown();
  vi.restoreAllMocks();
});

async function until(what: string, ok: () => boolean, ms = 20_000): Promise<void> {
  const end = performance.now() + ms;
  while (!ok()) {
    if (performance.now() > end) throw new Error(`it didn't come: ${what}`);
    await pause(2);
  }
}
/** The page's world stands where the server's does, nothing waits, and it has stayed so for a moment. */
async function settled(p: Page, x: Site): Promise<void> {
  const there = (): boolean => p.w.t === x.s.host.status().minute && p.world.writer && p.world.trouble === null && !p.world.needRebuild && !p.world.replaying;
  await until("the page at the server's hour", there);
  await pause(120);
  await until("the page at the server's hour", there);
}

/** A world at `hour` of its first day, backed up; `lost` orders after that and `more` hours; the server away for `out` hours; then the backup. */
const cases = [
  { it: "none lost, over midnight", hour: 20, lost: 0, more: 1, out: 6, says: [] },
  { it: "none lost, a day and more away", hour: 20, lost: 0, more: 0, out: 30, says: [] },
  // The hour after the backup is played again, after the skipped day: another list, though no order is missing.
  { it: "an hour lost, a day and more away", hour: 20, lost: 0, more: 1, out: 30, says: [false, true] },
  { it: "two lost on the same day", hour: 9, lost: 2, more: 1, out: 1, says: [false, true] },
  { it: "one lost, four hours out over midnight", hour: 22, lost: 1, more: 0, out: 4, says: [false, true] },
  { it: "one lost, six hours out over midnight, the page an hour on", hour: 20, lost: 1, more: 1, out: 6, says: [false, true] },
  { it: "three lost, a day skipped and the rest played", hour: 20, lost: 3, more: 1, out: 30, says: [false, true] },
] as const;

describe("a restore with a page open", () => {
  for (const c of cases) {
    it(`${c.it}: ${c.says.length ? "the page says so once" : "the page says nothing of it"}`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const dir = folder();
      const clock = fakeClock(START);
      const x = await site({ data: join(dir, "data"), clock, build: WORLD_BUILD, hour: c.hour });
      const b = new Browser(x.base);
      expect(await b.link().signIn(x.accounts.invite({ label: "Ada" }).code)).toEqual({ ok: true });
      const p = await Page.open(b, { mono: clock.now, link: { orderWaitsMs: [50, 200], streamWaitsMs: [20, 40, 80] } });
      later(() => p.close());
      await p.submit({ type: "join", name: "Trinity River Freight", hub: "DAL", look: "m" });
      await until("its company", () => p.company !== null);
      const kept = backup({ data: x.data, to: join(dir, "kept"), now: clock.now });
      for (let i = 0; i < c.lost; i++) expect(await p.submit(NIGHT)).toBeGreaterThan(0);
      for (let i = 0; i < c.more; i++) {
        clock.addHours(1);
        x.s.host.beat();
      }
      await settled(p, x);
      await x.s.stop();
      await until("the page to see that the server is gone", () => p.world.trouble === "offline");
      const into = join(dir, "back");
      await restore({ from: kept.dir, into });
      clock.addHours(c.out);
      const y = await site({ data: into, make: false, clock, build: WORLD_BUILD, env: { LANES_PORT: String(x.s.port) } });
      await settled(p, y);
      if (c.says.length && !p.backs.length) {
        // As many entries as the page had: the next hour shows it.
        clock.addHours(1);
        y.s.host.beat();
        await settled(p, y);
      }
      expect(p.backs).toEqual(c.says);
      expect(p.company?.name).toBe("Trinity River Freight");
      expect(await p.submit(NIGHT)).toBeGreaterThan(0);
      // The day after, all is as ever.
      for (let i = 0; i < 25; i++) {
        clock.addHours(1);
        y.s.host.beat();
      }
      await settled(p, y);
      expect(p.backs).toEqual(c.says);
      expect(p.days.filter((d) => !d.same)).toEqual([]);
    });
  }
});
