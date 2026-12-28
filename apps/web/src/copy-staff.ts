/** The Staff tab's cards (ui/panels/Staff.tsx): your people, the empty seats and the hiring hall. */
export const STAFF = {
  you: "You",
  emptySeat: "Empty seat",
  seatTruck: (n: number, trailer: string, place: string) => `Truck ${n} · ${trailer} · at ${place}`,
  hireWho: (name: string) => `Hire ${name}`,
  nobodyForSeat: "Nobody in the hall can take this seat today.",
  seeAll: "See every driver",
  hall: "Hiring hall",
  drivers: "Drivers",
  dispatchers: "Dispatchers",
  managers: "Managers",
  hireAway: "Hire away",
  more: (n: number) => `${n} more`,
  terms: "Terms",
  manage: "Pay, seat, let go",
  youFold: "Your two jobs",
  dispatchFold: "Dispatch",
  dispatchShort: (span: number, run: number, auto: boolean) => `${span} trucks for ${run} · auto-staff ${auto ? "on" : "off"}`,
  marketFold: "How hiring works",
  marketShort: (index: string) => `wage index ${index}`,
  notDriving: "not driving",
  noTruck: "No truck",
  homeTime: "on home time",
  daysOut: (d: number) => `${d} d out`,
  atHome: "home",
  runsUpTo: (n: number) => `Runs up to ${n} trucks`,
  runsOffice: "Runs the office",
  runsShop: "Runs the shop",
  // Page batch P84, part 2 (f): the optional roles' cards (labor.managers.roles), each at its skill.
  salesDoes: (each: number, premium: string) => `Brings in contract offers from shippers: room for ${each}, with up to +${premium} on the rate`,
  /** `full` is the trucks one covers at full strength on the staff ladder (security.span × ladder.fullUpTo); null off the ladder. */
  securityDoes: (theft: string, premium: string, full: number | null) => `Up to ${theft} less theft and ${premium} off insurance${full !== null ? `, full strength up to ${full} trucks each` : ""}`,
  ceoDoes: (boost: string) => `Lifts every manager's edge by up to ${boost}, and your dispatching a little`,
  /**
   * Fix round, item 4: with auto-staff on, labor.ts autoManagers lets go the weakest of a role the fleet is too small for, a
   * hand hire included, a day at a time. The fleet sizes are the engine's own literals, so no figure is said.
   */
  /** Fix round, item 5: world.ts managerSkill reads only the best chief executive's skill, so a second adds a wage and no lift of its own. */
  secondCeo: (name: string) => `You already have a chief executive, ${name}. Only the best one's skill counts, so you'd pay two wages and get one boost.`,
  // Page batch P85a, item 3: the tick on Staff. Auto-staff also keeps the managers to the fleet's size, with
  // labor.managers on (labor.ts autoStaff, autoManagers); the wiki's screens-more article quotes these words.
  autoStaffTick: (managers: boolean) => (managers ? "Auto-staff: fill empty seats, and hire or let go a dispatcher and managers as the fleet changes" : "Auto-staff: fill empty seats and hire or let go a dispatcher as the fleet changes"),
  autoStaffManagers: "Auto-staff is on, so it keeps only as many managers as your fleet's size calls for. If you hire more than that yourself, it may let the extra ones go as soon as the next day, weakest first. Switch auto-staff off to keep the ones you hire.",
  optionalRoles: (roles: readonly string[]) => `${roles.length > 1 ? `${roles.slice(0, -1).join(", ")} and ${roles[roles.length - 1]}` : roles[0]} ${roles.length > 1 ? "are" : "is"} optional. How much each one helps depends on skill.`,
  // Page batch P85a, item 7: a driver's week, with the miles it is worked from (finance.ts driverWeekMiles).
  perWeek: (fd: string, mi: string) => `~${fd} FD/wk at ${mi} mi`,
  skill: "Skill",
  driving: "Driving",
  dispatching: "Dispatching",
  mood: "Mood",
  fresh: "Fresh",
  // One sign per person: the word, then the engine's reason.
  leaving: "Leaving",
  tired: "Tired",
  tiring: "Tiring",
  fatigue: (p: string) => `fatigue ${p}`,
  paidUnder: (p: string) => `paid ${p} under market`,
  paidOver: (p: string) => `paid ${p} over market`,
  paidAt: "paid at market",
  pushed: "pushed to break the rules",
  wornTruck: "drives a worn truck",
  rating: "your safety rating",
  // A candidate's one standout and the one comparison.
  mostSkilled: "Most skilled here",
  lowestAsk: "Lowest ask here",
  cleanRecord: "Clean record",
  ridesIn: (time: string) => `Rides in by bus: ${time}`,
  better: (who: string) => `Better than ${who}`,
  worse: (who: string) => `Not as good as ${who}`,
  level: (who: string) => `As good as ${who}`,
  youWord: "you",
  asksOver: (p: string) => `asks ${p} over market`,
  asksUnder: (p: string) => `asks ${p} under market`,
  asksAt: "asks market pay",
  atCompany: (mood: string, company: string) => `${mood} at ${company}`,
  offerOver: (p: string) => `the offer is ${p} over today's pay`,
  noOpenSeat: "no open seat",
};
