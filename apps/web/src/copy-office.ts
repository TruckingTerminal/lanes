/**
 * More as the office (ui/More.tsx): each screen a small window with one live line under its name. The figures come from
 * the screens' own functions (office.ts); these are the frames around them.
 */
export const OFFICE = {
  comingSoon: "Coming soon",
  // The doors to what a stranger looks for (ui/More.tsx FindDoors): the CB radio, the news, a city's page.
  find: "Find",
  radio: "Radio",
  news: "News",
  cities: "Cities",
  newsNone: "The first numbers come out at midnight",
  cityFilter: "Find a city",
  cityLoads: (n: number) => (n === 1 ? "1 load out" : `${n} loads out`),
  cityHome: "home",
  cityNone: "No city by that name.",
  opens: (when: string) => `Opens ${when}`,
  // Company: a trophy won in the last two days, else what the last days kept (the week's film, replay.ts weekSpec).
  trophy: (name: string) => `New trophy: ${name}`,
  week: (fd: string, days: number) => `${fd} FD in ${days} ${days === 1 ? "day" : "days"}`,
  // Ranks: the place in Miles and its move since yesterday.
  place: (rank: string, move: number | null) => (move ? `#${rank}, ${move > 0 ? "up" : "down"} ${Math.abs(move)}` : `#${rank}`),
  // Intel: the week's race against the three rivals, or the one a young world has.
  race: (ahead: number, behind: number, of: number) => (of === 1 ? `${ahead ? "Ahead of" : behind ? "Behind" : "Tied with"} your rival this week` : ahead === of ? `Ahead of all ${of} this week` : ahead > 0 ? `Ahead of ${ahead} of ${of} this week` : behind > 0 ? `Behind ${behind} of ${of} this week` : `Tied with all ${of} this week`),
  raceNone: "The week's race starts with a load",
  // Standing: who is about to move.
  onNotice: (n: number) => (n === 1 ? "1 city on notice" : `${n} cities on notice`),
  upAtReview: (n: number, day: string) => (n === 1 ? `1 city up a tier ${day}` : `${n} cities up a tier ${day}`),
  nearTier: (n: number) => (n === 1 ? "1 city a load or two from a tier" : `${n} cities a load or two from a tier`),
  // Staff.
  seatEmpty: "A seat is empty",
  team: (drivers: number, dispatchers: number) => [drivers ? `${drivers} ${drivers === 1 ? "driver" : "drivers"}` : null, dispatchers ? `${dispatchers} ${dispatchers === 1 ? "dispatcher" : "dispatchers"}` : null].filter(Boolean).join(", ") || "Just you",
  // Dealer: how far the cash is toward the truck the first-truck card prices.
  toTruck: (pct: string, first: boolean) => `${pct} to your ${first ? "first" : "next"} truck`,
  truckInReach: "You can afford a good truck",
  // Finance.
  loanDefault: "A loan is in default",
  loansWeek: (fd: string) => `${fd} FD per week on loans`,
  monthShort: (fd: string) => `${fd} FD short of a month's costs`,
  monthHeld: "A month of costs in cash",
  dipOn: (day: string) => `Cash runs short ${day}`,
  // Business: the yard's next step.
  toPlace: (pct: string, what: string) => `${pct} to ${what}`,
  placeInReach: (what: string) => `${what} is in reach`,
  // Rates: the best market for the truck in view.
  bestDay: (city: string, fd: string) => `${city}, ${fd} FD per day`,
  // Brokerage; and, with it in view, its Company and Finance and the heading over the carrier's screens.
  margin: (fd: string) => `${fd} FD margin in 7 days`,
  shippersOwe: (fd: string) => `Shippers owe you ${fd} FD`,
  atCarrier: (name: string) => `At ${name}`,
  brokered: (n: number) => `${n} ${n === 1 ? "load" : "loads"} brokered in 30 days`,
  brokerReady: "You can start one now",
  // Julia.
  lessons: (done: number, of: number) => `${done} of ${of} lessons done`,
};
