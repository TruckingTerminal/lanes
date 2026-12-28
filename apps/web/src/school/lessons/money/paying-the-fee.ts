import { usdCents } from "../../../copy-sale.js";
import { fdPay, feeView, pctOf } from "../../../feeview.js";
import { aheadPrice, creditReach, weekBillUsd } from "../../../wiki/feefacts.js";
import type { Ctx, Words } from "../../kit.js";
import { ask, fig, flow, go, lesson, right, say, show, worked, wrong } from "../../kit.js";
import { feeNotHere, feeRulesOf, feesOn, feeToday, launched, opening } from "./feewords.js";

const fees = (x: Ctx) => feeRulesOf(x).token.fees;
const base = (x: Ctx): number => fees(x).includedTrucks;
/** The weeks bought at once from which the discount comes off, and a fleet that grew by four after buying them. */
const from = (x: Ctx): number => fees(x).prepay.discountFromWeeks;
const grown = (x: Ctx): number => base(x) + 4;
/** What `n` weeks at once cost a company the base covers: "$19.00, 1,900 FD". */
const price = (n: (x: Ctx) => number): Words => (x) => {
  const p = aheadPrice(feeRulesOf(x), base(x), n(x));
  return `${usdCents(p.usd)}, ${fdPay(p.fd)} FD`;
};
const face = (x: Ctx): number => aheadPrice(feeRulesOf(x), base(x), from(x)).faceUsd;
/** Whether the owner's switch is off for the company on screen (its bills wait for a press). */
const switchedOff = (x: Ctx): boolean => !!x.w && !!x.c && feesOn(x) && feeView(x.w, x.c)?.draw?.on === false;

/** 6.3: how a weekly fee is paid: credit first, then the company's cash, all or nothing; the switch; and paying weeks ahead. */
export const PAYING_THE_FEE = lesson({
  id: "paying-the-fee",
  course: "money",
  title: "Paying the fee",
  aim: "Know what pays each bill and in what order, and set up your company so a bill never catches it short.",
  minutes: 5,
  wiki: "prepaying",
  steps: [
    say(opening("Bills are due at midnight, and you might be asleep. So the fee can pay itself, if you've left it something to pay with. Once you know the two places it looks, and which comes first, you can stop thinking about it."), { mood: "wave" }),
    say("First, the bill uses your credit, which is the weeks you've paid ahead. Then it takes the rest from the company's cash, but only if there's enough to cover all of it. If you're a few FD short, it doesn't take any. That day's other costs come out of your cash first, so leave a little extra.", {
      picture: flow(["Bill due", "Credit", "Cash"], ["first", "then the rest"], "All of the rest, or none of it"),
    }),
    say((x) => `The price is set in dollars, and you pay it in FD. Today a week for up to ${fig.n(base(x))} trucks is ${feeToday(x, weekBillUsd(feeRulesOf(x), base(x)))}. A bill never takes dollars from your wallet on its own. That only happens if the bill is already due, the company doesn't have enough FD, and you press Pay.`),
    show(
      ["fees.cashOff", "fees.cashOn"],
      (x) =>
        `This switch decides whether bills can use the company's cash. Yours is ${switchedOff(x) ? "off" : "on"}. When it's off, a bill your credit doesn't cover goes unpaid at midnight, and your trucks can't take new loads until you press Pay. You can't pay that bill early, only buy weeks ahead. So only turn it off if you have enough credit.`,
      {
        open: go.fees("cash"),
        notHere: feeNotHere("This would be the switch that lets bills use the company's cash. When it's on, bills pay themselves from that cash. When it's off, a bill your credit doesn't cover goes unpaid at midnight, and your trucks can't take new loads until you press Pay."),
        mood: "point",
      },
    ),
    show("fees.weeks", (x) => `Pay ahead buys whole weeks as credit, up to ${fig.n(fees(x).prepay.maxWeeks)} of them. Choose how many here, and you'll see the price below before you pay anything. The price of each week is based on the trucks you have today.`, {
      open: go.to("fees.weeks"),
      notHere: feeNotHere((x) => `This would be where you choose how many weeks to pay ahead, on the Fees page. You can buy up to ${fig.n(fees(x).prepay.maxWeeks)}, and the price is based on the trucks you have today.`, "You can't use it while a bill is unpaid, or when you already have as many weeks as you're allowed."),
    }),
    say((x) => `If you buy ${fig.n(from(x))} weeks or more at one time, you get ${pctOf(fees(x).prepay.discountPct)} off all of them. If you buy fewer, you pay full price, no matter how many you already have. Here's what a company with up to ${fig.n(base(x))} trucks pays.`, {
      picture: worked([
        { label: "1 week", value: price(() => 1) },
        { label: (x) => `${fig.n(from(x) - 1)} weeks`, value: price((x) => from(x) - 1) },
        { label: (x) => `${fig.n(from(x))} weeks`, value: price(from), tone: "good" },
        { label: (x) => `${fig.n(fees(x).prepay.maxWeeks)} weeks`, value: price((x) => fees(x).prepay.maxWeeks), tone: "good" },
      ]),
    }),
    show("fees.ahead", "This is the button that pays. You don't need to press it for this lesson. If you ever do, it asks you to confirm and tells you how long the credit will last. All of the FD comes from the company's cash, and credit isn't refunded. So only buy weeks you'll use, and keep enough for this week's costs.", {
      open: go.to("fees.ahead"),
      notHere: feeNotHere("This would be the button that pays ahead. It asks you to confirm and tells you how long the credit will last. All of the FD comes from the company's cash, and credit isn't refunded.", "You can't use it while a bill is unpaid, or when you already have as many weeks as you're allowed."),
    }),
    say((x) => {
      const r = creditReach(feeRulesOf(x), face(x), grown(x));
      return `Credit is an amount of money, not a promise of weeks. Say you buy ${fig.n(from(x))} weeks with ${fig.n(base(x))} trucks. That's ${usdCents(face(x))} of credit. If you grow to ${fig.n(grown(x))}, each bill is ${usdCents(weekBillUsd(feeRulesOf(x), grown(x)))}, so it pays ${fig.n(r.bills)} in full${r.shortUsd > 0.005 ? `, and your cash has to cover ${usdCents(r.shortUsd)} of the next one` : ""}. Trucks have a way of eating whatever you save.`;
    }),
    say((x) =>
      fees(x).launchEndsBetaPaid && !launched(x)
        ? `Bills use up your credit, but one other thing can end it: the token's launch, at the end of the world's year ${fig.n(x.cfg.token.betaYears)}. If you paid for credit in FD, whatever is left of it ends that day, before that night's bill. So when the launch gets close, only buy the weeks you'll use before it.`
        : "Only bills use up your credit. It isn't refunded, but it doesn't expire either.",
    ),
    ask("You're on vacation with your switch set to off and enough credit for one bill. Two bills come due while you're away. What happens with the second one?", [
      wrong("The company's cash pays it.", "It would if the switch were on. With the switch off, the cash sits there until you press Pay, no matter how much you have."),
      right("It goes unpaid, and my trucks can't take new loads until I pay.", "Right. Before a trip, turn the switch on and leave enough cash, or have enough credit for every bill that's due while you're gone."),
      wrong("The credit stretches to cover both.", "Credit only pays what's in it. If you have enough for one bill, it pays one bill, or less than one if your fleet has grown."),
    ]),
  ],
});
