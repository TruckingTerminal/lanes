import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, go, lesson, right, say, show, wrong } from "../../kit.js";
import { PAY_SUMMARY_FROM } from "../../../ui/panels/Rolling.js";

/** Where a show falls when no pay card waits: what brings one (before a company, the company first). */
const NO_CARD = (x: Ctx): string =>
  x.c
    ? "A pay card opens on the Truck tab when you deliver a load, and it stays there until you put it away. None are waiting right now. Once a truck delivers, take this step again."
    : "Pay cards show up on the Truck tab, which comes with your company. Pick a home, name the company and deliver a load, then take this step again.";

/** 1.8: what a load paid and where the money went, on the pay card and under Money. Figures from the config (x.cfg). */
export const PAYDAY = lesson({
  id: "payday",
  course: "basics",
  title: "Payday",
  aim: "Read a delivery's pay card line by line, know when you get the money, and open the card yourself.",
  minutes: 4,
  wiki: "getting-paid",
  steps: [
    say(
      (x) =>
        x.cfg.token.payment.lessorPaysOnDelivery
          ? `You earn the pay when you deliver, but it may come later. On the truck you lease at the start, the lessor (its owner) pays you the day you deliver. On your own truck, the poster pays ${x.cfg.token.payment.termsDays} days later. Either way, you get a pay card on the Truck tab. It's the most honest screen in the game.`
          : `Delivering a load earns you the pay, but you don't get it right away. The poster pays ${x.cfg.token.payment.termsDays} days later. Every delivery leaves a pay card on the Truck tab that shows what the load paid, what came off and what's yours. It's the most honest screen in the game.`,
      { mood: "wave" },
    ),
    show(
      ["pay.row", "pay.adds"],
      (x) =>
        `How it adds up lists every line: the load's rate times its miles, then fuel, tolls, upkeep, the lessor's share and the driver's pay, including the empty drive to the pickup. ${x.cfg.dispatcher.limits.enabled ? "At the bottom is Profit, and the cash it brought, in your account now or due on a date." : "At the bottom is Yours, which is what's left, in your account now or due on a date."} With several cards, tap one in their list.`,
      {
        open: go.pay("pay.list", "pay.adds"),
        notHere: NO_CARD,
        mood: "point",
      },
    ),
    show(["pay.each", "pay.queueNext", "pay.ok"], () => `If you had several deliveries while you were away, the cards wait in line, and Next card moves you along. If there are ${fig.n(PAY_SUMMARY_FROM)} or more, they fold into one summary that names the best load, and See each goes through them. A single card has OK, which puts it away. The money is yours either way.`, {
      open: go.pay(),
      notHere: NO_CARD,
    }),
    say((x) => `On the lessor's truck, one line is the lessor's. It's ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of every load, the price of a truck you didn't have to buy. While your lease deposit is still short, part of the pay may be held toward a truck of your own. That part is still yours, saved for later, and the card says so.`),
    show("money.owedFold", (x) => `On a truck of your own, the pay waits here under Money as an invoice. You'll see each one and the day it pays${x.cfg.token.payment.cashNow?.enabled ? ", and Cash now gets you the money today for a fee" : ""}.${x.cfg.token.payment.lessorPaysOnDelivery ? " On the lessor's truck, nothing waits here, because the lessor already paid you on delivery." : ""}`, {
      open: go.to("money.owedFold"),
      notHere: (x) =>
        x.c
          ? "This would be the list of what you're owed, under Money. Money opens once you've booked your first load or bid on one. The board comes first, then the books."
          : "This would be the list of what you're owed, under Money. It comes with your company, once you've picked a home and a name.",
    }),
    doIt("Now open the pay card yourself. Press the Truck tab, where it waits after a delivery. If you haven't delivered a load since you last put a card away, you'll get one with your next delivery.", {
      target: "nav.fleet",
      done: did.payCard(),
      doneSay: "There it is: your load, in numbers. Read it the way you'd read a letter from the bank. Go through it once quickly, then once carefully.",
      showMe: {
        say: "Pay cards wait on the Truck tab after each delivery. How it adds up opens one line by line, and OK puts it away. If you have several, you'll see Next card or See each.",
        target: ["pay.each", "pay.adds", "pay.ok", "nav.fleet"],
        notHere: NO_CARD,
      },
    }),
    ask("The board's figure said a lane (a route between two places) would pay well. The pay card says it barely did. Which one do you believe?", [
      right("The pay card.", "Yes. The card counts what really happened: the real roads, the real fuel and the waits. Next time, price that lane by the card."),
      wrong("The board's figure.", "The board's figure is a forecast, made before the trip. The card is the trip itself, and it has the last word."),
      wrong("Neither. I'd split the difference.", "Tempting, but the card isn't a guess. It's what was paid and spent, line by line."),
    ]),
  ],
});
