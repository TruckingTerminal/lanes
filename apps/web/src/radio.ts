import { dayOf, fuelPrice, hubMiles, type Company, type GameEvent, type Truck, type World } from "@lanes/engine";
import { afterHour } from "./books.js";
import { grouped } from "./format.js";
import { markets, quarterOf } from "./marketlens.js";
import { closedCo } from "./ranks.js";
import { truckNumber } from "./trucknos.js";
import { weatherAt } from "./weather.js";

/**
 * The CB radio over the map: short lines from what really happened in the world, each at the city or the truck it is
 * about. Two ears: the engine's events, which it tells for every company (a load won, a load delivered, a breakdown, a
 * truck from the dealer), and a reading once a game hour that compares the world with the hour before (markets turning
 * hot or cold, the weather the map draws, the day's diesel, companies opening and closing, who passed the player in the
 * Miles race, the player's own trucks rolling in and out). Page state only: nothing here writes to the world or draws
 * from its random numbers. Never a load's pay, a bid, a company's cash or loans: what the map and Intel already show.
 */

export type Topic = "haul" | "loaded" | "breakdown" | "mybreak" | "hot" | "cold" | "storm" | "snow" | "fog" | "rain" | "heat" | "dieselUp" | "dieselDown" | "gone" | "opened" | "back" | "newtruck" | "passed" | "rollin" | "rollout" | "rivalahead" | "rivalshrank";

/** Where a line stands on the map: at a city, or at a truck (and moves with it). */
export type Anchor = { hub: number } | { truck: number };
/** What a tap on a line opens. */
export type Open = { kind: "city"; hub: number } | { kind: "company"; id: number } | { kind: "ranks" };

/** A thing heard: the facts of it, and the words chosen only when it is said. */
export interface Heard {
  key: string;
  topic: Topic;
  /** The game minute it was heard. */
  t: number;
  at: Anchor;
  /** The city it is about. */
  hub: number;
  /** The company it is about, if one. */
  co: number | null;
  /** The truck whose company signs it; null: the company `co` signs with its name. */
  voice: number | null;
  open: Open;
  /** It touches the player: their truck, their city, their rival, their place. */
  mine: boolean;
  /** The figures and names the words are made from. */
  v: Record<string, string>;
  /** Times it was chosen and found no room on the screen. */
  tries?: number;
}

/** A line said: its words, its signature, and what it was about. */
export interface Said {
  key: string;
  topic: Topic;
  text: string;
  sign: string;
  city: string;
  t: number;
  at: Anchor;
  open: Open;
  mine: boolean;
}

/** The length a line is held to, in characters; the signature is apart. */
export const MAX_CHARS = 60;
/** Loads at least this long are told when another company wins or delivers them. */
export const LONG_MI = 700;
/** The markets are read every third game hour: one pass over the open loads. */
export const MARKET_HOURS = 3;
/** The day's diesel is told when it moves at least this much. */
export const DIESEL_STEP = 0.01;
/** Lines kept heard, and lines kept said (the news screen's fold). */
const HEARD_CAP = 400;
export const SAID_CAP = 20;

/** The words: several ways to say each thing, each given the line's figures. */
type Words = (v: Record<string, string>) => string;
/** "Reno's" for is, "Dallas is" after an s; and "Reno's board", "Dallas' board". */
const is = (n = ""): string => (/s$/i.test(n) ? `${n} is` : `${n}'s`);
const of = (n = ""): string => (/s$/i.test(n) ? `${n}'` : `${n}'s`);
export const WORDS: Record<Topic, Words[]> = {
  haul: [
    (v) => `In at ${v.b} from ${v.a}. ${v.mi} miles, done.`,
    (v) => `${v.mi} miles out of ${v.a} and here's ${v.b}.`,
    (v) => `Dropped in ${v.b}. ${v.a} is ${v.mi} miles back.`,
    (v) => `Empty in ${v.b} after ${v.mi} out of ${v.a}.`,
    (v) => `${v.a} to ${v.b}, ${v.mi} miles. Buy me a coffee.`,
    (v) => `Made ${v.b} from ${v.a}. My back has notes.`,
    (v) => `Long one done: ${v.a} to ${v.b}, ${v.mi} miles.`,
    (v) => `${v.b}, finally. ${v.mi} miles from ${v.a}.`,
  ],
  loaded: [
    (v) => `Loaded out of ${v.a} for ${v.b}. ${v.mi} miles.`,
    (v) => `Paperwork says ${v.b}. ${v.mi} miles. See you.`,
    (v) => `${v.a} to ${v.b}, ${v.mi} miles. Wheels turning.`,
    (v) => `Pulling out of ${v.a}, ${v.b} bound.`,
    (v) => `${v.mi} miles to ${v.b}. Thermos is full.`,
    (v) => `Headed for ${v.b} out of ${v.a}. Don't wait up.`,
    (v) => `${v.b} or bust. ${v.mi} miles from ${v.a}.`,
  ],
  breakdown: [
    (v) => `Broke down near ${v.h}. Waiting on the wrecker.`,
    (v) => `On the shoulder outside ${v.h}. Engine light's on.`,
    (v) => `Down near ${v.h}. Anybody know a shop?`,
    (v) => `Dead in the water near ${v.h}. This truck hates me.`,
    (v) => `Sitting on the shoulder near ${v.h}. Again.`,
    (v) => `Lost power outside ${v.h}. Road service is coming.`,
  ],
  mybreak: [
    (v) => `${v.tn}'s on the shoulder near ${v.h}. Hang in there.`,
    (v) => `Saw ${v.tn} broke down outside ${v.h}. Rough one.`,
    (v) => `${v.tn} is down near ${v.h}. Help's on the way.`,
  ],
  hot: [
    (v) => `${is(v.h)} running hot. About ${v.fd} FD a day.`,
    (v) => `Get to ${v.h}. A ${v.eq} makes ${v.fd} FD a day.`,
    (v) => `${of(v.h)} board is paying: ${v.fd} FD a day.`,
    (v) => `Good money in ${v.h}. About ${v.fd} FD a day.`,
    (v) => `${v.h} needs ${v.eq}s. ${v.fd} FD a day in it.`,
  ],
  cold: [
    (v) => `${is(v.h)} gone cold. ${v.fd} FD a day, if that.`,
    (v) => `Don't run empty to ${v.h}. ${v.fd} FD a day.`,
    (v) => `Trucks sitting in ${v.h}. Maybe ${v.fd} FD a day.`,
    (v) => `Slim pickings in ${v.h}: ${v.fd} FD a day.`,
  ],
  storm: [
    (v) => `Thunder over ${v.h}. Wipers on high.`,
    (v) => `Storm sitting on ${v.h}. Ease off the pedal.`,
    (v) => `Can't see the hood in ${v.h}. Thunderstorms.`,
    (v) => `${is(v.h)} getting hammered. Thunderstorms.`,
    (v) => `Lightning over ${v.h}. Lovely.`,
  ],
  snow: [
    (v) => `Heavy snow in ${v.h}. Chains in reach.`,
    (v) => `${is(v.h)} a snow globe. Slow it down.`,
    (v) => `Snow coming sideways in ${v.h}.`,
    (v) => `White-knuckle snow in ${v.h}. Keep it slow.`,
  ],
  fog: [
    (v) => `Fog thick as gravy in ${v.h}.`,
    (v) => `Can't see the mile markers in ${v.h}. Fog.`,
    (v) => `${is(v.h)} socked in. Fog to the ground.`,
  ],
  rain: [
    (v) => `Heavy rain in ${v.h}. Spray everywhere.`,
    (v) => `${is(v.h)} pouring. Leave some room.`,
    (v) => `Rain in buckets over ${v.h}.`,
  ],
  heat: [
    (v) => `Hot one in ${v.h}. Watch your tires.`,
    (v) => `${is(v.h)} baking. Cab's an oven.`,
    (v) => `Heat's up in ${v.h}. Drink some water.`,
  ],
  dieselUp: [
    (v) => `Diesel's up ${v.pct} today. ${v.p} FD a gallon.`,
    (v) => `Pumps say ${v.p} FD. Up ${v.pct}. Ouch.`,
    (v) => `Diesel jumped ${v.pct}. My wallet heard it.`,
    (v) => `${v.p} FD a gallon now, up ${v.pct} from yesterday.`,
  ],
  dieselDown: [
    (v) => `Diesel's down ${v.pct}. ${v.p} FD a gallon.`,
    (v) => `Pumps at ${v.p} FD, down ${v.pct}. Fill her up.`,
    (v) => `Fuel's off ${v.pct} today. Small mercies.`,
    (v) => `${v.p} FD a gallon, down ${v.pct}. I'll take it.`,
  ],
  gone: [
    (v) => `${v.name} is closing its doors in ${v.h}.`,
    (v) => `Lost one in ${v.h}: ${v.name} is liquidating.`,
    (v) => `${v.name} is off the air. ${v.h} is quieter.`,
    (v) => `Lights off at ${v.name}, ${v.h}. Sad day.`,
    (v) => `${v.name} is closing up. Sad day.`,
  ],
  // Said by the company itself, signed with its name.
  opened: [
    (v) => `New outfit on the air out of ${v.h}. Hello, road.`,
    (v) => `First day on the road out of ${v.h}. Be nice.`,
    (v) => `Just opened up in ${v.h}. Fresh paint on the door.`,
    (v) => `Brand new out of ${v.h}. Who's got coffee?`,
  ],
  back: [
    (v) => `Back on the road out of ${v.h}. Missed it.`,
    (v) => `We're back in ${v.h}. Doors open again.`,
  ],
  newtruck: [
    (v) => `New truck on the lot in ${v.h}. Smells nice.`,
    (v) => `Just picked up a new truck in ${v.h}.`,
    (v) => `Shiny new rig in the yard in ${v.h}.`,
    (v) => (v.n === "1" ? `First truck, right here in ${v.h}. Pinch me.` : `Up to ${v.n} trucks now. The new one's shiny.`),
  ],
  passed: [
    (v) => `Passed you on Ranks, ${v.me}. Check your mirror.`,
    (v) => `See you in my mirror, ${v.me}.`,
    (v) => `Moved up past ${v.me} on Ranks. Nothing personal.`,
    (v) => `${v.me}, you're behind me now on Ranks.`,
  ],
  rollin: [
    (v) => `Saw ${v.tn} roll into ${v.h}. Looking good.`,
    (v) => `${v.tn} just pulled into ${v.h}. Welcome.`,
    (v) => `${v.tn}'s in ${v.h}. Safe and sound.`,
    (v) => `Hey there, ${v.tn}. ${v.h} says hello.`,
  ],
  // A rival on Intel (rivals.ts): ahead of the player in this week's race, or down a truck.
  rivalahead: [
    (v) => `Got past you this week, ${v.me}. Catch me.`,
    (v) => `${v.me}, I'm ahead of you this week. Just saying.`,
    (v) => `Passed you in the week's race, ${v.me}.`,
  ],
  rivalshrank: [
    (v) => (v.n === "1" ? "Down to one truck. Rough week." : `Down to ${v.n} trucks. Rough week.`),
    (v) => "One less truck in the yard. It happens.",
  ],
  rollout: [
    (v) => `${v.tn} just pulled out of ${v.h}. Safe miles.`,
    (v) => `Watched ${v.tn} leave ${v.h}, ${v.b} bound.`,
    (v) => `${v.tn}'s rolling out of ${v.h}. Keep it straight.`,
    (v) => `There goes ${v.tn}, ${v.h} to ${v.b}.`,
  ],
};

/** For a haul or a load under LONG_MI (one that touches the player's cities): the same news, without the long road in it. */
export const SHORT_WORDS: Partial<Record<Topic, Words[]>> = {
  haul: [
    (v) => `In at ${v.b} from ${v.a}. ${v.mi} miles, easy.`,
    (v) => `Dropped in ${v.b}. Quick one from ${v.a}.`,
    (v) => `${v.a} to ${v.b}, done. ${v.mi} miles.`,
    (v) => `Empty in ${v.b}. Who's got the next one?`,
  ],
  loaded: [
    (v) => `Loaded out of ${v.a} for ${v.b}. ${v.mi} miles.`,
    (v) => `Short hop to ${v.b}, ${v.mi} miles. Back soon.`,
    (v) => `${v.a} to ${v.b} today. Easy day.`,
    (v) => `Rolling for ${v.b}. ${v.mi} miles, no sweat.`,
  ],
};

/** A cold market with no load posted for the trailer, and one whose loads don't pay a truck's costs. */
export const BARE_WORDS: Words[] = [(v) => `${of(v.h)} board is bare for ${v.eq}s. Keep driving.`, (v) => `Not one ${v.eq} load in ${v.h}. Not one.`, (v) => `Nothing for a ${v.eq} in ${v.h}. Keep driving.`];
export const POOR_WORDS: Words[] = [(v) => `Not a ${v.eq} load worth taking in ${v.h}.`, (v) => `Working for free out of ${v.h}. No thanks.`, (v) => `${v.h} loads won't pay a ${v.eq}'s costs.`];

/**
 * The same news about a company another person runs: told by a truck that saw it, never in that company's own voice, so
 * the page puts no words in a player's mouth.
 */
export const THEIR_WORDS: Partial<Record<Topic, Words[]>> = {
  haul: [
    (v) => `${v.name} just dropped in ${v.b}. ${v.mi} miles.`,
    (v) => `Saw ${v.name} roll into ${v.b}. Long way.`,
    (v) => `${is(v.name)} in ${v.b}, out of ${v.a}.`,
  ],
  loaded: [
    (v) => `${v.name} is loaded for ${v.b}. ${v.mi} miles.`,
    (v) => `Saw ${v.name} pull out, ${v.b} bound.`,
    (v) => `There goes ${v.name}, ${v.a} to ${v.b}.`,
  ],
  breakdown: [
    (v) => `${is(v.name)} on the shoulder near ${v.h}.`,
    (v) => `Saw ${v.name} broke down outside ${v.h}.`,
  ],
  newtruck: [
    (v) => `New truck for ${v.name} in ${v.h}.`,
    (v) => (v.n === "1" ? `${v.name} has its first truck. Nice rig.` : `${v.name} is up to ${v.n} trucks.`),
  ],
  opened: [
    (v) => `New outfit in ${v.h}: ${v.name}. Say hello.`,
    (v) => `First day out for ${v.name}. Be nice.`,
  ],
  back: [
    (v) => `${v.name} is back on the road out of ${v.h}.`,
    (v) => `Look who's back in ${v.h}: ${v.name}.`,
  ],
  passed: [
    (v) => `${v.name} just went by you on Ranks.`,
    (v) => `That was ${v.name} passing you on Ranks.`,
  ],
  rivalahead: [(v) => `${v.name} is ahead of you this week.`, (v) => `${v.name} got past you in the week's race.`],
  rivalshrank: [(v) => (v.n === "1" ? `${v.name} is down to one truck.` : `${v.name} is down to ${v.n} trucks.`), (v) => `${v.name} is down a truck this week.`],
};

/** How much each kind of line is worth saying, before where it is and whom it touches. */
const BASE: Record<Topic, number> = {
  passed: 12,
  rivalahead: 11,
  mybreak: 11,
  rivalshrank: 7,
  rollin: 8,
  rollout: 8,
  dieselUp: 7,
  dieselDown: 7,
  gone: 7,
  opened: 6,
  back: 6,
  breakdown: 6,
  hot: 6,
  cold: 6,
  haul: 5,
  storm: 4,
  snow: 4,
  newtruck: 4,
  loaded: 3,
  fog: 2,
  rain: 2,
  heat: 2,
};

/** Lines about the player's own trucks: news for a third of the time others are, since the truck has moved on. */
const OWN: ReadonlySet<Topic> = new Set(["rollin", "rollout", "mybreak"]);

/** The radio's memory of one world. */
interface Radio {
  /** The game hour last read; -1 before the first reading, which only takes the baselines. */
  hour: number;
  heard: Heard[];
  said: Said[];
  /** Keys said or dropped, so nothing is said twice. */
  done: Set<string>;
  /** Per kind of line, the ways of saying it used last, newest last. */
  used: Map<string, number[]>;
  /** The trucks at or leaving each city at the last reading, for a voice. */
  voices: Map<number, number[]>;
  /** By hub: "hot", "cold" or "" as last read, and the trailer it was read for. */
  heat: string[];
  heatFor: string;
  /** By hub: the weather's kind as last read ("" for nothing worth a line). */
  sky: string[];
  /** The day and the diesel price last read. */
  fuelDay: number;
  fuel: number;
  /** By company index: 1 when closed at the last reading. */
  closed: Uint8Array;
  /** Companies read so far. */
  companies: number;
  /** The Miles race: each carrier's Miles and the player's at the last reading. */
  miles: Float64Array;
  myMiles: number;
  /** The player's trucks: where each stood and whether it was rolling. */
  mine: Map<number, { hub: number; target: number; moving: boolean }>;
}

const RADIOS = new WeakMap<World, Radio>();
function radioOf(w: World): Radio {
  let r = RADIOS.get(w);
  if (!r)
    RADIOS.set(
      w,
      (r = { hour: -1, heard: [], said: [], done: new Set(), used: new Map(), voices: new Map(), heat: [], heatFor: "", sky: [], fuelDay: -1, fuel: 0, closed: new Uint8Array(0), companies: 0, miles: new Float64Array(0), myMiles: 0, mine: new Map() }),
    );
  return r;
}

/** The last lines said, newest first (the news screen's fold). */
export const saidLines = (w: World): Said[] => [...radioOf(w).said].reverse();
/** What has been heard and not yet said (tests, and the choosing). */
export const heardLines = (w: World): readonly Heard[] => radioOf(w).heard;

const moving = (status: string, hub: number, target: number): boolean => (status === "toPickup" || status === "loaded" || status === "repositioning") && target !== hub;
const onRoad = (status: string): boolean => status !== "retired" && status !== "listed" && status !== "parked";

/** The truck the markets are read for: the first of those with the trailer most of the player's trucks pull. */
function rigOf(w: World, me: Company): Truck | undefined {
  const ts = (w.trucksByCompany.get(me.id) ?? []).filter((t) => onRoad(t.status));
  const many = (t: Truck) => ts.filter((x) => x.trailer === t.trailer).length;
  return ts.reduce<Truck | undefined>((b, t) => (!b || many(t) > many(b) ? t : b), undefined);
}

/** Whom a line touches: the player's home, the cities their trucks stand at or head for. */
function myHubs(w: World, me: Company | null): Set<number> {
  const s = new Set<number>();
  if (!me) return s;
  s.add(me.homeHub);
  for (const t of w.trucksByCompany.get(me.id) ?? []) {
    if (!onRoad(t.status)) continue;
    s.add(t.hub);
    s.add(t.targetHub);
  }
  return s;
}

function hear(w: World, h: Omit<Heard, "t">): void {
  const r = radioOf(w);
  if (r.done.has(h.key) || r.heard.some((x) => x.key === h.key)) return;
  r.heard.push({ ...h, t: w.t });
  if (r.heard.length > HEARD_CAP) r.heard.splice(0, r.heard.length - HEARD_CAP);
}

/**
 * A truck at or leaving the city, of a trading company of the world's own other than `not`, picked by the hour so it holds
 * for the hour. In a world of people's companies (population.humansOnly) any trading company's truck there: a test world's
 * stand-ins, people's trucks in the shared world; a person's truck signs without its company's name (handle).
 */
function voiceAt(w: World, hub: number, not: number | null, salt: number): number | null {
  const anyone = w.cfg.population.humansOnly.enabled;
  const ids = (radioOf(w).voices.get(hub) ?? []).filter((id) => {
    const t = w.trucks[id - 1];
    const c = t ? w.companies[t.companyId - 1] : undefined;
    return !!c && (anyone || !c.human) && c.id !== not && !closedCo(c);
  });
  return ids.length ? ids[(salt >>> 0) % ids.length]! : null;
}

/** "Truck 2": the player's own truck as their screens name it. */
const myTruck = (w: World, id: number): string => `Truck ${truckNumber(w, w.trucks[id - 1]!)}`;
const hubName = (w: World, i: number): string => w.net.hubs[i]?.name ?? "";
/** Small FNV-1a hash: a line's stable choice of voice and words. */
export function hashOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Who says a company's own news: its truck, or for a company another person runs a truck that was there (null: nobody was). */
const teller = (w: World, c: Company, truckId: number | null, hub: number, salt: number): { voice: number | null; they: Record<string, string> } | null => {
  if (!c.human) return { voice: truckId, they: {} };
  const voice = voiceAt(w, hub, c.id, salt);
  return voice === null ? null : { voice, they: { they: "1", name: onAir(c.name) } };
};

/** The engine's events, as the page's listener hears them: every company's, not only the player's. */
export function hearEvent(w: World, me: Company | null, e: GameEvent): void {
  if (!("companyId" in e) || !e.companyId) return;
  const c = w.companies[e.companyId - 1];
  if (!c || c.role !== "carrier") return;
  const own = !!me && c.id === me.id;
  const mineHubs = myHubs(w, me);
  if (e.kind === "breakdown") {
    const t = w.trucks[e.truckId - 1];
    if (!t) return;
    // Nearer the end of its leg than its start: near where it's going.
    const near = t.legMiles > 0 && t.remainingMi < t.legMiles / 2 ? t.targetHub : t.hub;
    if (own) {
      const voice = voiceAt(w, near, c.id, hashOf(`b${t.id}:${w.t}`));
      if (voice === null) return;
      hear(w, { key: `mybreak:${t.id}:${Math.floor(w.t / 60)}`, topic: "mybreak", at: { truck: t.id }, hub: near, co: c.id, voice, open: { kind: "city", hub: near }, mine: true, v: { tn: myTruck(w, t.id), h: hubName(w, near) } });
    } else {
      const who = teller(w, c, t.id, near, hashOf(`b${t.id}:${w.t}`));
      if (who) hear(w, { key: `breakdown:${t.id}:${Math.floor(w.t / 60)}`, topic: "breakdown", at: { truck: t.id }, hub: near, co: c.id, voice: who.voice, open: { kind: "company", id: c.id }, mine: mineHubs.has(near), v: { h: hubName(w, near), ...who.they } });
    }
    return;
  }
  if (own) return;
  if (e.kind === "won" || e.kind === "delivered") {
    const mi = e.kind === "won" ? e.miles : hubMiles(w, e.origin, e.dest);
    const touches = mineHubs.has(e.origin) || mineHubs.has(e.dest);
    if (mi < LONG_MI && !touches) return;
    const v: Record<string, string> = { a: hubName(w, e.origin), b: hubName(w, e.dest), mi: grouped(Math.round(mi)), ...(mi < LONG_MI ? { short: "1" } : {}) };
    const who = teller(w, c, e.truckId, e.kind === "won" ? e.origin : e.dest, hashOf(`l${e.loadId}`));
    if (!who) return;
    if (e.kind === "won") hear(w, { key: `loaded:${e.loadId}`, topic: "loaded", at: { truck: e.truckId }, hub: e.origin, co: c.id, voice: who.voice, open: { kind: "company", id: c.id }, mine: touches, v: { ...v, ...who.they } });
    else hear(w, { key: `haul:${e.loadId}`, topic: "haul", at: { hub: e.dest }, hub: e.dest, co: c.id, voice: who.voice, open: { kind: "company", id: c.id }, mine: touches, v: { ...v, ...who.they } });
    return;
  }
  if (e.kind === "truckDelivered") {
    const n = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
    const who = teller(w, c, null, c.homeHub, hashOf(`n${e.truckId}`));
    if (who) hear(w, { key: `newtruck:${e.truckId}`, topic: "newtruck", at: { hub: c.homeHub }, hub: c.homeHub, co: c.id, voice: who.voice, open: { kind: "company", id: c.id }, mine: mineHubs.has(c.homeHub), v: { name: onAir(c.name), h: hubName(w, c.homeHub), n: String(n), ...who.they } });
  }
}

/** Once a game hour: what changed since the hour before. The first reading only sets the baselines. */
export function listenHour(w: World, me: Company | null): void {
  const r = radioOf(w);
  const hour = Math.floor(w.t / 60);
  if (r.hour === hour) return;
  const first = r.hour < 0;
  r.hour = hour;
  const hubs = w.net.hubs;
  const mineHubs = myHubs(w, me);
  // Who is at or leaving each city: a voice for the lines that have no truck of their own.
  r.voices = new Map();
  for (const t of w.trucks) {
    if (!t.companyId || !onRoad(t.status) || (me && t.companyId === me.id)) continue;
    let a = r.voices.get(t.hub);
    if (!a) r.voices.set(t.hub, (a = []));
    if (a.length < 24) a.push(t.id);
  }
  const salt = (s: string) => hashOf(`${s}:${hour}`);

  // Markets, ranked by a day's pay as the map's lens ranks them (marketlens.ts), for the trailer the player's trucks pull: one
  // climbing into the top half of the hot quarter, one falling to the bottom half of the slow. It turns again only once it
  // has left its end of the ranking by half a quarter, so a rank's wobble is not news.
  const rig = me ? rigOf(w, me) : undefined;
  if (me && rig && (first || hour % MARKET_HOURS === 0)) {
    const all = markets(w, rig.trailer, me, rig);
    const q = quarterOf(w);
    const base = first || r.heatFor !== rig.trailer;
    r.heatFor = rig.trailer;
    for (const m of all) {
      const was = r.heat[m.i] ?? "";
      const now = m.day !== null && m.rank <= q / 2 ? "hot" : m.day === null || m.rank > all.length - q / 2 ? "cold" : was === "hot" && m.rank <= 1.5 * q ? "hot" : was === "cold" && m.rank > all.length - 1.5 * q ? "cold" : "";
      r.heat[m.i] = now;
      if (base || now === was || !now) continue;
      const voice = voiceAt(w, m.i, me.id, salt(`m${m.i}`));
      if (voice === null) continue;
      const pay = Math.round((m.day ?? 0) / 100) * 100;
      hear(w, { key: `${now}:${m.i}:${hour}`, topic: now as Topic, at: { hub: m.i }, hub: m.i, co: null, voice, open: { kind: "city", hub: m.i }, mine: mineHubs.has(m.i), v: { h: hubs[m.i]!.name, eq: rig.trailer, fd: grouped(pay), ...(m.day === null ? { bare: "1" } : pay < 100 ? { poor: "1" } : {}) } });
    }
  }

  // The weather the map draws: a line when a city's sky turns to something worth one.
  const day = Math.floor(w.t / 1440);
  const hr = Math.floor(w.t / 60) % 24;
  for (let i = 0; i < hubs.length; i++) {
    const h = hubs[i]!;
    const wx = weatherAt(h.lon, h.lat, day, hr, w.seed);
    const kind = wx.kind === "storm" ? "storm" : wx.kind === "snow" && wx.intensity > 0.6 ? "snow" : wx.kind === "fog" && wx.intensity > 0.5 ? "fog" : wx.kind === "rain" && wx.intensity > 0.8 ? "rain" : wx.kind === "heat" && wx.intensity > 0.6 ? "heat" : "";
    const was = r.sky[i] ?? "";
    r.sky[i] = kind;
    if (first || !kind || kind === was) continue;
    const voice = voiceAt(w, i, me?.id ?? null, salt(`w${i}`));
    if (voice === null) continue;
    hear(w, { key: `${kind}:${i}:${hour}`, topic: kind as Topic, at: { hub: i }, hub: i, co: null, voice, open: { kind: "city", hub: i }, mine: mineHubs.has(i), v: { h: h.name } });
  }

  // The day's diesel, against the day before.
  const today = dayOf(w.t, w.cfg);
  if (today !== r.fuelDay) {
    const p = fuelPrice(w);
    const prev = r.fuel;
    r.fuelDay = today;
    r.fuel = p;
    const ch = prev > 0 ? p / prev - 1 : 0;
    const at = me?.homeHub ?? 0;
    const voice = !first && Math.abs(ch) >= DIESEL_STEP ? voiceAt(w, at, me?.id ?? null, salt("d")) : null;
    if (voice !== null) {
      const topic: Topic = ch > 0 ? "dieselUp" : "dieselDown";
      hear(w, { key: `diesel:${today}`, topic, at: { hub: at }, hub: at, co: null, voice, open: { kind: "city", hub: at }, mine: true, v: { p: p.toFixed(2), pct: `${Math.max(1, Math.round(Math.abs(ch) * 100))}%` } });
    }
  }

  // Companies opening, closing, and back on the road.
  const n = w.companies.length;
  if (r.closed.length < n) {
    const grown = new Uint8Array(n);
    grown.set(r.closed);
    r.closed = grown;
  }
  for (let i = 0; i < n; i++) {
    const c = w.companies[i]!;
    const shut = closedCo(c) ? 1 : 0;
    const isNew = i >= r.companies;
    const was = r.closed[i]!;
    r.closed[i] = shut;
    if (first || c.role !== "carrier" || (me && c.id === me.id)) continue;
    const at = c.homeHub;
    const base = { at: { hub: at }, hub: at, co: c.id, open: { kind: "company", id: c.id } as Open, mine: mineHubs.has(at), v: { name: onAir(c.name), h: hubs[at]!.name } };
    // Its own voice, or for a company another person runs somebody's who was there.
    const own = () => teller(w, c, null, at, salt(`o${c.id}`));
    if (isNew && !shut) {
      const who = own();
      if (who) hear(w, { ...base, key: `opened:${c.id}`, topic: "opened", voice: who.voice, v: { ...base.v, ...who.they } });
    }
    else if (!isNew && shut && !was) {
      const voice = voiceAt(w, at, c.id, salt(`g${c.id}`));
      if (voice !== null) hear(w, { ...base, key: `gone:${c.id}:${today}`, topic: "gone", voice });
    } else if (!isNew && !shut && was) {
      const who = own();
      if (who) hear(w, { ...base, key: `back:${c.id}:${today}`, topic: "back", voice: who.voice, v: { ...base.v, ...who.they } });
    }
  }
  r.companies = n;

  // The Miles race (Ranks): a carrier that stood at or behind the player an hour ago and stands ahead now passed them.
  if (me && me.role === "carrier") {
    if (r.miles.length < n) {
      const grown = new Float64Array(n);
      grown.set(r.miles);
      r.miles = grown;
    }
    const mine = me.milesTotal;
    // A season's close takes everyone's Miles back: no passing is read across it.
    const reset = mine < r.myMiles;
    let ahead = 0;
    for (const c of w.companies) if (c.role === "carrier" && !closedCo(c) && c.id !== me.id && c.milesTotal > mine) ahead++;
    // Of those that passed this hour, the one now just ahead of the player says so: one line a day at most.
    let by: Company | null = null;
    for (let i = 0; i < n; i++) {
      const c = w.companies[i]!;
      const was = r.miles[i]!;
      r.miles[i] = c.milesTotal;
      if (first || reset || c.id === me.id || c.role !== "carrier" || closedCo(c) || i >= r.companies) continue;
      if (was <= r.myMiles && c.milesTotal > mine && c.milesTotal > 0 && (!by || c.milesTotal < by.milesTotal)) by = c;
    }
    if (by) {
      const t = (w.trucksByCompany.get(by.id) ?? []).find((x) => onRoad(x.status));
      const at: Anchor = t ? { truck: t.id } : { hub: by.homeHub };
      const hub = t ? t.hub : by.homeHub;
      const who = teller(w, by, t ? t.id : null, hub, salt(`p${by.id}`));
      if (who) hear(w, { key: `passed:${today}`, topic: "passed", at, hub, co: by.id, voice: who.voice, open: { kind: "ranks" }, mine: true, v: { me: me.name, rank: String(ahead + 1), ...who.they } });
    }
    r.myMiles = mine;
  }

  // The player's own trucks, rolling into a city and out of one, said by someone there.
  if (me) {
    for (const t of w.trucksByCompany.get(me.id) ?? []) {
      if (!onRoad(t.status)) continue;
      const now = { hub: t.hub, target: t.targetHub, moving: moving(t.status, t.hub, t.targetHub) };
      const was = r.mine.get(t.id);
      r.mine.set(t.id, now);
      if (first || !was || was.moving === now.moving) continue;
      const tn = myTruck(w, t.id);
      if (was.moving) {
        const at = was.target;
        const voice = voiceAt(w, at, me.id, salt(`i${t.id}`));
        if (voice !== null) hear(w, { key: `rollin:${t.id}:${hour}`, topic: "rollin", at: { truck: t.id }, hub: at, co: me.id, voice, open: { kind: "city", hub: at }, mine: true, v: { tn, h: hubs[at]!.name } });
      } else {
        const voice = voiceAt(w, now.hub, me.id, salt(`o${t.id}`));
        if (voice !== null) hear(w, { key: `rollout:${t.id}:${hour}`, topic: "rollout", at: { truck: t.id }, hub: now.hub, co: me.id, voice, open: { kind: "city", hub: now.hub }, mine: true, v: { tn, h: hubs[now.hub]!.name, b: hubs[now.target]!.name } });
      }
    }
  }
}

/** A company's name as it signs on the air: without its LLC or Inc. */
export const onAir = (name: string): string => name.replace(/,?\s+(LLC|L\.L\.C\.|Inc\.?|Co\.|Corp\.?)$/i, "");

/** A company's name cut to what a signature holds: whole up to 18 letters, else its first two words ("Lone Star"), or three round an "&". */
export function shortName(name: string): string {
  const n = onAir(name);
  if (n.length <= 18) return n;
  const w = n.split(/\s+/);
  return w.slice(0, w[1] === "&" ? 3 : 2).join(" ");
}

/** The handle a truck signs with: its company's name, or with more than one truck the short name and the truck's number; a person's company's truck signs "A trucker". */
export function handle(w: World, truckId: number): string {
  const t = w.trucks[truckId - 1];
  const c = t ? w.companies[t.companyId - 1] : undefined;
  if (!t || !c) return "";
  // A person's truck lends its voice to a line that isn't its company's news (voiceAt): it signs without the name.
  if (c.human) return RADIO_WORDS.anyone;
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((x) => x.status !== "retired").length;
  if (fleet <= 1) return onAir(c.name);
  const no = truckNumber(w, t);
  return no > 0 ? `${shortName(c.name)} ${no}` : onAir(c.name);
}

/** The words for a line: the next way of saying it not used lately that fits MAX_CHARS (the shortest if none does). */
export function wordsFor(w: World, h: Heard): string {
  const r = radioOf(w);
  const theirs = h.v.they === "1" ? THEIR_WORDS[h.topic] : undefined;
  const short = h.v.short === "1" ? SHORT_WORDS[h.topic] : undefined;
  const bare = h.v.bare === "1" ? BARE_WORDS : undefined;
  const poor = h.v.poor === "1" ? POOR_WORDS : undefined;
  const all = theirs ?? bare ?? poor ?? short ?? WORDS[h.topic];
  const key = theirs ? `${h.topic}=` : bare ? `${h.topic}-` : poor ? `${h.topic}<` : short ? `${h.topic}~` : h.topic;
  const said = all.map((f) => f(h.v));
  const recent = r.used.get(key) ?? [];
  const start = hashOf(h.key) % all.length;
  let pick = -1;
  for (let k = 0; k < all.length && pick < 0; k++) {
    const i = (start + k) % all.length;
    if (said[i]!.length <= MAX_CHARS && !recent.includes(i)) pick = i;
  }
  if (pick < 0) for (let k = 0; k < all.length && pick < 0; k++) if (said[(start + k) % all.length]!.length <= MAX_CHARS) pick = (start + k) % all.length;
  if (pick < 0) pick = said.reduce((b, s, i) => (s.length < said[b]!.length ? i : b), 0);
  recent.push(pick);
  // Remembers all but one of the ways, so the one said longest ago comes round next.
  while (recent.length > Math.max(1, all.length - 1)) recent.shift();
  r.used.set(key, recent);
  return said[pick]!;
}

export interface ChooseOpts {
  /** The game minute now (the clock the map draws). */
  now: number;
  /** How far back a line is still news, in game minutes. */
  windowMin: number;
  /** Whether a line's place is in the part of the map in view. */
  inView: (h: Heard) => boolean;
  /** The kind of line said last, which waits a turn. */
  lastTopic?: Topic | null;
  /** The player's rival on Ranks, if one is kept. */
  rival?: number | null;
  /** The player's rivals on Intel (rivals.ts). */
  rivals?: readonly number[];
}

/** How much a line is worth saying now; `recent`, the kinds of the last few lines said, each of which waits its turn. */
export function scoreOf(h: Heard, o: ChooseOpts, recent: readonly Topic[] = []): number {
  const age = Math.max(0, o.now - h.t) / Math.max(1, o.windowMin);
  const again = recent.filter((t) => t === h.topic).length;
  return BASE[h.topic] + (o.inView(h) ? 6 : 0) + (h.mine ? 5 : 0) + (h.co !== null && (h.co === o.rival || !!o.rivals?.includes(h.co)) ? 5 : 0) - (o.lastTopic === h.topic ? 4 : 0) - 5 * again - 3 * age - 4 * (h.tries ?? 0);
}

/** The next line to say, if anything heard is still news: the best by its worth, its words chosen and kept in the log. */
export function sayNext(w: World, o: ChooseOpts): Said | null {
  const r = radioOf(w);
  // Lines past the window are dropped; so is anything whose truck the map no longer draws.
  r.heard = r.heard.filter((h) => o.now - h.t <= (OWN.has(h.topic) ? o.windowMin * 0.3 : o.windowMin) && h.t <= o.now + 60 && !("truck" in h.at && !onRoad(w.trucks[h.at.truck - 1]?.status ?? "retired")));
  let best: Heard | null = null;
  let bestScore = -Infinity;
  const recent = r.said.slice(-5).map((x) => x.topic);
  for (const h of r.heard) {
    const s = scoreOf(h, o, recent);
    if (s > bestScore || (s === bestScore && best && h.t > best.t)) {
      best = h;
      bestScore = s;
    }
  }
  if (!best) return null;
  // What happened to the same truck before this is told no more: a truck is never heard leaving a city, then reaching it.
  const { at: spot, t: when } = best;
  r.heard = r.heard.filter((h) => h !== best && !("truck" in spot && "truck" in h.at && h.at.truck === spot.truck && h.t <= when));
  r.done.add(best.key);
  if (r.done.size > 4000) r.done = new Set([...r.done].slice(-2000));
  // Its truck's handle, else its company's name; a line nobody can sign isn't said.
  const sign = (best.voice !== null ? handle(w, best.voice) : "") || (best.co ? onAir(w.companies[best.co - 1]?.name ?? "") : "");
  if (!sign) return sayNext(w, o);
  const said: Said = { key: best.key, topic: best.topic, text: wordsFor(w, best), sign, city: hubName(w, best.hub), t: best.t, at: best.at, open: best.open, mine: best.mine };
  r.said.push(said);
  if (r.said.length > SAID_CAP) r.said.splice(0, r.said.length - SAID_CAP);
  SOURCE.set(said, best);
  return said;
}
const SOURCE = new WeakMap<Said, Heard>();

/** Takes back a line that found no room on the screen: heard again, to be tried later while it is still news, twice at most. */
export function unsay(w: World, s: Said): void {
  const r = radioOf(w);
  r.said = r.said.filter((x) => x !== s);
  const h = SOURCE.get(s);
  if (!h || (h.tries ?? 0) >= 2) return;
  h.tries = (h.tries ?? 0) + 1;
  r.done.delete(s.key);
  r.heard.push(h);
}

// --- The setting ------------------------------------------------------------------------

const KEY = "lanes.radio";
let pageOn = true;
/** The CB radio setting on this device: on until the player turns it off. */
export function radioOn(): boolean {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return v === "off" ? false : v === "on" ? true : pageOn;
  } catch {
    return pageOn;
  }
}
export function setRadioOn(on: boolean): void {
  pageOn = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage blocked: pageOn holds it for this page.
  }
}

export const RADIO_WORDS = {
  label: "CB radio",
  choice: { off: "Off", on: "On" } as const,
  help: "Shows truckers' chatter on the map about what just happened on the road.",
  foldTitle: (n: number) => (n ? `On the CB: the last ${n === 1 ? "line" : `${n} lines`}` : "On the CB"),
  foldEmpty: "Nothing on the CB yet. Truckers talk when something happens.",
  off: "The CB radio is off. Turn it on in the menu, by Sound.",
  /** The signature of a line said by a truck of a company a person runs: never its company's name. */
  anyone: "A trucker",
};

/** Which company is the player's in a world on screen: main.tsx gives it (the company in view's carrier, null while a world loads). */
let playerOf: (w: World) => Company | null = () => null;
export const radioPlayer = (w: World): Company | null => playerOf(w);

/** A rival's news (rivals.ts), told by its own truck or, for a company another person runs, by one that saw it; false when nobody could. */
export function hearRival(w: World, me: Company, c: Company, topic: "rivalahead" | "rivalshrank", n: number, key: string): boolean {
  const t = (w.trucksByCompany.get(c.id) ?? []).find((x) => onRoad(x.status));
  const hub = t ? t.hub : c.homeHub;
  const who = teller(w, c, t ? t.id : null, hub, hashOf(`r${c.id}:${w.t}`));
  if (!who) return false;
  hear(w, { key, topic, at: t ? { truck: t.id } : { hub }, hub, co: c.id, voice: who.voice, open: { kind: "company", id: c.id }, mine: true, v: { me: onAir(me.name), name: onAir(c.name), n: String(n), ...who.they } });
  return true;
}
export function setRadioPlayer(f: (w: World) => Company | null): void {
  playerOf = f;
}

afterHour((w) => {
  // No player (a world being loaded or replayed, another world): nothing to listen for, and no cost to the hour.
  const me = playerOf(w);
  if (me) listenHour(w, me);
});
