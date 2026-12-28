/**
 * PLACEHOLDERS for the writer (engineering's rules batch, 2026-11-09: five engine rules behind switches, each off until a
 * ruleset): the strings their screens need, worded by engineering to say what the screen must say. Kept apart from
 * copy-pending.ts, which the writer's pass holds. The writer words each and moves it into copy.ts.
 */
export const PENDING_RULES = {
  // explain.ts "board.clearsNear" under freight.clearsNear.ratio: each row is a share of the figure (the economy's text:
  // recent winning rates on this lane and trailer, as a share of what loads like this are posted at; with few recent
  // clears it leans on this market's, then on the load's own reference).
  clearsShareLane: (trailer: string) => `This lane's recent ${trailer} clears`,
  clearsShareMarket: (hub: string, trailer: string) => `${hub}'s recent ${trailer} clears`,
  clearsShareRef: "This load's reference rate",
  clearsBlend: "Combined, on this load's reference rate",

  // Fleet.tsx SendHomeActions under labor.sendHomeToWork: an owner-operator's truck at work, home to work after the job.
  // Client pass 2 (the director): the button is "Send home after this run" (the writer's), and the queued line and toast
  // say what was chosen: back to work, no days off.
  // Page batch P16, item 8: the button says what it does ("back to work" read as "cancel home"): `load`, the truck has a
  // load in hand (Truck.loadId), else it is on a run with none.
  homeAfterWork: (load = true) => `Run home after this ${load ? "load" : "run"}, then keep working`,
  homeAfterWorkToast: "Runs home after this run, then keeps working",
  // QA's 0.24.1 replay, item 10: no days off, so the days-away count doesn't clear (the director's H: "your days-away count
  // won't clear").
  homeAfterWorkQueued: "Runs home after this run, then keeps working. With no days off, the days-away count doesn't reset.",
  // Page batch P11, item 3 (Fleet.tsx SendHomeActions, in place of homeAfterWorkQueued): the job the run home follows
  // (`lane`, "Los Angeles → Cheyenne": the load booked ahead when there is one, else the job in hand; null for an empty run
  // with no load), the engine's rule that a load booked ahead goes first (trips.ts setIdle), and, when the page names the job,
  // the miles home from where it ends (`end` its town, `mi` the engine's leg miles, world.ts placeLegMiles, as trips.ts
  // startEmptyRun drives it; null when it ends at home).
  homeAfterWorkQueuedJob: (lane: string | null, end: string | null, mi: string | null) =>
    `Runs home after ${lane ?? "this run"}, then keeps working${end && mi ? `: about ${mi} mi empty from ${end}` : ""}. Any load you've booked ahead goes first. With no days off, the days-away count doesn't reset.`,
  // Under labor.turnWhileEmpty: a truck running empty turns now. An owner-operator gets both buttons, as at work.
  // Page batch P16, item 8: what each does, in the idle buttons' words.
  sendHomeNowWork: "Run home now, then keep working",
  sendHomeNowDays: (days: number) => `Run home now for ${days} ${days === 1 ? "day" : "days"} off`,
  turnedToast: "Turned around: it heads there from the nearest town",
  turnedWorkToast: "Turned toward home: it keeps working from there, with no days off",
  turnedDaysToast: "Turned toward home: days off start when it gets there",
  // Dispatcher.tsx under businesses.parking.stopInTown: the night choice the shoulder ticket assumes. Client batch 8c item
  // 68 (the director, 2026-11-12): what it does today, honestly; it applies at a leg's start only (trips.ts moveTrucks).
  nightStopLabel: "Stops for the night in a town when your hours left won't cover the next leg. A long leg can still end on the shoulder.",
  nightStopSaved: "Night stop saved",

  // leverage.localHoldHandBids (the economy's locals-first look, 2026-11-09): in the last round of a locals-first hold a
  // bid by hand is filed for the opening clearing. The load sheet's line in place of the first-call wall (`hh` the opening
  // round's hour); Julia's line when it's filed (the director's), and when a local carrier books it first.
  bidFilesFor: (hh: string) => `Local carriers have first call until ${hh}. If you bid now, your bid is filed for that round, when the load opens to everyone.`,
  bidFiled: (hub: string, hh: string) => `Your bid is filed. The shipper gives ${hub}'s own carriers first call until ${hh}. If none of them takes it, your bid is in that round.`,
  localTook: "A local carrier took it. Here's what's next.",

  // equipmentFinance.purchase.collateral (the economy's worn-truck loans): a truck past the lender's caps is cash only. On
  // the Dealer's row under its buttons; `why` the engine's reason ("the lender won't finance a truck past 700,000 miles:
  // cash only"), `fd` the cash it takes (Showroom.tsx Buy).
  // The engine's reason ends ": cash only"; said once, as the row's own sentence. `fd` is price and tax less any deposit.
  cashOnly: (why: string, fd: string) => {
    const reason = why.replace(/:\s*cash only\.?$/i, "");
    return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}. Cash only: ${fd} FD when you sign.`;
  },
  // Under the first-truck figure (the Dealer's card, Julia's page) when the truck it prices is cash only.
  cashOnlyFigure: "The lender won't finance that one because of its age or miles, so this figure is the full price plus sales tax, all in cash.",
} as const;
