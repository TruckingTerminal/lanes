/** The Truck tab's cockpit and its folds (ui/panels/Fleet.tsx, ui/panels/Dispatcher.tsx, ui/CaptionStrip.tsx). */
export const COCKPIT = {
  pays: "This load pays",
  /** The writer's pass of 2026-12-21: the rate's miles said, the loaded ones, as every rate a mile on the Truck tab is. */
  perLoadedMi: (rate: string) => `${rate}/mi loaded`,
  hoursLabel: "Hours left",
  hoursLeft: (h: string, of: number) => `${h} of ${of} h today`,
  /** The writer's pass of 2026-12-21: standing at a dock until `at`, then `h` of the day's hours to drive. */
  hoursAtDock: (at: string, h: string, of: number) => `At the dock until ${at}, then ${h} of ${of} h`,
  /** A load booked for the truck: the one line that says "Next" (the pay card's line once the dispatcher has booked on). */
  nextLane: (lane: string, profit: string) => `Next: ${lane} · ${profit}`,
  nextBooked: (lane: string) => `Next: ${lane} · booked`,
  /**
   * The writer's pass of 2026-12-21: a load the dispatcher is only looking at (limitsui.ts eyeingLine), with what it hangs
   * on: the look for Book now that books it at `hh`, the round's bid at `hh`, or nothing the dispatcher does about it.
   */
  eyeingLook: (lane: string, profit: string, hh: string) => `Eyeing: ${lane} · ${profit}, if it's still there at ${hh}`,
  eyeingBid: (lane: string, profit: string, hh: string) => `Eyeing: ${lane} · ${profit}, if its bid wins at ${hh}`,
  bestYours: (lane: string, profit: string) => `Best in reach: ${lane} · ${profit}, yours to book`,
  best: (lane: string, profit: string) => `Best in reach: ${lane} · ${profit}`,
  nextPlan: "Next: what your dispatcher does",
  home: "Home time",
  terms: (lease: string, condition: string, odometer: string) => `${lease} · condition ${condition} · ${odometer} mi`,
  owned: "Owned",
  leased: "Leased",
  today: (n: number) => `Today · ${n} ${n === 1 ? "line" : "lines"}`,
  yard: "The yard and your truck limits",
  dispatcher: "Dispatcher",
  on: "On",
  off: "Off",
  offLine: "the trucks wait for you",
  offRow: "Your trucks wait for you.",
  nextRound: (hour: string) => `next round ${hour}`,
  nothingYet: "nothing done yet",
};

/** The dispatcher's desk on the Truck tab (ui/panels/Dispatcher.tsx): who dispatches, what each truck gets next, the big controls. */
export const DESK = {
  you: "You",
  youRole: (span: number) => `You dispatch, up to ${span} trucks`,
  hiredRole: (others: number) => (others > 0 ? `Your dispatcher, with ${others} more` : "Your dispatcher"),
  last: (line: string) => `Last: ${line}`,
  more: (n: number) => `and ${n} more ${n === 1 ? "truck" : "trucks"}`,
  /** One truck's next move, from the engine's answer (limitsui.ts deskNowLine). */
  bids: (rate: string, lane: string, hh: string, profit: string, others: number) => `bids ${rate}/mi on ${lane} at ${hh} · ${profit}${others > 0 ? ` (+${others} more)` : ""}`,
  books: (lane: string, hh: string, profit: string) => `books ${lane} at ${hh} · ${profit}`,
  nothingPays: (hh: string) => `nothing in reach pays yet · looks again ${hh}`,
  roundAt: (hh: string) => `bids at the next round, ${hh}`,
  onJob: "on a load · bids once it's almost free",
  daysOff: "driver on days off · no bids till they end",
  homeNone: "driver due home · days off start here",
  noDriver: "no driver · nothing to bid for",
  handBid: "your own bid is in",
  handOver: "its replacement waits at another hub",
  authority: "no authority yet",
  firstByHand: "your first load is your call",
  waits: "waits for you",
  /** The three styles: one tap fills the floor, the empty miles and the order to book on the spot. */
  styleTitle: "Style",
  style: { rolling: "Keep rolling", balanced: "Balanced", picky: "Picky" } as Record<"rolling" | "balanced" | "picky", string>,
  styleFigs: (floor: string, mi: string) => `${floor} · ${mi} mi`,
  /** The big controls' names. */
  picky: "How picky",
  empty: "How far empty",
  spot: "Book on the spot",
  home: "Home time",
  less: (name: string) => `Less: ${name}`,
  moreOf: (name: string) => `More: ${name}`,
  /** What a control does, as it is set (the board's loads now for the truck shown, the config's hours). */
  inReach: (n: number, mi: string, truck: string | null) => `${truck ? `${truck}: ` : ""}${n} ${n === 1 ? "load" : "loads"} on the board within ${mi} mi now`,
  paysIt: (n: number, of: number, rate: string | null) => (of === 0 || rate === null ? "No load in reach right now to judge it by" : `About ${rate}/mi here · ${n} of ${of} loads pay it at Book now`),
  spotFirst: (every: number, plus: number) => `On: every ${every} h it books a load that pays your floor${plus > 0 ? ` +${plus}%` : ""}`,
  spotPlain: (every: number, plus: number) => `On: every ${every} h it books a load that pays break-even +${plus}%`,
  spotOff: (rounds: string) => `Off: it only bids at the rounds, ${rounds}`,
  homeFx: (days: number, rest: number) => `Heads home after ${days} ${days === 1 ? "day" : "days"} out, then ${rest} days off`,
  howTheseWork: "How these work",
  didTitle: "What it did",
  notSaved: "Not saved",
};

/** The plan of every truck's next three days, at the top of the Trucks tab (ui/panels/Plan.tsx, dayplan.ts). */
export const PLAN = {
  title: "The next three days",
  now: "Now",
  truck: (no: number) => `Truck ${no}`,
  parked: "Parked",
  listed: "For sale",
  noDriver: "No driver",
  open: "Open",
  home: "Home",
  /** A block tapped: what it is, where it ends and when. */
  loadLine: (from: string, to: string, when: string) => `${from} → ${to} · done ${when}`,
  nextLine: (from: string, to: string, loads: string, when: string) => `Booked next: ${from} → ${to} · loads ${loads} · done ${when}`,
  emptyLine: (to: string, when: string) => `Running empty to ${to} · there ${when}`,
  shopLine: (when: string) => `In the shop until ${when}`,
  stopLine: (when: string) => `Stopped on the road until about ${when}`,
  gapLine: (place: string, when: string | null) => `Free at ${place} ${when ?? "now"}: book its next load from there`,
  gapTaken: (place: string, when: string) => `Free at ${place} ${when}, once the booked load is done`,
  findLoads: (place: string) => `Loads from ${place}`,
  nowWord: "now",
  openTruck: "Open the truck",
  /** The marks inside a block, under the line of the one tapped. */
  key: "Stripes are rest, dots are a wait at a dock, and slants are empty miles.",
};

/**
 * Page batch P92, item 1: while the company's dispatcher waits for the owner's first load by hand (truckSits.ts WhySits.hold,
 * freeEntry.firstBidByHand), the sat and wall cards' lead (sitsui.ts sitFigure) and Needs you's row for the truck (logic.tsx
 * needsInView), in the desk's own words for it (DESK.firstByHand). Its button is the idle card's (copy.ts ARRIVAL.showBoard).
 */
export const FIRST_LOAD = {
  sitLead: "Your first load is your call. Your dispatcher waits for you to book one or bid on one yourself, then takes it from there. It's only polite.",
  need: (truck: string, where: string) => `${truck} waits at ${where} · ${DESK.firstByHand}`,
};

/**
 * Page batch P92, item 2: what is held toward the company's leased truck, beside its cash (ui/TopBar.tsx, ui/panels/Money.tsx),
 * in the pay card's and the profit chip's words (copy-payday.ts PAYDAY.held, copy.ts CHIP.held and CHIP.heldRow).
 */
export const HELD_BESIDE = {
  /** The share of each settlement it takes, and the most it holds where the lease sets one: the help lines' word. */
  how: (share: string, upTo: string | null) => `${share} of each leased settlement${upTo ? `, until it holds ${upTo} FD` : ""}`,
  /** The figure's name for a screen reader. */
  aria: (row: string, fd: string) => `${row}: ${fd} FD`,
};

/** Page batch P92, item 3: the hub card's season line for one trailer, with the switch freight.followTrucks.byTrailer on. */
export const HUB_TRAILER = {
  season: (trailer: string, line: string) => `${trailer}: ${line}`,
};
