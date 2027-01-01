import { cleanLoads, countWord } from "../../../brokerrules.js";
import { pctOf } from "../../../feeview.js";
import { billDays, comebackUsd, comebackWait, weekBillUsd } from "../../../wiki/feefacts.js";
import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";
import { feeNotHere, feeRulesOf, feeToday, opening, realDays } from "./feewords.js";

const fees = (x: Ctx) => feeRulesOf(x).token.fees;
/** Game days from the first unpaid bill to the close, and from it to the first day a closed company may come back. */
const toClose = (x: Ctx): number => (fees(x).liquidateAfterWeeks - 1) * billDays(feeRulesOf(x));
const toBack = (x: Ctx): number => toClose(x) + comebackWait(feeRulesOf(x));
/** What coming back costs on that day a company the base covers, its weeks left unpaid with their interest. */
const back = (x: Ctx): number => {
  const cfg = feeRulesOf(x);
  const usd = weekBillUsd(cfg, fees(x).includedTrucks);
  return comebackUsd(cfg, Array.from({ length: fees(x).liquidateAfterWeeks }, (_, i): [number, number] => [usd, i * billDays(cfg)]), toBack(x));
};
const inARow = (x: Ctx): string => (fees(x).liquidateAfterWeeks === 2 ? "a second bill in a row" : `bill number ${fig.n(fees(x).liquidateAfterWeeks)} in a row`);

/** 6.4: a fee that goes unpaid: the stop, the close, the way back, and what keeps a company clear of all three. */
export const IF_A_FEE_GOES_UNPAID = lesson({
  id: "if-a-fee-goes-unpaid",
  course: "money",
  title: "If a fee goes unpaid",
  aim: "Know what stops when you miss a fee, how to get going again the same day, and how to keep it from happening.",
  minutes: 5,
  wiki: "when-a-fee-goes-unpaid",
  steps: [
    say(opening("A bill goes unpaid when your credit and cash together can't cover it, or you've told it not to use your cash. What happens next follows a set order, and you get time to fix it. Let's go one step at a time.")),
    say((x) => `First, the company stops. If ${inARow(x)} goes unpaid too, the company closes that same midnight. That's ${fig.n(toClose(x))} game days after the first unpaid bill, or ${realDays(x, toClose(x))} in the shared world. A closed company can come back, but not until at least ${fig.n(comebackWait(feeRulesOf(x)))} game days after it closes.`, {
      picture: timeline(
        [
          { at: 0, label: "Unpaid: it stops" },
          { at: toClose, label: "Still unpaid: it closes" },
          { at: toBack, label: "The way back opens" },
        ],
        "Game days from the first unpaid bill",
      ),
    }),
    say("The stop starts at the midnight a bill goes unpaid. Your trucks can't take new loads, and your contracts don't send any. You can't hire, buy or sell trucks, or sell FD. Loads you've already booked still get delivered and paid. Your other bills keep coming too: pay, insurance, rent and loan payments."),
    show("fees.payNow", "Pay the bill and the stop ends right away. Pay now uses the company's FD first, then dollars from your wallet for the rest. If the switch that lets bills use your cash is on, the bill can also pay itself. That happens the first midnight your cash covers all of it, after the day's costs.", {
      open: go.to("fees.payNow"),
      notHere: feeNotHere("Pay now shows up at the top of the screen and on the Fees page while a fee is unpaid. It uses the company's FD first, then dollars from your wallet, and the company starts again right away."),
    }),
    say("Even if you're short on FD, a stop doesn't lock you out of your own money. You can still take money out of the Reserve, cash an invoice, or move some over from a brokerage you own. The Fees page lists every place you have, how much you'd get and when. Some take a day or more."),
    say((x) => `Closing can't be undone. The company loses its authority, yard, businesses and facilities. Its trucks and trailers are sold, its staff is let go, and its contracts end. A brokerage of yours closes too. Enough to pay the invoices it owes is held back. The rest is forfeited: ${fig.pct(fees(x).forfeitBurnShare)} is burned, and what's left goes to the haulers' pot.`),
    say((x) => {
      const v = x.cfg.fraud.vetting;
      const n = cleanLoads(x.cfg);
      return `${n ? "You keep your wallet's dollars. The company keeps its name and lending pool deposits, and still owes its debts. Its authority starts over, so brokers" : "You keep your wallet's dollars, the company's lending pool deposits, its name and its way back. The company still owes what it owed. The close goes on its record, and its authority starts over. Brokers"} who vet turn it down for its first ${fig.n(v.standard.minAuthorityDays)} game days back${n ? `, or until it delivers ${countWord(n)} loads with none released or missed` : ""}. The strictest brokers wait ${n ? "" : "until "}at least ${fig.n(v.strict.revokedLookbackDays)} game days after the close.`;
    }),
    show("fees.comeBack", (x) => `To come back, you pay for the weeks you missed, plus ${pctOf(fees(x).interestPctMonth)} interest for each real month. For ${fig.n(fees(x).liquidateAfterWeeks)} weeks of a small company, that's about ${feeToday(x, back(x))}. The company comes back with a leased truck, and its authority isn't filed.`, {
      open: go.to("fees.comeBack"),
      notHere: feeNotHere(
        (x) => `This is where a closed company comes back, at least ${fig.n(comebackWait(feeRulesOf(x)))} game days after the close. There's no deadline. You pay for the weeks you missed, plus ${pctOf(fees(x).interestPctMonth)} interest for each real month. It comes back with a leased truck, and its authority isn't filed.`,
      ),
    }),
    say("All of this is easy to avoid. Keep enough credit for the next bill. Or leave the switch on that lets bills use your cash, and keep enough in the company to cover the bill after that day's costs. When a fee banner comes up, read it. And if you do miss a bill, pay it that same day.", { mood: "point" }),
    ask("A bill went unpaid last night, and the company is a little short on FD. What's the fastest way to get your trucks taking loads again?", [
      right("Bring in the money I need, or let my wallet cover it, and press Pay now.", "Yes. The stop ends the moment you pay. If your contracts send loads in the meantime, they count as turned down, so today is better than tomorrow."),
      wrong("Leave it, and pay both with the next bill.", (x) => `By then it's too late. If ${inARow(x)} goes unpaid, the company closes. You can pay this one today, all by itself.`),
      wrong("Book a load to earn the difference.", "A stopped company can't take new loads. The ones you've already booked still pay, and the Fees page lists other places you can get money from."),
    ]),
  ],
});
