import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * A test world's clock after a first load by hand (main.tsx loop): at live pace, the company's first booking or bid by hand
 * sets Day a minute, once, with a toast. Said in every test world, as it may have happened ("if"); never in the live world.
 */
export const SPED_UP = "If the clock sped up, that's the test world letting you watch the truck roll at a day a minute. Pause is the first speed button, at the top right.";

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "You don't have a company yet, so there's no truck and no board. Pick a home and name your company, and your truck will be waiting there with a board of loads. Then take this step again.";

/** 1.6: take a load at its posted price, and know when that's the right call. Figures from the config (x.cfg). */
export const BOOK_NOW = lesson({
  id: "book-now",
  course: "basics",
  title: "Book now",
  aim: "Take a load at its posted price, check it against your break-even first, and know when booking beats bidding.",
  minutes: 4,
  wiki: "book-now",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Every load has a price you can take right now, called Book now. Take it and the load is yours, with no waiting and nobody to outbid you. A bid asks for more money, but it has to wait for the round, when the board picks winners, at ${fig.hour(r1)} or ${fig.hour(r2)}. Booking is certain. A bid is a maybe.`;
      },
      { mood: "wave" },
    ),
    show("sheet.book", "Book now is at the bottom of a load's sheet, with the profit or the rate you'd get. Your first tap opens a short row that says what will happen. Nothing is booked until you press Book it on that row. Cancel, Esc or any other button closes it without booking.", {
      open: go.to("sheet.book"),
      notHere: board("Book now is at the bottom of a load's sheet. None of your trucks is free for a load right now. They're either busy, or your company is still being set up. Once one is free, take this step again."),
      mood: "point",
    }),
    say("Above it, the sheet shows Your break-even. That's how much this load has to pay per mile to cover its costs, including the empty miles to the pickup. If Book now is higher, the big figure is green and the load makes money. If it's lower, the figure is red, however good the rate looks. Red is red."),
    say("On most loads, Book now goes up as the pickup gets closer. Waiting is a gamble, though. Another carrier can book the load first, and an idle truck costs you money every day. If it's green and you're happy with the price, take it. If the pickup closes before the next round, only Book now can get it."),
    doIt(
      (x) =>
        `Your turn. Open a green load, press Book now, then press Book it on the row that opens. This commits the truck. If you give a load back before pickup, it costs you at least ${fig.pct(x.cfg.windows.cancelClaimShare.early)} of its pay.`,
      {
      open: go.board(),
      target: ["twotap.go", "sheet.book", "board.card", "table.row"],
      done: did.truckHolds(),
      doneSay: (x) =>
        `Booked. That load is yours, and nobody can take it from you now. The truck heads out on its own. Follow it on the Truck tab.${x.live ? "" : ` ${SPED_UP}`}`,
      showMe: {
        say: "Book now is on a load's sheet. Tap a card and look at the bottom. One tap opens a row that says what will happen, and Book it on that row books the load right away at its posted rate. Nothing is booked until that second tap.",
        target: ["sheet.book", "board.card", "table.row"],
        notHere: board("Book now is at the bottom of a load's sheet. None of your trucks is free for a load right now, so the board has nothing to show. Once one is free, take this step again."),
      },
    }),
    ask("A load's figure is green, and you'd be happy with its Book now price. Its pickup closes before the next round. What do you do?", [
      right("Book it now.", "That's it. A bid has to wait for the round, and by then this pickup is closed. Book now is the only way to get this load."),
      wrong("Bid a little higher and wait.", "A bid waits for the round, and this pickup closes first. Book now is the only way to get this load."),
      wrong("Wait for the price to climb.", "It might climb. But another carrier could book it first, and an idle truck costs you money every day."),
    ]),
  ],
});
