import { ask, bar, flow, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 2.1: how a round clears. The score (standingOrders.ts scoreBid, home.ts homeEdge), the clearing (board.ts clearRound) and
 * the result cards. Figures from the config (x.cfg); no rate figure.
 */
export const THE_ROUND = lesson({
  id: "the-round",
  course: "market",
  title: "How a round clears",
  aim: "Say what wins a sealed bid at the round, and use one result to bid better the next time.",
  minutes: 5,
  wiki: "bidding",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Book now goes to whoever presses it first. A bid is sealed: nobody sees anyone else's, and the cheapest one doesn't always win. At ${fig.hour(r1)} and ${fig.hour(r2)}, every bid gets a score, and the best score gets the load. Once you know how the score works, you can win loads without being the cheapest.`;
      },
      { mood: "wave" },
    ),
    say(
      (x) =>
        `Price is ${fig.pct(x.cfg.board.scoreWeights.price)} of the score: the further you bid under the load's ceiling, the better. Your record is ${fig.pct(x.cfg.board.scoreWeights.reputation)}. Empty miles are ${fig.pct(x.cfg.board.scoreWeights.deadhead)}. No empty miles gets you full points, ${fig.n(x.cfg.board.deadheadScaleMi)} gets you nothing, and more than that costs you points. You get a few extra points for a load within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of your home.`,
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
        return `Let's turn that into money. If your truck is ${fig.n(b.deadheadScaleMi / 2)} miles closer to the pickup, you can ask for about ${fig.pct(half)} more of the ceiling and still tie. Distance is the part you can change today, so I bid with trucks that are close to the load. A faraway truck has to go cheap, and cheap is no fun.`;
      },
    ),
    show(["sheet.bid", "table.bid"], "Here's Bid, on a load that's open to bids. Each truck gets one bid a round. You can change it or take it back for free until the round. If you bid by hand, your dispatcher won't bid for that truck this round. It starts again the next round.", {
      open: go.to("sheet.bid"),
      notHere: "This would be Bid, on a load that's open to bids. None of your trucks can reach one right now. Usually that's because they're busy, or because every load near them closes before the next round, so you can only use Book now. Come back to this step when a truck is free.",
      mood: "point",
    }),
    show("rail.slider", "Slide this and read the line below it. It tells you how often a bid at that rate would have won a load out of this market this week, like about so many in 10, or hardly any. If too few loads have cleared there to tell, it says so.", {
      open: go.to("rail.slider"),
      notHere: "This would be the bid rail, with a line below it that tells you how often a rate like yours wins. It shows up on a load that a free truck could bid on, and you don't have one right now. Come back when a truck is free.",
    }),
    say(
      "At the round, all the bids go into one list, best score first. Going down the list, a bid wins if its load is still open and its truck hasn't won one yet. So a truck can win one load a round at most, and each load goes to one truck. Exact ties go to a random draw.",
      { picture: flow(["Sealed bids", "Ranked", "Won"], ["scored", "best first"], "One round") },
    ),
    show("board.bidOut", "A bid that's waiting for its round sits here, at the top of the board. Tap it to change the rate or take it back before the round.", {
      open: go.to("board.bidOut"),
      notHere: "This is where you'd see a bid that's waiting for its round, at the top of the board. You don't have one out right now. Place a bid by hand, and it shows up here until the round.",
    }),
    show("board.resultOk", "You won this one. The load is yours at your rate. Your truck sets out for it, or if the truck is still on a job, the load waits. You'll find the rest on the Truck tab.", {
      open: go.to("board.resultOk"),
      notHere: "This is where you'd see that you won a bid, on the board after the round. There's no new win to show you right now. Come back to this step after the next bid you place by hand clears.",
    }),
    show("board.lostTo", "When you lose, you see who won and at what rate. Tap the name to open their card. If something other than price beat you, a line tells you what: their record, a truck closer to the pickup, a home base nearby, or a carrier that took the load before the round.", {
      open: go.to("board.lostTo"),
      notHere: "This is where you'd see who beat your bid, on the board after the round. You don't have a lost bid to look at right now, and I'd call that good news.",
    }),
    ask("You bid lower than another carrier and still lost the load. What most likely beat you?", [
      right("Their truck was much closer to the pickup.", (x) => `Right. Empty miles are ${fig.pct(x.cfg.board.scoreWeights.deadhead)} of the score, so a truck that's close can ask for more and still win. The line on the result tells you which part it was.`),
      wrong("They saw my bid and went one cent under.", "Nobody sees anyone else's bid, before or after. And their bid was higher than yours, not lower, so something other than price beat you."),
      wrong("The poster always takes the lowest bid.", "It doesn't work that way here. Price is the biggest part of the score, but a good record and a truck that's close count too."),
    ]),
  ],
});
