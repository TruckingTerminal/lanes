import { ask, bar, did, doIt, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";
import { SPED_UP } from "./book-now.js";

/**
 * The example lesson: it uses every kind of step (say, show, doIt, ask) and a picture of each kind a figure needs. A writer
 * starting a lesson can copy this file. Its figures come from the config (x.cfg), never typed here.
 */
export const FIRST_BID = lesson({
  id: "first-bid",
  course: "basics",
  title: "Your first bid",
  aim: "Place a bid by hand on a load, and know what happens to it at the round.",
  minutes: 5,
  wiki: "bidding",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `There are two ways to get a load. Book now gets it right away at the posted price. A bid asks for a better rate and waits for the round, at ${fig.hour(r1)} and ${fig.hour(r2)} every game day. Then whoever posted the load (the poster) picks the bid with the best score. Price counts most, but it isn't everything.`;
      },
      {
        mood: "wave",
        picture: bar(
          [
            { label: "Price", value: (x) => x.cfg.board.scoreWeights.price, tone: "accent" },
            { label: "Your record", value: (x) => x.cfg.board.scoreWeights.reputation, tone: "good" },
            { label: "Empty miles", value: (x) => x.cfg.board.scoreWeights.deadhead, tone: "plain" },
          ],
          "What a bid's score is made of",
        ),
      },
    ),
    show(["rail.slider", "sheet.bidField"], "This is a load's sheet, and this is where you bid. The slider sets your rate per loaded mile. Red means you're under break-even, so the load would cost you more than it pays. The marks on the rail are rates worth knowing, like Book now and the price loads like this usually clear at.", {
      open: go.loadSheet(),
      notHere: "This would be the rail where you set a bid, but there's no load your trucks can take right now. They're either busy, or your company is still being set up. The board fills up again as your trucks become free.",
      mood: "point",
    }),
    doIt(
      (x) =>
        `Pick a rate you'd be happy to haul it for, then press Bid. I'll show you the numbers once more before anything is placed.${(x.cfg.board.handBidFloor ?? 0) > 0 ? ` A bid by hand can't go below ${fig.pct(x.cfg.board.handBidFloor!)} of Book now.` : ""}`,
      {
        target: ["sheet.bid", "table.bid"],
        done: did.bid(),
        doneSay: (x) => `There it is. Your bid is in, and it's waiting for the round. Nobody can see anyone else's bid, so there's no use peeking over the fence.${x.live ? "" : ` ${SPED_UP}`}`,
        showMe: {
          say: "This is Bid. It places your rate for the next round, after you've had one more look at the numbers. Until the round, you can change it or take it back for free.",
          target: ["sheet.bid", "table.bid"],
          notHere: "Bid is at the bottom of a load's sheet. No sheet is open right now, so you can't see it. The board opens one when a truck is free.",
        },
      },
    ),
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `The board picks winners at ${fig.hour(r1)} and at ${fig.hour(r2)}. Each load goes to one truck, and a truck can win only one load per round. If you win, you haul the load at your rate. If you lose, the result card tells you who got it and at what rate.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Midnight" },
            { at: (x) => x.cfg.time.boardRoundHours[0], label: (x) => `Round, ${fig.hour(x.cfg.time.boardRoundHours[0])}` },
            { at: (x) => x.cfg.time.boardRoundHours[1], label: (x) => `Round, ${fig.hour(x.cfg.time.boardRoundHours[1])}` },
            { at: 24, label: "Midnight" },
          ],
          "A game day on the board",
        ),
      },
    ),
    show(["sheet.withdraw", "board.takeBack"], "Changed your mind? You can take the bid back here any time before the round. It's free, and the load stays on the board for anyone, including you.", {
      notHere: "Take back shows up next to a bid that's waiting for its round. You don't have a bid out right now, so there's nothing to take back. That's a fine way to be.",
    }),
    ask(
      (x) => (x.cfg.board.refuseOverCeiling ? "You bid a rate above Book now but under the poster's ceiling, the most it will pay. What happens?" : "You bid a rate above Book now. What happens?"),
      [
        right("It waits for the round, and wins if it has the best score.", "Exactly. You're waiting for a chance at a better rate. The poster weighs price, your record and your empty miles."),
        wrong("I get the load right away, at my rate.", "That's what Book now does, at its own price. A bid waits for the round, and another carrier may score better."),
        wrong("The poster has to pay it.", "If only. The poster picks the bid with the best score, and yours has to beat all the others."),
      ],
    ),
    say("That's bidding. Your dispatcher bids like this every round, following the rules you give it. You can still bid by hand whenever you think you know better. Often, you will.", { mood: "laugh" }),
  ],
});
