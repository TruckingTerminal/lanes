import { usdCents } from "../../../copy-sale.js";
import { fdPay, pctOf } from "../../../feeview.js";
import { authorityUsd, feeFd } from "../../../wiki/feefacts.js";
import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";
import { allowanceHere, feeNotHere, feeRulesOf, feesOn, launched, opening } from "./feewords.js";

const fees = (x: Ctx) => feeRulesOf(x).token.fees;
const allow = (x: Ctx) => feeRulesOf(x).token.exchange.allowance;
const cap = (x: Ctx): string => fig.n(fees(x).includedTrucks);
/** The authority fee `months` real months after a company's first day. */
const after = (months: number) => (x: Ctx): string => {
  const usd = authorityUsd(feeRulesOf(x), months * fees(x).monthDays);
  return `${usdCents(usd)}, ${fdPay(feeFd(feeRulesOf(x), usd))} FD`;
};

/** 6.5: the authority fee: what filing opens, what it costs and when it's asked for again; then the allowance on FD sold and the haulers' pot. */
export const FILING_YOUR_AUTHORITY = lesson({
  id: "filing-your-authority",
  course: "money",
  title: "Filing your authority",
  aim: "Know what filing gets you, what it costs to wait, and when your company has a reason to file.",
  minutes: 4,
  wiki: "the-weekly-fee-and-authority-fee",
  steps: [
    say((x) => opening(`Your trucks can haul for pay from the first day, filed or not. Filing your authority lets you do two things: run more than ${cap(x)} trucks, and sell FD once the token has launched. Until you want one of those, it can wait.`)(x), { mood: "wave" }),
    say((x) => `The fee starts out the same for everyone. It grows ${pctOf(fees(x).interestPctMonth)} every real month, which is ${fig.n(fees(x).monthDays)} game days, from your company's first day until you file. You pay all of it at one time. So filing sooner saves you a little, but only a little.`, {
      picture: worked(
        [
          { label: "On the first day", value: after(0) },
          { label: "A real month later", value: after(1) },
          { label: "Three real months later", value: after(3) },
        ],
        undefined,
        "In FD, at the price before the token launches",
      ),
    }),
    show("sale.file", "This is where you file, near the bottom of the Fees page, with today's price on the button. You pay in FD from the company's cash. You can't undo it, so it asks you to confirm. If a weekly fee is due, it pays that too. You don't need to press it for this lesson.", {
      open: go.to("sale.file"),
      notHere: feeNotHere("This would be the button to file, near the bottom of the Fees page, with today's price on it. You pay in FD from the company's cash. You can't undo it, so it asks you to confirm.", "If you've already filed, a line there says so instead."),
      mood: "point",
    }),
    say((x) => `The limit counts the trucks you're running plus the ones you've ordered, so file before you order number ${fig.n(fees(x).includedTrucks + 1)}. Filing only lifts that one limit. A bigger fleet still needs a yard, drivers and somebody to run it. Paper doesn't park trucks. People do.`),
    say((x) =>
      fees(x).launchEndsBetaPaid && !launched(x)
        ? `A filing doesn't always last. The token launches at the end of the world's year ${fig.n(x.cfg.token.betaYears)}. If you paid in FD before then, your filing ends that day. Filing again is up to you, and the fee starts over from the launch. So before the launch, file for the trucks. Selling will need a new filing anyway.`
        : "A filing lasts until the company closes or is liquidated (shut down, with its trucks sold to pay what it owes). After that, filing again is up to you, and the fee starts over.",
    ),
    say((x) =>
      `${allowanceHere(x) ? "Then there's the allowance. " : "Some worlds limit selling with an allowance. "}After the launch, you can sell some FD at the exchange's normal fee. Your trucks' loaded miles earn that allowance, a little at first and more as they add up. Anything beyond it pays a fee of ${fig.pct(allow(x).penaltyPct)}.${allow(x).beforeLaunch > 0 ? "" : " Miles before the launch don't add any, but they raise what later miles earn."}`,
    ),
    show("sale.potFold", "Most of that high fee goes here, into the haulers' pot, along with part of what closed companies forfeit. The pot pays every player's carrier that's paid up, whether it has filed or not. It pays by the loaded mile, at the same rate for everyone. Sometimes the pot is empty, and then it pays nothing.", {
      open: go.to("sale.potFold"),
      notHere: (x) => {
        const what = "The haulers' pot, on Money, takes in most of that high fee and part of what closed companies forfeit. Then it pays carriers that are paid up, by the loaded mile. It can be empty.";
        return feesOn(x) ? feeNotHere(what)(x) : `This world has no haulers' pot. ${what}`;
      },
    }),
    ask((x) => `You run ${fig.n(Math.max(1, fees(x).includedTrucks - 1))} trucks, you don't plan to go over ${cap(x)}, and the launch is a long way off. What happens if you don't file for now?`, [
      wrong("My trucks have to stop.", "They don't. You can haul without filing. It's the weekly fee that can stop your trucks, and that's a separate bill."),
      right("Nothing changes. The fee grows a little.", "Right. File when you have a reason: you need one truck more than the limit, or you have FD to sell after the launch."),
      wrong("I owe the filing as a debt.", "Nobody is coming to collect it. It's a price that waits for you, and you only pay it when you decide to file."),
    ]),
  ],
});
