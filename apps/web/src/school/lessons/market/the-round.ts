import { ask, bar, flow, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 2.1: how a round clears. The score (standingOrders.ts scoreBid, home.ts homeEdge), the clearing (board.ts clearRound) and
 * the result cards. Figures from the config (x.cfg); no rate figure.
 */
export const THE_ROUND = lesson({
  id: "the-round",
  course: "market",
  title: "How a round clears",
  aim: "Say what wins a sealed bid at the round, and read a result to bid better at the next one.",
  minutes: 5,
  wiki: "bidding",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Book now goes to whoever presses first. A bid is a sealed contest: nobody sees anyone else's, and the cheapest doesn't always win. At ${fig.hour(r1)} and ${fig.hour(r2)} every bid gets a score, and the best score takes the load. Know the score and you'll win loads at rates the cheap bidder never sees.`;
      },
      { mood: "wave" },
    ),
    say(
      (x) =>
        `Price counts ${fig.pct(x.cfg.board.scoreWeights.price)}: how far under the load's ceiling you ask. Your record counts ${fig.pct(x.cfg.board.scoreWeights.reputation)}. Empty miles count ${fig.pct(x.cfg.board.scoreWeights.deadhead)}: none scores in full, ${fig.n(x.cfg.board.deadheadScaleMi)} miles scores nothing, and past that it counts against you. A load within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of your home adds a few points more.`,
      {
        picture: bar(
          [
            { label: "Price", value: (x) => x.cfg.board.scoreWeights.price, tone: "accent" },
            { label: "Record", value: (x) => x.cfg.board.scoreWeights.reputation, tone: "good" },
            { label: "Empty", value: (x) => x.cfg.board.scoreWeights.deadhead, tone: "plain" },
            { label: "Home", value: (x) => x.cfg.homeBase.preference, tone: "plain", extra: true },
          ],
          "The score, and the home edge on top",
        ),
      },
    ),
    say(
      (x) => {
        const b = x.cfg.board;
        const w = b.scoreWeights;
        const half = (w.deadhead * 0.5) / w.price;
        return `Turn that into money. A truck ${fig.n(b.deadheadScaleMi / 2)} miles nearer the pickup can ask about ${fig.pct(half)} more of the ceiling and still tie. Distance is the part you can change on the day, which is why I bid from trucks close to the load. The far truck has to go cheap, and cheap is no fun.`;
      },
    ),
    show(["sheet.bid", "table.bid"], "Here's Bid, on a load open to bids. One bid a truck a round: change it or take it back for free until the round. A bid by hand stands in for your dispatcher's bids on that truck, that round only.", {
      open: go.to("sheet.bid"),
      notHere: "This would be Bid, on a load open to bids. None of your trucks has one in reach now, most often because they're busy, or because every load near them closes before the next round, which leaves only Book now. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("rail.slider", "Slide it and read the line under the rail: how often a bid at that rate would have won out of this market this week. About so many in 10, or hardly any. When too few loads have cleared there, it says so instead.", {
      open: go.to("rail.slider"),
      notHere: "This would be the bid rail, with a line under it on how often a rate like yours wins. It shows on a load a free truck could bid for; there's none now. Come back when a truck is free.",
    }),
    say(
      "At the round, every bid on every load is ranked together, best score first. Going down the list, a bid wins if its load is still open and its truck hasn't won already. So a truck wins one load a round at most, and a load goes to one truck. Exact ties go to a draw.",
      { picture: flow(["Sealed bids", "Ranked", "Won"], ["scored", "best first"], "One round") },
    ),
    show("board.bidOut", "A bid waiting for its round sits here, at the head of the board. Tap it to change the rate or take it back before the round.", {
      open: go.to("board.bidOut"),
      notHere: "This is where a bid waiting for its round would sit, at the head of the board. You have none out now. Place a bid by hand and it appears here until the round.",
    }),
    show("board.resultOk", "A win. The load is yours at your rate: the truck sets out, or, for a truck on a job, the load waits for it. The Truck tab has the rest.", {
      open: go.to("board.resultOk"),
      notHere: "This is where a won bid's result would show, on the board after the round. There's no fresh win to show now. After your next bid by hand clears, take this step again.",
    }),
    show("board.lostTo", "A loss names who won and at what. Tap the name for their card. A line says what beat you: their record, a truck nearer the pickup, their home nearby, or a carrier that took the load before the round. A lower bid beat you by asking less.", {
      open: go.to("board.lostTo"),
      notHere: "This is where a lost bid's result would name the winner, on the board after the round. There's no lost bid to read now. Which I count as good news.",
    }),
    ask("You bid lower than another carrier and still lost the load. What most likely beat you?", [
      right("Their truck was much nearer the pickup.", (x) => `Right. Empty miles are ${fig.pct(x.cfg.board.scoreWeights.deadhead)} of the score, so a near truck can ask more and still win. The result line tells you which part it was.`),
      wrong("They saw my bid and went one cent under.", "Nobody sees anyone's bid, before or after. And their bid was higher than yours, not under it: something other than price beat you."),
      wrong("The poster always takes the lowest bid.", "That's the old way of thinking. Price is the biggest part of the score, but a record and a near truck count too."),
    ]),
  ],
});
