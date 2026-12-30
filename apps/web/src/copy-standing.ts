/**
 * Standing with a market's shippers, the ten tiers (studio/reviews/director-standing-final.md and director-standing-10.md;
 * the economy's sizes, economy-standing.md). Engineering's placeholders for the writer, who words them in one pass; the
 * director's own lines are kept where the notes give them. Every figure comes from the engine (standing.ts standingCard)
 * or the page; these are the frames around them.
 */
export const STANDING = {
  // The card (the director's words): its head, the next step, the figures.
  title: (market: string) => `Standing with ${market} shippers`,
  band: { approved: "Approved", preferred: "Preferred", core: "Core" } as const,
  trend: { rising: "rising", steady: "steady", slipping: "slipping" } as const,
  head: (market: string, band: string, tier: number, trend: string) => `Standing with ${market} shippers · ${band}, tier ${tier} of 10 · ${trend}`,
  /** "Next: tier 6 at 7 loads in 180 days, 75% on time; you have 6. First call at tier 7." */
  next: (tier: number, loads: number, onTime: string | null, have: string, days: number) => `Next: tier ${tier} at ${loads} counted ${loads === 1 ? "load" : "loads"} in ${days} days${onTime ? ` and ${onTime} on time` : ""}. You have ${have}.`,
  nextPerk: (perk: string, tier: number) => `${perk} at tier ${tier}.`,
  top: "You're in the top tier, Core. Keep meeting its floors to stay there.",
  /** "86% on time over 180 days · 6 loads (2 on contract) · 0 claims" */
  detail: (onTime: string, days: number, loads: number, contract: number, claims: number) => `${onTime} on time over ${days} days · ${loads} ${loads === 1 ? "load" : "loads"}${contract ? ` (${contract} on contract)` : ""} · ${claims} ${claims === 1 ? "claim" : "claims"}`,
  /** The other marks against it, only when there are any. */
  marks: (noShows: number, releases: number, late: number, declined: number) =>
    [noShows ? `${noShows} ${noShows === 1 ? "no-show" : "no-shows"}` : "", releases ? `${releases} released` : "", late ? `${late} late` : "", declined ? `${declined} first ${declined === 1 ? "call" : "calls"} passed` : ""].filter(Boolean).join(" · "),
  noOnTime: "–",
  // What each milestone opens, by name.
  perk: { dock: "Dock priority", net: "Net-15", firstCall: "First call", contracts: "Contract offers", dedicated: "A dedicated lane" } as const,
  /** Where a perk applies, the tier that holds it. */
  perkHere: (perk: string, tier: number, market: string) => `${perk} · tier ${tier} with ${market} shippers`,
  dockHere: (market: string, tier: number) => `Dock priority at ${market} docks · tier ${tier}: your trucks load and unload ahead of the line.`,
  netHere: (market: string, tier: number, days: number) => `Net-${days} · tier ${tier} with ${market} shippers: they pay your invoices in ${days} days.`,
  // The company card's list of markets.
  companyTitle: "Standing with shippers",
  companyNone: "You don't have any standing yet. Deliver a market's own loads on time (direct or on contract, not a broker's), and its shippers start a scorecard on you.",
  companyMore: (n: number) => `${n} more ${n === 1 ? "market" : "markets"}`,
  // The load sheet: the scorecard the load builds, or why it builds none.
  sheetBuilds: (market: string) => `This load counts toward your standing with ${market} shippers.`,
  sheetNone: "This is a broker's load, so it doesn't build any standing with the shipper.",
  // First call (tier 7): the board's chip, the sheet's line, the feed, and turning it down.
  firstCallChip: (until: string) => `First call · until ${until}`,
  firstCallLine: (market: string, until: string) => `${market} shippers call you first on this load. Book it or bid on it before the ${until} round, or it goes to the board.`,
  firstCallFeed: (market: string, from: string, to: string, until: string) => `First call from ${market} shippers: ${from} → ${to}, before it's on the board. Answer by ${until}.`,
  firstCallDecline: "Pass",
  // The director's sprint §14: a pass or a lapse costs nothing; the load goes on to the board, where you can still bid.
  firstCallDeclined: (market: string) => `You passed on a first call from ${market} shippers. The load goes to the board, where you can still bid on it.`,
  firstCallLapsed: (market: string, from: string, to: string) => `Your first call from ${market} shippers on ${from} → ${to} ran out, and the load went to the board.`,
  // Contract offers (tier 9) and the dedicated lane (tier 10), on the offer's card.
  offeredFirst: (market: string, tier: number) => `Offered first · tier ${tier} with ${market} shippers`,
  dedicatedOffer: (market: string) => `A dedicated lane · Core with ${market} shippers`,
  // A tier's change, for the feed and the month report, with its cause.
  cause: {
    rise: "loads delivered on time",
    decay: "eight weeks without a load from the market",
    aged: "older loads dropped out of the last 180 days",
    onTime: "too few loads on time",
    claim: "a claim",
    noShow: "a no-show",
    release: "a release",
    late: "a late delivery",
    declined: "a first call you passed on",
  } as const,
  feedUp: (market: string, tier: number) => `Your standing with ${market} shippers rose to tier ${tier}.`,
  feedDown: (market: string, tier: number, cause: string) => `Your standing with ${market} shippers fell to tier ${tier} after ${cause}.`,
  reportTitle: "Standing with shippers",
  reportMove: (market: string, from: number, to: number, cause: string) => `${market} shippers: tier ${from} → ${to} (${cause})`,
  reportNone: "No tier changed this month.",
  // Julia (the director's lines; the writer polishes).
  iuliiaMilestone: (market: string, tier: number): string | null =>
    tier === 3
      ? `${market} docks take you ahead of the line now. Less waiting at their doors, more time driving.`
      : tier === 5
        ? `${market} shippers pay you in 15 days now, not 30. Your money, two weeks sooner.`
        : tier === 7
          ? `${market} shippers call you first now, before the board and before the locals. Take the ones that pay. The carriers who say yes get called first.`
          : tier === 9
            ? `${market} shippers plan around you now. Their contract offers come to you first, in Money.`
            : tier === 10
              ? `You're a core carrier in ${market} now. A lane of your own is on offer: steady freight at a fixed rate.`
              : null,
  iuliiaFell: (market: string, tier: number, cause: string, perk: string, perkTier: number) => `Your ${market} standing fell to tier ${tier} after ${cause}. ${perk} is gone until you're back at tier ${perkTier}.`,
  // The director's sprint §13: on notice, when the step down would lose a perk (her line; the writer polishes).
  iuliiaOnNotice: (market: string, day: string, perk: string) => `Your ${market} standing is on notice. Get back over the floor by ${day}'s review and you keep ${perk.charAt(0).toLowerCase()}${perk.slice(1)}.`,
  iuliiaDecayAhead: (market: string) => `You haven't hauled a ${market} load in seven weeks. One more week without one and your standing there drops a tier.`,
  iuliiaNoticed: (market: string) => `${market} shippers noticed. Keep delivering on time and they'll start calling you first.`,
  // The hero at a milestone (the kit's hero component).
  heroTitle: (market: string, tier: number, band: string) =>
    tier === 3 ? `${market} docks wave you ahead` : tier === 5 ? `Preferred with ${market} shippers` : tier === 7 ? `${market} calls you first` : tier === 9 ? `Core with ${market} shippers` : tier === 10 ? `A lane of your own out of ${market}` : `${band}: tier ${tier} with ${market} shippers`,
  // The writer's keys for engineering to wire (UX §1.6: the perk in one line, with its figure from the player's own books;
  // the stamp for a later market or a climb back). A figure the engine doesn't count is passed as null and its clause drops.
  heroPerk: (market: string, tier: number, fig: { dockHours?: number | null; netDays?: number; termsDays?: number; soonerFd?: string | null; loads?: number | null; onTime?: string | null; lane?: string | null }): string | null =>
    tier === 3
      ? `Your trucks go to the front of the line at ${market} docks.${fig.dockHours ? ` Last month ${market} docks kept you waiting ${fig.dockHours} h.` : ""}`
      : tier === 5
        ? `Your ${market} invoices now pay in ${fig.netDays ?? 15} days, not ${fig.termsDays ?? 30}.${fig.soonerFd ? ` On last month's loads that's ${fig.soonerFd} FD two weeks sooner.` : ""}`
        : tier === 7
          ? `${market} shippers will call you first, a round before the board.${fig.loads ? ` You hauled ${fig.loads} of their loads to get here.` : ""}`
          : tier === 9
            ? `${market} shippers will offer you their contracts first.${fig.loads && fig.onTime ? ` ${fig.loads} loads, ${fig.onTime} on time, got you here.` : ""}`
            : tier === 10
              ? `A lane of your own out of ${market}${fig.lane ? `: ${fig.lane}` : ""}.`
              : null,
  stamp: (market: string, band: string, tier: number, back: boolean) => (back ? `Back to ${band}, tier ${tier} of 10, in ${market}.` : `${market} standing: ${band}, tier ${tier} of 10.`),
};

/**
 * UX's standing screens (ux-next-screens-2026-11-15.md part 1, §1.8's strings): engineering's placeholders in UX's words
 * for the writer's pass.
 */
export const STANDING_UX = {
  // §1.3 More → Standing.
  tab: "Standing",
  header: (n: number) => `Your standing with shippers in ${n} ${n === 1 ? "market" : "markets"}.`,
  allMarkets: "All markets",
  // Engineering's placeholders for the writer (UX §1.3a, the fold; the weeks are the decay window's, from the config).
  foldHead: (n: number) => `Other markets · ${n}`,
  foldLine: (weeks: number) => `No perk, and no load in the last ${weeks} weeks.`,
  foldRow: (market: string, tier: number, last: string | null) => `${market} · tier ${tier} of 10${last ? ` · last load ${last}` : ""}`,
  listEmpty: (weeks: number) => `There's no market yet where you have a perk or have hauled in the last ${weeks} weeks.`,
  // §1.1 the card.
  line2: (tier: number, trend: string) => `tier ${tier} of 10 · ${trend}`,
  next: (tier: number, loads: number, onTime: string | null) => `Next: tier ${tier} at ${loads} counted ${loads === 1 ? "load" : "loads"}${onTime ? ` and ${onTime} on time` : ""}.`,
  have: (loads: string, onTime: string | null) => `You have ${loads} counted ${loads === "1" ? "load" : "loads"}${onTime ? `, ${onTime} on time` : ""}.`,
  topTier: (loads: number, onTime: string) => `You're in the top tier. To stay there, you need ${loads} counted loads and ${onTime} on time.`,
  unlocks: (perk: string, tier: number) => `${perk} at tier ${tier}.`,
  // Engineering's placeholders for the writer (the director's sprint §13 and §14).
  onNoticeLoads: (have: string, tier: number, need: number, day: string, market: string) => `On notice: you have ${have} counted ${have === "1" ? "load" : "loads"}, and tier ${tier} needs ${need}. If you're still under at ${day}'s review, your ${market} standing drops to tier ${tier - 1}.`,
  onNoticeOnTime: (have: string, tier: number, need: string, day: string, market: string) => `On notice: you're at ${have} on time, and tier ${tier} needs ${need}. If you're still under at ${day}'s review, your ${market} standing drops to tier ${tier - 1}.`,
  callsLine: (taken: number, of: number, days: number, market: string) => `First calls: you took ${taken} of ${of} in ${days} days. The carriers who take calls from ${market} shippers get called first.`,
  decayChip: (market: string, weeks: number, day: string) => `No ${market} load in ${weeks} weeks · a tier off ${day}`,
  // §1.2 the ladder.
  ladderBand: { core: "CORE", preferred: "PREFERRED", approved: "APPROVED" } as const,
  ladderFloors: (loads: number, onTime: string | null) => (loads === 0 ? "Where everyone starts" : `${loads} ${loads === 1 ? "load" : "loads"}${onTime ? ` · ${onTime} on time` : ""}`),
  ladderNext: "next",
  ladderYou: "you",
  ladderFoot: (day: string, hour: string, late: number, hit: number, weeks: number, stepDown: string | null) =>
    `How it moves: it's reviewed every ${day} at ${hour}, and it moves one tier at most.${stepDown ? ` ${stepDown}` : ""} A load of 500 miles or more counts in full, and a shorter one counts by its miles. A contract load counts double. A late delivery takes off ${late === 1 ? "one load" : `${late} loads`}. A claim, a no-show or a release takes off ${hit === 2 ? "two" : hit}. ${weeks === 8 ? "Eight" : weeks} weeks without a load from the market costs you a tier.`,
  // Engineering's placeholder for the writer (the director's §13, UX §1.2's foot).
  ladderStepDown: (reviews: number) => `You drop a tier only after ${reviews === 2 ? "two" : reviews} reviews in a row under the floor. Until then, you're on notice.`,
  ladderClose: "Close",
  // §1.4 the load sheet.
  countsToward: (market: string, band: string, tier: number) => `Counts toward your ${market} standing: ${band}, tier ${tier} of 10.`,
  countsNew: (market: string) => `Counts toward your standing with ${market} shippers.`,
  brokered: "This one's brokered, so it doesn't build standing with a shipper.",
  claimCost: (n: number, market: string) => `, and ${n === 1 ? "one load" : n === 2 ? "two loads" : `${n} loads`} off your ${market} standing`,
  dockChip: "Dock priority",
  netChip: (days: number) => `Paid in ${days} days (net-${days})`,
  won: (market: string, have: string, need: number, tier: number) => `Deliver it on time and it counts toward your ${market} standing. You have ${have} of the ${need} counted loads tier ${tier} needs.`,
  // Engineering's placeholder for the writer (QA's 0.25.3 replay: "16.1 of the 14 counted loads tier 8 needs"): past the floor.
  wonPast: (market: string, have: string, need: number, tier: number) => `Deliver it on time and it counts toward your ${market} standing. You have ${have} counted loads, more than the ${need} tier ${tier} needs.`,
  // §1.5 first call.
  callHead: (market: string, until: string) => `FIRST CALL · ${market} shippers · answer by ${until}`,
  callLane: (from: string, to: string, miles: string, fd: string, pickupBy: string | null) => `${from} → ${to} · ${miles} mi · ${fd} FD${pickupBy ? ` · pick up by ${pickupBy}` : ""}`,
  callOpen: "Open",
  callPass: "Pass",
  // The director's §14 (UX §1.5): a pass costs nothing, a lapse is a pass, and shippers call first those who take their calls.
  callFoot: (until: string, market: string) => `Passing costs nothing, and not answering by ${until} counts as a pass. The carriers who take calls from ${market} shippers get called first.`,
  needCall: (market: string, until: string) => `First call from ${market} shippers · answer by ${until}`,
  needDecay: (market: string, day: string) => `You haven't hauled a ${market} load in seven weeks. Your standing there drops a tier ${day} unless you haul one.`,
  callToast: (market: string) => `First call from ${market} shippers`,
  // §1.6 the moments.
  heroPaper: (market: string, band: string, tier: number) => `Standing with ${market} shippers · ${band} · tier ${tier} of 10`,
  heroLadder: "See the ladder",
  stepUp: (market: string, tier: number) => `${market} standing: tier ${tier} of 10.`,
  stepDown: (market: string, tier: number, cause: string) => `${market} standing: tier ${tier} of 10, after ${cause}.`,
  moved: (n: number) => `Standing moved in ${n} markets`,
  // §1.3 the city pane, the month report, the return card.
  cityLine: (band: string, tier: number) => `Your standing here: ${band}, tier ${tier} of 10.`,
  reportMove: (market: string, from: number, to: number, cause: string, day: string) => `${market}: ${from} → ${to}${to > from ? "" : ` after ${cause}`}, ${day}`,
  returnLine: (market: string, from: number, to: number) => `${market} standing: tier ${from} → ${to}.`,
  // Engineering's placeholders for the writer (UX §1.3, the return card; the writer's draft in writer-sprint §8).
  returnOwed: (market: string, band: string, tier: number) => `Your ${market} standing reached ${band}, tier ${tier} of 10.`,
  returnSeeIt: "See it",
  // The shippers screen: who is about to move, the wall, the ladder in plain words, the step-up card.
  movesHead: "About to move",
  atReview: (day: string) => `On track to move up a tier at the review, ${day}:`,
  wallHead: "Your cities",
  worked: (n: number, of: number) => `${n} of ${of} worked`,
  wallKey: { approved: "1–4", preferred: "5–8", core: "9–10", rising: "rising", none: "not worked yet" },
  wallNone: (market: string) => `${market}: not worked yet`,
  wallCell: (market: string, band: string, tier: number, trend: string) => `${market}: ${band}, tier ${tier} of 10, ${trend}`,
  mover: {
    up: (n: number, by: string, tier: number) => `${n === 1 ? "One more load" : `${n} more loads`} on time by ${by}: tier ${tier}`,
    upAtReview: (tier: number, day: string) => `Tier ${tier} at the review, ${day}`,
    keep: (n: number, by: string, tier: number) => `${n === 1 ? "One more load" : `${n} more loads`} on time by ${by} keeps tier ${tier}`,
    keepLoses: (perk: string) => `Otherwise you lose ${perk.charAt(0).toLowerCase()}${perk.slice(1)} too.`,
    keepDrop: (tier: number) => `Otherwise it drops to tier ${tier}.`,
    decay: (by: string, tier: number) => `One load by ${by} keeps tier ${tier}`,
    decayBar: (weeks: number, of: number) => `week ${weeks} of ${of}`,
    decaySub: (market: string, weeks: number, perk: string | null) => `No ${market} load in ${weeks} weeks${perk ? `. Lose the tier and you lose ${perk.charAt(0).toLowerCase()}${perk.slice(1)} too` : ""}.`,
    plainStep: (perk: string, tier: number) => `${perk} at tier ${tier}.`,
    plainTop: "The top tier.",
    awaySub: (market: string, weeks: number) => `You have the loads, but none out of ${market} in the last ${weeks} weeks.`,
    nearest: (perk: string, tier: number, market: string, n: number) => `Nothing is a load or two away. The nearest is ${perk.charAt(0).toLowerCase()}${perk.slice(1)} at tier ${tier} in ${market}, ${n} on-time ${n === 1 ? "load" : "loads"} off.`,
    // Within a load or two (Help's line; on Standing a step that near has its own card): no "Nothing a load or two away".
    near: (perk: string, tier: number, market: string, n: number) =>
      `Your nearest perk: ${perk.charAt(0).toLowerCase()}${perk.slice(1)} at tier ${tier} in ${market}${n === 0 ? ". You have the loads, so it's up to the next review." : `, ${n} on-time ${n === 1 ? "load" : "loads"} off.`}`,
    start: (home: string) => `Haul a ${home} shipper's own load on time and ${home} starts a scorecard on you.`,
    loads: (n: number, market: string) => (n === 0 ? `${market}` : `${n} ${n === 1 ? "load" : "loads"} out of ${market}`),
    loadsNone: "none posted now",
  },
  plain: {
    dock: (market: string, min: number) => `Dock priority: ${min} min less waiting at every ${market} dock.`,
    net: (market: string, days: number, terms: number) => `Net-${days}: ${market} shippers pay you in ${days} days, not ${terms}.`,
    firstCall: (market: string) => `First call: ${market} shippers offer you their loads a round before the board.`,
    contracts: (market: string) => `Contract offers: ${market} shippers offer you their contracts first.`,
    dedicated: (perWeek: number, weeks: number) => `A lane of your own: ${perWeek} loads a week at a fixed rate for ${weeks} weeks.`,
  },
  had: {
    net: (fd: string, days: number) => `${fd} FD paid in ${days} days over the last 30`,
    firstCall: (taken: number, of: number, days: number) => `${taken} of ${of} first calls taken in ${days} days`,
    contracts: (n: number, days: number) => `${n} contract ${n === 1 ? "load" : "loads"} in ${days} days`,
    dedicated: (dest: string) => `Running: the lane to ${dest}`,
  },
  ladderHave: (have: string, need: number, tier: number) => `${have} of the ${need} counted loads tier ${tier} needs`,
  ladderLoads: (market: string) => `Loads out of ${market}`,
  ladderGot: "Yours",
  stepNext: (perk: string, tier: number, n: number) => `Next: ${perk.charAt(0).toLowerCase()}${perk.slice(1)} at tier ${tier}, ${n} on-time ${n === 1 ? "load" : "loads"} off.`,
  stepA11y: (market: string, tier: number) => `${market} standing rose to tier ${tier}`,
  howFold: "How standing moves",
};

/** The card's explain sheet (ui/Explain.tsx): what the figure is, how it's built, what moves it. */
export const STANDING_EXPLAIN: Record<string, { what: string; how: string; moves: string }> = {
  "shipper.standing": {
    what: "How a market's shippers rate you. It's one scorecard, based on their own direct and contract loads over the last 180 days. A broker's loads don't count.",
    how: "It counts the loads you deliver. A load of 500 miles or more counts in full, a shorter one counts by its miles (a 250-mile run counts half), and a contract load counts double. A claim, a no-show or a release takes off two loads, and a late delivery takes off one. Each tier needs a certain number of loads and a certain on-time share.",
    moves: "It's reviewed once a week and moves one tier at most. Eight weeks without a load from the market costs you a tier, and loads older than 180 days drop off.",
  },
};

/** A count of truck-days, as contractsui.ts fleetFit gives it: in halves, from 0.5. */
const truckDays = (n: string): string => `${n} ${n === "1" ? "truck-day" : "truck-days"}`;

/** The contracts on the shippers screen and the Company card (contracts.ts): offers as cards, the ones held, what opens one. */
export const CONTRACT_UX = {
  head: "Contracts",
  lane: (miles: string, trailer: string, perWeek: number, weeks: number) => `${miles} mi · ${trailer} · ${perWeek} per week for ${weeks} weeks`,
  aWeek: "FD per week",
  vsBoard: (rate: string, diff: string, where: "lane" | "market") => `${rate}/mi · ${diff} compared with ${where === "lane" ? "this lane on the board today" : "runs this long on the board today"}`,
  noBoard: (rate: string) => `${rate}/mi · nothing on the board to compare it with today`,
  asks: (cut: number) => `Take ${cut}% of its tenders`,
  fit: {
    ok: (days: string, n: number, trailer: string) => `About ${truckDays(days)} per week, there and back: fits your ${n} ${trailer}`,
    tight: (days: string, n: number, trailer: string) => `About ${truckDays(days)} per week, there and back: most of your ${n} ${trailer}`,
    over: (days: string, n: number, trailer: string) => `About ${truckDays(days)} per week, there and back: more than your ${n} ${trailer} can run`,
    none: (trailer: string) => `You don't run any ${trailer}`,
  },
  stake: (fd: string) => `Stake ${fd} FD, back at the end`,
  ends: (day: string) => `Offer ends ${day}`,
  sign: "Sign",
  decline: "Decline",
  declined: "Offer declined",
  full: (held: number) => `You have ${held}, which is the limit`,
  confirmItem: "this contract",
  goSign: (days: number) => `Sign for ${days} days`,
  signed: "Contract signed. Tenders start this week",
  risk: (cut: number, after: number, days: number, stake: boolean) => `Each load comes to you as a tender, and you answer it or lose it. If you've taken under ${cut}% after ${after} tenders, the shipper cuts a load a week and local shippers pass you over for ${days} days${stake ? ". Turning down a tender also costs you part of your stake, and you don't get that back" : ""}.`,
  held: "Held",
  heldEnds: (day: string) => `Held · ends ${day}`,
  trust: "Trust",
  trustKey: (cut: number, renew: number) => `Marks: cut under ${cut}% · new term from ${renew}%`,
  trustA11y: (have: string, cut: string, renew: string) => `Tenders taken ${have}; cut under ${cut}, renewed from ${renew}`,
  taken: (a: number, of: number) => (of === 0 ? "No tender yet" : `${a} of ${of} tenders taken`),
  tenderWaits: (until: string) => `A tender is waiting. Answer by ${until}`,
  cadence: (perWeek: number, hours: number) => `About ${perWeek} ${perWeek === 1 ? "load" : "loads"} per week, each held for you ${hours} h`,
  breaks: (cut: number, after: number, days: number) => `Take under ${cut}% after ${after} tenders and you lose a load a week, and local shippers pass you over for ${days} days.`,
  wasCut: (days: number) => `Turning down tenders cost this contract a load a week. Local shippers passed you over for ${days} days.`,
  renew: (pct: number) => `Finish at ${pct}% or more and they'll offer you a new term.`,
  banned: (day: string) => `Local shippers are passing you over until ${day}. No offers until then.`,
  how: "How contracts work",
  short: (fd: string) => `${fd} FD more for the stake`,
  // Page batch P84, part 2 (f): a sales rep is hired on Staff, under Managers (labor.ts offerStaff).
  // Page batch P85a, item 1: while Staff is shut (tabs.ts, its teaser's `open`), it says when Staff opens (`opens`).
  needRep: (each: number, pay: string, opens: string | null = null) =>
    opens === null
      ? `You need a sales rep for contract offers. Hire one on Staff, under Managers. Each has room for ${each}, and pay starts at ${pay} FD a week.`
      : `You need a sales rep for contract offers. Hire one on Staff, under Managers. Staff opens ${opens}. Each has room for ${each}, and pay starts at ${pay} FD a week.`,
  staff: "Staff",
  // Page batch P85a, item 2: whether the company's dispatcher signs offers itself (its contracts order's acceptOffers,
  // contracts.ts weeklyContracts). A person's starts with it off (game.ts PLAYER_DISPATCHER_ORDERS); the tick is the
  // Contracts box under More rules on the Truck tab's dispatcher card (ui/panels/Dispatcher.tsx).
  dispatcherTakes: (on: boolean) =>
    on
      ? "Your dispatcher signs offers that fit as they come in. To sign them yourself, uncheck Contracts under More rules on the Your dispatcher card, on the Truck tab."
      : "Your dispatcher doesn't sign offers for you, so you sign each one here. To let your dispatcher do it, check Contracts under More rules on the Your dispatcher card, on the Truck tab.",
  none: "Every week, contract offers go to local carriers with a good record. The ones a market's shippers rank Core get them first.",
};
