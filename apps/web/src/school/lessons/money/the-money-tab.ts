import { tabLocked } from "../../../tutorial.js";
import type { Ctx, Opener } from "../../kit.js";
import { ask, did, doIt, go, lesson, place, right, say, show, worked, wrong } from "../../kit.js";

/** Where a fold of Money falls when Money isn't open to the player yet. */
const shut =
  (what: string) =>
  (x: Ctx): string =>
    x.c ? `This would be ${what}, on Money. Money opens once your first load is booked or bid on. The board first, then the books.` : `This would be ${what}, on Money. It comes with your company, once a home is picked and named.`;

/** The tabs in view, for the press the lesson asks for: false while Money is locked, so the step says so at once. */
const tabs: Opener = { id: "tabs:money", open: (x) => !!x.w && !!x.c && !tabLocked(x.w, x.c, "money") && go.map().open(x) };

/** 6.1: the Money tab, read in ten seconds: the cash, what is owed, the week's bills and the week's goals. */
export const THE_MONEY_TAB = lesson({
  id: "the-money-tab",
  course: "money",
  title: "Reading the Money tab",
  aim: "Read your cash, what you're owed and what's due, and know whether the week's bills are covered.",
  minutes: 4,
  wiki: "reading-money",
  steps: [
    say(
      "A trucking company can be busy every day and still run short, because the bills come on their own days whether you've been paid or not. Money is the tab that shows it coming. Ten seconds here before you spend, and the week's bills stop being a surprise.",
      { mood: "wave" },
    ),
    doIt("Your turn: press Money, among the tabs. If you're on it already, step over to Truck and come back. Looking costs nothing.", {
      target: "nav.money",
      open: tabs,
      done: did.opened(place.tab("money")),
      doneSay: "That's the place. The big figure is your cash, and right under it stand the next bill and its day.",
      showMe: {
        say: "This tab is Money. It opens on your cash, the big figure at the top, with the next bill and its day right under it.",
        target: "nav.money",
        notHere: (x) =>
          x.c
            ? "Money is locked for now. It opens once your first load is booked or bid on: the board first, then the books. After that this step is one press on its tab."
            : "Money is one of the tabs that come with your company, once a home is picked and named. After that this step is one press on it.",
      },
    }),
    show("money.cashFold", "Cash in detail opens the story behind the big figure: its line over the days so far, anything held toward a truck of your own, and your cushion. The cushion is how many weeks of your usual spending the cash would cover. Watch which way the line runs more than where it stands today.", {
      open: go.fees("front", "money.cashFold"),
      notHere: shut("your cash in detail"),
    }),
    show(
      "money.owedFold",
      (x) =>
        `Owed to you is freight already hauled and not yet paid for: each invoice, its amount and its day.${x.cfg.token.payment.lessorPaysOnDelivery ? " The leased truck you started with pays on delivery, so its loads never wait here." : ""} An invoice is yours, but it can't pay a bill until it lands.${x.cfg.token.payment.cashNow?.enabled ? " Where a row offers Cash now, it lands today, for a fee." : ""}`,
      { open: go.fees("front", "money.owedFold"), notHere: shut("what you're owed") },
    ),
    show(
      "money.weekFold",
      (x) =>
        `This week's costs lists what the weekly check will take, row by row, and the day it does: insurance, the lease's minimum, rent and office pay, whichever you have.${x.cfg.token.fees.enabled ? " The weekly company fee isn't in this list. It has a card of its own near the top, and the next lesson." : ""}`,
      { open: go.fees("front", "money.weekFold"), notHere: shut("the week's bills") },
    ),
    say((x) => `Read the three against each other. If the cash covers the list without any help from the invoices, the weekly check won't catch you short. If it doesn't, you've found out early, which is the cheap time. Either way, leave some for fuel, tolls and drivers' pay, which go out with each run${x.cfg.token.fees.enabled ? ", and for the company fee" : ""}.`, {
      picture: worked([
        { label: "Cash", value: "here today", tone: "good" },
        { label: "This week's costs", value: "leave on their day", tone: "bad" },
        { label: "Owed to you", value: "yours, but later", tone: "plain" },
      ]),
    }),
    show("goals.row", "This week sets you up to three goals, all from things you already do: one for money, one for work, one for your standing or a race. Tap one and it says what counts. Nothing is paid for them. They give a slow Tuesday something to aim at.", {
      open: go.to("goals.row"),
      notHere: (x) =>
        x.c
          ? "This would be This week, up to three goals on Money for things you already do. They come after your first delivery, or with the next week when little of this one is left. Nothing is paid for them."
          : shut("This week, up to three goals for things you already do")(x),
    }),
    ask("Your cash covers half of this week's costs. A big invoice lands the week after. Is the week safe?", [
      wrong("Yes: I'm owed more than the bills.", "On paper, yes. The weekly check doesn't take paper, though. What you're owed counts from the day it lands and not before."),
      right("No: the bills come before the invoice.", "Right. The day matters as much as the amount. Hold the spending, and see whether that invoice can be cashed sooner and for what fee."),
      wrong("Yes: the bills wait until I'm paid.", "I wish they were that polite. The weekly check takes them on its own day, paid or not, and your cash can go below zero over it."),
    ]),
  ],
});
