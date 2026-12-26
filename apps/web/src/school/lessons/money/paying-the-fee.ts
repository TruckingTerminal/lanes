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
  aim: "Know what pays each bill and in what order, and set your company up so a bill never catches it short.",
  minutes: 5,
  wiki: "prepaying",
  steps: [
    say(opening("Bills fall due at midnight, and you may well be asleep. So the fee is built to pay itself, if you've left it something to pay with. Know the two places it looks, and in what order, and you can stop thinking about it."), { mood: "wave" }),
    say("First it draws on credit, the weeks you've paid ahead. What credit leaves comes from the company's cash, all of it or nothing: a few FD short, and none is taken. That day's own costs come out of the cash before the bill does, so leave a little room.", {
      picture: flow(["Bill due", "Credit", "Cash"], ["first", "then the rest"], "All of the rest, or none of it"),
    }),
    say((x) => `The price is set in dollars, and FD pays it: today a week for up to ${fig.n(base(x))} trucks is ${feeToday(x, weekBillUsd(feeRulesOf(x), base(x)))}. A bill never reaches into your wallet's dollars by itself. They come in only when you press Pay on a bill that's already due and the company's FD doesn't cover it.`),
    show(
      ["fees.cashOff", "fees.cashOn"],
      (x) =>
        `This switch says whether bills may take the company's cash. Yours is ${switchedOff(x) ? "off" : "on"}. Off, a bill your credit doesn't cover goes unpaid at its midnight, and your trucks take no new loads until you press Pay. Before that midnight you can't pay the bill itself, only weeks ahead. So off is safe only with enough credit.`,
      {
        open: go.fees("cash"),
        notHere: feeNotHere("This would be the switch that lets bills take the company's cash. On, they pay themselves from it. Off, a bill your credit doesn't cover goes unpaid at its midnight, and your trucks take no new loads until you press Pay."),
        mood: "point",
      },
    ),
    show("fees.weeks", (x) => `Pay ahead buys whole weeks as credit, up to ${fig.n(fees(x).prepay.maxWeeks)} of them. Pick how many here and the price shows under it before anything is paid. Each week is priced on the trucks you have today.`, {
      open: go.to("fees.weeks"),
      notHere: feeNotHere((x) => `This would be the choice of weeks to pay ahead, on the Fees page: up to ${fig.n(fees(x).prepay.maxWeeks)}, each priced on the trucks you have today.`, "It waits while a bill is unpaid, or while you hold as many weeks as you may."),
    }),
    say((x) => `Buy ${fig.n(from(x))} weeks or more in one go and ${pctOf(fees(x).prepay.discountPct)} comes off the lot. Fewer go at the full price, however many you already hold. This is what a company of up to ${fig.n(base(x))} trucks pays.`, {
      picture: worked([
        { label: "1 week", value: price(() => 1) },
        { label: (x) => `${fig.n(from(x) - 1)} weeks`, value: price((x) => from(x) - 1) },
        { label: (x) => `${fig.n(from(x))} weeks`, value: price(from), tone: "good" },
        { label: (x) => `${fig.n(fees(x).prepay.maxWeeks)} weeks`, value: price((x) => fees(x).prepay.maxWeeks), tone: "good" },
      ]),
    }),
    show("fees.ahead", "And this button pays. The lesson doesn't need you to press it. If you do one day, it asks once first and says how far the credit will reach. The FD comes whole from the company's cash, and credit isn't refunded, so buy the weeks you'll use and keep what this week's costs need.", {
      open: go.to("fees.ahead"),
      notHere: feeNotHere("This would be the button that pays ahead. It asks once and says how far the credit reaches. The FD comes whole from the company's cash, and credit isn't refunded.", "It waits while a bill is unpaid, or while you hold as many weeks as you may."),
    }),
    say((x) => {
      const r = creditReach(feeRulesOf(x), face(x), grown(x));
      return `Credit is money, not a promise of weeks. Say you buy ${fig.n(from(x))} weeks with ${fig.n(base(x))} trucks: ${usdCents(face(x))} of it. Grow to ${fig.n(grown(x))} and each bill is ${usdCents(weekBillUsd(feeRulesOf(x), grown(x)))}, so it pays ${fig.n(r.bills)} in full${r.shortUsd > 0.005 ? ` and leaves ${usdCents(r.shortUsd)} of the next to your cash` : ""}. Trucks have a way of eating whatever you put by.`;
    }),
    say((x) =>
      fees(x).launchEndsBetaPaid && !launched(x)
        ? `Bills use credit up, and one other thing ends it: the token's launch, at the end of the world's year ${fig.n(x.cfg.token.betaYears)}. Whatever is left then of credit you paid for in FD ends that day, before the night's bill is drawn. So as the launch comes near, buy only the weeks you'll use before it.`
        : "Only bills use credit up. It isn't refunded, and it doesn't run out with time.",
    ),
    ask("You're off on holiday with your switch set to off and credit for one bill. Two bills fall due while you're away. What happens at the second?", [
      wrong("The company's cash pays it.", "It would, with the switch on. With it off the cash sits there and waits for your press, however much there is."),
      right("It goes unpaid, and my trucks take no new loads until I pay.", "Right. Before a trip, turn the switch on and leave enough cash, or hold credit for every bill that falls while you're gone."),
      wrong("The credit stretches to cover both.", "Credit pays what it holds and no more. One bill's worth pays one bill, or less than one if your fleet has grown."),
    ]),
  ],
});
