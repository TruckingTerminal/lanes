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
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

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
        `A bid waits for the round, at ${rounds(x)}. Meanwhile, anyone can book the same load at its posted price, and then there's nothing left for your bid to win. If you book it, you get the load right away at the price the poster set. There's no waiting, and nobody can outbid you.`,
      { mood: "wave", picture: flow(["Book now", "Yours, now"], ["at once"], "A booking doesn't wait") },
    ),
    show("desk.spot", (x) => `This is Book on the spot. When it's on, the dispatcher checks the board every ${x.cfg.bookNow.autoEveryHours} hours${first(x) ? `. It also checks at each round before it bids${x.cfg.dispatcher.limits.lookAfterRound?.enabled ? ", and again after the new loads post" : ""}` : ""}. It books any load whose Book now pays enough. When it's off, it only bids at the rounds.`, {
      open: go.to("desk.spot"),
      notHere: (x) => `Book on the spot is on your dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)}`,
    }),
    show("desk.spotPct", (x) => (first(x) ? "This is how much over your floor a Book now load has to pay before it's booked on the spot. At zero, any load that pays your floor gets booked. Set it higher, and the dispatcher books only the best ones and bids on the rest." : "This is how much over break-even a Book now load has to pay before it's booked on the spot. Set it higher, and the dispatcher books only the best ones and bids on the rest."), {
      open: go.to("desk.spotPct"),
      notHere: (x) => `This number is next to Book on the spot on the dispatcher's card, which isn't showing yet.${desk(x)}`,
    }),
    say(
      (x) =>
        `Both settings depend on your floor, which eases while a truck sits. Away from home, it eases to break-even after ${x.cfg.bookNow.desperation.idleHours} hours${cashOn(x) ? ", or a load's cash cost for a truck you drive" : ""}. So your dispatcher may pass up a Book now load at breakfast and book it by dinner. That's the rule at work, not a change of heart.`,
    ),
    say((x) => (first(x) ? "When you press Let it bid, this is already on, set at zero over your floor. And here's a promise either way: the dispatcher never bids under a load's Book now price. If a load already pays that much on the spot, asking for less at the round would only give money away." : "On or off, this doesn't change the bids at the round. It only adds bookings between rounds."), { mood: "laugh" }),
    ask("Your bids keep losing to carriers who book the load before the round. What helps most?", [
      right("Turn on Book on the spot.", "Yes. Then the dispatcher can take a load between rounds, as soon as it sees one whose Book now pays enough. It doesn't have to wait for the round."),
      wrong("Raise the bid price under More rules.", "A higher bid wins less often, and the load was gone before the round anyway. You need to book sooner, not ask for more."),
      wrong("Set the floor to break-even.", "That lets it take loads that pay less, but still only at the rounds. Book on the spot is what works before the round."),
    ]),
  ],
});
