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
  aim: "Know what your company's week costs, which trucks count, and the day the next bill falls due.",
  minutes: 4,
  wiki: "the-weekly-fee-and-authority-fee",
  steps: [
    say(opening("Every player's carrier pays a small weekly fee for its place in the world, at the same rates for everyone. It's the one bill that stops your trucks from taking loads if it goes unpaid. That earns it a lesson."), { mood: "wave" }),
    say((x) => `The price goes by trucks. One sum covers your first ${fig.n(base(x))}, and each truck beyond them adds a little. It's set in dollars and paid in FD at the day's price. Here's a week for a company of ${fig.n(base(x) + 2)}. Running more than ${fig.n(base(x))} takes a filed authority, which has its own lesson.`, {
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
        `Now, which trucks count. It's the most you had in service at the end of any one day that week, parked and idle ones too. Run ${fig.n(base(x) + 1)} for a single night and ${fig.n(base(x))} the rest, and the week is billed for ${fig.n(base(x) + 1)}. The next week starts its count from the trucks you have then.`,
    ),
    say(
      (x) => {
        const d = billDays(feeRulesOf(x));
        return `The fee's week is ${fig.n(d)} game days, which is ${realDays(x, d)} in the shared world. The first bill falls due that long after your company's first day, at midnight, and the next ones follow at the same pace. So you haul a whole week before it asks for anything.`;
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
    show("fees.card", "This is where the fee lives on Money: the Fees card. It names the next bill, its day and the time left, or how far your credit already covers you, and the badge says how you stand. See fees opens the whole page.", {
      open: go.to("fees.card"),
      notHere: feeNotHere("This would be the Fees card on Money: the next bill, its day, the time left, and a badge that says how you stand. See fees on it opens the whole page."),
      mood: "point",
    }),
    show(["fees.cashOff", "fees.cashOn"], "And this is the Fees page behind it. At its top stand this week's bill so far and the day it's due. This switch, right under them, says whether your cash pays bills by itself, and the next lesson is about that. Your credit, paying ahead and your authority come further down.", {
      open: go.fees("cash"),
      notHere: feeNotHere("This would be the Fees page: this week's bill as it stands so far, the day it's due, then the switch for paying bills from cash, your credit, paying ahead and your authority."),
    }),
    say((x) => {
      const n = noticeDays(feeRulesOf(x));
      return `You needn't keep the date in your head. From ${fig.n(n)} game days before a bill your credit doesn't cover (${realDays(x, n)} in the shared world), a band stands under the top bar with the sum, the day and how it gets paid. I've met too many people who trusted their memory. I was one of them.`;
    }),
    ask((x) => `You run ${fig.n(base(x))} trucks. You buy one more, keep it two days, and sell it before the week is out. How many trucks does that week's bill count?`, [
      wrong((x) => `${fig.n(base(x))}, the number I have when it falls due.`, "That would be kinder. The bill looks back over the whole week and takes its biggest day."),
      right((x) => `${fig.n(base(x) + 1)}, the most I had.`, (x) => `Right: ${usdCents(bill(x, base(x) + 1))} for that week in place of ${usdCents(bill(x, base(x)))}. The week after counts from the trucks you have when it starts.`),
      wrong((x) => `${fig.n(base(x))}, if the extra one stood idle.`, "Idle and parked trucks count as well. The fee goes by trucks in service, whether they rolled or not."),
    ]),
  ],
});
