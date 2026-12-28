import { ask, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.2: how a crew is hired: who may hire; skill, discretion and price; the fee. A future season: say and check only. */
export const THE_CREW_BOARD = lesson({
  id: "the-crew-board",
  course: "backlot",
  title: "The crew board",
  aim: "Know who can hire a crew, what a crew's three numbers mean, and how its fee is set and where it goes.",
  minutes: 4,
  wiki: "hiring-a-crew",
  steps: [
    say("This lesson is about a future season, so none of it is in the game yet. On the Back Lot, you never rob a truck yourself. You hire a crew off the crew board and pick one truck that belongs to another company. Only a company that's operating can hire, and never against its own trucks.", { mood: "wave" }),
    say((x) => {
      const c = x.cfg.robbery.lot.crews;
      return `The board lists ${c.count} crews, and a new set replaces them every ${c.refreshDays} days. Each crew has three numbers. The higher its skill, the better its odds of pulling off the job. Discretion is how likely it is to keep quiet if it's caught. Price multiplies the fee you pay, anywhere from ${c.priceMult[0]}× to ${c.priceMult[1]}×.`;
    }),
    say((x) => {
      const d = x.cfg.robbery.lot.crews.discretion;
      return `Discretion is the number people skip. A crew with a discretion of ${d[0]} names its hirer ${fig.pct(1 - d[0])} of the time when it's caught. At ${d[1]}, it's ${fig.pct(1 - d[1])}. Nothing raises your heat more than a crew that names you.`;
    }, { mood: "point" }),
    say((x) => {
      const L = x.cfg.robbery.lot;
      return `The fee depends on what the truck and its freight should bring on the boards. It's ${fig.pct(L.feeShareOfBoard)} of that, or ${fig.fd(L.feeMinFd)} FD if that's more, multiplied by the crew's price. You pay it in FD up front, and it's burned whether the crew hits, misses or gives up.`;
    }),
    say("The board never shows you the target's defenses: its fittings, its security manager or its yard. A truck that looks easy may not be, and you pay the same fee either way."),
    ask(
      "Your crew misses. What happens to its fee?",
      [
        right("It's gone. It was burned when I hired them.", "Right. The fee buys you a chance, not a result. If you want a second try, you pay for a second hire."),
        wrong("It comes back, minus a cut.", "There are no refunds on the Back Lot. The fee is burned the moment you hire."),
        wrong("It goes to the target.", "No, nobody gets the fee. It's burned, which takes it out of the money supply for good."),
      ],
    ),
  ],
});
