// Builds packages/data/src/districts.ts, the second places dataset (config freight.districts): the towns of places.ts in
// their order, then the places it folds away or leaves out, and the jobs at every place in the businesses that ship and
// receive freight (src/freightBusinesses.ts). From GeoNames cities500 (CC BY 4.0, geonames.org) and the U.S. Census
// Bureau's ZIP Codes Business Patterns 2022 and 2023 Gazetteer (ZIP code tabulation areas).
//
//   npx tsx packages/data/tools/build-districts.mjs <cities500.txt> <zbp22detail.txt> <2023_Gaz_zcta_national.txt> <repo root>
//
// The same inputs give the same bytes.
//
// Places: every row of places.ts keeps its index, name, point, market and road, with its own people only (what places.ts
// folded in stands on its own here). Added after them: every town over BIG people, every section of a city GeoNames counts
// over SECTION_MIN people (Chicago's New City, New York's Queens), and every smaller town whose businesses that move
// freight have FREIGHT_JOBS jobs. A city's own row carries only the people its sections don't. A place within
// FOLD_MI of a bigger one folds into it. Every name is GeoNames'.
//
// Businesses: each ZIP code area belongs to the town it is addressed to, where that is a town near by and not a big city,
// else to the place nearest its centre (homeOf below). In an office district (over DESKS jobs a square
// mile) the freight businesses' jobs count down by as much as the district is over it. The Census counts establishments
// by industry and by size class and leaves out what is under three: an industry with one or two establishments in a ZIP
// code has no row, and a size class with one or two reads "N". Both are filled in from what is known (fillIn below).
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { economyConfig } from "@lanes/config";
import { FREIGHT_BUSINESSES } from "../src/freightBusinesses.js";
import { PLACE_OF_HUB, PLACE_ROWS } from "../src/places.js";
import { hubs } from "../src/hubs.js";
import { RoadNetwork } from "../src/roadNetwork.js";

const [citiesPath, zbpPath, gazPath, repo] = process.argv.slice(2);
if (!repo) throw new Error("usage: build-districts.mjs <cities500.txt> <zbp22detail.txt> <2023_Gaz_zcta_national.txt> <repo>");

const BIG = 10_000; // every town this size is in
const SECTION_MIN = 2_000; // a city's section this size is in
const FREIGHT_JOBS = 500; // a smaller town with this many jobs in the businesses that move freight is in
const FOLD_MI = 1; // a place this close to a bigger one is the same place to a truck
const NAME_MI = 5; // a GeoNames row of the same name and state this near a row of places.ts is that town (its point moves between editions)
const PEOPLE_MI = 5; // a town left out counts its people with the place nearest it, within this
const ZIP_MI = 40; // a ZIP code area belongs to the nearest place within this
const NAMED_MI = 15; // but to the town it is addressed to, within this, where that town…
const NAMED_TOP = 100_000; // …has no more people than this (a big city's ZIP codes go to its sections and suburbs)
const STANDS = 3_000; // a big city's ZIP code goes to a place of this many people, or one whose own ZIP codes make it a freight town
const DESKS = 20_000; // jobs a square mile past which a maker's or wholesaler's jobs are more and more its offices
const PER_SQ_MI = 3_000; // people a square mile inside a city: how far from its centre a city's sections can lie
const SECTION_TOP = 1 / 3; // a section counted at more of its city than this is a miscount (some repeat the city's own number)…
const SECTION_MISCOUNT = 1 / 10; // …and counts as this much of it
const MIN_JOBS = 10; // under this a business's jobs at a place are dropped
/** Jobs an establishment has, by the Census's size class: under 5, 5-9, 10-19, 20-49, 50-99, 100-249, 250-499, 500-999, 1,000 and over. */
const CLASS_JOBS = [2, 7, 14, 32, 70, 160, 350, 700, 1500];
const STATES = new Set("AL AZ AR CA CO CT DE DC FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const TOWN = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"]);
const BOROUGHS = new Set(["5110302", "5133273", "5125771", "5110266", "5139568"]); // Brooklyn, Queens, Manhattan, the Bronx, Staten Island: sections of New York City

/** GeoNames rows whose name is a note or one property's and not a town's: a duplicate's mark, a remainder, a former place, a trailer park, a campus. */
const NOTE = /duplicate|https?:|[()/]|mobile home park|\bUniversity of\b|^UC |Research Park|Complex$|Town Center$/i;
/** Military posts: they get the ZIP codes addressed to them and no others, and none is added. */
const POST = /Air Force|\bAFB\b|\bArmy\b|\bNaval\b|Joint Base|Space Force|Marine Corps| Base$|^Fort (Bliss|Cavazos|Carson|Riley North|Campbell North|Knox|Polk (North|South)|Novosel|Stewart|Irwin|Drum|Belvoir|Dix|Leonard Wood|George G Mead Junction)$|^Camp (Pendleton (North|South)|Swift)$/;
const REPEAT_MI = 5; // two towns within this whose names are one inside the other ("Tempe", "Tempe Junction")…
const REPEAT = 0.8; // …and whose counts are this near each other are one town counted twice: the longer name is left out

const RAD = Math.PI / 180;
const mi = (a, b) => {
  const sLat = Math.sin(((b.lat - a.lat) * RAD) / 2);
  const sLon = Math.sin(((b.lon - a.lon) * RAD) / 2);
  const h = sLat * sLat + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * sLon * sLon;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
};
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Points on a grid of quarter degrees, to find the nearest one. */
class Near {
  constructor() {
    this.cells = new Map();
  }
  add(p) {
    const k = `${Math.floor(p.lat * 4)},${Math.floor(p.lon * 4)}`;
    if (!this.cells.has(k)) this.cells.set(k, []);
    this.cells.get(k).push(p);
  }
  /** Every point within `within` miles, nearest first (ties: the first added). */
  all(p, within) {
    const ry = Math.ceil((within / 69) * 4);
    const rx = Math.ceil((within / (69 * Math.cos(p.lat * RAD))) * 4);
    const cy = Math.floor(p.lat * 4);
    const cx = Math.floor(p.lon * 4);
    const out = [];
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        for (const q of this.cells.get(`${y},${x}`) ?? []) {
          const d = mi(p, q);
          if (d <= within) out.push({ q, d });
        }
      }
    }
    return out.sort((a, b) => a.d - b.d || a.q.at - b.q.at);
  }
  /** The nearest point within `within` miles, or null. */
  one(p, within) {
    return this.all(p, within)[0] ?? null;
  }
}

// --- GeoNames: towns and city sections, lower 48 ---
const geo = readFileSync(citiesPath, "utf8")
  .split("\n")
  .map((line) => line.split("\t"))
  .filter((f) => f.length > 15 && f[8] === "US" && STATES.has(f[10]) && (TOWN.has(f[7]) || f[7] === "PPLX") && !NOTE.test(f[2] || f[1]))
  .map((f) => ({ gid: Number(f[0]), name: f[2] || f[1], state: f[10], county: f[11], lat: Number(f[4]), lon: Number(f[5]), count: Number(f[14]) || 0, section: f[7] === "PPLX" || BOROUGHS.has(f[0]), borough: BOROUGHS.has(f[0]), post: POST.test(f[2] || f[1]) }))
  .filter((p) => p.lat > 24 && p.lat < 50 && p.lon > -125 && p.lon < -66)
  .sort((a, b) => b.count - a.count || byText(a.name, b.name) || a.gid - b.gid);
geo.forEach((p, i) => (p.at = i));
for (const p of geo) if (/["\\\n]/.test(p.name)) throw new Error(`a name to look at: ${p.name}`);

// Each section's city: the biggest town of its state (of its county, where one is) whose circle at PER_SQ_MI holds it. A
// borough's city is New York; a section in a borough's county is the borough's.
const reachOf = (p) => Math.sqrt(p.count / (Math.PI * PER_SQ_MI));
const cities = new Near();
for (const p of geo) if ((!p.section || p.borough) && p.count >= BIG) cities.add(p);
const nyc = geo.find((p) => p.name === "New York City" && p.state === "NY");
for (const p of geo) {
  if (!p.section) continue;
  if (p.borough) {
    p.city = nyc;
    continue;
  }
  const holds = cities.all(p, 35).filter(({ q, d }) => q !== p && q.state === p.state && d <= reachOf(q));
  const own = holds.filter(({ q }) => q.county === p.county);
  const pick = (own.length ? own : holds).sort((a, b) => b.q.count - a.q.count || a.q.at - b.q.at)[0];
  p.city = pick ? pick.q : null;
}
let miscounts = 0;
for (const p of geo) {
  p.people = p.count;
  if (p.section && !p.borough && p.city && p.count > p.city.count * SECTION_TOP) {
    p.people = Math.round(p.city.count * SECTION_MISCOUNT);
    miscounts++;
  }
}
// A city's own row keeps what its sections don't count, a twentieth of its people at least (the centre stands).
const inSections = new Map();
for (const p of geo) if (p.city) inSections.set(p.city, (inSections.get(p.city) ?? 0) + p.people);
for (const [city, n] of inSections) city.people = Math.max(Math.round(city.count * 0.05), city.people - n);

// Towns counted twice.
const repeats = new Set();
{
  const bare = (p) => p.name.toLowerCase().replace(/[^a-z]/g, "");
  const towns = new Near();
  for (const p of geo) if (!p.section && p.count >= BIG) towns.add(p);
  for (const p of geo) {
    if (p.section || p.count < BIG) continue;
    if (towns.all(p, REPEAT_MI).some(({ q }) => q !== p && q.state === p.state && bare(p).length > bare(q).length && bare(p).includes(bare(q)) && Math.min(p.count, q.count) >= REPEAT * Math.max(p.count, q.count))) repeats.add(p);
  }
}

// --- the Census: ZIP code areas and their businesses ---
const centres = new Map();
for (const line of readFileSync(gazPath, "utf8").split("\n").slice(1)) {
  const f = line.trim().split(/\s+/);
  if (f.length < 7) continue;
  centres.set(f[0], { lat: Number(f[5]), lon: Number(f[6]), sqMi: Number(f[3]) });
}
/** zip → { state, city, rows: naics → [est, class counts (-1 withheld)] }. NAICS codes without their padding ("" the total). */
const zips = new Map();
{
  const fd = openSync(zbpPath, "r");
  const buf = Buffer.alloc(1 << 24);
  let rest = "";
  const take = (line) => {
    const f = line.trim().replace(/^"|"$/g, "").split(/"?,"?/);
    if (f[0] === "zip" || f[0] === "") return;
    // The name holds a comma ("CHICAGO, IL"), so count from both ends.
    const n = f.length;
    const state = f[n - 2];
    if (!STATES.has(state)) return;
    const at = f.findIndex((x, i) => i > 0 && /^(-{6}|\d{2}----|\d{3}\/\/\/|\d{4}\/\/|\d{5}\/|\d{6})$/.test(x));
    if (at < 0 || n - at < 14) throw new Error(`zbp row: ${line}`);
    const code = f[at].replace(/[-/]/g, "");
    if (code.length > 5) return; // five digits settle every row of freightBusinesses.ts
    const nums = f.slice(at + 1, at + 11);
    const est = Number(nums[0]);
    const cls = nums.slice(1).map((x) => (x === "N" ? -1 : Number(x)));
    if (!Number.isInteger(est) || cls.length !== 9 || cls.some((x) => !Number.isInteger(x))) throw new Error(`zbp row: ${line}`);
    let z = zips.get(f[0]);
    if (!z) zips.set(f[0], (z = { zip: f[0], state, city: f[n - 3], rows: new Map() }));
    z.rows.set(code, [est, cls]);
  };
  for (;;) {
    const n = readSync(fd, buf, 0, buf.length, null);
    if (n <= 0) break;
    const lines = (rest + buf.toString("latin1", 0, n)).split("\n");
    rest = lines.pop();
    for (const line of lines) if (line) take(line);
  }
  if (rest) take(rest);
  closeSync(fd);
}
const zipList = [...zips.values()].sort((a, b) => byText(a.zip, b.zip));

// The industries as a tree: the total, sectors, then a digit at a time down to five.
const parentOf = (code) => (code.length <= 2 ? "" : code.length === 3 ? sectorOf(code) : code.slice(0, -1));
const sectorOf = (code) => {
  const two = code.slice(0, 2);
  return two === "32" || two === "33" ? "31" : two === "45" ? "44" : two === "49" ? "48" : two;
};
const childrenOf = new Map();
{
  const codes = new Set();
  for (const z of zipList) for (const c of z.rows.keys()) if (c) codes.add(c);
  for (const c of [...codes].sort(byText)) {
    const p = parentOf(c);
    if (!childrenOf.has(p)) childrenOf.set(p, []);
    childrenOf.get(p).push(c);
  }
}
/**
 * What the file leaves out. Two things are learnt from the rows that are there:
 * - `share[code]`: how many establishments the industry has in the whole country, the ones the file leaves out with them.
 *   The file has the ZIP codes with three or more; the ones with one and two are read off the same falling curve (each count
 *   `r` times as common as the one before it, `r` from the mean of the counts that show).
 * - `sizes[code]`: the industry's establishments by size class, the withheld cells filled in with their row's missing
 *   establishments (at most two a cell) by the classes as they stand, over a few passes.
 */
const share = new Map();
const sizes = new Map();
{
  const seen = new Map();
  for (const z of zipList) for (const [c, [est]] of z.rows) {
    const s = seen.get(c) ?? [0, 0];
    s[0]++;
    s[1] += est;
    seen.set(c, s);
  }
  for (const [c, [n, sum]] of seen) {
    const over = Math.max(sum / n - 3, 0.05);
    const r = over / (1 + over);
    const at3 = n * (1 - r);
    share.set(c, sum + Math.min(2 * (at3 / r) + at3 / (r * r), 20 * n)); // the ones with two, and with one
  }
}
/** A row's size classes with its withheld cells filled in: the row's missing establishments, by `prior`, at most two a cell. */
const fillIn = (est, cls, prior) => {
  const out = cls.map((x) => Math.max(0, x));
  let left = est - out.reduce((a, b) => a + b, 0);
  let open = cls.flatMap((x, k) => (x < 0 ? [k] : []));
  while (left > 1e-9 && open.length) {
    const sum = open.reduce((a, k) => a + prior[k], 0);
    if (!(sum > 0)) break;
    const over = open.filter((k) => (left * prior[k]) / sum >= 2 - out[k]);
    if (!over.length) {
      for (const k of open) out[k] += (left * prior[k]) / sum;
      left = 0;
      break;
    }
    for (const k of over) {
      left -= 2 - out[k];
      out[k] = 2;
    }
    open = open.filter((k) => !over.includes(k));
  }
  if (left > 1e-9) {
    // No withheld cell to hold them (the counts carry a little noise): in step with what shows.
    const sum = out.reduce((a, b) => a + b, 0);
    if (sum > 0) return out.map((x) => (x * est) / sum);
    const all = prior.reduce((a, b) => a + b, 0);
    return prior.map((x) => (x * est) / all);
  }
  return out;
};
const EVEN = [0.55, 0.17, 0.125, 0.09, 0.033, 0.02, 0.006, 0.003, 0.003]; // where the passes start
for (let pass = 0; pass < 4; pass++) {
  const sums = new Map();
  for (const z of zipList) for (const [c, [est, cls]] of z.rows) {
    const prior = sizes.get(c) ?? EVEN;
    const full = fillIn(est, cls, prior);
    let s = sums.get(c);
    if (!s) sums.set(c, (s = new Array(9).fill(0)));
    for (let k = 0; k < 9; k++) s[k] += full[k];
  }
  // An industry with few rows leans on its parent's sizes.
  for (const c of [...sums.keys()].sort((a, b) => a.length - b.length || byText(a, b))) {
    const s = sums.get(c);
    const n = s.reduce((a, b) => a + b, 0);
    const up = c ? (sizes.get(parentOf(c)) ?? EVEN) : EVEN;
    sizes.set(c, s.map((x, k) => (x + 20 * up[k]) / (n + 20)));
  }
}

// Which business a five-digit code is: the longest prefix in the table.
const B = FREIGHT_BUSINESSES.length;
const businessOf = (code) => {
  let best = -1;
  let len = 0;
  FREIGHT_BUSINESSES.forEach((b, i) => b.naics.forEach((n) => {
    if (code.startsWith(n) && n.length > len) {
      best = i;
      len = n.length;
    }
  }));
  return best;
};
const isFreight = FREIGHT_BUSINESSES.map((b) => b.freight === true);
const leafBusiness = new Map();
/** A ZIP code's jobs by business: its rows down the tree, what a row's children don't account for split among the ones without a row. */
const jobsOf = (z) => {
  const jobs = new Float64Array(B);
  const down = (code, hist) => {
    const kids = childrenOf.get(code);
    if (!kids) {
      if (!leafBusiness.has(code)) leafBusiness.set(code, businessOf(code));
      const b = leafBusiness.get(code);
      if (b >= 0) for (let k = 0; k < 9; k++) jobs[b] += hist[k] * CLASS_JOBS[k];
      return;
    }
    const left = hist.slice();
    const absent = [];
    const here = [];
    const mine = sizes.get(code) ?? EVEN;
    const total = hist.reduce((a, b) => a + b, 0);
    for (const c of kids) {
      const row = z.rows.get(c);
      if (!row) {
        absent.push(c);
        continue;
      }
      // The industry's own sizes, leaning toward the sizes its parent has in this ZIP code.
      const s = sizes.get(c);
      const prior = s.map((x, k) => x * (hist[k] / total + 1e-4) / (mine[k] + 1e-6) + 1e-9);
      const h = fillIn(row[0], row[1], prior);
      here.push([c, h]);
      for (let k = 0; k < 9; k++) left[k] = Math.max(0, left[k] - h[k]);
    }
    for (const [c, h] of here) down(c, h);
    const missing = Math.max(0, total - here.reduce((a, [, h]) => a + h.reduce((x, y) => x + y, 0), 0));
    const leftSum = left.reduce((a, b) => a + b, 0);
    if (missing < 0.01 || !absent.length || leftSum <= 0) return;
    const parts = absent.map(() => new Array(9).fill(0));
    for (let k = 0; k < 9; k++) {
      const n = (left[k] * missing) / leftSum;
      if (n <= 0) continue;
      const sum = absent.reduce((a, c) => a + share.get(c) * sizes.get(c)[k], 0);
      absent.forEach((c, i) => (parts[i][k] = (n * share.get(c) * sizes.get(c)[k]) / sum));
    }
    absent.forEach((c, i) => {
      if (parts[i].some((x) => x > 0)) down(c, parts[i]);
    });
  };
  const top = z.rows.get("");
  if (!top) return jobs;
  const all = fillIn(top[0], top[1], sizes.get(""));
  down("", all);
  const perSqMi = z.p && z.p.sqMi > 0 ? all.reduce((a, n, k) => a + n * CLASS_JOBS[k], 0) / z.p.sqMi : 0;
  if (perSqMi > DESKS) for (let i = 0; i < B; i++) if (isFreight[i]) jobs[i] *= DESKS / perSqMi;
  return jobs;
};
for (const z of zipList) {
  z.p = centres.get(z.zip) ?? null;
  z.jobs = jobsOf(z);
  z.freight = z.jobs.reduce((a, x, i) => a + (isFreight[i] ? x : 0), 0);
}
const nameKey = (name, state) => `${name.toUpperCase().replace(/^ST /, "SAINT ").replace(/^FT /, "FORT ").replace(/[^A-Z ]/g, "").replace(/^ST /, "SAINT ").replace(/ /g, "")}|${state}`;
/**
 * The place a ZIP code belongs to: `at` finds places by distance, `named` by name and state. A post office's or a big
 * receiver's own ZIP code has no area: it goes with the town it is addressed to, whatever its size.
 */
const townOf = (z, named) => {
  const town = named.get(nameKey(z.city, z.state)) ?? null;
  return !z.p || (town && town.count <= NAMED_TOP && mi(z.p, town) <= NAMED_MI) ? town : null;
};
const homeOf = (z, at, named) => {
  const town = townOf(z, named);
  if (town || !z.p) return town;
  const to = named.get(nameKey(z.city, z.state));
  if (to && to.count > NAMED_TOP) {
    const stands = at.all(z.p, ZIP_MI).find(({ q }) => q.count >= STANDS || q.ownJobs >= FREIGHT_JOBS);
    if (stands) return stands.q;
  }
  return (at.one(z.p, 8) ?? at.one(z.p, ZIP_MI))?.q ?? null;
};

// --- where a new place joins the road, and its market: as build-places.mjs does ---
const roads = new RoadNetwork(economyConfig.roads.routing);
const { mph } = economyConfig.roads.routing;
const hours = hubs.map((_, j) => roads.hoursFrom(j));
/** The market a point reaches soonest by road and where it joins that road, or null where no road within 40 miles goes anywhere (an island). */
const joinOf = (p) => {
  const near4 = hubs
    .map((hub, j) => ({ j, gc: mi(p, hub) }))
    .sort((a, b) => a.gc - b.gc || a.j - b.j)
    .slice(0, 4);
  const cands = roads.nearestPoints(p.lat, p.lon, 40).map((c) => {
    const e = roads.edges[c.edge];
    const stubH = (c.mi * 1.2) / mph[1];
    let t = Infinity;
    let j = near4[0].j;
    for (const h of near4) {
      const th = stubH + Math.min(hours[h.j][e.a] + c.along / mph[e.cls], hours[h.j][e.b] + (e.miles - c.along) / mph[e.cls]);
      if (th < t) {
        t = th;
        j = h.j;
      }
    }
    return { c, t, j };
  });
  const best = Math.min(...cands.map((x) => x.t));
  const pick = Number.isFinite(best) ? cands.find((x) => x.t <= best * 1.25 + 0.17) : null;
  return pick ? { market: pick.j, at0: { lat: pick.c.lat, lon: pick.c.lon } } : null;
};

// --- the places: places.ts's own rows, then the ones it folds or leaves out ---
const near = new Near();
const placesAll = [];
const put = (p) => {
  p.at = placesAll.length;
  placesAll.push(p);
  near.add(p);
};
const geoBy = new Map();
for (const p of geo) {
  const k = `${p.name}|${p.state}`;
  if (!geoBy.has(k)) geoBy.set(k, []);
  geoBy.get(k).push(p);
}
const taken = new Map();
const unmatched = [];
for (const r of PLACE_ROWS) {
  const g = (geoBy.get(`${r[1]}|${r[2]}`) ?? []).map((p) => ({ p, d: mi(p, { lat: r[3], lon: r[4] }) })).filter((x) => x.d < NAME_MI).sort((a, b) => a.d - b.d)[0]?.p;
  if (!g) unmatched.push(r[0]);
  const p = { id: r[0], post: POST.test(r[1]), name: r[1], state: r[2], lat: r[3], lon: r[4], count: g ? g.count : r[5], people: g ? g.people : r[5], market: r[6], at0: { lat: r[7], lon: r[8] }, old: true };
  if (g) taken.set(g, p);
  put(p);
}
const OLD = placesAll.length;
const noRoad = [];
const isIn = (g) => taken.has(g);
/** Adds a GeoNames row as a place unless one stands within FOLD_MI (its people then count there). */
const add = (g, why) => {
  if (isIn(g) || repeats.has(g) || g.post) return false;
  const by = near.one(g, FOLD_MI);
  if (by) {
    by.q.people += g.people;
    taken.set(g, by.q);
    return false;
  }
  const join = joinOf(g);
  if (!join) {
    noRoad.push(`${g.name}, ${g.state}`);
    return false;
  }
  const p = { name: g.name, state: g.state, lat: g.lat, lon: g.lon, count: g.count, people: g.people, why, geo: g, ...join };
  taken.set(g, p);
  put(p);
  return true;
};
for (const g of geo) if (!g.section && g.count >= BIG) add(g, "town");
for (const g of geo) if (g.section && (g.borough || g.people >= SECTION_MIN)) add(g, "section");
/** Places by name and state, the most people first. */
const byNameOf = (list) => {
  const out = new Map();
  for (const p of [...list].sort((a, b) => b.count - a.count || a.at - b.at)) {
    const k = nameKey(p.name, p.state);
    if (!out.has(k)) out.set(k, p);
  }
  return out;
};
// Freight towns: the towns whose own ZIP codes (the ones addressed to them) have enough jobs.
{
  const named = byNameOf(geo.filter((g) => !g.section || isIn(g)));
  const jobs = new Map();
  for (const z of zipList) {
    const g = townOf(z, named);
    if (g) jobs.set(g, (jobs.get(g) ?? 0) + z.freight);
  }
  for (const g of geo) if (!isIn(g) && !g.section && (jobs.get(g) ?? 0) >= FREIGHT_JOBS) add(g, "freight");
  for (const [g, n] of jobs) if (taken.has(g)) taken.get(g).ownJobs = (taken.get(g).ownJobs ?? 0) + n;
}
// Everybody else's people, with the place nearest them.
for (const g of geo) {
  if (isIn(g) || repeats.has(g)) continue;
  const by = near.one(g, PEOPLE_MI);
  if (by) by.q.people += g.people;
}
// A section's city, by index: the place its city is (or folded into).
for (const p of placesAll) if (p.geo?.section && p.geo.city) p.city = taken.get(p.geo.city) ?? null;

// --- each ZIP code's businesses to its place ---
for (const p of placesAll) p.jobs = new Float64Array(B);
const tally = { home: 0, lost: 0 };
{
  const named = byNameOf(placesAll);
  const open = new Near();
  for (const p of placesAll) if (!p.post) open.add(p);
  for (const z of zipList) {
    const to = homeOf(z, open, named);
    tally[to ? "home" : "lost"] += z.freight;
    if (to) for (let i = 0; i < B; i++) to.jobs[i] += z.jobs[i];
  }
}

// Ids as places.ts makes them: state and name, a 2 added until it is new.
const ids = new Set(PLACE_ROWS.map((r) => r[0]));
for (const p of placesAll) {
  if (p.old) continue;
  let id = `${p.state}-${p.name.replace(/[^A-Za-z]/g, "").slice(0, 12)}`;
  while (ids.has(id)) id += "2";
  ids.add(id);
  p.id = id;
}

// --- the packed jobs: a character a business, "0" none, then steps of a fifth from MIN_JOBS (flows.ts districtJobs) ---
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const pack = (jobs) => {
  let s = "";
  for (let i = 0; i < B; i++) {
    const step = jobs[i] < MIN_JOBS ? 0 : 1 + Math.round(Math.log(jobs[i] / MIN_JOBS) / Math.log(6 / 5));
    if (step >= DIGITS.length) throw new Error(`${jobs[i]} jobs don't fit`);
    s += DIGITS[step];
  }
  return s.replace(/0+$/, "");
};
const packed = placesAll.map((p) => pack(p.jobs));

// --- stats ---
const added = placesAll.slice(OLD);
if (noRoad.length) console.log(`left out, no road within 40 miles that reaches a market: ${noRoad.join("; ")}`);
const by = (k) => added.filter((p) => p.why === k).length;
console.log(`${zipList.length} ZIP codes (${zipList.filter((z) => !z.p).length} without an area); freight jobs: ${Math.round(tally.home)} at a place, ${Math.round(tally.lost)} left out`);
console.log(`${unmatched.length} rows of places.ts without a GeoNames row (${unmatched.join(", ")}); ${miscounts} sections with a miscount; left out as another town's repeat: ${[...repeats].filter((p) => !taken.has(p)).map((p) => `${p.name}, ${p.state}`).join("; ")}`);
console.log(`places ${placesAll.length}: ${OLD} of places.ts, ${by("town")} towns, ${by("section")} city sections, ${by("freight")} freight towns under ${BIG.toLocaleString("en-US")} people`);
FREIGHT_BUSINESSES.forEach((b, i) => console.log(`  ${b.id.padEnd(22)} ${String(Math.round(placesAll.reduce((a, p) => a + p.jobs[i], 0))).padStart(9)} jobs at ${placesAll.filter((p) => p.jobs[i] >= MIN_JOBS).length} places`));

// --- emit ---
const r3 = (x) => Math.round(x * 1000) / 1000;
const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));
const out = `// Generated by packages/data/tools/build-districts.mjs from GeoNames cities500 (geonames.org, CC BY 4.0) and the
// U.S. Census Bureau: ZIP Codes Business Patterns 2022 and the 2023 Gazetteer (ZIP code tabulation areas).
// The second places dataset (config freight.districts): the ${OLD.toLocaleString("en-US")} rows of places.ts in their order, then the rows below:
// ${by("town").toLocaleString("en-US")} towns over ${BIG.toLocaleString("en-US")} people that places.ts folds into a neighbour, ${by("section")} sections of big cities, and ${by("freight").toLocaleString("en-US")} smaller towns where businesses
// that move freight have ${FREIGHT_JOBS} jobs or more. Every name is GeoNames'.
import type { PlaceRow } from "./places.js";

/** The rows of places.ts, in their order: each one's own people, without the neighbours that stand on their own here. */
export const DISTRICT_TOWN_PEOPLE: readonly number[] = [
${chunk(placesAll.slice(0, OLD).map((p) => p.people), 40).map((x) => `  ${x.join(", ")},`).join("\n")}
];

/** A row of places.ts's shape, then for a city's section its city's index in the whole list. */
export type DistrictRow = readonly [...PlaceRow, city?: number];

/** The places after places.ts's own. */
export const DISTRICT_ROWS: readonly DistrictRow[] = [
${added.map((p) => `  [${JSON.stringify(p.id)}, ${JSON.stringify(p.name)}, ${JSON.stringify(p.state)}, ${r3(p.lat)}, ${r3(p.lon)}, ${p.people}, ${p.market}, ${r3(p.at0.lat)}, ${r3(p.at0.lon)}${p.city ? `, ${p.city.at}` : ""}],`).join("\n")}
];

/**
 * The jobs at every place (places.ts's rows, then the rows above), a space between places: a character for each row of
 * freightBusinesses.ts in its order, zeros at the end left off. "0" is none; the k-th digit after it (1-9, A-Z, a-z) is
 * ${MIN_JOBS} jobs × (6/5)^(k-1), an establishment's jobs read from its size class. flows.ts districtJobs reads it.
 */
export const DISTRICT_JOBS =
${chunk(packed, 40).map((x, i, all) => `  ${JSON.stringify(x.join(" ") + (i < all.length - 1 ? " " : ""))}`).join(" +\n")};
`;
writeFileSync(`${repo}/packages/data/src/districts.ts`, out);
console.log(`wrote packages/data/src/districts.ts (${(out.length / 1024).toFixed(0)} KB)`);
