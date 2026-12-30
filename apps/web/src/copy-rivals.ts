import { grouped } from "./format.js";

/** Intel's rivals and a company's page (ui/panels/Intel.tsx, rivals.ts). Plain, short and dry; every figure is the engine's own. */

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const countWord = (n: number): string => WORDS[n] ?? grouped(n);
export const countWords = (n: number): string => {
  const s = countWord(n);
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const [count, Count] = [countWord, countWords];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** "on Tuesday" within the last six days, else "on Jan 9". */
export const onDay = (day: number, today: number, date: string): string => (day === today ? "today" : today - day < 7 ? `on ${DAY_NAMES[day % 7]}` : `on ${date}`);
const ORDINAL = ["", "first", "second", "third", "fourth", "fifth", "sixth"];

export const RIVALS = {
  title: "Intel",
  head: "Your rivals",
  /** The week's heading: its first day, and the days left in it. */
  week: (first: string, left: number) => `Week of ${first} · ${left === 0 ? "last day" : `${count(left)} day${left === 1 ? "" : "s"} left`}`,
  key: { you: "You", them: "Rival" },
  fig: { loads: "Loads", miles: "Miles", onTime: "On time" } as Record<"loads" | "miles" | "onTime", string>,
  lead: "You lead",
  behind: "Behind",
  level: "Tied",
  /** The score, figures won to figures lost, for a reader. */
  scoreSaid: (won: number, lost: number) => `${won} to ${lost}`,
  /** What closes the gap, from the player's side. */
  toWin: (k: number, sunday: boolean) => `${k === 1 ? "One more load" : `${Count(k)} more loads`} ${sunday ? "today" : "by Sunday"} ${k === 1 ? "wins" : "win"} it.`,
  outOfReach: "Out of reach this week. Next week starts at zero.",
  safe: "They can't catch you this week.",
  holdOn: (k: number) => (k === 1 ? "One load of theirs would take it from you." : `They need ${count(k)} more loads to take it.`),
  nobodyYet: "Nobody has delivered yet. The first load leads.",
  closed: (name: string) => `${name} has closed its doors.`,
  swap: "Swap",
  swapFor: (name: string) => `In place of ${name}`,
  find: "Find any carrier",
  cancel: "Cancel",
  none: "No carrier to race yet.",
  noMatch: (q: string) => `No carrier called "${q}".`,
  /** Last week's result, on its own line through the new week's first day. */
  lastWeek: { won: "WON", lost: "LOST", level: "LEVEL" } as Record<"won" | "lost" | "level", string>,
  lastWeekSaid: (r: "won" | "lost" | "level", won: number, lost: number) => (r === "won" ? `Won last week, ${won} to ${lost}.` : r === "lost" ? `Lost last week, ${won} to ${lost}.` : `Tied last week, ${won} to ${lost}.`),
  pastLabel: "Past weeks",
  pill: { won: "W", lost: "L", level: "–" } as Record<"won" | "lost" | "level", string>,
  pillSaid: { won: "won", lost: "lost", level: "level" } as Record<"won" | "lost" | "level", string>,
  record: (won: number, lost: number) => `${won}–${lost}`,
  howOthers: "How others see you ›",
  every: (n: number) => `Every company · ${grouped(n)}`,
  lostFold: (hub: string, n: number) => `Lost loads this week · ${hub} ${grouped(n)}`,
  econFold: "The freight economy",
  // One true line about a rival, the most telling first.
  line: {
    grew: (to: number, when: string) => (to <= 6 ? `Bought a ${ORDINAL[to]} truck ${when}.` : `Up to ${grouped(to)} trucks ${when}.`),
    shrank: (to: number, when: string) => (to === 0 ? `Down to no trucks ${when}.` : `Down to ${to === 1 ? "one truck" : `${count(to)} trucks`} ${when}.`),
    beatYou: (n: number) => `Has beaten you ${count(n)} weeks in a row.`,
    youBeat: (n: number) => `You've beaten them ${count(n)} weeks in a row.`,
    lane: (a: string, b: string, n: number, last: boolean) => `Ran ${a} to ${b} ${n === 2 ? "twice" : `${count(n)} times`} ${last ? "last week" : "this week"}.`,
    hauled: (a: string, b: string, when: string) => `Hauled ${a} to ${b} ${when}.`,
    late: (late: number, loads: number) => `Late on ${count(late)} of ${count(loads)} loads this week.`,
    times: (x: number) => (x === 2 ? "Twice your Miles this season." : `${Count(x)} times your Miles this season.`),
    half: "Half your Miles this season, or less.",
    loads: (them: number, you: number) => `${Count(them)} loads this week to your ${count(you)}.`,
    young: (days: number) => (days <= 1 ? "New on the road this week." : `On the road for ${count(days)} days.`),
    place: (rank: number, mine: number) => (rank === mine ? `Tied with you in Miles this season, at #${grouped(rank)}.` : `#${grouped(rank)} in Miles this season, ${rank < mine ? `${count(mine - rank)} place${mine - rank === 1 ? "" : "s"} ahead of you` : `${count(rank - mine)} place${rank - mine === 1 ? "" : "s"} behind you`}.`),
    idle: "No load delivered yet this week.",
  },
};

/** A company's page (Intel's card). */
export const COMPANY = {
  makeRival: "Make it a rival",
  isRival: "Your rival",
  pickSlot: "In place of which?",
  you: "You",
  them: "Them",
  sideTitle: "You and them",
  trucks: "Trucks",
  milesSeason: "Miles this season",
  place: "Place in Miles",
  weekLoads: "Loads this week",
  weekOnTime: "On time this week",
  monthLoads: "Loads last month",
  monthOnTime: "On time last month",
  grownTitle: "How they've grown",
  grownYou: "How you've grown",
  /** The weeks' loads drawn as columns; the trucks since the store first read the company. */
  weeksDrawn: (n: number) => `Loads per week, the last ${count(n)} weeks`,
  trucksSince: (from: number, to: number, since: string) => {
    const n = (k: number) => (k === 1 ? "one truck" : `${count(k)} trucks`);
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    return from === to ? `${cap(n(to))}, the same as on ${since}.` : `${cap(n(to))} now, from ${n(from)} on ${since}.`;
  },
  reliableTitle: "How reliable",
  onTimeMonth: (pct: string, loads: number) => `${pct} on time last month (${grouped(loads)} loads)`,
  noMonth: "No month closed yet",
  noWeeks: "Weeks show up here once the first one closes.",
};
