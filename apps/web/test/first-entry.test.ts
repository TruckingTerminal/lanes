import "./seed.js";
import { describe, expect, it } from "vitest";
import { FIRST_ENTRY, NAMING, STARTERS, TUTORIAL } from "../src/copy.js";

/** Julia's intro on the first screen (Jeff, 2026-11-03): a few beats in her register before the hub pick. */
describe("Julia's intro", () => {
  it("is brief: three to five beats, each at most 28 words (a card, not a caption), the last pointing at a home", () => {
    const beats = FIRST_ENTRY.intro;
    expect(beats.length).toBeGreaterThanOrEqual(3);
    expect(beats.length).toBeLessThanOrEqual(5);
    for (const b of beats) expect(b.split(/\s+/).length, b).toBeLessThanOrEqual(28);
    expect(beats[beats.length - 1]).toMatch(/home/i);
  });

  it("opens with her name and says what the world is before what to do", () => {
    expect(FIRST_ENTRY.intro[0]).toMatch(/Julia/);
    expect(FIRST_ENTRY.intro.findIndex((b) => /freight market/.test(b))).toBeLessThan(FIRST_ENTRY.intro.findIndex((b) => /home/i.test(b)));
    expect(FIRST_ENTRY.welcomeTitle).toBeTruthy();
  });

  it("her first-load beats are one line a screen, at most 20 words, the rest behind her chevron", () => {
    const lines = [TUTORIAL.truck("Dallas", "25%", false), TUTORIAL.truck("Dallas", "25%", true), TUTORIAL.loads("dry van", "06:00", "18:00"), [TUTORIAL.loadsRed]];
    for (const beats of lines) {
      expect(beats.length).toBe(1);
      for (const b of beats) expect(b.split(/\s+/).length, b).toBeLessThanOrEqual(20);
    }
    expect(TUTORIAL.loads("dry van", "06:00", "18:00").join(" ")).toMatch(/Book now/);
    // What she said in depth on each screen is still there, behind the chevron.
    for (const more of [TUTORIAL.truckMore("Dallas", "25%", false), TUTORIAL.truckMore("Dallas", "25%", true), TUTORIAL.loadsMore("dry van", "06:00", "18:00")]) {
      expect(more.length).toBeGreaterThanOrEqual(3);
      for (const b of more) expect(b.split(/\s+/).length).toBeLessThanOrEqual(60);
    }
    expect(TUTORIAL.loadsMore("dry van", "06:00", "18:00").join(" ")).toMatch(/Book now/);
  });

  it("the first screen is one line of hers over three cities, each with one short line", () => {
    expect(FIRST_ENTRY.pick).toMatch(/Julia/);
    expect(FIRST_ENTRY.pick.split(/\s+/).length).toBeLessThanOrEqual(20);
    for (const s of Object.values(STARTERS)) expect(s.short.split(/\s+/).length, s.short).toBeLessThanOrEqual(8);
    expect(NAMING.line("Dallas").split(/\s+/).length).toBeLessThanOrEqual(20);
  });
});
