import { dayOf, type DayMetrics, type World } from "@lanes/engine";
import { grouped } from "./format.js";
import { closedCo } from "./ranks.js";

/**
 * The news screen's front page (ui/panels/Economy.tsx): the headline is the biggest change between the last two whole
 * days of the world's own day figures (engine metrics.ts), and the three stories are the three biggest of four beats
 * (freight, rates, diesel, carriers), each with its last 30 days for a chart. Every sentence is one of the world's
 * figures; another company appears only by its name and what Intel shows (whether it trades, last month's loads).
 */

export type Beat = "freight" | "rates" | "diesel" | "carriers";
export interface Story {
  beat: Beat;
  kicker: string;
  title: string;
  lines: string[];
  /** The last 30 days, oldest first, for the chart; and what one unit of it is. */
  values: number[];
  unit: string;
  /** How big the day's change is, to rank the stories (0 for none). */
  weight: number;
}
export interface FrontPage {
  /** The last whole day the figures are from. */
  day: number;
  headline: string;
  deck: string;
  /** The story the headline is made from (first among the stories), or null on a steady day. */
  lead: Beat | null;
  stories: Story[];
}

const pctOf = (x: number): string => `${Math.max(1, Math.round(Math.abs(x) * 100))}%`;
/** The change from `b` to `a`, or 0 where there is nothing to compare with. */
const rel = (a: number, b: number): number => (b > 0 && Number.isFinite(a) ? a / b - 1 : 0);
/** "up 3%", "down 3%", or "little changed" for under half a percent. */
const move = (x: number): string => (Math.abs(x) < 0.005 ? "little changed" : `${x > 0 ? "up" : "down"} ${pctOf(x)}`);
const list = (names: string[], more: number): string => (more > 0 ? `${names.join(", ")} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

/** The days' rates for the chart, from the first day a load was booked: over a day with none the line runs level. */
function ratesOf(days: readonly DayMetrics[]): number[] {
  const out: number[] = [];
  for (const d of days) if (d.cleared > 0 || out.length) out.push(d.cleared > 0 ? d.avgClearedRate : out.at(-1)!);
  return out;
}

/** The front page, or null before the world has a whole day's figures. */
export function frontPage(w: World): FrontPage | null {
  const days = w.metrics.days.slice(-30);
  const y = days.at(-1);
  if (!y) return null;
  const p: DayMetrics | undefined = days.at(-2);
  const wk: DayMetrics | undefined = days.length >= 8 ? days.at(-8) : days[0];
  const today = dayOf(w.t, w.cfg);

  // Freight: loads delivered a day.
  const dFreight = p ? rel(y.delivered, p.delivered) : 0;
  const sum30 = days.reduce((s, d) => s + d.delivered, 0);
  const freight: Story = {
    beat: "freight",
    kicker: "Freight",
    title: `${grouped(y.delivered)} loads delivered`,
    lines: [p ? `${cap(move(dFreight))} since the day before.` : "This is the count for the first full day.", `${grouped(sum30)} in the last ${days.length} ${days.length === 1 ? "day" : "days"}.`],
    values: days.map((d) => d.delivered),
    unit: "loads",
    weight: Math.abs(dFreight),
  };

  // Rates: what loads cleared at, a mile. A day with no load booked has no rate, and none is compared with it.
  const booked = y.cleared > 0;
  const dRate = p && booked && p.cleared > 0 ? rel(y.avgClearedRate, p.avgClearedRate) : 0;
  const wRate = wk && wk !== y ? rel(y.avgClearedRate, wk.avgClearedRate) : 0;
  const rates: Story = {
    beat: "rates",
    kicker: "Rates",
    title: booked ? `${y.avgClearedRate.toFixed(2)} FD per mile` : "No loads booked",
    lines: booked
      ? [
          p && p.cleared > 0 ? `That's the average rate loads were booked at. It's ${move(dRate)} since the day before.` : "That's the average rate loads were booked at.",
          ...(wk && wk !== y && wk !== p && wk.cleared > 0 ? [`${cap(move(wRate))} since a week earlier.`] : []),
        ]
      : ["Nobody booked a load, so there's no average rate for the day."],
    values: booked ? ratesOf(days) : [],
    unit: "FD per mile",
    weight: Math.abs(dRate) * 1.5,
  };

  // Diesel: the pump price a gallon.
  const dFuel = p ? rel(y.fuelPrice, p.fuelPrice) : 0;
  const wFuel = wk && wk !== y ? rel(y.fuelPrice, wk.fuelPrice) : 0;
  const diesel: Story = {
    beat: "diesel",
    kicker: "Diesel",
    title: `${y.fuelPrice.toFixed(2)} FD per gallon`,
    lines: [p ? `${cap(move(dFuel))} since the day before.` : "That's the price at the pump.", ...(wk && wk !== y && wk !== p ? [`${cap(move(wFuel))} since a week earlier.`] : [])],
    values: days.map((d) => d.fuelPrice),
    unit: "FD per gallon",
    weight: Math.abs(dFuel) * 2,
  };

  // Carriers: who is trading, who closed and who opened this week, and who hauled most last month (as Intel shows).
  const since = today - 7;
  const carriers = w.companies.filter((c) => c.role === "carrier");
  const gone = carriers.filter((c) => (c.liquidatingSince !== null && c.liquidatingSince >= since) || (c.retiredDay !== undefined && c.retiredDay >= since));
  const fresh = carriers.filter((c) => c.createdDay >= since && c.createdDay > 0 && !closedCo(c));
  const busiest = carriers.filter((c) => !closedCo(c) && c.lastMonth && c.lastMonth.loads > 0).sort((a, b) => b.lastMonth!.loads - a.lastMonth!.loads || a.id - b.id)[0];
  const dCarriers = p ? y.activeCarriers - p.activeCarriers : 0;
  const names = (cs: typeof carriers) => list(cs.slice(0, 2).map((c) => c.name), Math.max(0, cs.length - 2));
  const who: Story = {
    beat: "carriers",
    kicker: "Who grew, who's gone",
    title: `${grouped(y.activeCarriers)} carriers in business`,
    lines: [
      ...(p ? [dCarriers === 0 ? "That's the same as the day before." : `${Math.abs(dCarriers)} ${dCarriers > 0 ? "more" : "fewer"} than the day before.`] : []),
      gone.length ? `Closed this week: ${names(gone)}.` : "Nobody closed this week.",
      ...(fresh.length ? [`New this week: ${names(fresh)}.`] : []),
      ...(busiest ? [`Busiest last month: ${busiest.name}, ${grouped(busiest.lastMonth!.loads)} loads.`] : []),
    ],
    values: days.map((d) => d.activeCarriers),
    unit: "carriers",
    // A hair over nothing, so on a quiet day the names come before a level diesel.
    weight: ((Math.abs(dCarriers) + y.bankruptcies) / Math.max(1, y.activeCarriers)) * 10 + 0.001,
  };

  const all = [freight, rates, diesel, who];
  const lead = [...all].sort((a, b) => b.weight - a.weight || all.indexOf(a) - all.indexOf(b));
  const top = lead[0]!;
  let headline: string;
  let deck: string;
  if (!p || top.weight < 0.005) {
    const n = `${grouped(y.delivered)} ${y.delivered === 1 ? "load" : "loads"}`;
    headline = booked ? `A steady day: ${grouped(y.delivered)} loads at ${y.avgClearedRate.toFixed(2)} FD a mile` : y.delivered > 0 ? `A quiet day: ${n} delivered, and none booked` : "A quiet day: no loads booked, and none delivered";
    deck = `Diesel is ${y.fuelPrice.toFixed(2)} FD a gallon, and ${grouped(y.activeCarriers)} carriers are in business.`;
  } else if (top.beat === "freight") {
    headline = `Freight ${dFreight > 0 ? "up" : "down"} ${pctOf(dFreight)}: ${grouped(y.delivered)} loads delivered`;
    deck = `That's compared with ${grouped(p.delivered)} the day before. ${booked ? `Loads were booked at an average of ${y.avgClearedRate.toFixed(2)} FD a mile.` : "Nobody booked a load."}`;
  } else if (top.beat === "rates") {
    headline = `Rates ${dRate > 0 ? "climb" : "slip"} ${pctOf(dRate)} to ${y.avgClearedRate.toFixed(2)} FD a mile`;
    deck = `They were ${p.avgClearedRate.toFixed(2)} the day before. ${grouped(y.delivered)} loads were delivered.`;
  } else if (top.beat === "diesel") {
    headline = `Diesel ${dFuel > 0 ? "jumps" : "falls"} ${pctOf(dFuel)} to ${y.fuelPrice.toFixed(2)} FD a gallon`;
    deck = `It was ${p.fuelPrice.toFixed(2)} the day before.`;
  } else {
    const n = y.bankruptcies;
    const that = carriers.filter((c) => c.liquidatingSince === y.day || c.retiredDay === y.day);
    headline =
      that.length === 1 && n <= 1
        ? `${that[0]!.name} closes its doors`
        : n > 0
          ? `${n} ${n === 1 ? "company" : "companies"} liquidated in one day`
          : `${Math.abs(dCarriers)} ${dCarriers > 0 ? "more" : "fewer"} carriers on the road`;
    deck = `${grouped(y.activeCarriers)} carriers are in business, compared with ${grouped(p.activeCarriers)} the day before.`;
  }
  return { day: y.day, headline, deck, lead: !p || top.weight < 0.005 ? null : top.beat, stories: lead.slice(0, 3) };
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
