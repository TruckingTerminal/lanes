import "./seed.js";
import { beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { COMMODITIES, COMMODITY_COUNT, hubs, loadPlaces, PLACE_OF_HUB } from "@lanes/data";
import { aroundTheClock, type Company, type Truck, type World } from "@lanes/engine";
import { h } from "preact";
import { boardRows, destMatch } from "../src/board.js";
import { DISTRICT } from "../src/copy-district.js";
import { truckPlace } from "../src/figures.js";
import { TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_MAX } from "../src/helplines.js";
import { placeWithState } from "../src/limitsui.js";
import { fitProjection } from "../src/map.js";
import { MAP_H, MAP_W } from "../src/mapart.js";
import { mapSpots, nearestDot, PARTS_FROM } from "../src/mapplaces.js";
import { alwaysOpenShare, districtLine, freightOf, placeCount, placeFacts } from "../src/network.js";
import { cityName, laneEnds, partIn, partOfCity, partShort, peopleOf, placeLabel, placeName, searchNames, sectionOf } from "../src/placewords.js";
import { haulSpec, monthSpec } from "../src/postcard.js";
import { S } from "../src/state.js";
import { CityPane } from "../src/ui/CityPane.js";
import { LoadCard, Loads } from "../src/ui/panels/Board.js";
import { LoadsTable } from "../src/ui/panels/Loads.js";
import whatALoadIs from "../src/wiki/articles/from-zero/what-a-load-is.js";
import { buildWiki } from "../src/wiki/site.js";
import { faults } from "./helpguard.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, withMiniDom, type MiniEl } from "./minidom.js";

/** The page with freight.districts on: a big city's districts by direction, its real name, the docks' share, the words and the map. */
const OFF = applyLevers(GAME_RUN, { "freight.districts.enabled": false });
const ON = applyLevers(GAME_RUN, { "freight.districts.enabled": true });
const SIDES = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"];

let off: TestGame;
let on: TestGame;
let c: Company;
let truck: Truck;
const net = () => on.w.net;
const data = () => net().economy.places;
const town = (name: string, state: string): number => {
  const i = data().findIndex((p) => p.name === name && p.state === state);
  expect(i, name).toBeGreaterThanOrEqual(0);
  return i;
};
/** A part of a city, by the data's own names. */
const part = (city: number, name: string): number => {
  const i = data().findIndex((p) => p.city === city && p.name === name);
  expect(i, name).toBeGreaterThanOrEqual(0);
  return i;
};
const has = (e: MiniEl, k: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(k);
const isSide = (i: number): boolean => net().places[i]!.city !== undefined && SIDES.includes(data()[i]!.name);

let houNW = 0;
let memSE = 0;
beforeAll(async () => {
  off = await TestGame.create(undefined, undefined, 9_505, OFF);
  on = await TestGame.create(undefined, undefined, 9_505, ON);
  c = on.join("Side Freight", "fleet", "HOU")!;
  truck = on.w.trucksByCompany.get(c.id)![0]!;
  houNW = part(town("Houston", "TX"), "Northwest");
  memSE = part(town("Memphis", "TN"), "Southeast");
}, 120_000);

describe("a place's words", () => {
  const words = (i: number) => [placeLabel(net(), i), cityName(net(), i), partShort(net(), i), partIn(net(), i), partOfCity(net(), i)];

  it("a district, a section, a borough, a borough's section, a suburb and a town", () => {
    const nyc = town("New York City", "NY");
    const queens = part(nyc, "Queens");
    expect(words(houNW)).toEqual(["Houston (Northwest), TX", "Houston", "Northwest side", "on the northwest side", "The northwest side of Houston"]);
    expect(words(part(town("Chicago", "IL"), "New City"))).toEqual(["Chicago (New City), IL", "Chicago", "New City", "in New City", "Part of Chicago"]);
    expect(words(queens)).toEqual(["New York City (Queens), NY", "New York City", "Queens", "in Queens", "Part of New York City"]);
    expect(words(part(queens, "Astoria"))).toEqual(["Queens (Astoria), NY", "Queens", "Astoria", "in Astoria", "Part of Queens"]);
    expect(words(town("Oak Lawn", "IL"))).toEqual(["Oak Lawn, IL", "Oak Lawn", null, null, null]);
    expect(words(town("Joliet", "IL"))).toEqual(["Joliet, IL", "Joliet", null, null, null]);
    // A town of the first dataset that is a section of a city.
    expect(words(town("Hyde Park", "MA"))[0]).toBe("Boston (Hyde Park), MA");
  });

  it("no place reads by its direction alone, in the label, on the page's copy or with its market", () => {
    let n = 0;
    net().places.forEach((p, i) => {
      for (const s of [p.name, placeWithState(on.w, i), cityName(net(), i), truckPlace(on.w, i)]) expect(SIDES.some((x) => s === x || s.startsWith(`${x},`)), s).toBe(false);
      if (!isSide(i)) return;
      n++;
      const s = sectionOf(net(), i)!;
      expect(s.side).toBe(s.section.toLowerCase());
      expect(partOfCity(net(), i)).toBe(`The ${s.side} side of ${s.city}`);
    });
    expect(n).toBe(603);
  });

  it("a hub city's parts read by the city's own name under each hub that goes by another", () => {
    const renamed = hubs.flatMap((x, k) => (data()[PLACE_OF_HUB[k]!]!.name !== x.name ? [{ hub: x.name, place: PLACE_OF_HUB[k]! }] : []));
    expect(renamed.map((x) => `${data()[x.place]!.name} as ${x.hub}`)).toEqual(["New York City as Newark", "Pomona as Ontario", "San Francisco as Oakland"]);
    const seen: Record<string, number> = {};
    for (const { hub, place } of renamed) {
      const own = data()[place]!;
      expect(net().places[place]!.name).toBe(hub);
      net().places.forEach((p, i) => {
        if (p.city !== place) return;
        seen[own.name] = (seen[own.name] ?? 0) + 1;
        expect(placeLabel(net(), i)).toBe(`${own.name} (${data()[i]!.name}), ${own.state}`);
        expect([cityName(net(), i), partOfCity(net(), i)]).toEqual([own.name, `Part of ${own.name}`]);
        for (const s of [p.name, ...searchNames(net(), i)]) expect(s).not.toContain(hub);
      });
    }
    // Pomona has no sections; the city that bears its hub's name keeps its own.
    expect(Object.keys(seen)).toEqual(["New York City", "San Francisco"]);
    expect(placeLabel(net(), part(town("Ontario", "CA"), "Southeast"))).toBe("Ontario (Southeast), CA");
    expect(placeLabel(net(), town("Oakland", "CA"))).toBe("Oakland, CA");
    expect(placeLabel(net(), net().places.findIndex((p, i) => p.city === town("Oakland", "CA") && isSide(i)))).toMatch(/^Oakland \(\w+\), CA$/);
  });
});

describe("a city's page", () => {
  const read = (i: number): Promise<string> => {
    S.townView = i;
    S.cityView = net().places[i]!.market;
    return withMiniDom((root) => {
      draw(root, h(CityPane, null));
      expect(faults(root)).toEqual([]);
      return all(root).find((e) => has(e, "citymeta"))!.parentNode!.textContent;
    });
  };
  it("a district heads its page by its full label and its side of the city; a city's people count its districts'", async () => {
    S.game = on as never;
    try {
      const text = await read(houNW);
      expect(text).toContain("Houston (Northwest), TX");
      expect(text).toContain(`Population ${net().places[houNW]!.pop.toLocaleString("en-US")} · The northwest side of Houston · `);
      const houston = town("Houston", "TX");
      const all = net().places.reduce((n, p, i) => (i === houston || p.city === houston ? n + p.pop : n), 0);
      expect(peopleOf(net(), houston)).toBe(all);
      expect(all).toBeGreaterThan(2_000_000);
      expect(await read(houston)).toContain(`Population ${all.toLocaleString("en-US")} · `);
    } finally {
      S.townView = S.cityView = null;
      S.game = null;
    }
  });
  it("a place nobody lives in says nothing of people", async () => {
    const none = net().places.flatMap((p, i) => (p.pop === 0 ? [i] : []));
    expect(none.length).toBeGreaterThan(20);
    S.game = on as never;
    try {
      for (const i of [part(town("Las Vegas", "NV"), "Northeast"), ...none.filter((i) => !isSide(i)).slice(0, 2)]) {
        const text = await read(i);
        expect(text).toContain(placeLabel(net(), i));
        expect(text).not.toMatch(/Population|people|\b0\b/);
        if (isSide(i)) expect(text).toContain("The northeast side of Las Vegas");
      }
    } finally {
      S.townView = S.cityView = null;
      S.game = null;
    }
  });
});

describe("the load board", () => {
  const every = () => boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query: "" });
  /** Runs `body` with a load on the truck's board between two places, the truck standing at `o`. */
  const withLane = async (o: number, d: number, body: (id: number) => Promise<void> | void): Promise<void> => {
    const l = every().find((x) => !x.block)!.l;
    const was = { originPlace: l.originPlace, destPlace: l.destPlace };
    const stood = truck.place;
    Object.assign(l, { originPlace: o, destPlace: d });
    truck.place = o;
    S.game = on as never;
    S.selTruck = truck.id;
    try {
      await body(l.id);
    } finally {
      Object.assign(l, was);
      truck.place = stood;
      S.selTruck = null;
      S.game = null;
    }
  };

  it("a card, the board's head and the table read a district as a side of its city", () =>
    withLane(houNW, part(town("New York City", "NY"), "Brooklyn"), async (id) => {
      const name = (k: number) => net().hubs[k]!.name;
      await withMiniDom((root) => {
        draw(root, h(LoadCard, { r: every().find((x) => x.l.id === id)!, truck, name }));
        const route = all(root).find((e) => has(e, "lcroute"))!;
        expect(all(route).find((e) => has(e, "l1"))!.textContent).toBe("Houston → New York City");
        expect(route.textContent).toContain("Pickup on the northwest side · delivery in Brooklyn");
        expect(faults(root)).toEqual([]);
      }, { width: 375 });
      await withMiniDom((root) => {
        draw(root, h(Loads, null));
        const from = all(root).find((e) => has(e, "boardfrom"))!.textContent;
        expect(from).toContain("From Houston");
        expect(from).toContain("Northwest side · ");
      }, { width: 375 });
      await withMiniDom((root) => {
        draw(root, h(LoadsTable, null));
        const lanes = all(root).filter((e) => has(e, "lane")).map((e) => e.textContent.trim());
        // A row's four lines, each end's part of its city under it.
        const rows = lanes.map((_, i) => lanes.slice(i, i + 4).join(" | "));
        expect(rows).toContain("● Houston, TX | Northwest side | ○ New York City, NY | Brooklyn");
      });
    }));

  it("each way round: a district at the delivery alone, and at both ends", () => {
    expect(DISTRICT.ends(null, partIn(net(), memSE))).toBe("Delivery on the southeast side");
    expect(DISTRICT.ends(partIn(net(), houNW), partIn(net(), memSE))).toBe("Pickup on the northwest side · delivery on the southeast side");
  });

  it("typing a city finds its districts and sections; a direction finds districts, each shown with its city", async () => {
    const l = every()[0]!.l;
    // Loads into another market, so only the place's own names are read.
    const to = (i: number) => ({ ...l, destPlace: i, dest: hubs.findIndex((x) => x.id === "PHX") });
    const houston = town("Houston", "TX");
    const parts = net().places.flatMap((p, i) => (p.city === houston ? [i] : []));
    expect(parts.length).toBe(9);
    for (const i of [houston, ...parts]) for (const q of ["houston", "houston, tx", "Houston TX"]) expect(destMatch(on.w, to(i), q), q).toBe(true);
    for (const q of ["northwest", "northwest houston", "houston (northwest), tx", "northwest houston, tx", "houston northwest"]) expect(destMatch(on.w, to(houNW), q), q).toBe(true);
    for (const q of ["northwest", "northwest houston, tx"]) expect(destMatch(on.w, to(part(houston, "East")), q), q).toBe(false);
    // One word of a town's own name doesn't bring every city's side of that word.
    for (const q of ["west palm beach", "south bend", "north little rock"]) expect(net().places.filter((_, i) => isSide(i) && destMatch(on.w, to(i), q) && !searchNames(net(), i).some((x) => q.split(" ").some((t) => cityName(net(), i).toLowerCase().startsWith(t))))).toEqual([]);
    expect(destMatch(on.w, to(part(town("West Palm Beach", "FL"), "North")), "west palm beach")).toBe(true);
    // Whatever a search by direction lists, a row of it names the city.
    for (const side of SIDES) net().places.forEach((_, i) => {
      if (isSide(i) && destMatch(on.w, to(i), side)) expect(cityName(net(), i)).toBe(data()[net().places[i]!.city!]!.name);
    });
    await withLane(houNW, memSE, (id) => {
      for (const query of ["houston", "northwest", "northwest houston", "southeast side of memphis", "memphis"]) expect(boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query }).some((x) => x.l.id === id), query).toBe(true);
      expect(boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query: "northeast" }).some((x) => x.l.id === id)).toBe(false);
    });
  });
});

describe("a postcard's lane", () => {
  it("goes by the places kept, where a district's name stands in two states", () => {
    // Kansas City, MO and KS: "Kansas City (West)" in both, on one market.
    const names = new Map<string, number[]>();
    net().places.forEach((p, i) => isSide(i) && names.set(p.name, [...(names.get(p.name) ?? []), i]));
    const twice = [...names.values()].filter((xs) => xs.length > 1);
    expect(twice.length).toBeGreaterThan(0);
    for (const to of [...twice.flat(), memSE]) {
      const card = { from: placeName(net(), houNW), to: placeName(net(), to), ...laneEnds(net(), { originPlace: houNW, destPlace: to }), lateH: 0 };
      const spec = haulSpec(on.w, c, card, 100) as { lanes: unknown; from: string; to: string; hub: number };
      expect(spec.lanes).toEqual([{ from: houNW, to }]);
      expect([spec.from, spec.to, spec.hub]).toEqual(["Houston", cityName(net(), to), net().places[to]!.market]);
      const month = monthSpec(on.w, c, { month: "1", profitFd: 1, kept: false, loads: 1, onTimePct: 1, miles: 1, closedDay: 1, lanes: [card] }) as { lanes: unknown };
      expect(month.lanes).toEqual([{ from: houNW, to }]);
    }
  });
});

describe("the docks' share", () => {
  const page = (cfg: EconomyConfig, id: string): string => buildWiki(cfg).pages.find((p) => p.article.id === id)!.html;
  /** The share of the country's first-come stops at the places whose docks the engine holds open. */
  const held = (w: World): number => {
    const { economy: e } = w.net;
    const k = COMMODITIES.flatMap((x, i) => (x.equipment === "van" && !w.cfg.docks.appointmentCommodities.includes(x.id) ? [i] : []));
    const n = e.places.length;
    const sum = (t: Float64Array, only: (p: number) => boolean): number => {
      let s = 0;
      for (let p = 0; p < n; p++) if (only(p)) for (const x of k) s += t[p * COMMODITY_COUNT + x]!;
      return s;
    };
    const open = (p: number): boolean => aroundTheClock(w, p);
    return (sum(e.production, open) / sum(e.production, () => true) + sum(e.consumption, open) / sum(e.consumption, () => true)) / 2;
  };

  /** The districts with a share of their own. */
  const OWN = applyLevers(ON, { "freight.districts": { enabled: true, aroundTheClockShare: 0.43 } });

  it("is the one the engine holds docks open by: the docks' own with the switch off and on, the districts' where the lever is set", () => {
    expect([alwaysOpenShare(OFF), alwaysOpenShare(ON)]).toEqual([OFF.docks.fcfsAroundTheClockShare, ON.docks.fcfsAroundTheClockShare]);
    expect(ON.freight.districts!.aroundTheClockShare).toBeUndefined();
    expect(alwaysOpenShare(OWN)).toBe(0.43);
    expect(alwaysOpenShare(OWN)).not.toBe(alwaysOpenShare(ON));
    for (const w of [off.w, on.w, { ...on.w, cfg: OWN }]) expect(Math.abs(held(w) - alwaysOpenShare(w.cfg))).toBeLessThan(0.02);
    // Off, a share beside the switch is not read.
    expect(alwaysOpenShare(applyLevers(OFF, { "freight.districts": { enabled: false, aroundTheClockShare: 0.43 } }))).toBe(OFF.docks.fcfsAroundTheClockShare);
  });

  it("both wiki pages on docks give it, the same with the switch off and on", () => {
    for (const [cfg, words, share] of [[OFF, "half", "50%"], [ON, "half", "50%"], [OWN, "43%", "43%"]] as const) {
      expect(page(cfg, "docks")).toContain(`together about ${words} of all first-come stops) never close.`);
      expect(page(cfg, "docks-and-detention")).toContain(`never close: together they take about ${share} of the first-come stops.`);
    }
  });
});

describe("the words on where a load starts and ends", () => {
  const page = (cfg: EconomyConfig, id: string): string => buildWiki(cfg).pages.find((p) => p.article.id === id)!.html;
  it("with the switch off, as without it; with it on, a city's districts, its suburbs and the towns around it", () => {
    // What a load is stands in for who moves freight and is on no page while that one is, so it is read as written.
    for (const [a, b, line] of [
      [page(OFF, "who-moves-freight"), page(ON, "who-moves-freight"), DISTRICT.castWhere],
      [whatALoadIs(OFF).body, whatALoadIs(ON).body, DISTRICT.loadWhere],
    ] as const) {
      expect(a).toContain("The towns and metros under each market");
      expect(a).not.toMatch(/city district|suburb|west side of|east side of/);
      expect(b).not.toContain("towns and metros");
      expect(b).toContain("towns, suburbs and city districts under each market");
      expect(b).toContain(districtLine(ON, line));
    }
  });

  it("the worked name is the network's own busiest district", () => {
    const f = freightOf(net().economy);
    const best = net().places.reduce((a, _, i) => (isSide(i) && (a < 0 || f[i]! > f[a]!) ? i : a), -1);
    const d = placeFacts(ON).district!;
    expect(d).toEqual({ at: placeLabel(net(), best), side: `the ${sectionOf(net(), best)!.side} side of ${cityName(net(), best)}` });
    expect(placeFacts(OFF)).toEqual({ count: loadPlaces().length, district: null });
    expect(districtLine(OFF, DISTRICT.guideFreight)).toBe("");
    expect(JSON.stringify(guidePages(ON))).toContain(`Chicago (New City), IL, or ${d.at} for ${d.side}.`);
  });

  it("the counts are the network's: 4,786 and 8,600", () => {
    expect([placeCount(OFF), placeCount(ON), net().places.length]).toEqual([4_786, 8_600, 8_600]);
    expect(JSON.stringify(guidePages(ON))).toContain("8,600 towns, suburbs and city districts");
    expect(page(ON, "places-and-commodities")).toContain("There are 8,600 of them.");
  });

  it("the lines beside a figure stay within a help line at the longest names", () => {
    const city = net().places.reduce((a, _, i) => (cityName(net(), i).length > a.length && sectionOf(net(), i) ? cityName(net(), i) : a), "");
    const side = DISTRICT.onSide("northwest");
    for (const line of [DISTRICT.sideOf("northwest", city), DISTRICT.ends(side, side)!, `${DISTRICT.side("Northwest")} · 1,000 loads`]) expect(line.length).toBeLessThanOrEqual(HELP_MAX);
  });
});

describe("a city's parts on the map", () => {
  const P = fitProjection(MAP_W, MAP_H);
  const project = (lon: number, lat: number) => P.project(lon, lat) as [number, number];
  const hubXY = hubs.map((x) => project(x.lon, x.lat));
  /** A phone at three device pixels a CSS pixel, and a laptop at one and at two. */
  const SCREENS = [
    { w: 375, hgt: 812, dpr: 3 },
    { w: 1280, hgt: 800, dpr: 1 },
    { w: 1280, hgt: 800, dpr: 2 },
  ];
  const at = (k: number, dpr: number) => mapSpots(net(), hubXY, project, k, dpr)!;

  it("from 6x the busiest districts are dots where they stand, over the city's picture", () => {
    const s = at(8, 1);
    for (const i of [houNW, memSE]) {
      const dot = s.dots.find((q) => q.i === i)!;
      const p = net().places[i]!;
      expect([dot.x, dot.y]).toEqual(project(p.lon, p.lat));
      expect(Math.min(...hubXY.map(([x, y]) => Math.hypot(x - dot.x, y - dot.y)))).toBeLessThan(16);
    }
    // A phone too, at its closest zoom.
    for (const i of [houNW, memSE, part(town("Dallas", "TX"), "Northwest")]) expect(at(8, 3).dots.some((q) => q.i === i), placeLabel(net(), i)).toBe(true);
    // At 4x a city's own picture still stands for its parts.
    expect(at(PARTS_FROM - 2, 1).dots.some((q) => net().places[q.i]!.city !== undefined && hubXY.some(([x, y]) => Math.hypot(x - q.x, y - q.y) < 16))).toBe(false);
  });

  it("the busiest dots come first, and no screen carries many more than 80", () => {
    const f = freightOf(net().economy);
    const rows: string[] = [];
    for (const { w, hgt, dpr } of SCREENS)
      for (const k of [4, 6, 8]) {
        const s = at(k, dpr);
        s.dots.forEach((q, i) => i && expect(f[q.i]!).toBeLessThanOrEqual(f[s.dots[i - 1]!.i]!));
        const [W, H] = [(w * dpr) / k, (hgt * dpr) / k];
        let most = 0;
        for (let x = 0; x < MAP_W; x += W / 8) for (let y = 0; y < MAP_H; y += H / 8) most = Math.max(most, s.dots.filter((q) => q.x >= x && q.x < x + W && q.y >= y && q.y < y + H).length);
        expect(most).toBeLessThanOrEqual(88);
        for (const id of ["CHI", "DAL", "HOU", "MEM", "EWR"]) {
          const [cx, cy] = hubXY[hubs.findIndex((q) => q.id === id)]!;
          const seen = (xs: { x: number; y: number }[]) => xs.filter((q) => Math.abs(q.x - cx) < W / 2 && Math.abs(q.y - cy) < H / 2).length;
          rows.push(`${w}@${dpr} ${id} ${k}x: ${seen(s.towns)} pictures, ${seen(s.dots)} dots; the fullest screen ${most}`);
          expect(seen(s.dots), rows.at(-1)).toBeLessThanOrEqual(80);
        }
      }
    if (process.env.LANES_MAP_COUNTS) console.log(rows.join("\n"));
  });

  it("a tap on a dot opens it, before the city whose picture it stands over; the city's middle stays the city's", () => {
    for (const { dpr } of SCREENS)
      for (const k of [6, 8]) {
        const s = at(k, dpr);
        const near = (4 * dpr) / k; // 4 CSS pixels off the mark
        for (const q of s.dots) expect(nearestDot(s, hubXY, q.x + near, q.y, k, dpr), placeLabel(net(), q.i)).toBe(q.i);
        for (const [x, y] of hubXY) expect(nearestDot(s, hubXY, x, y, k, dpr)).toBeNull();
        for (const t of s.towns) expect(nearestDot(s, hubXY, t.x, t.y, k, dpr)).toBeNull();
        // 13 CSS pixels from every dot is no dot's.
        const q = s.dots[0]!;
        expect(nearestDot({ towns: [], dots: [q] }, [], q.x + (13 * dpr) / k, q.y, k, dpr)).toBeNull();
      }
    expect(nearestDot(at(4, 1), hubXY, at(4, 1).dots[0]!.x, at(4, 1).dots[0]!.y, 4, 1)).toBeNull();
    expect(mapSpots(off.w.net, hubXY, project, 8, 1)).toBeNull();
  });
});
