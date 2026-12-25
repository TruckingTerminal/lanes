import "./seed.js";
import { beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { hubs, loadPlaces, PLACE_OF_HUB } from "@lanes/data";
import { DISTRICT_TOWN_CITY } from "../../../packages/data/src/districts.js";
import type { Company, Load, Truck } from "@lanes/engine";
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
import { mapSpots, mapTowns, nearestSpot, townFloor, underCity } from "../src/mapplaces.js";
import { districtLine, networkOf, placeCount } from "../src/network.js";
import { cityName, cityOfName, laneEnds, peopleOf, placeLabel, placeName, sectionOf } from "../src/placewords.js";
import { haulSpec, monthSpec, placeNamed } from "../src/postcard.js";
import { nearestPlace } from "../src/rolling.js";
import { statusText } from "../src/logic.js";
import { S } from "../src/state.js";
import { CityPane } from "../src/ui/CityPane.js";
import { LoadCard } from "../src/ui/panels/Board.js";
import { LoadsTable } from "../src/ui/panels/Loads.js";
import { buildWiki } from "../src/wiki/site.js";
import { faults } from "./helpguard.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, withMiniDom, type MiniEl } from "./minidom.js";

/** The page with freight.districts on and off: names, people, lookups, the map's places and the words, each world built from its own config. */
const OFF = applyLevers(GAME_RUN, { "freight.districts.enabled": false });
const ON = applyLevers(GAME_RUN, { "freight.districts.enabled": true });

let off: TestGame;
let on: TestGame;
let c: Company;
let truck: Truck;
const net = () => on.w.net;
const at = (name: string, state: string): number => {
  const i = net().economy.places.findIndex((p) => p.name === name && p.state === state);
  expect(i, name).toBeGreaterThanOrEqual(0);
  return i;
};
const has = (e: MiniEl, k: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(k);

beforeAll(async () => {
  off = await TestGame.create(undefined, undefined, 9_404, OFF);
  on = await TestGame.create(undefined, undefined, 9_404, ON);
  c = on.join("District Freight", "fleet", "CHI")!;
  truck = on.w.trucksByCompany.get(c.id)![0]!;
}, 120_000);

describe("a place's name", () => {
  it("with the switch off: every place by its name and state, and no section", () => {
    const n = off.w.net;
    expect(n.places.length).toBe(loadPlaces().length);
    n.places.forEach((p, i) => {
      expect(sectionOf(n, i)).toBeNull();
      expect([placeWithState(off.w, i), placeName(n, i), cityName(n, i), cityOfName(p.name), peopleOf(n, i)]).toEqual([`${p.name}, ${p.state}`, p.name, p.name, p.name, p.pop]);
    });
    expect(laneEnds(n, { originPlace: 1, destPlace: 2 })).toEqual({});
  });

  it("with it on: a section by its city first, a town and a suburb by their own names", () => {
    const n = net();
    const newCity = at("New City", "IL");
    expect(placeWithState(on.w, newCity)).toBe("Chicago (New City), IL");
    expect(n.places[newCity]!.name).toBe("Chicago (New City)");
    expect(cityName(n, newCity)).toBe("Chicago");
    expect(placeLabel(n, at("Brooklyn", "NY"))).toBe("New York City (Brooklyn), NY");
    expect(placeLabel(n, at("Astoria", "NY"))).toBe("Queens (Astoria), NY");
    // Every town the network without sections has keeps its label at its index, but the few that are sections of a city.
    const part = new Map(DISTRICT_TOWN_CITY);
    expect(part.size).toBe(5);
    off.w.net.places.forEach((p, i) => expect(placeLabel(n, i)).toBe(part.has(i) ? `${n.economy.places[part.get(i)!]!.name} (${p.name}), ${p.state}` : placeLabel(off.w.net, i)));
    let sections = 0;
    let added = 0;
    n.places.forEach((p, i) => {
      const s = sectionOf(n, i);
      if (s) sections++;
      else if (i >= off.w.net.places.length) added++;
      expect(p.name).toBe(placeName(n, i));
      expect(cityOfName(p.name)).toBe(cityName(n, i));
      if (s) expect(placeLabel(n, i)).toBe(`${n.economy.places[p.city!]!.name} (${n.economy.places[i]!.name}), ${p.state}`);
      else if (i >= off.w.net.places.length) expect(placeLabel(n, i)).toBe(`${n.economy.places[i]!.name}, ${p.state}`);
    });
    expect(sections).toBeGreaterThan(300);
    expect(added).toBeGreaterThan(2_000);
  });

  it("a truck's place with its market: a section in its own city's market by its name, in another's with the market named", () => {
    const w = on.w;
    expect(truckPlace(w, at("New City", "IL"))).toBe("Chicago (New City)");
    const away = w.net.places.findIndex((p, i) => p.city !== undefined && w.net.hubs[p.market]!.name !== sectionOf(w.net, i)!.city);
    expect(truckPlace(w, away)).toBe(`${placeName(w.net, away)}, ${w.net.hubs[w.net.places[away]!.market]!.name} market`);
    const town = w.net.places.findIndex((p) => p.name === "Sherman" && p.state === "TX");
    expect(truckPlace(w, town)).toBe("Sherman (Dallas market)");
  });

  it("the nearest place on the road and a truck's line read a section with its city", () => {
    const i = at("New City", "IL");
    const p = net().places[i]!;
    expect(nearestPlace(on.w, p.lat, p.lon)).toBe("Chicago (New City)");
    S.game = on as never;
    const was = { place: truck.place, status: truck.status };
    Object.assign(truck, { place: i, status: "idle" });
    try {
      expect(statusText(truck)).toContain("Chicago (New City)");
      expect(statusText(truck, true)).toContain("Chicago");
      expect(statusText(truck, true)).not.toContain("New City");
    } finally {
      Object.assign(truck, was);
      S.game = null;
    }
  });
});

describe("a city's people", () => {
  it("a city counts its sections', a section its own", () => {
    const n = net();
    const chicago = PLACE_OF_HUB[hubs.findIndex((x) => x.id === "CHI")]!;
    const own = n.places.filter((p) => p.city === chicago).reduce((s, p) => s + p.pop, n.places[chicago]!.pop);
    expect(peopleOf(n, chicago)).toBe(own);
    expect(own).toBeGreaterThan(2_500_000);
    const s = at("New City", "IL");
    expect(peopleOf(n, s)).toBe(n.places[s]!.pop);
    // A section with sections of its own counts them, and its city counts them all once.
    const queens = at("Queens", "NY");
    expect(peopleOf(n, queens)).toBeGreaterThan(n.places[queens]!.pop);
    expect(peopleOf(n, 0)).toBeGreaterThan(8_000_000);
    const tops = n.places.map((p, i) => (p.city === undefined ? peopleOf(n, i) : 0));
    expect(tops.reduce((a, b) => a + b, 0)).toBe(n.places.reduce((a, p) => a + p.pop, 0));
  });

  it("the city pane heads a section with its city, its own people and the city it's part of", async () => {
    S.game = on as never;
    try {
      const s = at("New City", "IL");
      const read = async (town: number): Promise<string> => {
        S.townView = town;
        S.cityView = net().places[town]!.market;
        return withMiniDom((root) => {
          draw(root, h(CityPane, null));
          expect(faults(root)).toEqual([]);
          return root.textContent;
        });
      };
      const text = await read(s);
      expect(text).toContain("Chicago (New City), IL");
      expect(text).toContain(`${net().places[s]!.pop.toLocaleString("en-US")}`);
      expect(text).toContain(DISTRICT.partOf("Chicago"));
      const city = await read(PLACE_OF_HUB[net().places[s]!.market]!);
      expect(city).toContain(peopleOf(net(), PLACE_OF_HUB[net().places[s]!.market]!).toLocaleString("en-US"));
      expect(city).not.toContain("Part of");
    } finally {
      S.townView = S.cityView = null;
      S.game = null;
    }
  });
});

describe("the load board", () => {
  const load = (o: number, d: number): Load => {
    const l = [...on.w.loads.values()].find((x) => x.status === "open")!;
    return { ...l, originPlace: o, destPlace: d, dest: hubs.findIndex((x) => x.id === "PHX") };
  };
  const every = () => boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query: "" });
  /** Runs `body` with a load on the truck's board picked up in New City and delivered in Brooklyn. */
  const withLane = async (body: (id: number) => Promise<void> | void): Promise<void> => {
    const l = every().find((x) => !x.block)!.l;
    const was = { originPlace: l.originPlace, destPlace: l.destPlace };
    Object.assign(l, { originPlace: at("New City", "IL"), destPlace: at("Brooklyn", "NY") });
    S.game = on as never;
    S.selTruck = truck.id;
    try {
      await body(l.id);
    } finally {
      Object.assign(l, was);
      S.selTruck = null;
      S.game = null;
    }
  };
  it("typing a city finds its sections' loads, and a section by its own name", async () => {
    const s = at("New City", "IL");
    const l = load(0, s);
    for (const q of ["chicago", "chicago, il", "new city", "chicago (new city), il", "il"]) expect(destMatch(on.w, l, q), q).toBe(true);
    for (const q of ["dallas", "tx", "city"]) expect(destMatch(on.w, l, q), q).toBe(false);
    const astoria = load(0, at("Astoria", "NY"));
    for (const q of ["astoria", "queens", "new york city"]) expect(destMatch(on.w, astoria, q), q).toBe(true);
    // The board's own search reads the same names.
    await withLane((id) => {
      for (const query of ["chicago", "new city", "brooklyn", "new york city"]) expect(boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query }).some((x) => x.l.id === id), query).toBe(true);
      expect(boardRows(on.w, c, truck, { dest: "any", maxDh: 300, query: "astoria" }).some((x) => x.l.id === id)).toBe(false);
    });
  });

  it("a card's lane reads the cities, its sections on a line under it; the table's lane the same", () =>
    withLane(async (id) => {
      const name = (k: number) => on.w.net.hubs[k]!.name;
      const route = (root: MiniEl, r: ReturnType<typeof every>[number]): MiniEl => {
        draw(root, h(LoadCard, { r, truck, name }));
        return all(root).find((e) => has(e, "lcroute"))!;
      };
      await withMiniDom((root) => {
        const at375 = route(root, every().find((x) => x.l.id === id)!);
        expect(all(at375).find((e) => has(e, "l1"))!.textContent).toBe("Chicago → New York City");
        expect(at375.textContent).toContain("Pickup in New City · delivery in Brooklyn");
        expect(faults(root)).toEqual([]);
      }, { width: 375 });
      const plain = every().find((x) => !sectionOf(net(), x.l.originPlace) && !sectionOf(net(), x.l.destPlace))!;
      await withMiniDom((root) => expect(route(root, plain).textContent).not.toMatch(/Pickup in|Delivery in|\(/));
      await withMiniDom((root) => {
        draw(root, h(LoadsTable, null));
        const lanes = all(root).filter((e) => has(e, "lane")).map((e) => e.textContent.trim());
        for (const line of ["● Chicago, IL", "New City", "○ New York City, NY", "Brooklyn"]) expect(lanes).toContain(line);
        expect(faults(root)).toEqual([]);
      });
    }));
});

describe("a pay card's and a postcard's lane", () => {
  it("takes the lane's own places where a name stands twice in a state and a market", () => {
    const n = net();
    const twice = n.places.map((_, i) => i).filter((i) => placeLabel(n, i) === "Newark, NJ");
    expect(twice.length).toBe(2);
    expect(new Set(twice.map((i) => n.places[i]!.market)).size).toBe(1);
    const s = at("New City", "IL");
    for (const i of twice) {
      const card = { from: placeName(n, s), to: placeName(n, i), ...laneEnds(n, { originPlace: s, destPlace: i }), lateH: 0 };
      const spec = haulSpec(on.w, c, card, 100) as { lanes: { from: number; to: number }[]; from: string; to: string };
      expect(spec.lanes).toEqual([{ from: s, to: i }]);
      expect([spec.from, spec.to]).toEqual(["Chicago", "Newark"]);
      const month = monthSpec(on.w, c, { month: 1, profitFd: 1, kept: null, loads: 1, onTimePct: 1, miles: 1, closedDay: 1, lanes: [card] } as never) as { lanes: unknown };
      expect(month.lanes).toEqual([{ from: s, to: i }]);
    }
  });
  it("with the switch off reads the names alone, the largest first", () => {
    const w = off.w;
    const newark = placeNamed(w, "Newark")!;
    expect(w.net.places.filter((p) => p.name === "Newark").every((p) => p.pop <= w.net.places[newark]!.pop)).toBe(true);
    const spec = haulSpec(w, w.companies[0]!, { from: "Dallas", to: "Chicago", ...laneEnds(w.net, { originPlace: 5, destPlace: 6 }), lateH: 0 }, 100) as { from: string; to: string };
    expect([spec.from, spec.to]).toEqual(["Dallas", "Chicago"]);
  });
});

describe("the map's places", () => {
  const P = fitProjection(MAP_W, MAP_H);
  const project = (lon: number, lat: number) => P.project(lon, lat) as [number, number];
  const hubXY = hubs.map((x) => project(x.lon, x.lat));
  const ZOOMS = [4, 6, 8];
  /** What stands in a laptop's view of a city (1280 by 800 at one device pixel to a CSS pixel). */
  const inView = (id: string, k: number, x: number, y: number): boolean => {
    const [cx, cy] = hubXY[hubs.findIndex((q) => q.id === id)]!;
    return Math.abs(x - cx) < 640 / k && Math.abs(y - cy) < 400 / k;
  };
  const towns = (n: Parameters<typeof mapTowns>[0], k: number): [number, number][] =>
    mapTowns(n).filter((p) => p.pop >= townFloor(k)).map((p) => project(p.lon, p.lat)).filter(([x, y]) => !underCity(hubXY, x, y));

  it("with the switch off: the network's own places, and no dots", () => {
    expect(mapTowns(off.w.net)).toBe(off.w.net.places);
    for (const k of ZOOMS) expect(mapSpots(off.w.net, hubXY, project, k, 1)).toBeNull();
    expect(ZOOMS.map(townFloor)).toEqual([80_000, 30_000, 10_000]);
  });

  it("with it on: the pictures around a big city about as many as before, a dot only with room around it", () => {
    const before = off.w.net;
    const rows: string[] = [];
    for (const k of ZOOMS) {
      const s = mapSpots(net(), hubXY, project, k, 1)!;
      expect(s.towns.length).toBe(towns(net(), k).length);
      for (const id of ["CHI", "DAL", "EWR"]) {
        const was = towns(before, k).filter(([x, y]) => inView(id, k, x, y)).length;
        const every = net().places.filter((p) => p.pop >= townFloor(k)).map((p) => project(p.lon, p.lat)).filter(([x, y]) => inView(id, k, x, y)).length;
        const pics = s.towns.filter((q) => inView(id, k, q.x, q.y)).length;
        const dots = s.dots.filter((q) => inView(id, k, q.x, q.y)).length;
        rows.push(`${id} ${k}x: ${was} pictures before, ${pics} pictures and ${dots} dots now, of ${every} places with the zoom's people`);
        expect(pics, rows.at(-1)).toBeLessThanOrEqual(was + 8);
      }
      const spots = [...s.towns.map((q) => ({ ...q, dot: false })), ...s.dots.map((q) => ({ ...q, dot: true }))];
      // 24 CSS pixels between two dots and from a dot to a town; a section or a district of a city, from 6x, 10 from a town's middle.
      const part = (q: { i: number; dot: boolean }): boolean => k >= 6 && q.dot && net().places[q.i]!.city !== undefined;
      const near = spots.flatMap((a, i) => spots.slice(i + 1).filter((b) => (a.dot || b.dot) && Math.hypot(a.x - b.x, a.y - b.y) < ((!a.dot && part(b)) || (!b.dot && part(a)) ? 10 : 24) / k));
      expect(near).toEqual([]);
      for (const q of s.dots) {
        if (!part({ ...q, dot: true })) expect(net().places[q.i]!.pop).toBeGreaterThanOrEqual(townFloor(k));
        expect(hubXY.every(([x, y]) => Math.hypot(x - q.x, y - q.y) >= (part({ ...q, dot: true }) ? 10 / k : 16))).toBe(true);
      }
      expect(new Set(spots.map((q) => q.i)).size).toBe(spots.length);
    }
    if (process.env.LANES_MAP_COUNTS) console.log(rows.join("\n"));
    expect(mapSpots(net(), hubXY, project, 3, 1)).toEqual({ towns: [], dots: [] });
  });

  it("counts every person once, and a tap opens the nearest place drawn", () => {
    const pop = (xs: readonly { pop: number }[]): number => xs.reduce((a, p) => a + p.pop, 0);
    expect(pop(mapTowns(net()))).toBe(pop(net().places));
    const s = mapSpots(net(), hubXY, project, 8, 1)!;
    for (const q of [...s.dots.slice(0, 200), ...s.towns.slice(0, 200)]) expect(nearestSpot(s, q.x + 0.4, q.y, 7)).toBe(q.i);
    expect(nearestSpot(s, -500, -500, 7)).toBeNull();
    expect(s.dots.some((q) => sectionOf(net(), q.i))).toBe(true);
  });
});

describe("the words", () => {
  const TOWNS = "towns and metros";
  const guide = (cfg: typeof ON): string => JSON.stringify(guidePages(cfg));
  const article = (cfg: typeof ON): string => buildWiki(cfg).pages.find((p) => p.article.id === "places-and-commodities")!.html;

  it("with the switch off: the count and the words as they read without it", () => {
    expect(placeCount(OFF)).toBe(loadPlaces().length);
    expect(guide(OFF)).toContain(`<b>places</b>: ${loadPlaces().length} ${TOWNS} under`);
    expect(guide(OFF)).not.toContain("Freight starts where the plants");
    expect(article(OFF)).toContain(`Under them sit thousands of places: ${TOWNS}, each with`);
    expect(article(OFF)).not.toContain("city districts");
  });

  it("with it on: the network's own count, and where freight starts and ends", () => {
    const n = net().places.length;
    expect([placeCount(ON), networkOf(ON).places.length]).toEqual([n, n]);
    expect(guide(ON)).toContain(`<b>places</b>: ${n.toLocaleString("en-US")} towns, suburbs and city districts under`);
    expect(guide(ON)).toContain(districtLine(ON, DISTRICT.guideFreight));
    expect(article(ON)).toContain(DISTRICT.wikiPlaces);
    expect(article(ON)).toContain(districtLine(ON, (at, side) => DISTRICT.wikiFreight(n.toLocaleString("en-US"), at, side)));
    // The place the words name as an example reads so on the board.
    expect(districtLine(ON, DISTRICT.guideFreight)).toContain(placeLabel(net(), at("New City", "IL")));
    expect(networkOf(OFF).places.length).toBe(loadPlaces().length);
  });

  it("the lines beside a figure stay short, at the longest names the network has", () => {
    const n = net();
    const names = n.places.map((_, i) => sectionOf(n, i)).filter((s) => s !== null);
    const long = names.reduce((a, s) => (s.section.length > a.length ? s.section : a), "");
    const city = names.reduce((a, s) => (s.city.length > a.length ? s.city : a), "");
    const at = DISTRICT.inSection(long);
    for (const line of [DISTRICT.partOf(city), DISTRICT.ends(at, at)!, DISTRICT.ends(at, null)!, DISTRICT.ends(null, at)!, DISTRICT.inMarket(`${city} (${long})`, city)]) expect(line.length).toBeLessThanOrEqual(HELP_MAX);
    expect(DISTRICT.ends(null, null)).toBeNull();
  });
});
