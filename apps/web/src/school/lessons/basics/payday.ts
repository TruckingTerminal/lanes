import type { Ctx } from "../../kit.js";
import { ask, did, doIt, fig, go, lesson, right, say, show, wrong } from "../../kit.js";
import { PAY_SUMMARY_FROM } from "../../../ui/panels/Rolling.js";

/** Where a show falls when no pay card waits: what brings one (before a company, the company first). */
const NO_CARD = (x: Ctx): string =>
  x.c
    ? "A pay card opens on the Truck tab when a load of yours is delivered, and stays until you put it away. None is waiting now. Once a truck delivers, take this step again."
    : "Pay cards wait on the Truck tab, which comes with your company. Pick a home and name it, deliver a load, and take this step again.";

/** 1.8: what a load paid and where the money went, on the pay card and under Money. Figures from the config (x.cfg). */
export const PAYDAY = lesson({
  id: "payday",
  course: "basics",
  title: "Payday",
  aim: "Read a delivery's pay card line by line, know when its money reaches you, and open the card yourself.",
  minutes: 4,
  wiki: "getting-paid",
  steps: [
    say(
      (x) =>
        x.cfg.token.payment.lessorPaysOnDelivery
          ? `Delivering earns the pay; getting it is another moment. On the truck you lease at the start, the lessor pays you the day you deliver. On a truck of your own, the poster pays ${x.cfg.token.payment.termsDays} days later. Either way, every delivery leaves a pay card on the Truck tab. It's the most honest screen in the game.`
          : `Delivering earns the pay; getting it is another moment: the poster pays ${x.cfg.token.payment.termsDays} days later. Every delivery leaves a pay card on the Truck tab, saying what the load paid, what came off and what's yours. It's the most honest screen in the game.`,
      { mood: "wave" },
    ),
    show(
      ["pay.row", "pay.adds"],
      (x) =>
        `How it adds up, line by line: the load, its rate times the miles; then fuel, tolls, upkeep, the lessor's share and the driver's pay, the empty run to the pickup included. ${x.cfg.dispatcher.limits.enabled ? "At the foot, Profit, and the cash it brought: in your account now, or due on a date." : "At the foot, Yours: what's left, in your account now or due on a date."} With several cards, a row of their list opens each.`,
      {
        open: go.pay("pay.list", "pay.adds"),
        notHere: NO_CARD,
        mood: "point",
      },
    ),
    show(["pay.each", "pay.queueNext", "pay.ok"], () => `Several deliveries while you were away? They wait their turn behind the first, with Next card; from ${fig.n(PAY_SUMMARY_FROM)} on they fold into one summary, the best load named, and See each walks through them. One card on its own has OK, which puts it away. The money is in either way.`, {
      open: go.pay(),
      notHere: NO_CARD,
    }),
    say((x) => `On the lessor's truck, one line is the lessor's: ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of every load, the price of a truck you didn't have to buy. While your lease deposit is still short, part of the pay may be held toward a truck of your own. That part is still yours, kept for later, and the card says so.`),
    show("money.owedFold", (x) => `On a truck of your own, the pay waits as an invoice, here under Money: each one and the day it pays${x.cfg.token.payment.cashNow?.enabled ? ", with Cash now to have it today for a fee" : ""}.${x.cfg.token.payment.lessorPaysOnDelivery ? " On the lessor's truck nothing waits here, because the lessor already paid you on delivery." : ""}`, {
      open: go.to("money.owedFold"),
      notHere: (x) =>
        x.c
          ? "This would be what you're owed, under Money. Money opens once your first load is booked or bid on; it's the board first, then the books."
          : "This would be what you're owed, under Money. It arrives with your company, once a home is picked and named.",
    }),
    doIt("Now open the pay card yourself: press the Truck tab, where it waits after a delivery. If no load has delivered since you last put one away, it comes with the next delivery.", {
      target: "nav.fleet",
      done: did.payCard(),
      doneSay: "There it is: your load, in numbers. Read it the way you'd read a letter from the bank: once quickly, then once properly.",
      showMe: {
        say: "Pay cards wait on the Truck tab after each delivery. How it adds up opens one line by line; OK puts it away, and a pile of several has Next card or See each.",
        target: ["pay.each", "pay.adds", "pay.ok", "nav.fleet"],
        notHere: NO_CARD,
      },
    }),
    ask("The board's figure said a lane would pay well. The pay card says it barely did. Which do you believe?", [
      right("The pay card.", "Yes. The card counts what really happened: the real roads, the real fuel, the waits. Price that lane by the card next time."),
      wrong("The board's figure.", "The board's figure is a forecast, made before the trip. The card is the trip itself, and it has the last word."),
      wrong("Neither: split the difference.", "Tempting, but the card isn't a guess. It's what was paid and spent, line by line."),
    ]),
  ],
});
