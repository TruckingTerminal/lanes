import { ask, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.2: how a crew is hired: who may hire; skill, discretion and price; the fee. A future season: say and check only. */
export const THE_CREW_BOARD = lesson({
  id: "the-crew-board",
  course: "backlot",
  title: "The crew board",
  aim: "Say who may hire a crew, what a crew's three figures mean, and how its fee is set and spent.",
  minutes: 4,
  wiki: "hiring-a-crew",
  steps: [
    say("A future season's lesson: none of this is in the game yet. On the Back Lot nobody robs a truck themselves. You hire a crew off the crew board and name one truck of another company. Only an operating company may hire, and never against its own trucks.", { mood: "wave" }),
    say((x) => {
      const c = x.cfg.robbery.lot.crews;
      return `The board lists ${c.count} crews, replaced every ${c.refreshDays} days. Each has a skill (its odds), a discretion (whether it keeps quiet if caught) and a price (its multiplier on the fee, from ${c.priceMult[0]}× to ${c.priceMult[1]}×).`;
    }),
    say((x) => {
      const d = x.cfg.robbery.lot.crews.discretion;
      return `Discretion is the one people skip. A crew at ${d[0]} names its hirer ${fig.pct(1 - d[0])} of the times it's caught; one at ${d[1]}, ${fig.pct(1 - d[1])}. Naming you is the biggest jump in heat there is.`;
    }, { mood: "point" }),
    say((x) => {
      const L = x.cfg.robbery.lot;
      return `The fee scales with what the truck and its freight are worth to the boards: ${fig.pct(L.feeShareOfBoard)} of it, never under ${fig.fd(L.feeMinFd)} FD, times the crew's price. It's paid in FD up front and burned, hit, miss or give up.`;
    }),
    say("What the board never shows: the target's defences. Its fittings, its security manager, its yard. A truck that looks easy may not be, and the fee is the same either way."),
    ask(
      "Your crew misses. What happens to its fee?",
      [
        right("It's gone: it was burned when I hired.", "Right. The fee buys a chance, not a result. A second try is a second hire."),
        wrong("It comes back, less a cut.", "No refunds on the Back Lot. The fee is burned the moment you hire."),
        wrong("The target is paid it.", "No. The fee goes to nobody: it's burned, out of the money supply for good."),
      ],
    ),
  ],
});
