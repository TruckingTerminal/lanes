import { tenderWalk } from "../../../brokerrules.js";
import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** A loads-per-truck reading as the board writes it: one decimal where it has one. */
const ratio = (r: number): string => `${Number.isInteger(r) ? String(r) : r.toFixed(1)} ${r === 1 ? "load" : "loads"} per truck`;

/**
 * 2.3: waiting versus taking. How a poster opens Book now (bookNow.openAtRatio), how it climbs as the pickup nears, and
 * when booking beats bidding. Figures from the config (x.cfg); no rate figure.
 */
export const BOOK_OR_BID = lesson({
  id: "book-or-bid",
  course: "market",
  title: "Book now or bid?",
  aim: "Decide, load by load, whether to take Book now or put in a bid and wait for the round.",
  minutes: 4,
  wiki: "book-now",
  steps: [
    say(
      (x) => {
        const [r1, r2] = x.cfg.time.boardRoundHours;
        return `Every load gives you two choices. Book now is a sure thing: the load is yours this minute, and nobody can take it from you. A bid asks for more money, but you wait for the round at ${fig.hour(r1)} or ${fig.hour(r2)}, and anyone can book the load out from under you first. Choosing well is half this business.`;
      },
      { mood: "wave" },
    ),
    say("The poster is whoever put the load on the board. It opens Book now at a share of what the lane usually pays, based on how many loads there are for each truck at the pickup. If trucks are piling up, it can be picky and opens low. If they're scarce, it opens high, sometimes above the usual rate.", {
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
        `Posters like to fish. They open low when they can. If the pickup is close and nobody has the load, Book now climbs, and so does the ceiling.${x.cfg.population.humansOnly?.enabled ? "" : " A broker pays for that out of its own margin."} ${tenderWalk(x.cfg) ? "A player's own freight keeps its price" : "A load a player posted stays at its owner's price"}. If nobody takes a load by pickup, it's gone for good.`,
      { mood: "laugh" },
    ),
    show("sheet.book", "Here's Book now, with the rate and your profit right on the button. The first press shows you what will happen, and the button there books the load. After that the load is yours at that price, and the truck can roll.", {
      open: go.to("sheet.book"),
      notHere: "This would be Book now, at the bottom of a load's sheet. None of your trucks can take a load right now. They're busy, or your company is still being set up. Come back to this step when a truck is free.",
      mood: "point",
    }),
    show("sheet.up", "This button raises your bid one step. Before you press it, check two numbers on the sheet: Book now, and the rate where loads like this usually clear, or sell. If they clear well above Book now, you have room to ask for more. If the two are close, you give up very little by booking.", {
      open: go.to("sheet.up"),
      notHere: "This would be the button that raises your bid, on a load's sheet. None of your trucks can take a load right now, so there's no sheet to open. It'll be back as soon as a truck is free.",
    }),
    say("Here's my rule of thumb. Take Book now if the profit is green and you're happy with the price, or if your truck is sitting. If the pickup closes before the next round, Book now is your only choice anyway. Bid when the pickup is days away and loads like it clear well above Book now.", {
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
    say("Waiting also costs you the truck's time. A truck that sits doesn't earn a dime and still owes its weekly bills. If you lose the bid, it sits for another round. That makes Book now a better deal than it looks. If your truck is still on a job, take your time and bid. That's your turn to fish."),
    ask("Your truck is idle, and a load near it shows a green profit at Book now. Its pickup closes before the next round. What do you do?", [
      right("Book it now.", "Yes. A bid can't win this one, because the pickup closes before the round. And that truck is costing you money while you think about it."),
      wrong("Bid above Book now and wait.", "The sheet won't let you. When the pickup closes before the round, Book now is the only way to get the load. Save your bids for loads with time to spare."),
      wrong("Wait for Book now to climb.", "It might climb. But another carrier might book it first, and your truck keeps running up costs the whole time. A green load you can have right now is a good deal."),
    ]),
  ],
});
