import { withGrammar } from "./format.js";

/**
 * Delivery windows' words (client batch W; the director's design, director-windows-screens-2026-11-13.md). Placeholders
 * for the writer, who words them in one pass; every figure comes from the engine (windowsui.ts). Shown only with
 * windows.enabled on. Worded by the writer, 2026-11-13 (writer-windows-2026-11-13.md).
 * Client batch X (fail 7): each line passes through format.ts grammar ("an 804 FD claim", "1 load").
 */
export const WINDOWS = withGrammar({
  // §1 The load card: one line under the lane, in the order the player meets them.
  cardLine: (ready: string, pickupBy: string, deliverBy: string) => `Ready ${ready} · pick up by ${pickupBy} · deliver by ${deliverBy}`,
  readyToday: "Today",
  sameDay: (pct: string) => `+${pct} same day`,
  closing: (closes: string) => `Pickup closes ${closes} · rate rising`,
  // canMake's reason as the card's single chip (R22).
  cantPickup: (truck: number, place: string, at: string, closes: string) => `Truck ${truck} reaches ${place} ${at}, after the ${closes} pickup.`,
  cantDeliver: (truck: number, place: string, at: string, deadline: string) => `Truck ${truck} reaches ${place} ${at}, after the ${deadline} delivery deadline.`,
  // The sheet.
  ready: "Ready",
  pickupBy: "Pick up by",
  deliverBy: "Deliver by",
  // The load sheet's commodity row under windows.spoilAfterDeadline (0.25.2): the spoil clock runs from Deliver by.
  spoilsAfterDeadline: (h: number) => `spoils ${h} h after its Deliver by`,
  agreeTitle: "What you're agreeing to",
  agreeNoShow: (by: string, fd: string) => `Pick up by ${by}, or it's a no-show: a ${fd} FD claim and a mark on your record.`,
  agreeLate: (by: string, fd: string) => `Deliver by ${by}, or it's late: a ${fd} FD claim and a mark on your record.`,
  // A perishable under windows.spoilAfterDeadline (the director's sprint ruling §10): when it's spoiled, and what that costs.
  agreeSpoil: (at: string, fd: string) => `Past ${at} it's spoiled: no pay, and a ${fd} FD cargo claim.`,
  agreeRelease: (before: string, early: string, urgent: string) => `Release it before ${before}: a ${early} FD claim; after that, ${urgent} FD. Either way, a mark on your record.`,
  agreeReleaseLate: (urgent: string) => `Release it now: a ${urgent} FD claim and a mark on your record.`,
  agreeTruck: (truck: number, free: string, place: string, at: string, pickupT: string, delivers: string, spare: string) =>
    free ? `Truck ${truck}: free ${free} at ${place}, at ${at} by ${pickupT}, delivers about ${delivers}, ${spare} to spare.` : `Truck ${truck}: at ${at} by ${pickupT}, delivers about ${delivers}, ${spare} to spare.`,
  tight: (spare: string) => `Tight: ${spare} to spare. A long dock wait or a closed road makes it late.`,
  // The board's sort and the table's columns.
  sortPickup: "Pickup",
  colReady: "Ready",
  colPickupBy: "Pick up by",
  colDeliverBy: "Deliver by",
  // §2 Booking ahead.
  pickerBusy: (truck: number, trailer: string, free: string, place: string) => `Truck ${truck} · ${trailer} · free ${free} at ${place}`,
  boardAhead: (truck: number, free: string, place: string) => `Truck ${truck} is on a job. What you book here is its next load, from ${place} once it's free ${free}.`,
  nowLine: (from: string, to: string, delivers: string) => `Now: ${from} → ${to} · delivers ${delivers}`,
  nextLine: (from: string, to: string, pickupBy: string) => `Next: ${from} → ${to} · pick up by ${pickupBy} (booked ahead)`,
  twoDeep: (truck: number) => `Truck ${truck} already has a next load. Release it, or book this for another truck.`,
  release: (fd: string) => `Release · ${fd} FD`,
  released: "Load released",
  // §3 A breakdown's release-or-keep ask.
  askTitle: (truck: number, from: string, to: string) => `Truck ${truck}'s breakdown puts ${from} → ${to} at risk.`,
  askFigures: (repaired: string, place: string, reach: string, late: string, closes: string) => `Repaired about ${repaired}; it would reach ${place} about ${reach}, ${late} after the ${closes} pickup.`,
  askRelease: (fd: string) => `Release now: a ${fd} FD claim and a mark on your record, and the load goes back on the board.`,
  askKeep: (fd: string) => `Keep it: if it misses the pickup, a ${fd} FD no-show claim and a mark on your record.`,
  askKeepLikely: (spare: string) => `Keep it: likely to make it, ${spare} to spare.`,
  askNoAnswer: (closes: string) => `No answer by ${closes} counts as keep.`,
  askKeepButton: "Keep it",
  kept: "Load kept",
  // §4 What now?'s states.
  riskPickup: (truck: number, at: string, place: string, fd: string) => `Truck ${truck} may miss its ${at} pickup at ${place}. Claim: ${fd} FD.`,
  riskDelivery: (truck: number, at: string, place: string, fd: string) => `Truck ${truck} may miss its ${at} delivery at ${place}. Claim: ${fd} FD.`,
  riskButton: "See the load",
  lateStatement: (truck: number, late: string, place: string, fd: string) => `Truck ${truck} will be about ${late} late at ${place}: a ${fd} FD claim. Nothing changes it now.`,
  nextBooked: (truck: number, delivers: string, place: string, pickupBy: string) => `Truck ${truck} delivers ${delivers}, then picks up at ${place} by ${pickupBy}. Nothing to do.`,
  waitingReady: (truck: number, place: string, ready: string) => `Truck ${truck} waits at ${place} until its load is ready, ${ready}. No detention is paid for that wait.`,
  waitingLong: (truck: number, place: string, ready: string, perDay: string) => `Truck ${truck} waits at ${place} until its load is ready, ${ready}. Standing costs it about ${perDay} FD a day.`,
  // §5 Lost loads.
  lostBid: (from: string, to: string, closes: string) => `${from} → ${to} is gone: no carrier took it by its ${closes} pickup. It isn't reposted.`,
  // The director's line names a raise ("Raise the pay to 3.40 or lose it"); no action raises a posted load's pay yet, so
  // this says the close and the fall-off only (engineering's note).
  brokerageClosing: (from: string, to: string, closes: string, fd: string) => `Your ${from} → ${to} load has no carrier, and its pickup closes at ${closes}. If no carrier takes it by then, it's lost and you pay a ${fd} FD fall-off charge.`,
  brokerageLost: (closes: string, fd: string) => `Lost: no carrier took it by ${closes}. You paid a ${fd} FD fall-off charge.`,
  shipperUnsold: (from: string, to: string, fd: string) => `Not hauled: ${from} → ${to}. Your goods went unsold (${fd} FD of goods).`,
  /** The fold's help line's end (help "intel.lost"): whether lost loads lift the rates posted there next (rateset.ts lostFreightLifts). */
  hubLostHelp: (lifts: boolean) => (lifts ? ", and how that nudged the rates there." : ". Once gone they stop counting: pay follows the loads and the trucks there now."),
  hubLost: (hub: string, n: number, rateUp: string | null) => `${hub} lost ${n} ${n === 1 ? "load" : "loads"} this week${rateUp ? `; rates there are up ${rateUp}` : ""}.`,
  hubLostTitle: "Lost loads this week",
  monthClaims: "Claims",
  // §7 Julia's first lines, once each.
  iuliiaFirstSheet: "Every load has a pickup and a delivery deadline. Miss either and the poster claims against you; the sheet shows how much.",
  iuliiaFirstBusy: (truck: number) => `You can book truck ${truck}'s next load now, while it's still on this one. One ahead, never two.`,
  // Page batch P11, item 7 (Board.tsx, the first row carrying the closing mark): the line names the mark the row carries, in
  // the board's own words (`mark`, closing's own string for that row), in place of "This one's".
  iuliiaFirstClosing: (mark: string) => `A load marked "${mark}" has a pickup closing soon, so its rate climbs each round until then. Wait too long and nobody hauls it.`,
  iuliiaFirstClaim: (cause: string) => cause,
  claimCauseLate: (place: string, late: string, fd: string) => (late ? `Late at ${place} by ${late}: ${fd} FD.` : `Late at ${place}: ${fd} FD.`),
  claimCauseNoShow: (place: string, fd: string) => `A no-show at ${place}: ${fd} FD.`,
  claimCauseCancel: (fd: string) => `A load released before its pickup: ${fd} FD.`,
  claimCauseDock: (place: string) => ` The dock wait at ${place} ate the time to spare.`,
  // Engineering's placeholders for the writer (economy-windows-clearsnear-2026-11-13.md): when loads like this clear,
  // after the "usually clears near" figure, and the share behind it in the figure's explanation.
  clearsWalk: ", most in the last two days before pickup closes",
  clearsQuick: ", most within a day of posting",
  clearsShareWalk: (pct: string, from: "lane" | "hub", hub: string) => `${pct} of ${from === "lane" ? "this lane's recent loads" : `recent loads like this out of ${hub}`} cleared in the last two days before their pickup closed`,
  clearsShareQuick: (pct: string, from: "lane" | "hub", hub: string) => `${pct} of ${from === "lane" ? "this lane's recent loads" : `recent loads like this out of ${hub}`} cleared within a day of posting`,
  // Engineering's placeholders for the writer (the 0.25.0 switch-on): the settlement fee in the break-even's and the
  // profit chip's explanations, beside the lessor's share (explain.ts truck.breakEven and board.profitChip).
  feeOffBreakEven: (div: string, fee: string) => `÷ ${div}, the settlement fee's ${fee} off each load`,
  lessorAndFeeOffBreakEven: (div: string, lessor: string, fee: string) => `÷ ${div}, the lessor's ${lessor} and the settlement fee's ${fee} off each load`,
  feeOfMargin: (fee: string) => `Less the settlement fee's ${fee} of what's over break-even`,
  // Engineering's placeholders for the writer (client batch X, QA's 0.25.0 replay; engineering-client-batchX-2026-11-13.md).
  // Fail 1: a ready time already past ("Ready since Tue 07:00").
  readySince: (when: string) => `since ${when}`,
  // Fail 3: why a truck can't book, on every chip (the line) and beside its disabled option in the truck picker (short).
  heldDaysOff: (truck: number, name: string, back: string) => `Truck ${truck} already has its next load, held while ${name} is home until ${back}. Release that one to book another.`,
  whyHeld: (back: string) => `next load held, driver home until ${back}`,
  whyHasNext: "next load already booked",
  whyNoDriver: "no driver",
  whyBusy: "on a job",
  pickerWhy: (why: string) => ` · ${why}`,
  // Fail 2: Release asks first, on the confirm card ("Release load #12?").
  releaseItem: (id: number) => `load #${id}`,
  releaseDoes: (from: string, to: string, truck: number) => `${from} → ${to} goes back on the board, and Truck ${truck} has no next load.`,
  releaseRisk: "It's also a mark on your record: it lowers your reputation, and the Company page counts it.",
  // Fail 6: the marks behind Reputation, on the Company page.
  recordLabel: "Marks on your record",
  recordMarks: (late: number, failed: number) => `${late} late · ${failed} released or not picked up`,
  // Engineering's placeholders for the writer (client batch X2, QA's batch X re-check; engineering-client-batchX2-2026-11-13.md).
  // Item 6: the reputation sheet's row for loads released or not picked up (Company.failed), so its rows reach the figure.
  repFailedRow: "Loads released or not picked up",
  // Item 3: a one-truck company's board, under "loads show when it's free", when the truck already has its next load.
  busyNextBooked: (truck: number, from: string, to: string, pickupBy: string) => `Truck ${truck} already has its next load: ${from} → ${to}, pick up by ${pickupBy}. To book a different one, release that one first.`,
  // Engineering's placeholders for the writer (the 0.25.1 rulings' client half; engineering-rulings-0251-2026-11-13.md).
  // Ruling 2 (labor.homeAtOnce): the truck card's line for a crew on days off inside the home radius.
  homeInMarket: (who: string, place: string, market: string, days: number, tomorrow: boolean) => `${who} home (${place}, ${market} market): ${days} ${days === 1 ? "day" : "days"} off, starting ${tomorrow ? "tomorrow" : "now"}.`,
  // Ruling 3 (labor.homeNeedsDispatcher): What now?'s due-home reason with no load toward home, the dispatcher off. A hired
  // driver past due takes only loads toward home (rule C); an owner-operator runs on, tiring.
  homeDueNoDrive: (home: string, owner: boolean) => `With your dispatcher off, nobody drives it home but you: book it a load toward ${home}, or send it home. ${owner ? "Until then you keep driving, and your fatigue builds." : "Until then the driver takes only loads toward home."}`,
  // Ruling 3: the truck card's line for a truck due home, idle away from home, the dispatcher off.
  homeWaitsForYou: "Due home. With your dispatcher off, it waits here until you send it home or book it a load toward home.",
});

/** The explain sheets' words for the windows' figures (Explain.tsx reads these before copy.ts EXPLAIN). */
export const WINDOWS_EXPLAIN: Record<string, { what: string; how: string; moves: string }> = {
  "load.window": { what: "When this load is ready, when its pickup closes, and when it must be delivered.", how: "Set by the shipper when the load is posted: a ready time, a pickup window after it, a delivery deadline from the trip's hours.", moves: "Nothing: once a load is posted, its times never move." },
  "claim.noShow": { what: "What the load's poster claims if your truck isn't at the shipper when its pickup closes, with a mark on your record.", how: "A share of the load's pay as booked.", moves: "The rate you book at and the load's miles." },
  "claim.late": { what: "What the load's poster claims if it's delivered after its deadline, with a mark on your record.", how: "A share of the load's pay as booked.", moves: "The rate you book at and the load's miles." },
  "claim.lost": { what: "What releasing a load booked ahead costs, with a mark on your record.", how: "A share of the load's pay as booked: a smaller one until the last rounds before its pickup closes, a larger one in them. Releasing after a breakdown pays the smaller share: at once by your dispatcher, or by you within a round of the ask.", moves: "How close the pickup is when you release it." },
};
