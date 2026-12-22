import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import * as kit from "../src/wiki/kit.js";
import { wrap } from "../src/wiki/diagrams.js";

const src = (rel: string) => readFileSync(new URL(`../src/wiki/${rel}`, import.meta.url), "utf8");

describe("the writers' kit", () => {
  it("writes figures the way the game does", () => {
    expect(kit.num(1234.5)).toBe("1,235");
    expect(kit.num(-3)).toBe("−3");
    expect(kit.fd(1347.5)).toBe("1,348 FD");
    expect(kit.fd(4, 2)).toBe("4.00 FD");
    expect(kit.pct(0.15)).toBe("15%");
    expect(kit.pct(0.125, 1)).toBe("12.5%");
    expect(kit.perMile(2.45)).toBe("2.45 FD/mi");
    expect(kit.mi(550)).toBe("550 mi");
    expect(kit.mph(50)).toBe("50 mph");
    expect(kit.hours(11)).toBe("11 h");
    expect(kit.days(1)).toBe("1 day");
    expect(kit.days(3)).toBe("3 days");
    expect(kit.gal(84.62, 1)).toBe("84.6 gal");
    expect(kit.clock(6)).toBe("06:00");
    expect(kit.clock(13.5)).toBe("13:30");
  });

  it("gives headings an id of their words, or the one given", () => {
    expect(kit.h2("Who is <b>who</b>?")).toBe('<h2 id="who-is-who">Who is <b>who</b>?</h2>');
    expect(kit.h3("Fuel", "the-fuel")).toBe('<h3 id="the-fuel">Fuel</h3>');
    expect(kit.slug("Headhaul, backhaul &amp; reload odds")).toBe("headhaul-backhaul-reload-odds");
  });

  it("marks links and terms for the site to resolve", () => {
    expect(kit.link("fuel")).toBe('<a class="wl" data-wiki="fuel"></a>');
    expect(kit.link("board", "a round", "how-a-round-clears")).toBe('<a class="wl" data-wiki="board" data-wiki-h="how-a-round-clears">a round</a>');
    expect(kit.term("deadhead")).toBe('<span class="term" data-term="deadhead"></span>');
  });

  it("boxes say what they are", () => {
    expect(kit.fromZero(kit.p("x"))).toContain("From zero");
    expect(kit.inLanes({ screen: "Loads tab", control: "a load's sheet" }, kit.p("x"))).toContain("<b>Loads tab</b>");
    const ex = kit.example({ title: "T", lines: [{ say: "a", fig: "1 FD" }], result: { say: "b", fig: "2 FD", op: "=" } });
    expect(ex).toContain('class="result"');
    expect(kit.julia("Hello.")).toContain('src="../assets/people/iuliia.png"');
    expect(kit.julia("Oh.", "concerned")).toContain("iuliia-concerned.png");
  });

  it("draws every diagram twice, wide and tall, with words for a screen reader", () => {
    const all = [
      kit.flow(["A", { label: "B", via: "pays" }]),
      kit.timeline([{ at: 0, label: "start" }, { at: 3, label: "end" }], { from: 0, to: 3 }),
      kit.bars([{ label: "a", value: 1 }, { label: "b", value: 2 }]),
      kit.stack([{ label: "a", value: 1 }, { label: "b", value: 3 }]),
    ];
    for (const d of all) {
      expect(d).toContain('class="dg dg-wide"');
      expect(d).toContain('class="dg dg-tall"');
      expect(d).toMatch(/aria-label="[^"]+"/);
    }
    expect(all[0]).toContain("pays");
    expect(all[3]).toContain("75%");
    expect(wrap("one two three four", 9)).toEqual(["one two", "three", "four"]);
  });

  it("opens with a Guide page's own words, its links turned to wiki links", () => {
    const g = kit.fromGuide(GAME_CONFIG, "faq");
    expect(g.title).toBe("Questions");
    expect(g.html).toContain('<a class="wl" data-wiki="worlds">');
    expect(g.html).not.toContain("data-act");
    expect(() => kit.fromGuide(GAME_CONFIG, "no-such-page")).toThrow();
  });

  it("the example article uses every helper", () => {
    const ex = src("articles/from-zero/what-a-load-is.ts");
    const imported = new Set(/import \{([^}]*)\} from "\.\.\/\.\.\/kit\.js"/.exec(ex)![1]!.split(",").map((s) => s.trim()).filter(Boolean));
    const helpers = Object.entries(kit)
      .filter(([k, v]) => typeof v === "function" && k !== "slug")
      .map(([k]) => k);
    expect(helpers.length).toBeGreaterThan(20);
    expect(helpers.filter((k) => !imported.has(k))).toEqual([]);
  });

  it("the future-season mark has its words", () => {
    expect(kit.FUTURE_BANNER).toBe("Coming in a future season. Not in the game yet; details may change before it ships.");
    expect(kit.FUTURE_BADGE).toBe("Future season");
  });
});
