import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";
import { SPED_UP } from "./book-now.js";

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "You don't have a company yet, so there's no truck and no board. Pick a home and name your company, and your truck will be waiting there with a board of loads. Then take this step again.";

/** 1.9: find the next load from where the truck stands, or will stand, and line it up. Figures from the config (x.cfg). */
export const THE_RELOAD = lesson({
  id: "the-reload",
  course: "basics",
  title: "The next load",
  aim: "Find a truck's next load from where it delivers, weigh the empty miles it takes to get there, and line it up.",
  minutes: 4,
  wiki: "reload-odds",
  steps: [
    say("A delivery leaves your truck wherever the load went. Every mile from there to the next pickup is empty. It uses up fuel and the driver's hours, and nobody pays you for it. So the best next load starts close to where this one ends, and the best time to find it is before this one is done.", {
      mood: "wave",
      picture: flow(["Delivered", "Next pickup", "Next delivery"], ["empty, unpaid", "loaded, paid"], "The next load"),
    }),
    show("sheet.route", "Every market has reload odds, which is how easily a truck finds its next load there. At the end of a load's Route, Reload at says whether the destination is good, fair or poor, and about how many empty miles it takes. One rich load into a poor market can lose to two plain loads into good ones.", {
      open: go.loadSheet("sheet.route"),
      notHere: board("Reload at is at the bottom of a load's Route, on its sheet. None of your trucks is free for a load right now, so no sheet is open. Once one is free, or almost done with its load, take this step again."),
      mood: "point",
    }),
    show(["board.maxEmpty", "board.dest", "board.filter"], "Filter keeps your search close. Empty miles, max limits how far you'll drive to a pickup. Destination finds loads going where you want to end up, including home. Widen the search clears them all. An empty run you choose beats one you stumble into.", {
      open: go.to("board.filter"),
      notHere: board("Filter is at the top of the board when one of your trucks is free, or almost free. Once one is, take this step again."),
    }),
    show(["pay.nextLoad", "pay.ok"], "When a truck delivers and has nothing booked next, its pay card shows Next load. That opens the truck's card with a load in view, so it can get rolling again. It's even faster to line one up while the truck is still on the road. The board shows loads from wherever the truck will be free.", {
      open: go.pay(),
      notHere: board("Next load shows up on a pay card when its truck has nothing booked next. It isn't here right now. No card is waiting, or the truck already has its next load, or several cards are waiting in a stack. Once a truck delivers with nothing booked, take this step again."),
    }),
    doIt(
      (x) =>
        `Your turn. Line up a truck's next load. Book a green one, or bid on one for the round. If you book a load and give it back before pickup, it costs you at least ${fig.pct(x.cfg.windows.cancelClaimShare.early)} of its pay. You can take a bid back for free until its round.`,
      {
        open: go.board(),
        target: ["twotap.go", "sheet.book", "sheet.bid", "board.card", "table.row"],
        done: did.bidOrLoad(),
        doneSay: (x) =>
          `Done. If you booked a load, it's the truck's next job. If you bid, the bid waits for its round. Either way, you're one load ahead.${x.live ? "" : ` ${SPED_UP}`}`,
        showMe: {
          say: "You find the next load on the board, which starts from where your truck is or where it will be free. Book now takes a load right away, and Bid waits for the round. Either way, the card shows the empty miles to the pickup.",
          target: ["sheet.book", "board.card", "table.row"],
          notHere: board("This would be the board for one of your trucks. No truck is free for a load right now, or almost free. Once one is, take this step again."),
        },
      },
    ),
    ask("Two loads pay about the same. One ends where reload is poor, and the other ends where it's good. Which one do you take?", [
      right("The one that ends where it's good.", "That's it. You get the same pay today, and tomorrow's load comes sooner and closer by."),
      wrong("Either one. The pay's the same.", "It's the same today, but not tomorrow. A poor market can mean a long empty drive before the truck earns again."),
      wrong("The poor one. There are fewer trucks to beat.", "There are fewer loads too, I'm afraid, and a visitor there waits longer than the locals do."),
    ]),
  ],
});
