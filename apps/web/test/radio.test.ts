import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { dayOf, hubMiles, type Company, type GameEvent, type World } from "@lanes/engine";
import { joinCompany, newWorld, TestGame } from "../src/game.js";
import { markets, quarterOf } from "../src/marketlens.js";
import { frontPage } from "../src/news.js";
import { BARE_WORDS, handle, POOR_WORDS, RADIO_WORDS, shortName, hearEvent, heardLines, listenHour, MARKET_HOURS, MAX_CHARS, onAir, sayNext, saidLines, scoreOf, setRadioPlayer, SHORT_WORDS, THEIR_WORDS, WORDS, wordsFor, type ChooseOpts, type Heard, type Said, type Topic } from "../src/radio.js";
import { GAME_RUN } from "./gamerun.js";

/** Says every line heard so far, as the map would one after another, in view or not. */
function sayAll(w: World, extra: Partial<ChooseOpts> = {}): Said[] {
  const out: Said[] = [];
  let last: Topic | null = null;
  for (let s = sayNext(w, { now: w.t, windowMin: 1e9, inView: () => false, lastTopic: last, ...extra }); s; s = sayNext(w, { now: w.t, windowMin: 1e9, inView: () => false, lastTopic: last, ...extra })) {
    out.push(s);
    last = s.topic;
  }
  return out;
}

/** A world's state as far as the rules see it, to compare two runs. */
function fingerprint(w: World): string {
  return JSON.stringify({
    t: w.t,
    trucks: w.trucks.map((t) => [t.status, t.hub, t.targetHub, Math.round(t.remainingMi * 100), t.loadId, t.breakdownMin]),
    cos: w.companies.map((c) => [c.delivered, Math.round(c.milesTotal), c.liquidatingSince]),
    loads: w.loads.size,
    draws: [w.rng.ops.next(), w.rng.freight.next(), w.rng.board.next(), w.rng.agents.next()],
  });
}

async function world(seed: number, listen: boolean): Promise<{ g: TestGame; c: Company }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Radio Freight", "fleet", "DAL")!;
  if (listen) {
    setRadioPlayer((w) => (w === g.w ? c : null));
    g.onEvent((e) => hearEvent(g.w, c, e));
  }
  return { g, c };
}

describe("the CB radio's words", () => {
  it("signs a company without its LLC or Inc.", () => {
    expect(onAir("Brenda Nakamura Trucking LLC")).toBe("Brenda Nakamura Trucking");
    expect(onAir("Atlanta Cartage Inc.")).toBe("Atlanta Cartage");
    expect(onAir("Dominguez & Sons Trucking, LLC")).toBe("Dominguez & Sons Trucking");
    expect(onAir("Lakefront Hauling")).toBe("Lakefront Hauling");
    // Two words of a long name, whole when it fits: "Lone Star 2", never "Lone 2".
    expect([shortName("Lone Star Logistics"), shortName("Grant & Sons Trucking"), shortName("Dry Creek Freight")]).toEqual(["Lone Star", "Grant & Sons", "Dry Creek Freight"]);
  });

  it("says a name ending in s as people do, and a company's first truck as its first", () => {
    const v = { h: "Los Angeles", eq: "van", fd: "2,400", name: "Yates Freight", n: "1" };
    const said = (ways: ((v: Record<string, string>) => string)[]) => ways.map((f) => f(v)).join(" ");
    expect(said([...WORDS.hot, ...WORDS.cold, ...WORDS.fog, ...BARE_WORDS])).not.toMatch(/Angeles's/);
    expect(said(WORDS.hot)).toContain("Los Angeles is running hot.");
    expect(said(BARE_WORDS)).toContain("Los Angeles' board is bare for vans.");
    expect(said([...WORDS.newtruck, ...THEIR_WORDS.newtruck!])).not.toMatch(/\b1 trucks/);
  });

  it("every way of saying a thing fits the line with the longest city names, and none speaks of crime, cash or a load's pay", () => {
    const v = { a: "Salt Lake City", b: "Oklahoma City", h: "Salt Lake City", mi: "2,345", eq: "flatbed", fd: "12,300", p: "14.25", pct: "12%", tn: "Truck 12", me: "Lakefront Hauling", rank: "512", name: "Cottonwood Freight", n: "12" };
    for (const [topic, ways] of [...Object.entries(WORDS), ...Object.entries(SHORT_WORDS).map(([k, x]) => [`${k} (short)`, x!] as const), ...Object.entries(THEIR_WORDS).map(([k, x]) => [`${k} (theirs)`, x!] as const), ["cold (bare)", BARE_WORDS] as const, ["cold (poor)", POOR_WORDS] as const]) {
      expect(ways.length, topic).toBeGreaterThanOrEqual(2);
      const texts = ways.map((f) => f(v));
      expect(new Set(texts).size, topic).toBe(texts.length);
      for (const t of texts) {
        expect(t.length, `${topic}: ${t}`).toBeLessThanOrEqual(MAX_CHARS + 4);
        expect(t, topic).not.toMatch(/stole|theft|thief|rob|fraud|police|crime|cash|loan|bid/i);
        // A figure in FD only for the price of diesel, which everyone pays, and for a market's day of work, as Rates says it.
        if (!topic.startsWith("diesel") && topic !== "hot" && topic !== "cold") expect(t, topic).not.toMatch(/\bFD\b/);
      }
    }
  });
});

describe("the CB radio", () => {
  it("hears every company's long hauls, breakdowns and market turns, says each once in many words, and never changes the world", async () => {
    const quiet = await world(91_301, false);
    const { g, c } = await world(91_301, true);
    const w = g.w;
    const said: Said[] = [];
    for (let h = 0; h < 48; h++) {
      g.stepHour();
      quiet.g.stepHour();
      if (h % 6 === 5) said.push(...sayAll(w));
    }
    // Two pages, one with the radio on, run the same world.
    expect(fingerprint(w)).toBe(fingerprint(quiet.g.w));

    expect(said.length).toBeGreaterThan(10);
    const topics = new Set(said.map((s) => s.topic));
    expect(topics.has("haul") || topics.has("loaded")).toBe(true);
    // Nothing said twice, every line within its length, signed by a company of the world.
    expect(new Set(said.map((s) => s.key)).size).toBe(said.length);
    const names = new Set(w.companies.map((x) => onAir(x.name)));
    for (const s of said) {
      expect(s.text.length, s.text).toBeLessThanOrEqual(MAX_CHARS);
      expect(s.sign.length, s.text).toBeGreaterThan(0);
      expect(names.has(s.sign) || names.has([...names].find((n) => s.sign.startsWith(n.split(/\s+/)[0]!)) ?? ""), s.sign).toBe(true);
      expect(s.city.length).toBeGreaterThan(0);
    }
    // Many ways: of each run of twelve lines, at most two read alike once their places and figures are taken out.
    const shape = (s: Said) => `${s.topic}:${s.text.replace(/[A-Z][a-z]+( [A-Z][a-z]+)*|[\d,.]+%?/g, "_")}`;
    for (let i = 0; i + 12 <= said.length; i++) {
      const run = said.slice(i, i + 12).map(shape);
      const counts = new Map<string, number>();
      for (const k of run) counts.set(k, (counts.get(k) ?? 0) + 1);
      expect(Math.max(...counts.values()), run.join("\n")).toBeLessThanOrEqual(2);
    }
    // The log keeps the last twenty, newest first.
    expect(saidLines(w).length).toBe(Math.min(20, said.length));
    expect(saidLines(w)[0]!.key).toBe(said.at(-1)!.key);
    void c;
  }, 240_000);

  it("turns a market hot and cold, tells the day's diesel, a company closing and one opening, and who passed the player on Ranks", async () => {
    const { g, c } = await world(91_302, true);
    const w = g.w;
    g.stepHour();
    sayAll(w);
    const hub = w.net.hubs.findIndex((h) => h.id === "DAL");
    const other = w.companies.find((x) => x.role === "carrier" && x.id !== c.id && x.liquidatingSince === null && x.retiredDay === undefined && (w.trucksByCompany.get(x.id) ?? []).length > 0)!;
    // Market heat, as the map's lens ranks it: the trailer's loads out of Dallas pay ten times over, so it tops the country.
    const eq = w.trucksByCompany.get(c.id)![0]!.trailer;
    const there = [...w.loads.values()].filter((l) => l.status === "open" && l.origin === hub && l.equipment === eq);
    expect(there.length).toBeGreaterThan(0);
    const kept = there.map((l) => l.bookNow);
    const price = (x: number) => there.forEach((l, i) => (l.bookNow = kept[i]! * x));
    const turn = () => {
      w.t += 60 * (MARKET_HOURS - (Math.floor(w.t / 60) % MARKET_HOURS));
      listenHour(w, c);
    };
    // From the middle of the country's markets to the top.
    price(0.01);
    turn();
    sayAll(w);
    price(10);
    // The Miles race: a carrier behind the player goes ahead of them.
    for (const x of w.companies) if (x.role === "carrier" && x !== c) x.milesTotal = Math.min(x.milesTotal, c.milesTotal);
    turn();
    const hot = heardLines(w).find((h) => h.topic === "hot" && h.hub === hub);
    other.milesTotal = c.milesTotal + 500;
    // A company winding up.
    const gone = w.companies.find((x) => x.role === "carrier" && x !== c && x !== other && x.liquidatingSince === null && x.retiredDay === undefined)!;
    gone.liquidatingSince = dayOf(w.t, w.cfg);
    w.t += 60;
    listenHour(w, c);
    const heard = [...heardLines(w)];
    expect(hot?.v.eq).toBe(eq);
    expect(hot?.mine).toBe(true);
    const top = markets(w, eq, c, w.trucksByCompany.get(c.id)![0]!)[hub]!;
    expect(top.band).toBe("hot");
    expect(top.rank).toBeLessThanOrEqual(quarterOf(w) / 2);
    const passed = heard.find((h) => h.topic === "passed");
    expect(passed?.co).toBe(other.id);
    expect(passed?.open).toEqual({ kind: "ranks" });
    // Gone is said by another company at its city, if one has a truck there; it opens the company.
    const g1 = heard.find((h) => h.topic === "gone" && h.co === gone.id);
    if (g1) expect(g1.open).toEqual({ kind: "company", id: gone.id });
    // Back down: nothing out of Dallas pays its way any more, and it says so without a figure.
    price(0.01);
    turn();
    const cold = heardLines(w).find((h) => h.topic === "cold" && h.hub === hub);
    expect(cold?.v.poor).toBe("1");
    expect(wordsFor(w, cold!)).not.toMatch(/FD/);
    price(1);
    gone.liquidatingSince = null;
  }, 240_000);

  it("tells the news of a company another person runs as a truck there saw it, never in that company's own voice", async () => {
    const { g, c } = await world(91_304, true);
    const w = g.w;
    for (let h = 0; h < 3; h++) g.stepHour();
    const co = (id: number) => w.companies[id - 1]!;
    const other = w.companies.find((x) => x.role === "carrier" && x !== c && !x.human && x.liquidatingSince === null && x.retiredDay === undefined && (w.trucksByCompany.get(x.id) ?? []).length > 0)!;
    const t = w.trucksByCompany.get(other.id)![0]!;
    // A city with a truck of the world's own to see it, and one far enough away.
    const dest = w.trucks.find((x) => x.companyId && x.companyId !== other.id && !co(x.companyId).human && x.status === "idle")!.hub;
    const origin = w.net.hubs.findIndex((_, i) => hubMiles(w, i, dest) > 900);
    const ev = (loadId: number) => ({ kind: "delivered", companyId: other.id, truckId: t.id, loadId, origin, dest }) as unknown as GameEvent;
    hearEvent(w, c, ev(9_999_991));
    other.human = true;
    hearEvent(w, c, ev(9_999_992));
    const [own, seen] = ["haul:9999991", "haul:9999992"].map((k) => heardLines(w).find((h) => h.key === k)!);
    expect(co(w.trucks[own!.voice! - 1]!.companyId)).toBe(other);
    expect(co(w.trucks[seen!.voice! - 1]!.companyId).human).toBe(false);
    expect(wordsFor(w, seen!)).toContain(onAir(other.name));
    expect(seen!.open).toEqual({ kind: "company", id: other.id });
    other.human = false;
  }, 240_000);

  it("never tells a truck's older news after its newer", async () => {
    const { g, c } = await world(91_305, true);
    const w = g.w;
    g.stepHour();
    sayAll(w);
    const far = w.trucks.find((x) => x.companyId && x.companyId !== c.id && x.status === "idle")!;
    const ev = (kind: string, loadId: number) => ({ kind, companyId: far.companyId, truckId: far.id, loadId, origin: 0, dest: w.net.hubs.length - 1, miles: 2_000 }) as unknown as GameEvent;
    hearEvent(w, c, ev("won", 9_999_993));
    w.t += 30;
    hearEvent(w, c, ev("won", 9_999_994));
    const said = sayAll(w).filter((s) => "truck" in s.at && s.at.truck === far.id);
    // The newer is said first (both are as good but for their age), and the older is dropped with it.
    expect(said.map((s) => s.key)).toEqual(["loaded:9999994"]);
  }, 240_000);

  it("prefers what is in view and what touches the player, and drops what is no longer news", () => {
    const base: Heard = { key: "k", topic: "haul", t: 1000, at: { hub: 0 }, hub: 0, co: 1, voice: null, open: { kind: "city", hub: 0 }, mine: false, v: {} };
    const o: ChooseOpts = { now: 1000, windowMin: 120, inView: (h) => h.key === "seen" };
    expect(scoreOf({ ...base, key: "seen" }, o)).toBeGreaterThan(scoreOf(base, o));
    expect(scoreOf({ ...base, mine: true }, o)).toBeGreaterThan(scoreOf(base, o));
    expect(scoreOf({ ...base, topic: "passed" }, o)).toBeGreaterThan(scoreOf({ ...base, topic: "storm" }, o));
    expect(scoreOf(base, { ...o, lastTopic: "haul" })).toBeLessThan(scoreOf(base, o));
    expect(scoreOf({ ...base, t: 900 }, o)).toBeLessThan(scoreOf(base, o));
  });
});

describe("the CB radio in a world of people's companies", () => {
  const ON = applyLevers(GAME_RUN, {
    "population.humansOnly.enabled": true,
    "population.dial.enabled": false,
    "freight.workingTrucks.enabled": true,
    "freight.followTrucks.enabled": true,
    "freight.openMap.enabled": true,
  });

  it("a person's truck there says the line, signed without its company's name; the line's words are as they are", () => {
    const w = newWorld(91_305, ON, "shared");
    expect(w.companies.length).toBe(0);
    const dal = w.net.hubs.findIndex((h) => h.id === "DAL");
    const me = joinCompany(w, "u-me", "Radio Freight", "DAL")!;
    const them = joinCompany(w, "u-them", "Long Road Haulers", "HOU")!;
    const there = joinCompany(w, "u-there", "Quiet Listener Lines", "DAL")!;
    const truck = w.trucksByCompany.get(them.id)![0]!;
    const voice = w.trucksByCompany.get(there.id)![0]!;
    expect(handle(w, voice.id)).toBe(RADIO_WORDS.anyone);
    listenHour(w, me);
    const origin = w.net.hubs.findIndex((_, i) => hubMiles(w, i, dal) > 900);
    const ev = (loadId: number) => ({ kind: "delivered", companyId: them.id, truckId: truck.id, loadId, origin, dest: dal }) as unknown as GameEvent;
    hearEvent(w, me, ev(9_999_981));
    const heard = heardLines(w).find((h) => h.key === "haul:9999981")!;
    expect(heard.voice).toBe(voice.id);
    const said = sayAll(w).find((x) => x.key === "haul:9999981")!;
    expect(said.sign).toBe(RADIO_WORDS.anyone);
    // The line names the company whose news it is, as it does today, in one of the words kept for that.
    expect(THEIR_WORDS.haul!.map((f) => f(heard.v))).toContain(said.text);
    expect(said.text).toContain(onAir(them.name));
    for (const x of saidLines(w)) {
      expect(`${x.text} ${x.sign}`).not.toContain(onAir(there.name));
      expect(`${x.text} ${x.sign}`).not.toContain(onAir(me.name));
    }
    // The same world with the switch off: only trucks of the game's own companies speak, and there are none.
    w.cfg = applyLevers(w.cfg, { "population.humansOnly.enabled": false });
    hearEvent(w, me, ev(9_999_982));
    expect(heardLines(w).some((h) => h.key === "haul:9999982")).toBe(false);
  });

  it("a test world's stand-ins speak in their own names, as the game's companies do", async () => {
    const g = await TestGame.create(undefined, undefined, 91_306, ON);
    const w = g.w;
    const c = g.join("Radio Freight", "oo", "DAL")!;
    for (let h = 0; h < 3; h++) g.stepHour();
    listenHour(w, c);
    const standIn = w.companies.find((x) => !x.human && (w.trucksByCompany.get(x.id) ?? []).length > 0)!;
    const t = w.trucksByCompany.get(standIn.id)![0]!;
    expect(handle(w, t.id)).toBe(onAir(standIn.name));
  }, 120_000);
});

describe("the news front page", () => {
  it("heads with the biggest change of the last whole day, three stories with their days, and copes with a first day and zeros", async () => {
    const g = await TestGame.create(undefined, undefined, 91_303, GAME_RUN);
    g.join("Paper Freight", "fleet", "DAL");
    const w = g.w;
    for (let h = 0; h < 30; h++) g.stepHour();
    const days = w.metrics.days;
    expect(days.length).toBeGreaterThan(2);
    const y = days.at(-1)!;
    const p = days.at(-2)!;
    // Diesel up 10% on the day, everything else level: the headline is the diesel's.
    for (const k of ["delivered", "avgClearedRate", "activeCarriers"] as const) y[k] = p[k];
    y.bankruptcies = 0;
    y.fuelPrice = p.fuelPrice * 1.1;
    let fp = frontPage(w)!;
    expect(fp.headline).toBe(`Diesel jumps 10% to ${y.fuelPrice.toFixed(2)} FD a gallon`);
    expect(fp.lead).toBe("diesel");
    expect(fp.stories).toHaveLength(3);
    expect(fp.stories[0]!.beat).toBe("diesel");
    expect(fp.stories[0]!.values).toHaveLength(Math.min(30, days.length));
    // Freight falls further than the diesel rose: freight leads.
    y.delivered = Math.round(p.delivered * 0.5);
    fp = frontPage(w)!;
    expect(fp.lead).toBe("freight");
    expect(fp.headline).toMatch(/^Freight down 50%: /);
    // A level day: a steady headline from the day's own figures, and no story claims it.
    y.delivered = p.delivered;
    y.fuelPrice = p.fuelPrice;
    fp = frontPage(w)!;
    expect(fp.lead).toBeNull();
    expect(fp.headline).toMatch(/^A steady day: /);
    // Zeros the day before don't make a change out of nothing.
    p.delivered = 0;
    y.delivered = 40;
    fp = frontPage(w)!;
    expect(fp.headline).not.toMatch(/NaN|Infinity/);
    // One day only, then none.
    const kept = days.splice(0, days.length - 1);
    expect(frontPage(w)!.headline).toMatch(/^A steady day: /);
    const last = days.splice(0, days.length);
    expect(frontPage(w)).toBeNull();
    days.push(...kept, ...last);
    // Every story speaks of every company only by what Intel shows: never cash or loans.
    for (const s of frontPage(w)!.stories) for (const l of [s.title, ...s.lines]) expect(l).not.toMatch(/cash|loan|bid/i);
  }, 240_000);
});
