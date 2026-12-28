import { usdCents } from "../../../copy-sale.js";
import { billDays, noticeDays, weekBillUsd } from "../../../wiki/feefacts.js";
import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";
import { feeNotHere, feeRulesOf, feeToday, opening, realDays } from "./feewords.js";

/** The trucks a week's base covers, and the bill for a company whose most at any day's end was `n`. */
const base = (x: Ctx): number => feeRulesOf(x).token.fees.includedTrucks;
const bill = (x: Ctx, n: number): number => weekBillUsd(feeRulesOf(x), n);

/** 6.2: the weekly company fee: what it is, what a week costs, which trucks count, when it falls due and where it shows. */
export const THE_WEEKLY_FEE = lesson({
  id: "the-weekly-fee",
  course: "money",
  title: "The weekly fee",
  aim: "Know what your company's week costs, which trucks count, and the day your next bill is due.",
  minutes: 4,
  wiki: "the-weekly-fee-and-authority-fee",
  steps: [
    say(opening("Every player's carrier pays a small weekly fee for its place in the world, at the same rates for everyone. It's the one bill that stops your trucks from taking loads if it goes unpaid. That's why it gets a whole lesson."), { mood: "wave" }),
    say((x) => `The price depends on your truck count. One flat amount covers your first ${fig.n(base(x))}, and each truck after that adds a little. It's set in dollars, and you pay it in FD at the day's price. Here's a week for a company of ${fig.n(base(x) + 2)}. To run more than ${fig.n(base(x))}, you need a filed authority, which has its own lesson.`, {
      picture: worked(
        [
          { label: (x) => `The first ${fig.n(base(x))} trucks`, value: (x) => feeToday(x, bill(x, base(x))) },
          { label: "One more truck", value: (x) => `+ ${feeToday(x, bill(x, base(x) + 1) - bill(x, base(x)))}` },
          { label: "And another", value: (x) => `+ ${feeToday(x, bill(x, base(x) + 2) - bill(x, base(x) + 1))}` },
        ],
        { label: (x) => `A week with ${fig.n(base(x) + 2)} trucks`, value: (x) => feeToday(x, bill(x, base(x) + 2)), tone: "accent" },
      ),
    }),
    say(
      (x) =>
        `So which trucks count? It's the most you had in service at the end of any one day that week, including parked and idle ones. If you run ${fig.n(base(x) + 1)} for a single night and ${fig.n(base(x))} the rest of the week, you're billed for ${fig.n(base(x) + 1)}. The next week starts counting from the trucks you have then.`,
    ),
    say(
      (x) => {
        const d = billDays(feeRulesOf(x));
        return `The fee's week is ${fig.n(d)} game days, which is ${realDays(x, d)} in the shared world. Your first bill is due that long after your company's first day, at midnight, and the next ones follow on the same schedule. So you get to haul for a whole week before the first bill is due.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Your first day" },
            { at: (x) => billDays(feeRulesOf(x)), label: "First bill" },
            { at: (x) => 2 * billDays(feeRulesOf(x)), label: "Second bill" },
          ],
          "Game days from the day your company began",
        ),
      },
    ),
    show("fees.card", "This is where you'll find the fee on Money: the Fees card. It shows your next bill, the day it's due and the time left, or how far your credit already covers you. The badge tells you where you stand. See fees opens the full page.", {
      open: go.to("fees.card"),
      notHere: feeNotHere("This would be the Fees card on Money. It shows your next bill, the day it's due, the time left, and a badge that tells you where you stand. See fees on that card opens the full page."),
      mood: "point",
    }),
    show(["fees.cashOff", "fees.cashOn"], "And this is the Fees page behind it. At the top you'll see this week's bill so far and the day it's due. The switch right below decides whether your cash pays bills automatically, and the next lesson covers that. Your credit, paying ahead and your authority are further down.", {
      open: go.fees("cash"),
      notHere: feeNotHere("This would be the Fees page. It shows this week's bill so far and the day it's due, then the switch for paying bills from cash, your credit, paying ahead and your authority."),
    }),
    say((x) => {
      const n = noticeDays(feeRulesOf(x));
      return `You don't have to remember the date. If your credit doesn't cover a bill, a banner shows up under the top bar ${fig.n(n)} game days before it's due (${realDays(x, n)} in the shared world), with the amount, the day and how it gets paid. I've met too many people who trusted their memory. I was one of them.`;
    }),
    ask((x) => `You run ${fig.n(base(x))} trucks. You buy one more, keep it two days, and sell it before the week is out. How many trucks does that week's bill count?`, [
      wrong((x) => `${fig.n(base(x))}, the number I have when it's due.`, "That would be kinder. The bill looks back over the whole week and uses the day you had the most."),
      right((x) => `${fig.n(base(x) + 1)}, the most I had.`, (x) => `Right: ${usdCents(bill(x, base(x) + 1))} for that week instead of ${usdCents(bill(x, base(x)))}. The next week's count starts from the trucks you have when that week begins.`),
      wrong((x) => `${fig.n(base(x))}, if the extra one sat idle.`, "Idle and parked trucks count too. The fee is based on trucks in service, whether they moved or not."),
    ]),
  ],
});
