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
  ahead: "End the week ahead: more in than out.",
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
    ahead: "In less out, Monday to Sunday, as This week so far counts it. Judged at Sunday's review.",
    kept: "In less out, Monday to Sunday, as This week so far counts it. Judged at Sunday's review.",
    bestDay: "Pay on the loads delivered in one day; a load counts on delivery.",
    loads: "Loads delivered Monday to Sunday; a load counts on delivery.",
    streak: "Loads delivered on time, one after another; a late one starts it again at 0.",
    towns: "Towns you load in for the first time; a load counts on delivery.",
    tier: "Standing moves only at Sunday's review: the floors as they stand then.",
    rival: "Miles this season, as the miles table ranks them.",
    yours: "Loads you booked yourself, delivered Monday to Sunday; the dispatcher's don't count.",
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
  doorStandard: (date: string, days: number, people = false) => `${people ? "Hot loads, and players who vet their freight," : "Brokers that vet"} open to you on ${date}: ${days} days in business.`,
  doorStrict: (loads: number, have: number, days: number, date: string, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"}: ${loads} loads delivered (you have ${have}) and ${days} days in business (on ${date}).`,
  doorStrictLoads: (loads: number, have: number, days: number, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"}: ${loads} loads delivered (you have ${have}); your ${days} days in business are in.`,
  doorStrictDate: (days: number, date: string, people = false) => `${people ? "Players who vet their freight strictly" : "Brokers that vet strictly"}: ${days} days in business (on ${date}); your loads are in.`,
  doorCount: (n: number, truck: number) => `${n === 1 ? "1 load" : `${n} loads`} near Truck ${truck} now ${n === 1 ? "is" : "are"} theirs.`,
  doorOpen: "Brokers that vet strictly take your bids now.",
  doorOpenPeople: "Players who vet their freight strictly take your bids now.",
  /** Company's records. */
  recordsAll: (n: number) => `Weeks with all three: ${n}`,
};
