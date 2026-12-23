import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";
import { SPED_UP } from "./book-now.js";

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "There's no company yet, so no truck and no board. Pick a home and name your company: your truck waits there with a board of loads. Then take this step again.";

/** 1.9: find the next load from where the truck stands, or will stand, and line it up. Figures from the config (x.cfg). */
export const THE_RELOAD = lesson({
  id: "the-reload",
  course: "basics",
  title: "The next load",
  aim: "Find a truck's next load from where it delivers, weigh the empty run to it, and line it up.",
  minutes: 4,
  wiki: "reload-odds",
  steps: [
    say("A delivery leaves your truck wherever the load went. From there, every mile to the next pickup is empty: fuel and the driver's hours, and no pay. So the best next load starts near where this one ends, and the best time to find it is before this one ends.", {
      mood: "wave",
      picture: flow(["Delivered", "Next pickup", "Next delivery"], ["empty, unpaid", "loaded, paid"], "The next load"),
    }),
    show("sheet.route", "Every market has reload odds: how easily a truck finds its next load there. A load's Route ends with Reload at its destination: good, fair or poor, and about how many miles empty to the next. A rich load into a poor market can lose to two plain loads into good ones.", {
      open: go.loadSheet("sheet.route"),
      notHere: board("Reload at stands at the foot of a load's Route, on its sheet. No truck of yours is free for a load right now, so no sheet is open. Once one comes free, or is nearly done, take this step again."),
      mood: "point",
    }),
    show(["board.maxEmpty", "board.dest", "board.filter"], "Filter keeps the search close: Empty miles, max caps the run to a pickup, and Destination looks for loads going where you'd like to end up, home included. Widen the search clears them all. An empty run you choose beats one you stumble into.", {
      open: go.to("board.filter"),
      notHere: board("Filter stands at the head of the board once a truck of yours is free, or nearly free, to read it for. Once one is, take this step again."),
    }),
    show(["pay.nextLoad", "pay.ok"], "When a truck delivers with nothing booked after it, its pay card offers Next load: it opens the truck's card with a next load in view, so it can roll again. Even quicker is a next load lined up while the truck still rolls; the board reads from where it will come free.", {
      open: go.pay(),
      notHere: board("Next load stands on a pay card whose truck has nothing booked after it. It isn't here now: no card is waiting, the truck has its next load already, or several cards wait in a pile. Once a truck delivers with nothing after it, take this step again."),
    }),
    doIt(
      (x) =>
        `Your turn: line up a truck's next load. Book a green one, or bid for the round. A booked load given back before pickup costs at least ${fig.pct(x.cfg.windows.cancelClaimShare.early)} of its pay; a bid comes back free until its round.`,
      {
        open: go.board(),
        target: ["twotap.go", "sheet.book", "sheet.bid", "board.card", "table.row"],
        done: did.bidOrLoad(),
        doneSay: (x) =>
          `Done: a booked load is the truck's next job; a bid waits for its round. Either way, you're one load ahead.${x.live ? "" : ` ${SPED_UP}`}`,
        showMe: {
          say: "The next load comes from the board, read from where your truck stands or will come free. Book now takes a load at once; Bid waits for the round. Either way, the empty miles to the pickup are on the card.",
          target: ["sheet.book", "board.card", "table.row"],
          notHere: board("This would be the board, read for a truck of yours. No truck is free, or nearly free, for a load right now. Once one is, take this step again."),
        },
      },
    ),
    ask("Two loads pay about the same. One ends where reload reads poor, the other where it reads good. Which do you take?", [
      right("The one ending where it reads good.", "That's it. Same pay today, and tomorrow's load finds you there sooner and nearer."),
      wrong("Either: the pay's the same.", "Same pay today, different tomorrow. A poor market can mean a long empty run before the truck earns again."),
      wrong("The poor one: fewer trucks to beat there.", "Fewer loads too, I'm afraid, and a visitor there waits longer than the locals."),
    ]),
  ],
});
