import { ask, fig, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.4: Book on the spot (W: D2, standing-orders). The bookNow order: every bookNow.autoEveryHours, and at each round before
 * its bids (and after its new loads with lookAfterRound), the dispatcher books a load whose Book now pays the floor plus the
 * order's margin (dispatcher.limits.bookNowFirst; board.ts autoBook). Off, it only bids at the rounds. The floor under it
 * eases as a truck sits (bookNow.desperation).
 */
const first = (x: Ctx): boolean => x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.bookNowFirst?.enabled === true;
const rounds = (x: Ctx): string => x.cfg.time.boardRoundHours.map((h) => fig.hour(h)).join(" and ");
/** dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, moves to a floor on the load's cash cost once it has sat (standingOrders.ts dispatcherFloorBasis). */
const cashOn = (x: Ctx): boolean => x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays;
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");

export const BOOK_BETWEEN_ROUNDS = lesson({
  id: "book-between-rounds",
  course: "dispatcher",
  title: "Book between rounds",
  aim: "Let your dispatcher take a Book now load the moment it pays enough, instead of waiting for the round.",
  minutes: 3,
  wiki: "standing-orders",
  steps: [
    say(
      (x) =>
        `A bid waits for the round, at ${rounds(x)}. Meanwhile anyone can book the same load at its posted price, and then your bid has nothing to win. Booking takes the load at once: no waiting, no losing the bid, at the price the poster set.`,
      { mood: "wave", picture: flow(["Book now", "Yours, now"], ["at once"], "A booking doesn't wait") },
    ),
    show("desk.spot", (x) => `Book on the spot. Ticked, every ${x.cfg.bookNow.autoEveryHours} hours${first(x) ? `, and at each round before its bids${x.cfg.dispatcher.limits.lookAfterRound?.enabled ? " and again once its new loads post" : ""},` : ""} the dispatcher books any load whose Book now pays enough. Unticked, it only bids at the rounds.`, {
      open: go.to("desk.spot"),
      notHere: (x) => `Book on the spot sits on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
    }),
    show("desk.spotPct", (x) => (first(x) ? "This figure is how much over your floor a Book now load must pay before it's booked on the spot. At zero, anything that pays your floor goes. Higher, and it books only the plums and bids for the rest." : "This figure is how much over break-even a Book now load must pay before it's booked on the spot. Higher, and it books only the plums and bids for the rest."), {
      open: go.to("desk.spotPct"),
      notHere: (x) => `The figure sits beside Book on the spot on the dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    say(
      (x) =>
        `Both ride on your floor, and the floor eases as a truck goes without a load: away from home, to break-even after ${x.cfg.bookNow.desperation.idleHours} hours${cashOn(x) ? ", or a load's cash cost for a truck you drive" : ""}. So a Book now load passed at breakfast may book by supper, on its own. That's the order working, not a change of heart.`,
    ),
    say((x) => (first(x) ? "Let it bid starts you with this ticked, at zero over your floor. And one promise either way: the dispatcher never bids under a load's Book now price. If a load pays that much on the spot, asking less at the round would only hand money away." : "Ticked or not, the round's bids stay as they were. This order only adds bookings between rounds."), { mood: "laugh" }),
    ask("Your bids keep losing to carriers who booked the load before the round. What helps most?", [
      right("Tick Book on the spot.", "Yes. Then the dispatcher takes a load the moment its Book now pays enough, before anyone else books it."),
      wrong("Raise the bid price under More rules.", "A higher bid wins less often, and the load was gone before the round anyway. The fix is to book sooner, not to ask more."),
      wrong("Set the floor to break-even.", "That takes thinner loads, and still only at the rounds. Book on the spot is what moves before the round."),
    ]),
  ],
});
