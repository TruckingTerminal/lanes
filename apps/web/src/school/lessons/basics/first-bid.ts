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
        return `Every load has two ways in. Book now takes it at the posted price, at once. A bid asks for a better rate and waits for the round, at ${fig.hour(r1)} and ${fig.hour(r2)} each game day. The poster then picks the bid that scores best. Price counts most, but not alone.`;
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
    show(["rail.slider", "sheet.bidField"], "Here's a load's sheet, and its bid. The slider sets your rate per loaded mile. Red means under break-even: the load would cost you more than it pays. The marks on the rail are the rates worth knowing, like Book now and where loads like this usually clear.", {
      open: go.loadSheet(),
      notHere: "This would be a load's bid rail, but there's no load your trucks can take right now: they're busy, or the company is still being set up. The board fills again as trucks come free.",
      mood: "point",
    }),
    doIt(
      (x) =>
        `Pick a rate you'd be happy to haul it for, then press Bid. I'll show the figures once more before anything is placed.${(x.cfg.board.handBidFloor ?? 0) > 0 ? ` A bid by hand can't go under ${fig.pct(x.cfg.board.handBidFloor!)} of Book now.` : ""}`,
      {
        target: ["sheet.bid", "table.bid"],
        done: did.bid(),
        doneSay: (x) => `There it is: your bid, waiting for the round. Nobody sees anyone else's bid, so there's no use peeking over the fence.${x.live ? "" : ` ${SPED_UP}`}`,
        showMe: {
          say: "This is Bid. It places your rate for the next round, after one more look at the figures. Until the round you can change it or take it back for free.",
          target: ["sheet.bid", "table.bid"],
          notHere: "Bid sits at the foot of a load's sheet. No sheet is open now, so it isn't on screen; the board opens one when a truck is free.",
        },
      },
    ),
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `At ${fig.hour(r1)} and at ${fig.hour(r2)} the board clears. Each load goes to one truck, and each truck wins one load a round at most. Win, and the load is yours to haul at your rate. Lose, and the result card says who took it and at what.`;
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
    show(["sheet.withdraw", "board.takeBack"], "Changed your mind? Take the bid back here before the round. It costs nothing, and the load stays on the board for anyone, you included.", {
      notHere: "Take back shows beside a bid that's waiting for its round. There's none out now, so there's nothing to take back. Which is also a fine state of affairs.",
    }),
    ask(
      (x) => (x.cfg.board.refuseOverCeiling ? "You bid a rate above Book now, under the poster's ceiling. What happens?" : "You bid a rate above Book now. What happens?"),
      [
        right("It waits for the round, and wins if it scores best.", "Exactly. A bid is a wait for a better rate. The poster weighs price, your record and empty miles."),
        wrong("The load is mine at once, at my rate.", "That's Book now's trick, at its own price. A bid waits for the round, and another carrier may score better."),
        wrong("The poster has to pay it.", "If only. The poster picks the bid that scores best, and yours has to beat the rest."),
      ],
    ),
    say("That's bidding. Your dispatcher bids like this every round, by the rules you give it. You can still bid by hand whenever you think you know better. Often you will.", { mood: "laugh" }),
  ],
});
