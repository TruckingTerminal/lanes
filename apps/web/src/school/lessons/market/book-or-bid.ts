import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** A loads-per-truck reading as the board writes it: one decimal where it has one. */
const ratio = (r: number): string => `${Number.isInteger(r) ? String(r) : r.toFixed(1)} ${r === 1 ? "load" : "loads"} a truck`;

/**
 * 2.3: waiting versus taking. How a poster opens Book now (bookNow.openAtRatio), how it climbs as the pickup nears, and
 * when booking beats bidding. Figures from the config (x.cfg); no rate figure.
 */
export const BOOK_OR_BID = lesson({
  id: "book-or-bid",
  course: "market",
  title: "Book now or bid?",
  aim: "Decide, load by load, whether to take Book now or wait for a round with a bid.",
  minutes: 4,
  wiki: "book-now",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Every load offers two deals. Book now is certain and now: the load is yours this minute and nobody can take it. A bid asks for more and waits for the round at ${fig.hour(r1)} or ${fig.hour(r2)}, while anyone may book the load from under you. Choosing well is half this business.`;
      },
      { mood: "wave" },
    ),
    say("A poster opens Book now at a share of what the lane pays, set by how many loads there are for each truck at the pickup. Where trucks pile up, the poster has its pick and opens low. Where trucks are scarce, it opens high, sometimes above the lane's usual rate.", {
      picture: worked(
        [
          ...[0, 1, 2].map((i) => ({
            label: (x: Ctx) => ratio(x.cfg.bookNow.openAtRatio[i]![0]),
            value: (x: Ctx) => `opens at ${fig.pct(x.cfg.bookNow.openAtRatio[i]![1])}`,
            tone: i === 0 ? ("bad" as const) : i === 2 ? ("good" as const) : ("plain" as const),
          })),
        ],
        undefined,
        "Book now, as a share of the lane's usual rate",
      ),
    }),
    say(
      (x) =>
        `Posters fish. They open low where they can, and as the pickup nears with nobody on the load, Book now climbs and the ceiling with it.${x.cfg.population.humansOnly?.enabled ? "" : " A broker pays the climb from its own margin."} A load a player posts keeps its owner's price. And a load nobody takes by its pickup is gone for good.`,
      { mood: "laugh" },
    ),
    show("sheet.book", "Here's Book now: the rate and your profit on the button. The first press shows what will happen; the button there books the load. After that it's yours, at that price, and the truck can roll.", {
      open: go.to("sheet.book"),
      notHere: "This would be Book now, at the foot of a load's sheet. No truck of yours can take a load right now: they're busy, or the company is still being set up. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("sheet.up", "And this raises a bid one step. Before you press it, read two figures on the sheet: where loads like this usually clear, and Book now. Clears well above Book now, there's room to ask more. The two close together, booking gives up very little.", {
      open: go.to("sheet.up"),
      notHere: "This would be the bid's step up, on a load's sheet. There's no load a truck of yours can take right now, so no sheet to open. It's back as soon as a truck is free.",
    }),
    say("My rule of thumb. Take Book now when the figure is green and you'd be glad at that price, when the truck is sitting, or when the pickup closes before the next round: then only Book now can take it. Bid when the pickup is days away and loads like it clear well above Book now.", {
      picture: worked(
        [
          { label: "Green, truck sitting", value: "Book now", tone: "good" },
          { label: "Pickup before the round", value: "Book now", tone: "good" },
          { label: "Days away, clears higher", value: "Bid", tone: "accent" },
        ],
        undefined,
        "Take it, or wait for more",
      ),
    }),
    say("Waiting has one more cost: the truck. An idle truck earns nothing and still owes its weekly bills, and a lost bid means another round sitting. So a sitting truck makes Book now better than it looks. A truck still on a job can bid for its next load at leisure: that's the time to fish back."),
    ask("Your truck is idle and a load near it is green at Book now. Its pickup closes before the next round. What do you do?", [
      right("Book it now.", "Yes. A bid could never clear: the pickup closes before the round. And a sitting truck is costing you while you think about it."),
      wrong("Bid above Book now and wait.", "The sheet would stop you: a pickup closing before the round leaves only Book now. Bids are for loads with time to spare."),
      wrong("Wait for Book now to climb.", "It might climb. Another carrier might also book it first, and your truck's costs run all the while. Green and now is a fine deal."),
    ]),
  ],
});
