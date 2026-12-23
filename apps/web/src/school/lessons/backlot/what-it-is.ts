import { ask, fig, flow, lesson, right, say, wrong } from "../../kit.js";

/** 10.1: what the Back Lot is, what's live now and what comes later. A future season: say and check only. Figures from x.cfg. */
export const WHAT_IT_IS = lesson({
  id: "what-it-is",
  course: "backlot",
  title: "What the Back Lot is",
  aim: "Say what the Back Lot will be, from both sides, and what of it is in the game today.",
  minutes: 3,
  wiki: "the-back-lot",
  steps: [
    say("The Back Lot is a future season, not in the game yet. When it ships, a company will be able to hire a crew to rob another company's truck. Every company, meanwhile, can make its own trucks hard to rob. Two sides, one road.", {
      mood: "wave",
      picture: flow(["Hire", "The night", "The fence", "Heat"], ["waits for", "a hit sells", "and raises"], "The hirer's side"),
    }),
    say("What's live today: the game's own cargo thieves. They work the roads, docks and yards, and a security manager already cuts their odds. What isn't: hiring a crew, the fence, heat, truck fittings and yard security. Those wait for the season."),
    say((x) => `The money rule for the season: everything paid to the lot itself, like a crew's fee of at least ${fig.fd(x.cfg.robbery.lot.feeMinFd)} FD, is paid in FD and burned, gone from the money supply for good. Nothing on the lot is sold for dollars, and the studio takes no share.`),
    say("The cost to a hirer is real. Every hire raises heat, the law's interest in your company, and no screen shows it. Enough heat turns an audit into an investigation, and a conviction fines you, suspends your authority, ends your contracts and forfeits your Logbook's locked share.", { mood: "point" }),
    say("Nobody has to hire a crew, ever. But nobody can opt out of being a target, either. The good news: a security manager already cuts today's thieves' odds, and will cut a crew's too."),
    ask(
      "Which of these can you meet in the game today?",
      [
        right("The game's own cargo thieves.", "Yes. They're live now, and a security manager already helps against them."),
        wrong("A crew hired by a rival.", "Not yet. Hiring crews comes with the Back Lot, a future season."),
        wrong("The fence and its demand board.", "Not yet. The fence arrives with the Back Lot, along with heat and the crew board."),
      ],
    ),
  ],
});
