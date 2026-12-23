import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * A test world's clock after a first load by hand (main.tsx loop): at live pace, the company's first booking or bid by hand
 * sets Day a minute, once, with a toast. Said in every test world, as it may have happened ("if"); never in the live world.
 */
export const SPED_UP = "If the clock sped up, that's the test world letting you watch the truck roll: a day a minute. Pause is first among the speeds, top right.";

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "There's no company yet, so no truck and no board. Pick a home and name your company: your truck waits there with a board of loads. Then take this step again.";

/** 1.6: take a load at its posted price, and know when that's the right call. Figures from the config (x.cfg). */
export const BOOK_NOW = lesson({
  id: "book-now",
  course: "basics",
  title: "Book now",
  aim: "Take a load at its posted price, read it against your break-even first, and know when booking beats bidding.",
  minutes: 4,
  wiki: "book-now",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Every load carries a price you can take this minute: Book now. Take it and the load is yours: no waiting, no round, nobody to outbid you. A bid asks for more and waits for the round, at ${fig.hour(r1)} or ${fig.hour(r2)}. One is certain and now; the other is a hope and later.`;
      },
      { mood: "wave" },
    ),
    show("sheet.book", "Book now sits at the foot of a load's sheet, with the profit or the rate it books at. The first tap opens a short row saying what will happen; only its Book it books. Cancel, Esc or any other button closes it with nothing booked.", {
      open: go.to("sheet.book"),
      notHere: board("Book now sits at the foot of a load's sheet. No truck of yours is free for a load right now: it's busy, or the company is still being set up. Once one comes free, take this step again."),
      mood: "point",
    }),
    say("Above it, the sheet gives Your break-even: what this load must pay per mile to cover its costs, the empty miles to the pickup included. Book now above it, and the big figure is green: the load pays. Below it, red, however handsome the rate looks. Red is red."),
    say("Most loads' Book now rises as the pickup nears, but waiting is a trade: another carrier may book the load first, and an idle truck costs money every day. Green, and you'd be glad at that price? Take it. A pickup closing before the next round? Only Book now can take it."),
    doIt(
      (x) =>
        `Your turn. Open a green load, press Book now, then Book it on the row that opens. This commits the truck: giving a load back before pickup costs at least ${fig.pct(x.cfg.windows.cancelClaimShare.early)} of its pay.`,
      {
      open: go.board(),
      target: ["twotap.go", "sheet.book", "board.card", "table.row"],
      done: did.truckHolds(),
      doneSay: (x) =>
        `Booked. That load is yours, and nobody can take it from you now. The truck gets on with it, and the Truck tab follows it.${x.live ? "" : ` ${SPED_UP}`}`,
      showMe: {
        say: "Book now lives on a load's sheet: tap a card and it sits at the foot. One tap opens a row saying what happens; its Book it books the load at its posted rate, at once. Until that second tap, nothing is booked.",
        target: ["sheet.book", "board.card", "table.row"],
        notHere: board("Book now sits at the foot of a load's sheet. No truck of yours is free for a load right now, so the board has none to show. Once one comes free, take this step again."),
      },
    }),
    ask("A load's figure is green and you'd be glad at its Book now. Its pickup closes before the next round. What do you do?", [
      right("Book it now.", "That's it. A bid would wait for a round the pickup won't live to see; only Book now can take this one."),
      wrong("Bid a little higher and wait.", "A bid waits for the round, and this pickup closes first. Book now is the only way onto this load."),
      wrong("Wait for its price to climb.", "It might climb. Meanwhile another carrier may book it, and an idle truck costs money every day."),
    ]),
  ],
});
