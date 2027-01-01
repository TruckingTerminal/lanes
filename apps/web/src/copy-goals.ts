import { countWord, type NewCarrier } from "./brokerrules.js";

/**
 * This week's three (neargoals.ts, ui/NearGoals.tsx): three goals a game week on Money, the next door (brokers that vet),
 * the line when one is done and the count on Company. Plain, short and dry; every figure is the world's own. Nothing is
 * paid for a goal, and no line says otherwise.
 */
export const GOALS = {
  title: "This week",
  review: (left: string) => `Sunday's review in ${left}`,
  reviewNow: "Sunday's review is due",
  lastWeek: (done: number, of: number) => `Last week: ${done} of ${of}.`,
  stampDone: "DONE",
  stampAll: "ALL THREE",
  /** The goals, as the row says them. */
  ahead: "End the week ahead: more money in than out.",
  aheadNow: (fd: string) => `${fd} so far`,
  kept: (fd: string) => `Keep ${fd} FD this week.`,
  keptNow: (fd: string) => `${fd} kept so far`,
  bestDay: (fd: string) => `Beat last week's best day: ${fd} FD in pay.`,
  bestDayNow: (fd: string) => `Best this week: ${fd}`,
  loads: (n: number) => `Deliver ${n} loads this week.`,
  loadsNow: (n: number, of: number) => `${n} of ${of}`,
  streak: (n: number) => `${n} on time in a row.`,
  streakNow: (n: number) => `${n} in a row`,
  streakLate: (town: string) => `Late into ${town}: back to 0.`,
  towns: (n: number) => (n === 1 ? "Load in a town you've never loaded in." : `Load in ${n} towns you've never loaded in.`),
  townsNow: (n: number, of: number) => `${n} of ${of} new`,
  tier: (tier: number, market: string) => `Tier ${tier} with ${market} shippers at Sunday's review.`,
  tierNow: (loads: number, share: string | null, floor: string | null) =>
    `${loads === 0 ? "The loads are in" : `${loads} more ${loads === 1 ? "load" : "loads"} there`}${floor ? `, on time (${share ?? "none yet"} of ${floor})` : ""}`,
  tierPerk: (tier: number, perk: string) => `Tier ${tier} brings ${perk.charAt(0).toLowerCase()}${perk.slice(1)}.`,
  rival: (name: string) => `Pass ${name} on the miles table.`,
  rivalPassed: (name: string) => `Passed ${name}.`,
  yours: (n: number) => `Book ${n} of this week's loads yourself.`,
  yoursNow: (n: number, of: number) => `${n} of ${of} booked by you`,
  /** What counts, under a row once tapped. */
  counts: {
    ahead: "Money in minus money out, Monday to Sunday, counted the way This week so far counts it. It's decided at Sunday's review.",
    kept: "Money in minus money out, Monday to Sunday, counted the way This week so far counts it. It's decided at Sunday's review.",
    bestDay: "The pay on the loads you deliver in one day. A load counts when it's delivered.",
    loads: "The loads you deliver Monday to Sunday. A load counts when it's delivered.",
    streak: "Loads you deliver on time, one after another. A late one sets you back to 0.",
    towns: "Towns where you load for the first time. A load counts when it's delivered.",
    tier: "Standing changes only at Sunday's review, and it goes by the floors in effect then.",
    rival: "Your Miles this season, the way the miles table ranks them.",
    yours: "Loads you booked yourself that were delivered Monday to Sunday. The ones your dispatcher booked don't count.",
  },
  /** Said when one is done: the toast's line names it. */
  doneWhat: {
    ahead: "ended ahead",
    kept: (fd: string) => `${fd} FD kept`,
    bestDay: (fd: string) => `last week's best day beaten, ${fd} FD`,
    loads: (n: number) => `${n} loads delivered`,
    streak: (n: number) => `${n} on time in a row`,
    towns: (n: number) => (n === 1 ? "a new town" : `${n} new towns`),
    tier: (tier: number, market: string) => `tier ${tier} with ${market} shippers`,
    rival: (name: string) => `passed ${name}`,
    yours: (n: number) => `${n} booked by you`,
  },
  moment: (what: string) => `This week: ${what}.`,
  momentSub: (done: number, of: number, left: string) => `${done} of ${of} done. Sunday's review in ${left}.`,
  momentLast: (what: string) => `Last week: ${what}.`,
  momentLastSub: (done: number, of: number) => `${done} of ${of} done.`,
  /**
   * The next door: brokers that vet, in the board's own words. In a world of people's companies (population.humansOnly)
   * the game runs no broker: a hot load's shipper vets, and so may a player for the freight they post (`people`).
   */
  /** `nc`: standard vetting's other way in, loads delivered (brokerrules.ts newCarrier); shut once a load was released or missed. */
  doorStandard: (date: string, days: number, people = false, nc: NewCarrier | null = null) => {
    const who = people ? "Hot loads, and players who vet their freight," : "Brokers that vet";
    if (!nc) return `${who} open to you on ${date}, when you reach ${days} days in business.`;
    if (nc.missed) return `${who} open to you on ${date}, when you reach ${days} days in business. Deliveries won't open them sooner, because you've released or missed a load.`;
    return `${who} open to you after ${countWord(nc.need)} deliveries (you have ${nc.have}). If you release or miss a load, you'll have to wait until ${date}, when you reach ${days} days in business.`;
  },
  doorStrict: (loads: number, have: number, days: number, date: string, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"} want ${loads} loads delivered (you have ${have}) and ${days} days in business (on ${date}).`,
  doorStrictLoads: (loads: number, have: number, days: number, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"} want ${loads} loads delivered (you have ${have}). You already have your ${days} days in business.`,
  doorStrictDate: (days: number, date: string, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"} want ${days} days in business (on ${date}). You already have the loads.`,
  doorCount: (n: number, truck: number) => `${n === 1 ? "1 load" : `${n} loads`} near Truck ${truck} now ${n === 1 ? "is" : "are"} theirs.`,
  doorOpen: "Brokers that vet strictly take your bids now.",
  doorOpenPeople: "Players who vet their freight strictly take your bids now.",
  /** Company's records. */
  recordsAll: (n: number) => `Weeks with all three: ${n}`,
};
