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
// over SECTION_MIN people (Chicago's New City, New York's Queens), every smaller town whose businesses that move
// freight have FREIGHT_JOBS jobs, and the big cities' districts this tool makes (below). A city's own row carries only the
// people its sections and districts don't. A place within FOLD_MI of a bigger one folds into it. Every name is GeoNames'
// but the made districts', which are a direction.
//
// A section is part of a city, and its people are in the city's count: SECTIONS and WHOLE_COUNTY below say which rows of
// GeoNames are, and of which city. Every other row is a town of its own, whatever GeoNames calls it (Culver City).
//
// Businesses: each ZIP code area belongs to the town or section it is addressed to, where that is near by and not a big
// city. A big city's (over NAMED_TOP people) go to the city's own point or its nearest section within SECTION_MI, and
// beyond that to a district of the city by direction from its point (North, Northeast… Northwest), at the middle of its
// freight jobs: so a big city's freight stands where it is and carries the city's name. An address that is no place here
// goes to the place nearest its centre (below). In an office district (over DESKS jobs a square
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
const NAMED_TOP = 100_000; // …has no more people than this (a big city's ZIP codes go to its sections and districts)
const SECTION_MI = 3; // a big city's ZIP code goes to the city's own point or its nearest section within this, else to a district by direction
const CITY_MI = 40; // a ZIP code addressed to a big city from farther than this is not in it: it goes to the nearest place
const DISTRICT_JOBS = 2_000; // a direction is a district where the businesses that move freight have this many jobs…
const DISTRICT_PEOPLE = 50_000; // …or this many people live; else its ZIP codes go to the city's nearest place
const DISTRICT_MI = 15; // a district's point is no farther than this from the city's: a ZIP code with much open land has its centre out in it
const DIRECTIONS = [["North", "N"], ["Northeast", "NE"], ["East", "E"], ["Southeast", "SE"], ["South", "S"], ["Southwest", "SW"], ["West", "W"], ["Northwest", "NW"]];
const STANDS = 3_000; // beside a warehouse town (WAREHOUSE_TOWNS), the places a ZIP code may be nearer to: this many people, or a freight town
const DESKS = 20_000; // jobs a square mile past which a maker's or wholesaler's jobs are more and more its offices
const PER_SQ_MI = 3_000; // people a square mile inside a town: how far from its centre a ZIP code's people can be the town's own
const SECTION_REACH = 40; // a section's city is within this
const SECTION_TOP = 1 / 3; // a section counted at more of its city than this is a miscount (some repeat the city's own number)…
const SECTION_MISCOUNT = 1 / 10; // …and counts as this much of it
const MIN_JOBS = 10; // under this a business's jobs at a place are dropped
/** Jobs an establishment has, by the Census's size class: under 5, 5-9, 10-19, 20-49, 50-99, 100-249, 250-499, 500-999, 1,000 and over. */
const CLASS_JOBS = [2, 7, 14, 32, 70, 160, 350, 700, 1500];
const STATES = new Set("AL AZ AR CA CO CT DE DC FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const TOWN = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"]);
const BOROUGHS = new Set(["5110302", "5133273", "5125771", "5110266", "5139568"]); // Brooklyn, Queens, Manhattan, the Bronx, Staten Island: sections of New York City

/** GeoNames rows whose name is a note or one property's and not a town's: a duplicate's mark, a remainder, a former place, a trailer park, a campus. */
const NOTE = /duplicate|https?:|[()/]|mobile home park|\bUniversity of\b|^UC |Research Park|Complex$|Town Center$|Healthcare System/i;
/** GeoNames rows that are another row's town under another name, or a neighbourhood counted at a town's size. */
const TWICE = new Set(["Brentwood Estates|TN", "North Bel Air|MD", "South Bel Air|MD", "The Trails of Frisco|TX", "West Haven|OR"]);
/** Military posts: they get the ZIP codes addressed to them and no others, and none is added. */
const POST = /Air Force|\bAFB\b|\bArmy\b|\bNaval\b|Joint Base|Space Force|Marine Corps| Base$|^Fort (Bliss|Cavazos|Carson|Riley North|Campbell North|Knox|Polk (North|South)|Novosel|Stewart|Irwin|Drum|Belvoir|Dix|Leonard Wood|George G Mead Junction)$|^Camp (Pendleton (North|South)|Swift)$/;
/** Cities that are a county of their own (or New York's boroughs): every other row of that county is a section of it. */
const WHOLE_COUNTY = {
  "Washington|DC": ["DC|", "DC|001"], "Philadelphia|PA": ["PA|101"], "Baltimore|MD": ["MD|510"], "San Francisco|CA": ["CA|075"],
  "The Bronx|NY": ["NY|005"], "Brooklyn|NY": ["NY|047"], "Manhattan|NY": ["NY|061"], "Queens|NY": ["NY|081"], "Staten Island|NY": ["NY|085"],
};
/** The other cities' sections by name: GeoNames marks some of them as sections and some as towns, and marks some towns as sections. */
const SECTIONS = {
  "Phoenix|AZ": "Ahwatukee Foothills; Alhambra; Central City; Deer Valley; Encanto; Laveen; Maryvale",
  "Los Angeles|CA": "Atwater Village; Bel Air; Boyle Heights; Brentwood; Canoga Park; Century City; Chatsworth; Echo Park; Encino; Hollywood; Koreatown; Larchmont; Mid-City; North Hills; North Hollywood; Northridge; Pacific Palisades; Reseda; San Pedro; Sawtelle; Shadow Hills; Sherman Oaks; Silver Lake; Studio City; Sunland; Sylmar; Tujunga; Universal City; Valley Glen; Van Nuys; Venice; Vermont Square; West Hills; Westwood; Wilmington; Winnetka; Woodland Hills",
  "East Los Angeles|CA": "Belvedere",
  "San Diego|CA": "La Jolla; Mira Mesa; Rancho Penasquitos; San Pasqual; Sorrento Valley",
  "San Jose|CA": "Alum Rock; Cambrian Park; Communications Hill; Seven Trees",
  "Oakland|CA": "Chinatown",
  "Hayward|CA": "Longwood - Winton Grove",
  "Redwood City|CA": "Redwood Shores",
  "Elk Grove|CA": "Laguna",
  "Santa Rosa|CA": "Roseland",
  "Yuba City|CA": "Tierra Buena",
  "Santa Clarita|CA": "Canyon Country; Valencia",
  "Irvine|CA": "Cypress Village; El Camino Real; Northwood; Oak Creek; Quail Hill; San Joaquin Hills; Stonegate; Turtle Rock; University Park; Walnut Village; Westpark; Woodbridge",
  "Tustin|CA": "Tustin Legacy",
  "Lake Forest|CA": "Foothill Ranch; Portola Hills",
  "Huntington Beach|CA": "Sunset Beach",
  "Menifee|CA": "Quail Valley; Romoland; Sun City",
  "Murrieta|CA": "Murrieta Hot Springs",
  "Centennial|CO": "Castlewood; Southglenn",
  "Hollywood|FL": "West Hollywood",
  "Miami|FL": "Allapattah; Coconut Grove; Little Havana",
  "Miami Beach|FL": "Isle of Normandy",
  "Miami Gardens|FL": "Andover; Bunche Park; Lake Lucerne; Norland; Scott Lake",
  "West Park|FL": "Carver Ranches",
  "Atlanta|GA": "Reynoldstown",
  "Chicago|IL": "Albany Park; Ashburn; Auburn Gresham; Avondale; Belmont Cragin; Bridgeport; Brighton Park; Chatham; Chicago Lawn; Chicago Loop; Douglas; East Garfield Park; Edgewater; Englewood; Gage Park; Grand Boulevard; Greater Grand Crossing; Hyde Park; Irving Park; Kenwood; Lincoln Park; Lincoln Square; Logan Square; Lower West Side; McKinley Park; Morgan Park; Mount Greenwood; Near North Side; Near South Side; New City; North Center; North Lawndale; Parkway Garden Homes; Portage Park; Rogers Park; South Chicago; South Lawndale; South Shore; Ukrainian Village; Uptown; West Elsdon; West Englewood; West Garfield Park; West Lawn; West Ridge; West Town; Woodlawn",
  "Indianapolis|IN": "Broad Ripple",
  "Louisville|KY": "Buechel; Pleasure Ridge Park; Saint Dennis",
  "Metairie|LA": "Metairie Terrace",
  "Boston|MA": "Aberdeen; Allston; Ashmont; Back Bay; Back of the Hill; Beacon Hill; Bellevue; Boston Seaport; Brighton; Brook Farm; Charlestown; Clarendon Hills; Dorchester; East Boston; Faneuil; Fairmount; Grove Hall; Highland; Hyde Park; Jamaica Plain; Jeffries Point; Lower Allston; Mattapan; Mission Hill; North Brighton; North End; Orient Heights; Roslindale; Roxbury Crossing; Savin Hill; South Boston; Suffolk Downs Station; Uphams Corner; West Fens; West Roxbury",
  "Cambridge|MA": "Cambridgeport; East Cambridge; Kendall Square; Mid-Cambridge",
  "Stamford|CT": "North Stamford",
  "Somerville|MA": "East Somerville; Spring Hill; Ten Hills; Union Square; Winter Hill",
  "Brookline|MA": "Beaconsfield; Coolidge Corner",
  "Falmouth|MA": "Woods Hole",
  "Worcester|MA": "Hamilton Worcester",
  "Minneapolis|MN": "Longfellow Community",
  "Independence|MO": "East Independence",
  "Raleigh|NC": "West Raleigh",
  "Cincinnati|OH": "Covedale; Walnut Hills",
  "Cleveland|OH": "Clark-Fulton; Detroit-Shoreway; Glenville; Hough; Ohio City",
  "Portland|OR": "Bridgeton; Kenton; Lents; North Portland",
  "Memphis|TN": "New South Memphis",
  "Austin|TX": "Onion Creek",
  "Houston|TX": "Alief",
  "Sandy|UT": "Sandy Hills",
  "South Jordan|UT": "South Jordan Heights",
  "Bellevue|WA": "Eastgate; Wilburton",
  "Kirkland|WA": "Kingsgate",
  "Seattle|WA": "Columbia City; Greenwood",
  "Spokane Valley|WA": "Dishman; Opportunity; Trentwood; Veradale",
};
const NOBODY = new Set(["Universal City|CA"]); // sections GeoNames counts people in where nobody lives
/**
 * Warehouse towns whose docks stand in ZIP codes addressed to the big city beside them (the west of Phoenix is Tolleson
 * to a trucker): they keep a big city's ZIP codes that are nearer to them than to any other place.
 */
const WAREHOUSE_TOWNS = new Set(["Commerce|CA", "Groveport|OH", "Haslet|TX", "Tolleson|AZ"]);
/** What the post office calls a place GeoNames has under another name, and two suburbs' names that are no place here. */
const POSTAL = { "NEW YORK|NY": "Manhattan", "BRONX|NY": "The Bronx", "HENRICO|VA": "Richmond", "WEST CHESTER|OH": "Cincinnati", "MOORESTOWN|NJ": "Moorestown-Lenola" };
const REPEAT_MI = 5; // two towns within this whose names are one inside the other ("Tempe", "Tempe Junction")…
const REPEAT = 0.8; // …and whose counts are this near each other are one town counted twice: the longer name is left out…
/** …but these, which are towns of their own beside one of nearly their name and size. */
const TWO_TOWNS = new Set(["Avon Lake|OH", "Bedford Heights|OH", "Bell Gardens|CA", "Chino Hills|CA", "East Hanover|NJ", "East Longmeadow|MA", "East Massapequa|NY", "La Grange Park|IL", "Lake Ronkonkoma|NY", "Mastic Beach|NY", "North Auburn|CA", "North Bellmore|NY", "North Massapequa|NY", "Ridgefield Park|NJ", "South Laurel|MD", "South Windsor|CT", "West Freehold|NJ", "West Haverstraw|NY"]);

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
  .filter((f) => f.length > 15 && f[8] === "US" && STATES.has(f[10]) && (TOWN.has(f[7]) || f[7] === "PPLX") && !NOTE.test(f[2] || f[1]) && !TWICE.has(`${f[2] || f[1]}|${f[10]}`))
  .map((f) => ({ gid: Number(f[0]), name: f[2] || f[1], state: f[10], county: f[11], lat: Number(f[4]), lon: Number(f[5]), count: Number(f[14]) || 0, section: f[7] === "PPLX" || BOROUGHS.has(f[0]), borough: BOROUGHS.has(f[0]), post: POST.test(f[2] || f[1]) }))
  .filter((p) => p.lat > 24 && p.lat < 50 && p.lon > -125 && p.lon < -66)
  .sort((a, b) => b.count - a.count || byText(a.name, b.name) || a.gid - b.gid);
geo.forEach((p, i) => (p.at = i));
for (const p of geo) if (/["\\\n]/.test(p.name)) throw new Error(`a name to look at: ${p.name}`);

// Each section's city.
const keyOf = (p) => `${p.name}|${p.state}`;
for (const p of geo) p.section = p.borough;
/** The city of a name and state: the row with the most people (`geo` is in that order). */
const cityNamed = (key) => {
  const city = geo.find((p) => keyOf(p) === key && (p.borough || !p.section));
  if (!city) throw new Error(`no ${key}`);
  return city;
};
const nyc = cityNamed("New York City|NY");
for (const p of geo) if (p.borough) p.city = nyc;
for (const [key, counties] of Object.entries(WHOLE_COUNTY)) {
  const city = cityNamed(key);
  for (const p of geo) {
    if (p === city || p.borough || !counties.includes(`${p.state}|${p.county}`)) continue;
    p.section = true;
    p.city = city;
  }
}
for (const [key, names] of Object.entries(SECTIONS)) {
  const city = cityNamed(key);
  for (const name of names.split("; ")) {
    const p = geo.filter((q) => keyOf(q) === `${name}|${city.state}` && !q.section && q !== city).map((q) => ({ q, d: mi(q, city) })).sort((x, y) => x.d - y.d)[0];
    if (!p || p.d > SECTION_REACH) throw new Error(`no section ${name} of ${key}`);
    p.q.section = true;
    p.q.city = city;
  }
}
let miscounts = 0;
for (const p of geo) {
  p.people = p.count;
  if (NOBODY.has(keyOf(p))) p.people = 0;
  else if (p.section && !p.borough && p.count > p.city.count * SECTION_TOP) {
    p.people = Math.round(p.city.count * SECTION_MISCOUNT);
    miscounts++;
  }
}
// A city's own row keeps what its sections don't count, a twentieth of its people at least (the centre stands): where the
// sections count more than the rest, they come down together, so a city and its sections hold the city's people once.
const sectionsOf = new Map();
for (const p of geo) if (p.city) sectionsOf.set(p.city, [...(sectionsOf.get(p.city) ?? []), p]);
for (const [city, list] of [...sectionsOf].sort((a, b) => a[0].at - b[0].at)) {
  const n = list.reduce((a, p) => a + p.people, 0);
  const most = city.people * 0.95;
  if (n > most) for (const p of list) p.people = Math.floor((p.people * most) / n);
  city.people -= list.reduce((a, p) => a + p.people, 0);
}

// Towns counted twice.
const repeats = new Set();
{
  const bare = (p) => p.name.toLowerCase().replace(/[^a-z]/g, "");
  const towns = new Near();
  for (const p of geo) if (!p.section && p.count >= BIG) towns.add(p);
  for (const p of geo) {
    if (p.section || p.count < BIG || TWO_TOWNS.has(keyOf(p))) continue;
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
const addressOf = (z) => (POSTAL[`${z.city}|${z.state}`] ? nameKey(POSTAL[`${z.city}|${z.state}`], z.state) : nameKey(z.city, z.state));
/**
 * The town or section a ZIP code is addressed to, where that settles it: `named` finds places by name and state. A post
 * office's or a big receiver's own ZIP code has no area: it goes with the town it is addressed to, whatever its size.
 */
const townOf = (z, named) => {
  const town = named.get(addressOf(z)) ?? null;
  return !z.p || (town && (town.count <= NAMED_TOP || (town.section && !town.borough)) && mi(z.p, town) <= NAMED_MI) ? town : null;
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
  const p = { id: r[0], post: POST.test(r[1]), geo: g ?? null, section: g?.section ?? false, name: r[1], state: r[2], lat: r[3], lon: r[4], count: g ? g.count : r[5], people: !g ? r[5] : repeats.has(g) ? 0 : g.people, market: r[6], at0: { lat: r[7], lon: r[8] }, old: true };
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
  const p = { name: g.name, state: g.state, lat: g.lat, lon: g.lon, count: g.count, people: g.people, why, geo: g, section: g.section, borough: g.borough, ...join };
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
for (const p of placesAll) if (p.geo?.section) p.city = taken.get(p.geo.city) ?? null;
/** The city a place is of at the end of the chain (a section's borough's city), or itself. */
const cityOf = (p) => {
  while (p.city) p = p.city;
  return p;
};
/** Each city's own places: itself and what its sections are (or folded into, where that is the city's too). */
const partsOf = new Map();
for (const g of geo) {
  if (!g.city || !taken.has(g)) continue;
  const city = taken.get(g.city);
  const p = taken.get(g);
  if (!partsOf.has(city)) partsOf.set(city, new Set([city]));
  if (cityOf(p) === cityOf(city)) partsOf.get(city).add(p);
}

// --- each ZIP code's businesses to its place, and the big cities' districts ---
const tally = { home: 0, lost: 0 };
const homes = new Map(); // zip → its place
const districts = [];
{
  const named = byNameOf(placesAll);
  const open = new Near();
  for (const p of placesAll) if (!p.post) open.add(p);
  const byCity = new Map(); // a big city → the ZIP codes addressed to it
  for (const z of zipList) {
    const town = townOf(z, named);
    if (town || !z.p) {
      if (town) homes.set(z, town);
      continue;
    }
    const to = named.get(addressOf(z));
    if (to && to.count > NAMED_TOP && mi(z.p, to) <= CITY_MI) {
      const stands = open.all(z.p, NAMED_MI).find(({ q }) => q.count >= STANDS || q.ownJobs >= FREIGHT_JOBS);
      if (stands && WAREHOUSE_TOWNS.has(keyOf(stands.q))) homes.set(z, stands.q);
      else byCity.set(to, [...(byCity.get(to) ?? []), z]);
      continue;
    }
    const by = open.one(z.p, 8) ?? open.one(z.p, ZIP_MI);
    if (by) homes.set(z, by.q);
  }
  // A ZIP code's shops for the people near by (groceries and pharmacies: they stand where people live), but where the people
  // are another town's: nearer to it than to the city, each by its own size.
  const shops = FREIGHT_BUSINESSES.flatMap((b, i) => (b.id === "foodStores" || b.id === "pharmacies" ? [i] : []));
  const towns = new Near();
  for (const p of placesAll) if (!p.section) towns.add(p);
  const reachOf = (p) => Math.sqrt(p.count / (Math.PI * PER_SQ_MI));
  const shopsOf = (z, city) => {
    const near = mi(z.p, city) / reachOf(city);
    const theirs = towns.all(z.p, 12).some(({ q, d }) => q !== city && q !== cityOf(city) && d <= reachOf(q) * Math.min(1, near));
    return theirs ? 0 : shops.reduce((a, i) => a + z.jobs[i], 0);
  };
  const nearestOf = (z, list) => list.map((q) => ({ q, d: mi(z.p, q) })).sort((a, b) => a.d - b.d || a.q.at - b.q.at)[0];
  for (const [city, list] of [...byCity].sort((a, b) => a[0].at - b[0].at)) {
    const parts = [...(partsOf.get(city) ?? [city])];
    let mine = 0; // the shops at the city's own point
    const ways = DIRECTIONS.map(([name, letters]) => ({ name, letters, zips: [], jobs: 0, shops: 0 }));
    for (const z of list) {
      const near = nearestOf(z, parts);
      if (near.d <= SECTION_MI) {
        homes.set(z, near.q);
        if (near.q === city) mine += shopsOf(z, city);
        continue;
      }
      const east = (z.p.lon - city.lon) * Math.cos(city.lat * RAD);
      const way = ways[Math.round(Math.atan2(east, z.p.lat - city.lat) / (Math.PI / 4) + 8) % 8];
      way.zips.push(z);
      way.jobs += z.freight;
      way.shops += shopsOf(z, city);
    }
    // The city's people no section counts, by the shops: at its own point (a twentieth at least) and in each direction.
    const away = ways.reduce((a, w) => a + w.shops, 0);
    const all = Math.max(mine + away, away / 0.95);
    const people = city.people;
    const stay = [];
    const made = [];
    for (const w of ways) {
      if (!w.zips.length) continue;
      w.people = all > 0 ? Math.floor((people * w.shops) / all) : 0;
      if (w.jobs < DISTRICT_JOBS && w.people < DISTRICT_PEOPLE) {
        stay.push(...w.zips);
        continue;
      }
      // Its point: the middle of its freight jobs, within DISTRICT_MI of the city's.
      let sum = 0;
      let lat = 0;
      let lon = 0;
      for (const z of w.zips) {
        const x = z.freight + 1;
        sum += x;
        lat += x * z.p.lat;
        lon += x * z.p.lon;
      }
      const middle = { lat: lat / sum, lon: lon / sum };
      const pull = Math.min(1, DISTRICT_MI / mi(middle, city));
      const at = { lat: city.lat + (middle.lat - city.lat) * pull, lon: city.lon + (middle.lon - city.lon) * pull };
      const join = joinOf(at);
      if (!join) throw new Error(`no road to ${city.name} (${w.name})`);
      const p = { at: placesAll.length + districts.length, name: w.name, letters: w.letters, state: city.state, ...at, count: w.people, people: w.people, why: "district", city, ...join, market: city.market };
      city.people -= w.people;
      made.push(p);
      districts.push(p);
      for (const z of w.zips) homes.set(z, p);
    }
    for (const z of stay) homes.set(z, nearestOf(z, [...parts, ...made]).q);
  }
  placesAll.push(...districts);
  for (const p of placesAll) p.jobs = new Float64Array(B);
  for (const z of zipList) {
    const to = homes.get(z);
    tally[to ? "home" : "lost"] += z.freight;
    if (to) for (let i = 0; i < B; i++) to.jobs[i] += z.jobs[i];
  }
}

// Ids as places.ts makes them: state and name, a 2 added until it is new.
const ids = new Set(PLACE_ROWS.map((r) => r[0]));
for (const p of placesAll) {
  if (p.old) continue;
  // A made district: its city's name and the direction's letters (TX-HoustonNW).
  const plain = (name, n) => name.replace(/[^A-Za-z]/g, "").slice(0, n);
  let id = `${p.state}-${p.letters ? plain(p.city.name, 10) + p.letters : plain(p.name, 12)}`;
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
console.log(`places ${placesAll.length}: ${OLD} of places.ts, ${by("town")} towns, ${by("section")} city sections, ${by("freight")} freight towns under ${BIG.toLocaleString("en-US")} people, ${by("district")} districts of ${new Set(districts.map((p) => p.city)).size} big cities`);
FREIGHT_BUSINESSES.forEach((b, i) => console.log(`  ${b.id.padEnd(22)} ${String(Math.round(placesAll.reduce((a, p) => a + p.jobs[i], 0))).padStart(9)} jobs at ${placesAll.filter((p) => p.jobs[i] >= MIN_JOBS).length} places`));

// --- emit ---
const r3 = (x) => Math.round(x * 1000) / 1000;
const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));
const out = `// Generated by packages/data/tools/build-districts.mjs from GeoNames cities500 (geonames.org, CC BY 4.0) and the
// U.S. Census Bureau: ZIP Codes Business Patterns 2022 and the 2023 Gazetteer (ZIP code tabulation areas).
// The second places dataset (config freight.districts): the ${OLD.toLocaleString("en-US")} rows of places.ts in their order, then the rows below:
// ${by("town").toLocaleString("en-US")} towns over ${BIG.toLocaleString("en-US")} people that places.ts folds into a neighbour, ${by("section")} sections of cities, ${by("freight").toLocaleString("en-US")} smaller towns where businesses that
// move freight have ${FREIGHT_JOBS} jobs or more, and ${by("district")} districts of big cities by direction from the city's point ("Northwest"), where
// a city has no section. Every other name is GeoNames'.
import type { PlaceRow } from "./places.js";

/** The rows of places.ts, in their order: each one's own people, without the neighbours that stand on their own here. */
export const DISTRICT_TOWN_PEOPLE: readonly number[] = [
${chunk(placesAll.slice(0, OLD).map((p) => p.people), 40).map((x) => `  ${x.join(", ")},`).join("\n")}
];

/** A row of places.ts's shape, then for a city's section or district its city's index in the whole list. */
export type DistrictRow = readonly [...PlaceRow, city?: number];

/** The rows of places.ts that are sections of a city: [index, its city's index]. */
export const DISTRICT_TOWN_CITY: readonly (readonly [town: number, city: number])[] = [${placesAll.slice(0, OLD).flatMap((p) => (p.city ? [`[${p.at}, ${p.city.at}]`] : [])).join(", ")}];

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
