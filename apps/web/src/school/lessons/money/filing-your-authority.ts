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
  aim: "Know what filing opens, what waiting costs, and when your company has a reason to file.",
  minutes: 4,
  wiki: "the-weekly-fee-and-authority-fee",
  steps: [
    say((x) => opening(`Your trucks haul for pay from the first day, filed or not. Filing your authority opens two things: running more than ${cap(x)} trucks, and selling FD once the token has launched. Until you want one of those, it can wait.`)(x), { mood: "wave" }),
    say((x) => `The fee starts the same for everyone and grows ${pctOf(fees(x).interestPctMonth)} for each real month, ${fig.n(fees(x).monthDays)} game days, from your company's first day until you file. It's paid whole, in one press. So filing sooner costs a little less, and only a little.`, {
      picture: worked(
        [
          { label: "On the first day", value: after(0) },
          { label: "A real month later", value: after(1) },
          { label: "Three real months later", value: after(3) },
        ],
        undefined,
        "The FD at the price before the token's launch",
      ),
    }),
    show("sale.file", "This is the filing, near the foot of the Fees page, with today's price on its button. It's paid in FD from the company's cash, and it can't be undone, so it asks once. If a week's fee is due, it pays that too. There's no need to press it for this lesson.", {
      open: go.to("sale.file"),
      notHere: feeNotHere("This would be the filing, near the foot of the Fees page, with today's price on its button. It's paid in FD from the company's cash, and it asks once, because it can't be undone.", "Once you've filed, a line there says so instead."),
      mood: "point",
    }),
    say((x) => `The limit counts the trucks you run and the ones on order together, so file before you order number ${fig.n(fees(x).includedTrucks + 1)}. Filing lifts that one limit and no other. A bigger fleet still wants a yard, drivers and somebody to run it. No paper ever parked a truck for me.`),
    say((x) =>
      fees(x).launchEndsBetaPaid && !launched(x)
        ? `A filing doesn't always last. The token launches at the end of the world's year ${fig.n(x.cfg.token.betaYears)}, and a filing paid in FD before then ends that day. It's asked for once more, with the fee counted afresh from the launch. So before the launch, file for the trucks. Selling will want a new filing anyway.`
        : "A filing lasts until the company closes or is wound up. After either, it's asked for again, with the fee counted afresh.",
    ),
    say((x) =>
      `${allowanceHere(x) ? "Then there's the allowance: " : "Where selling is held to an allowance: "}after the launch, you may sell some FD at the exchange's normal fee. Your trucks' loaded miles earn that allowance, little at first and more as they add up. FD sold beyond it pays a fee of ${fig.pct(allow(x).penaltyPct)}.${allow(x).beforeLaunch > 0 ? "" : " Miles before the launch add none, but they raise what each later mile earns."}`,
    ),
    show("sale.potFold", "Most of that high fee goes here, into the haulers' pot, with a part of what closed companies forfeit. It's paid out by the loaded mile, at one rate for everyone, to every player's carrier that's paid up, filed or not. The pot can be empty, and then the rate is nothing.", {
      open: go.to("sale.potFold"),
      notHere: (x) => {
        const what = "The haulers' pot, on Money, takes in most of that high fee and a part of what closed companies forfeit, and pays it out by the loaded mile to carriers that are paid up. It can be empty.";
        return feesOn(x) ? feeNotHere(what)(x) : `This world has no haulers' pot. ${what}`;
      },
    }),
    ask((x) => `You run ${fig.n(Math.max(1, fees(x).includedTrucks - 1))} trucks, you don't plan on more than ${cap(x)}, and the launch is a long way off. What happens if you don't file for now?`, [
      wrong("My trucks have to stop.", "They don't. Hauling needs no filing. The weekly fee is the one that stops trucks, and it's a separate bill."),
      right("Nothing changes. The fee grows a little.", "Right. File when a reason turns up: one truck too many for the limit, or FD you want to sell after the launch."),
      wrong("I owe the filing as a debt.", "No one collects it. It's a price that waits for you, and it's paid only when you decide to file."),
    ]),
  ],
});
