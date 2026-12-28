import { ask, fig, flow, lesson, right, say, wrong } from "../../kit.js";

/** 10.1: what the Back Lot is, what's live now and what comes later. A future season: say and check only. Figures from x.cfg. */
export const WHAT_IT_IS = lesson({
  id: "what-it-is",
  course: "backlot",
  title: "What the Back Lot is",
  aim: "Know what the Back Lot will be, from both sides, and which parts are in the game today.",
  minutes: 3,
  wiki: "the-back-lot",
  steps: [
    say("The Back Lot is a future season, so it isn't in the game yet. When it ships, a company will be able to hire a crew to rob another company's truck. Every company will also be able to make its own trucks hard to rob. Two sides, one road.", {
      mood: "wave",
      picture: flow(["Hire", "The night", "The fence", "Heat"], ["waits for", "a hit sells", "and raises"], "The hirer's side"),
    }),
    say("Here's what's live today: the game's own cargo thieves. They work the roads, docks and yards, and a security manager already cuts their odds. Hiring a crew, the fence, heat, truck fittings and yard security aren't in the game yet. They're all waiting for the season."),
    say((x) => `The season has one money rule. Anything you pay to the lot itself, like a crew's fee of at least ${fig.fd(x.cfg.robbery.lot.feeMinFd)} FD, is paid in FD and burned. That means it's gone from the money supply for good. Nothing on the lot is sold for dollars, and the studio doesn't take a share.`),
    say("Hiring has a real cost. Every hire raises heat, which is how interested the law is in your company, and no screen shows it. Enough heat turns an audit into an investigation. A conviction means a fine, a suspended authority, the end of your contracts, and the loss of your Logbook's locked share.", { mood: "point" }),
    say("You never have to hire a crew. But you can't opt out of being a target, either. The good news is that a security manager already cuts the odds for today's thieves, and it will cut a crew's odds too."),
    ask(
      "Which of these can you run into in the game today?",
      [
        right("The game's own cargo thieves.", "Yes. They're live now, and a security manager already helps against them."),
        wrong("A crew hired by a rival.", "Not yet. Hiring crews comes with the Back Lot, which is a future season."),
        wrong("The fence and its demand board.", "Not yet. The fence arrives with the Back Lot, along with heat and the crew board."),
      ],
    ),
  ],
});
