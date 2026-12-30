import { allowanceCharge } from "../../../guide/money.js";
import { saleMeetsLaunchFee } from "../../../saleview.js";
import type { Ctx } from "../../kit.js";
import { ask, bars, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";
import { perMile } from "../../../copy-sale.js";
import { allowancePerMileAt } from "../../../wiki/feefacts.js";
import { allowanceHere, feeNotHere, feeRulesOf, feesOn, launched } from "../money/feewords.js";
import { onMoneyLater, tokenSection } from "./tokenwords.js";

const ex = (x: Ctx) => x.cfg.token.exchange;
const bridge = (x: Ctx) => x.cfg.token.bridge;
const allow = (x: Ctx) => feeRulesOf(x).token.exchange.allowance;

/** What a sale needs before the wait and the fees come into it (token.ts sellFd). */
const needs = (x: Ctx): string => `You can only sell FD that isn't spend-only${feesOn(x) ? ", and your company has to file its authority first" : ""}.`;

/** The fee every sale pays (token.ts settleSale), with what raises it here; the launch fee and the early-sale tax only where a sale here can meet them. */
const fee = (x: Ctx): string => {
  const k = ex(x);
  const often = k.frequency.enabled ? " and how often you sell" : "";
  // The day's limits spread a big sale over days, and each day FD sells on counts toward the fee's extra (token.ts settleSale).
  const spread = k.frequency.enabled && bridge(x).enabled && allowanceHere(x) ? " What counts is the days your FD sells on, so a big sale spread over several days can raise the fee." : "";
  const launch = saleMeetsLaunchFee(x.cfg) ? ` For the first ${fig.n(k.launchFee.days)} game days after the launch, no sale pays less than a launch fee, which starts at ${fig.pct(k.launchFee.startPct)} and drops each day.` : "";
  const tax =
    k.launchTax.enabled && !allowanceHere(x)
      ? ` For ${fig.n(k.launchTax.days)} game days after the launch, an early-sale tax replaces it whenever the tax is higher${k.launchTax.boughtExempt ? ", except on FD you bought" : ""}. It starts at ${fig.pct(k.launchTax.startPct)} and falls to ${fig.pct(k.sellFeePct)}.`
      : "";
  return `Every sale pays a fee, which is burned. It starts at ${fig.pct(k.sellFeePct)} and goes up with the size of the sale${often}, to ${fig.pct(k.sellFeeMax)} at most.${spread}${launch}${tax}`;
};

/** Whether a carrier and its owner's brokerage sell under one daily limit (token.ts soldTodayFd). */
const shared = (x: Ctx): boolean => ex(x).sellLimitPer === "person";

/** The share a company's sales are held to in a day (token.ts sellLimitShare), and the whole game's (settleSale). */
const limits = (x: Ctx): string => {
  const one = ex(x).dailySellShareOfPool;
  const falling = one > 0 && ex(x).fallingLimit.enabled;
  const all = bridge(x).enabled ? bridge(x).dailyOutflowShareOfPool : 0;
  return `There's a limit on how much can be sold each day, counted against the FD the exchange holds.${
    one > 0 && shared(x)
      ? ` If you have a carrier and a brokerage, the two share one limit.${falling ? " The limit gets tighter while FD's price is below its recent average." : ""}`
      : falling
        ? " One company's limit gets tighter while FD's price is below its recent average."
        : ""
  }${
    all > 0 ? " The whole game has a limit, too, and everyone shares it." : ""
  } ${bridge(x).enabled ? "What doesn't fit today waits for the next day, so a big sale can take a while." : "What doesn't fit today, you can sell another day."}`;
};

/** Whom the haulers' pot pays (allowance.ts noteDelivery): with company fees, only a carrier that is paid up. */
const potPays = (x: Ctx): string => `It pays players' carriers for the loaded miles they deliver${allowanceHere(x) && !feesOn(x) ? "" : ", as long as their fees are paid up"}, all at the same rate.`;

/** T.5: selling FD after the launch: what can be sold, the wait, the day's limits, the fee, the allowance and the charge beyond it. */
export const SELLING_FD = lesson({
  id: "selling-fd",
  course: "token",
  title: "Selling FD for dollars",
  aim: "Know what you can sell, how long it takes, and what comes off before the dollars reach you.",
  minutes: 6,
  wiki: "selling-fd-and-the-allowance",
  steps: [
    say(
      (x) =>
        launched(x)
          ? `The token has launched, so you can sell FD for dollars on the FD exchange, on Money. ${needs(x)} A sale also takes time, and it costs a fee. Go through the rules here before you press anything.`
          : `Nobody can sell FD yet. That starts on launch day, on the FD exchange, on Money. ${needs(x)} A sale will also take time, and it will cost a fee. Here are the rules as they stand now. There's nothing you need to do today.`,
      { mood: "wave" },
    ),
    show(
      ["sale.field", "money.sellField"],
      (x) => `You type how much FD you want to sell here. ${allowanceHere(x) ? `${feesOn(x) ? "Once your authority is filed, the" : "The"} lines below show the fee and about how many dollars you'd get at today's price.` : "The lines below show the wait and what comes off."} Read them before you press the button. ${bridge(x).enabled ? "The button says Withdraw, but every withdrawal is a sale." : "The button sells it at once."}`,
      {
        open: tokenSection("sell", launched),
        notHere: onMoneyLater((x) => (launched(x) ? "The box where you type how much FD to sell is in the token section of Money. The lines around it show the wait and the fee. Read them before you press the button." : "After the launch, the token section on Money has a box where you type how much FD to sell. The lines around it show the wait and the fee, so you can read them before you press the button.")),
        mood: "point",
      },
    ),
    say(
      (x) =>
        bridge(x).enabled
          ? `A sale isn't instant. The FD you're selling is frozen first, and the wait depends on the day you ask. The sale gets the price and pays the fee of the day it clears, which can be better or worse than what you saw. You can take back what's still waiting, but ${fig.pct(bridge(x).cancelBurn)} of it is burned.`
          : "In this world, a sale goes through as soon as you press the button. It gets the exchange's price at that moment, and a big sale pushes that price down as it goes.",
      {
        picture: worked(
          [
            { label: "If you ask on launch day", value: (x) => (bridge(x).enabled ? `${fig.n(bridge(x).delayDays.start)} game days` : "no wait") },
            { label: (x) => `${fig.n(bridge(x).delayDays.overDays)} game days later, or after that`, value: (x) => (bridge(x).enabled ? `${fig.n(bridge(x).delayDays.end)} game days` : "no wait") },
          ],
          undefined,
          "How long a sale waits",
        ),
      },
    ),
    say(limits, {
      picture: worked(
        [
          { label: (x) => (shared(x) ? "One person" : "One company"), value: (x) => (ex(x).dailySellShareOfPool > 0 ? fig.pct1(ex(x).dailySellShareOfPool) : "no limit") },
          { label: "The whole game", value: (x) => (bridge(x).enabled ? fig.pct1(bridge(x).dailyOutflowShareOfPool) : "no limit") },
        ],
        undefined,
        "The most that sells in a day, as a share of the exchange's FD",
      ),
    }),
    say(fee),
    say(
      (x) =>
        `${allowanceHere(x) ? "That fee only covers FD inside your allowance." : "Some worlds have an allowance, too. There, that fee only covers FD inside it."} You earn the allowance with the loaded miles you deliver${allow(x).beforeLaunch > 0 ? "" : " after the launch"}: up to ${perMile(allowancePerMileAt(feeRulesOf(x), allow(x).rampMiles))} FD for each one. It starts lower and gets there once your trucks have averaged ${fig.n(allow(x).rampMiles)} loaded miles. Anything you sell beyond it, even FD you bought, is charged ${fig.pct(allowanceCharge(feeRulesOf(x)))}.`,
      {
        picture: bars(
          [
            { label: "Inside your allowance, from", value: (x) => ex(x).sellFeePct, tone: "good" },
            { label: "Beyond it", value: (x) => allowanceCharge(feeRulesOf(x)), tone: "bad" },
          ],
          "What comes off the FD you sell",
        ),
      },
    ),
    show("sale.potFold", (x) => `Most of that high charge goes in here, into the haulers' pot. ${potPays(x)} The rest of the charge, the part that equals the usual fee, is burned.`, {
      open: go.to("sale.potFold"),
      notHere: (x) => {
        const what = `Most of that high charge goes into the haulers' pot, on Money. ${potPays(x)} The rest of the charge is burned.`;
        return feesOn(x) ? feeNotHere(what)(x) : allowanceHere(x) ? onMoneyLater(what)(x) : `This world has no haulers' pot. ${what}`;
      },
      mood: "point",
    }),
    ask("You see a price for FD on Money, and you ask to sell some. Which price will you get?", [
      right((x) => (bridge(x).enabled ? "The price on the day the sale clears." : "The price at the moment I press."), (x) => (bridge(x).enabled ? "Right. It could be higher or lower by then, and nobody can tell you which. The fee is the one from that day, too." : "Right. And the bigger the sale, the more it pushes the price down.")),
      wrong("The highest price it reaches this week.", "The exchange doesn't look for the best price. It uses the price at the moment the sale clears."),
      wrong("The price on launch day.", "That price was only for launch day. It moves with every purchase and every sale after that."),
    ]),
  ],
});
