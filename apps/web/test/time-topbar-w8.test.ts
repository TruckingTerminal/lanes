import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { TestGame } from "../src/game.js";
import { pauseForIdle, stuckTrucks } from "../src/logic.js";
import { FEED } from "../src/copy.js";
import { S, SPEEDS, toast, toastGone, toastRich, toastsShown } from "../src/state.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Time and the top bar, from two test players: the phone's speed is a picker, Pause lands on the press, toasts stand under
 * the bar two at a time with the rest counted and take no tap but their own button's, and at a day in six seconds or
 * faster a truck that comes to sit with nothing planned pauses the clock once, saying why.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

const withWindow = <T,>(run: () => T): T => {
  const g = globalThis as { window?: unknown };
  const had = g.window;
  g.window = globalThis;
  try {
    return run();
  } finally {
    g.window = had;
  }
};

describe("toasts: two at most, the rest counted", () => {
  it("a flood shows the newest two and counts the others; the count goes with the last toast", () => {
    vi.useFakeTimers();
    try {
      withWindow(() => {
        for (let i = 1; i <= 10; i++) toast(`Delivered load ${i}`);
        const now = toastsShown();
        expect(now.list.map((t) => t.text)).toEqual(["Delivered load 10", "Delivered load 9"]);
        expect(now.more).toBe(8);
        expect(FEED.toastsMore(now.more)).toBe("+8 more");
        vi.advanceTimersByTime(4300);
        expect(toastsShown()).toEqual({ list: [], more: 0 });
      });
    } finally {
      vi.useRealTimers();
      S.toast = null;
    }
  });

  it("each goes at its own time; a longer one outlasts a shorter one raised after it", () => {
    vi.useFakeTimers();
    try {
      withWindow(() => {
        toastRich({ text: "Chicago: a tier up", sub: "Preferred", say: "Nice." }); // 6.5 s
        vi.advanceTimersByTime(1000);
        toast("Delivered Gary to Peoria"); // 4.2 s
        expect(toastsShown().list.map((t) => t.text)).toEqual(["Delivered Gary to Peoria", "Chicago: a tier up"]);
        vi.advanceTimersByTime(4300);
        expect(toastsShown().list.map((t) => t.text)).toEqual(["Chicago: a tier up"]);
        vi.advanceTimersByTime(1300);
        expect(toastsShown().list).toEqual([]);
      });
    } finally {
      vi.useRealTimers();
      S.toast = null;
    }
  });

  it("a toast cleared from outside takes the one with it; a tap on one leaves the other", () => {
    vi.useFakeTimers();
    try {
      withWindow(() => {
        toast("One");
        toast("Two");
        S.toast = null;
        expect(toastsShown().list).toEqual([]);
        toast("Three");
        expect(toastsShown().list.map((t) => t.text)).toEqual(["Three"]);
        toast("Four");
        toastGone(S.toast);
        expect(toastsShown().list.map((t) => t.text)).toEqual(["Three"]);
      });
    } finally {
      vi.useRealTimers();
      S.toast = null;
    }
  });

  it("the styles: under the top bar on a phone whatever the sheet, and only a toast's button takes a tap", () => {
    const page = src("page.html");
    expect(page).toMatch(/\.toasts \{ position: fixed;[^}]*pointer-events: none;/);
    expect(page).toContain("button.toast { pointer-events: auto; }");
    const phone = page.slice(page.indexOf("@media (max-width: 899px)"));
    expect(phone).toContain(".toasts { top: calc(48px + env(safe-area-inset-top));");
    // The full sheet's toast no longer takes the bar's place.
    expect(page).not.toMatch(/sheet\.full\) \.toast \{ top: 0/);
    expect(src("ui", "Shell.tsx")).not.toMatch(/class=\{cls\("toast"[^>]*onClick/);
    // The bar's lists stand over the phone's sheet and tab bar.
    expect(page).toContain(".topbar:has(.menudd[open], .speedlist, .needslist) { z-index: 16; }");
  });
});

describe("the speed: a picker, and Pause on the press", () => {
  it("the phone's control lists every speed by name, Pause first, and no longer cycles", () => {
    const top = src("ui", "TopBar.tsx");
    expect(top).not.toContain("tap for the next speed");
    expect(top).not.toMatch(/S\.speed \+ 1\) % SPEEDS\.length/);
    expect(top).toContain('role="menuitemradio"');
    expect(top).toContain('class={cls("speedrow", i === 0 && "pause", S.speed === i && "on")}');
    expect(top).toContain("onPointerDown={i === 0 ? pauseOnPress : undefined}");
    expect(SPEEDS[0]!.hoursPerSec).toBe(0);
    const page = src("page.html");
    expect(page).toMatch(/\.speedrow \{[^}]*min-height: 48px;/);
    expect(page).toMatch(/\.speedrow\.pause \{ min-height: 64px;/);
  });
});

describe("a truck that sits pauses the fast clock once", () => {
  async function sitting(speed: number): Promise<{ g: TestGame; steps: () => boolean }> {
    const g = await TestGame.create(undefined, undefined, 5_151, GAME_RUN);
    g.join("Clock Test Freight", "oo", "LAX");
    S.game = g as never;
    S.speed = speed;
    // Hour by hour, as the page's loop does, until it pauses or a day goes by.
    const steps = (): boolean => {
      for (let h = 0; h < 30; h++) {
        if (pauseForIdle()) return true;
        g.stepHour();
      }
      return false;
    };
    return { g, steps };
  }
  const clean = () => {
    S.game = null;
    S.toast = null;
    S.speed = 1;
  };

  it("at a day in six seconds the clock drops to Paused with the truck's line", async () => {
    const { steps } = await sitting(3);
    try {
      withWindow(() => {
        expect(steps()).toBe(true);
        expect(S.speed).toBe(0);
        expect(stuckTrucks().length).toBeGreaterThan(0);
        expect(S.toast?.text).toMatch(/^Paused\. Truck 1 /);
        expect(S.toast?.text.endsWith(".")).toBe(true);
        // Run again: the same truck still sitting pauses nothing more.
        S.speed = 4;
        expect(steps()).toBe(false);
      });
    } finally {
      clean();
    }
  }, 120_000);

  it("slower, it pauses nothing, and speeding up past a truck already sitting pauses nothing", async () => {
    const { steps } = await sitting(2);
    try {
      withWindow(() => {
        expect(steps()).toBe(false);
        expect(S.speed).toBe(2);
        expect(stuckTrucks().length).toBeGreaterThan(0);
        S.speed = 4;
        expect(steps()).toBe(false);
      });
    } finally {
      clean();
    }
  }, 120_000);
});
