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
  aim: "Know what stops when a fee is missed, how to start again the same day, and what keeps it from happening.",
  minutes: 5,
  wiki: "when-a-fee-goes-unpaid",
  steps: [
    say(opening("A bill goes unpaid when your credit and your cash can't cover it between them, or when your cash isn't allowed to. What follows goes in a set order, with time to put things right. Here it is once, step by step.")),
    say((x) => `First the company stops. If ${inARow(x)} falls due unpaid, ${fig.n(toClose(x))} game days later, or ${realDays(x, toClose(x))} in the shared world, it closes. A closed company can come back, ${fig.n(comebackWait(feeRulesOf(x)))} game days after that at the soonest.`, {
      picture: timeline(
        [
          { at: 0, label: "Unpaid: it stops" },
          { at: toClose, label: "Still unpaid: it closes" },
          { at: toBack, label: "The way back opens" },
        ],
        "Game days from the first unpaid bill",
      ),
    }),
    say("The stop starts at that midnight. Your trucks take no new loads and your contracts send none; you can't hire, buy or sell trucks, or sell FD. Loads already booked are still delivered and paid. The other bills run on: pay, insurance, rent and loan payments."),
    show("fees.payNow", "Paying ends the stop at once. Pay now takes the company's FD first, and your wallet's dollars for the rest. If the switch for bills from cash is on, the first midnight the cash holds all of it, after the day's costs, pays it as well.", {
      open: go.to("fees.payNow"),
      notHere: feeNotHere("Pay now shows at the top of the screen and on the Fees page while a fee is unpaid. It takes the company's FD first, then your wallet's dollars, and the company starts again at once."),
    }),
    say("If the FD is short, a stop doesn't lock you out of your own money. You can still take money out of the Reserve, cash an invoice, or move some over from a brokerage of yours. The Fees page lists the places you have, with what each would bring and when, since some take a day or more."),
    say((x) => `If the company closes, that can't be undone. Its authority is revoked, its trucks and trailers sold, its staff let go, its contracts ended, and its yard, businesses and facilities lost. A brokerage of yours closes too. What it owes on invoices is kept back; what it holds above that is forfeited: ${fig.pct(fees(x).forfeitBurnShare)} burned, the rest to the haulers' pot.`),
    say((x) => {
      const v = x.cfg.fraud.vetting;
      return `Your wallet's dollars, the company's lending pool deposits, its name and its way back stay yours. What it owes stays too; closing clears no debt. The close goes on its record and its authority starts over, so brokers who vet turn it down for its first ${fig.n(v.standard.minAuthorityDays)} game days back, the strictest for at least ${fig.n(v.strict.revokedLookbackDays)} from the close.`;
    }),
    show("fees.comeBack", (x) => `Coming back costs the weeks left unpaid, each with ${pctOf(fees(x).interestPctMonth)} interest a real month: for ${fig.n(fees(x).liquidateAfterWeeks)} weeks of a small company, about ${feeToday(x, back(x))}. It returns with a leased truck and its authority unfiled.`, {
      open: go.to("fees.comeBack"),
      notHere: feeNotHere(
        (x) => `A closed company's way back opens ${fig.n(comebackWait(feeRulesOf(x)))} game days after the close at the soonest, and has no last day. It costs the unpaid weeks with ${pctOf(fees(x).interestPctMonth)} interest a real month and brings back a leased truck, the authority unfiled.`,
      ),
    }),
    say("All of this is easy to stay clear of. Hold credit for the next bill, or keep the switch for bills from cash on, with enough in the company to cover the bill after that day's costs. Read the band when it comes up. And if a bill is missed all the same, pay it that day.", { mood: "point" }),
    ask("A bill went unpaid last night, and the company is a little short of FD. What gets the trucks taking loads soonest?", [
      right("Bring in what's missing, or let my wallet cover it, and press Pay now.", "Yes. The stop ends the moment it's paid. Loads your contracts sent for meanwhile count as turned down, so the same day is better than the next."),
      wrong("Leave it, and pay both with the next bill.", (x) => `By then it's too late: ${inARow(x)} unpaid closes the company. This one can be paid today, on its own.`),
      wrong("Book a load to earn the difference.", "A stopped company takes no new loads. Those already booked still pay, and the Fees page lists what else you could bring in."),
    ]),
  ],
});
