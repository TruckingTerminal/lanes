import { tabLocked } from "../../../tutorial.js";
import type { Ctx, Opener } from "../../kit.js";
import { ask, did, doIt, go, lesson, place, right, say, show, worked, wrong } from "../../kit.js";

/** Where a fold of Money falls when Money isn't open to the player yet. */
const shut =
  (what: string) =>
  (x: Ctx): string =>
    x.c ? `This would be ${what}, on Money. Money opens once you've booked or bid on your first load. The board first, then the books.` : `This would be ${what}, on Money. You get Money along with your company, once you've picked a home and a name.`;

/** The tabs in view, for the press the lesson asks for: false while Money is locked, so the step says so at once. */
const tabs: Opener = { id: "tabs:money", open: (x) => !!x.w && !!x.c && !tabLocked(x.w, x.c, "money") && go.map().open(x) };

/** 6.1: the Money tab, read in ten seconds: the cash, what is owed, the week's bills and the week's goals. */
export const THE_MONEY_TAB = lesson({
  id: "the-money-tab",
  course: "money",
  title: "Reading the Money tab",
  aim: "Read your cash, what you're owed and what's due, and know whether you can cover the week's bills.",
  minutes: 4,
  wiki: "reading-money",
  steps: [
    say(
      "A trucking company can be busy every day and still run short of cash. The bills come on their own days, whether you've been paid or not. The Money tab lets you see that coming. Take ten seconds to look here before you spend, and the week's bills won't surprise you.",
      { mood: "wave" },
    ),
    doIt("Your turn. Press the Money tab. If you're already on it, switch to Truck and come back. It doesn't cost anything to look.", {
      target: "nav.money",
      open: tabs,
      done: did.opened(place.tab("money")),
      doneSay: "That's the place. The big number is your cash. Right below it, you'll see your next bill and the day it's due.",
      showMe: {
        say: "This is the Money tab. The first thing you see is your cash, the big number at the top. Right below it is your next bill and the day it's due.",
        target: "nav.money",
        notHere: (x) =>
          x.c
            ? "Money is locked for now. It opens once you've booked or bid on your first load. The board first, then the books. After that, you only have to press its tab."
            : "Money is one of the tabs you get with your company, once you've picked a home and a name. After that, you only have to press its tab.",
      },
    }),
    show("money.cashFold", "Cash in detail shows you what's behind the big number: a line of your cash over the days so far, any money held toward a truck of your own, and your cushion. The cushion is how many weeks of your usual spending your cash would cover. Pay more attention to where the line is heading than to today's number.", {
      open: go.fees("front", "money.cashFold"),
      notHere: shut("your cash in detail"),
    }),
    show(
      "money.owedFold",
      (x) =>
        `Owed to you is money for freight you've already hauled: each invoice, its amount and the day it pays.${x.cfg.token.payment.lessorPaysOnDelivery ? " The leased truck you started with pays on delivery, so its loads never show here." : ""} An invoice can't pay a bill until the money arrives.${x.cfg.token.payment.cashNow?.enabled ? " If a row has Cash now, you can get the money today, for a fee." : ""}`,
      { open: go.fees("front", "money.owedFold"), notHere: shut("what you're owed") },
    ),
    show(
      "money.weekFold",
      (x) =>
        `This week's costs lists what the weekly check will take, line by line, and the day it happens. That can include insurance, the lease's minimum, rent and office pay, depending on what you have.${x.cfg.token.fees.enabled ? " The weekly company fee isn't in this list. It has its own card near the top, and the next lesson is all about it." : ""}`,
      { open: go.fees("front", "money.weekFold"), notHere: shut("the week's bills") },
    ),
    say((x) => `Now compare the three. If your cash covers the list without any help from your invoices, the weekly check won't catch you short. If it doesn't, at least you found out early, while it's cheap to fix. Either way, leave some for fuel, tolls and drivers' pay, which go out with each run${x.cfg.token.fees.enabled ? ", and for the company fee" : ""}.`, {
      picture: worked([
        { label: "Cash", value: "here today", tone: "good" },
        { label: "This week's costs", value: "leave on their day", tone: "bad" },
        { label: "Owed to you", value: "yours, but later", tone: "plain" },
      ]),
    }),
    show("goals.row", "This week gives you up to three goals, all for things you already do. One is about money, one is about work, and one is about your standing or a race. Tap a goal to see what counts toward it. You don't get paid for them, but they give a slow Tuesday something to aim at.", {
      open: go.to("goals.row"),
      notHere: (x) =>
        x.c
          ? "This would be This week, up to three goals on Money for things you already do. You get them after your first delivery, or next week if this one is almost over. You don't get paid for them."
          : shut("This week, up to three goals for things you already do")(x),
    }),
    ask("Your cash covers half of this week's costs. A big invoice pays the week after. Are you okay this week?", [
      wrong("Yes. I'm owed more than the bills.", "On paper, yes. But the weekly check doesn't take paper. What you're owed doesn't count until the day the money arrives."),
      right("No. The bills come before the invoice pays.", "Right. The day matters as much as the amount. Hold off on spending, and check whether you can cash that invoice sooner and what it would cost."),
      wrong("Yes. The bills wait until I'm paid.", "I wish they were that polite. The weekly check takes its money on its own day, whether you've been paid or not, and that can push your cash below zero."),
    ]),
  ],
});
