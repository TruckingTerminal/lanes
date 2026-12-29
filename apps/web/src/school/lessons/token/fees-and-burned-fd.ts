import { usdCents } from "../../../copy-sale.js";
import { pctOf } from "../../../feeview.js";
import { authorityUsd, billDays, weekBillUsd } from "../../../wiki/feefacts.js";
import type { Ctx } from "../../kit.js";
import { ask, bar, fig, go, lesson, right, say, show, wrong } from "../../kit.js";
import { feeNotHere, feeRulesOf, launched, opening } from "../money/feewords.js";

const fees = (x: Ctx) => feeRulesOf(x).token.fees;
const week = (x: Ctx): string => usdCents(weekBillUsd(feeRulesOf(x), fees(x).includedTrucks));

/** T.6: the two company fees and what becomes of the FD that pays them: a share burned, the rest held and never sold. */
export const FEES_AND_BURNED_FD = lesson({
  id: "fees-and-burned-fd",
  course: "token",
  title: "What your fees do to FD",
  aim: "Know what the two company fees are, and where the FD goes when you pay them.",
  minutes: 4,
  wiki: "the-weekly-fee-and-authority-fee",
  steps: [
    say(
      (x) =>
        opening(
          `There are two company fees. Filing your authority costs ${usdCents(authorityUsd(feeRulesOf(x), 0))}, plus ${pctOf(fees(x).interestPctMonth)} more each real month until you file. The weekly fee is ${week(x)} for up to ${fig.n(fees(x).includedTrucks)} trucks, every ${fig.n(billDays(feeRulesOf(x)))} game days.${fees(x).payIn === "fd" ? " The prices are in dollars, but you pay in FD." : ""}`,
        )(x),
      { mood: "wave" },
    ),
    show("fees.card", "Your weekly fee shows here on Money, with the day it's due. The dollars stay the same, but the FD that pays them doesn't. Before the launch, the game counts FD at a set price. After it, the game goes by the price on the exchange that day.", {
      open: go.to("fees.card"),
      notHere: feeNotHere("The weekly fee has a card of its own on Money, with the day it's due. The dollars stay the same, but the FD that pays them follows FD's price on the exchange after the launch."),
      mood: "point",
    }),
    say((x) => `When you pay a fee in FD, ${fig.pct(fees(x).burnShare)} of it is burned. The studio (the people who make LANES) holds the rest and never sells it. If you're short of FD for a bill, you can cover the gap with dollars. ${fig.pct(fees(x).burnShare)} of those dollars ${launched(x) ? "buys FD to burn" : "goes into the exchange's opening pool"}, and the studio gets the rest.`, {
      picture: bar(
        [
          { label: "Burned", value: (x) => fees(x).burnShare, tone: "bad" },
          { label: "Held by the studio, never sold", value: (x) => 1 - fees(x).burnShare, tone: "plain" },
        ],
        "A fee paid in FD",
      ),
    }),
    say("Burned means destroyed. That FD doesn't go to me, to the studio or to another player. It leaves the total for good, and no new FD is made to replace it. That's all it means. A smaller total doesn't promise you a higher price."),
    say((x) => {
      const t = x.cfg.token;
      return `Fees aren't the only thing that burns FD. ${t.settlementFee.enabled ? `The ${fig.pct(t.settlementFee.share)} settlement fee on your loads is burned, and so is the exchange's fee when anyone sells.` : "The exchange's fee is burned, too, when anyone sells."} After the launch, ${fig.pct(t.treasury.buybackShare)} of the dollars the game's treasury brings in also buy FD on the exchange, and that FD is burned. The Economy page adds it all up.`;
    }),
    ask((x) => `You pay a weekly fee of ${week(x)} in FD. What happens to that FD?`, [
      right((x) => `${fig.pct(fees(x).burnShare)} is burned, and the studio holds the rest.`, "Right. The burned part is gone for good, and the studio never sells the part it holds."),
      wrong("The studio sells it for dollars.", "It doesn't. The studio holds its part and never sells it, and the other part is burned."),
      wrong("It goes to the haulers' pot.", "The haulers' pot fills up from FD sold beyond an allowance and from companies that closed for unpaid fees. A fee you pay on time never goes there."),
    ]),
  ],
});
