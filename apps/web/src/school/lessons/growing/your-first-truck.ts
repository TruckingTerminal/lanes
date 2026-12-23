import { ask, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 7.1: a first truck of the company's own: when it's within reach, which one, and what buying it binds you to. No do step:
 * the course's presses spend or borrow, so the lesson rings them and the player decides. Figures from x.cfg.
 */
export const YOUR_FIRST_TRUCK = lesson({
  id: "your-first-truck",
  course: "growing",
  title: "Your first truck",
  aim: "Know when a truck of your own is within reach, which one to pick, and what buying it commits you to.",
  minutes: 5,
  wiki: "your-first-truck",
  steps: [
    say(
      (x) =>
        `On the lessor's truck, the lessor takes ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of every load's pay. A truck of your own keeps that share. It also brings the bills the lessor carried, like major repairs, and perhaps a loan payment every week. The trick is to buy when the truck can carry itself.`,
      { mood: "wave" },
    ),
    say(
      (x) => {
        const b = x.cfg.freeEntry.leases.byValue;
        return b.enabled && b.depositToPurchase
          ? `While you lease, the lessor holds back ${fig.pct(b.escrowShareOfPay)} of each load's pay until it holds ${fig.pct(b.depositShare)} of the truck's value. That isn't a cost. It's yours, and it counts toward your first truck the day you buy.`
          : "While you lease, every load's pay comes to you less the lessor's share. What you keep in cash is what you'll put toward your first truck.";
      },
      { picture: flow(["Load pay", "Deposit", "Your truck"], ["part held", "counts toward"], "The lease's deposit") },
    ),
    show(
      "dealer.floor.lot",
      (x) => {
        const lot = x.cfg.usedMarket.npcLot;
        return `The Used floor is the cheapest way in: Workhorses about ${lot.ageYears} years old with ${fig.n(lot.odometer)} miles on them. Worn trucks burn more fuel, cost more to keep and break down more often. Each truck shows its condition; I call one sound at ${fig.pct(x.cfg.guide.soundCondition)} or better.`;
      },
      {
        open: go.to("dealer.floor.lot"),
        notHere: "This would be the Dealer's Used floor. The Dealer opens the moment you can afford your first truck, or when I bring it up. Take this step again then: the cheapest truck is a good place to start reading.",
        mood: "point",
      },
    ),
    show(["dealer.aim", "dealer.takes"], "What it takes, under a truck, gives its price in parts, your cash and what's still to go. Aim Money at this truck points the Money tab's goal at it, so Money counts down to it. That costs nothing, and you can point it elsewhere any time.", {
      open: go.dealer("lot", "dealer.takes"),
      notHere: "This would be What it takes, under a truck on the Dealer, with Aim Money at this truck. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
    }),
    show(
      ["shop.buyLoan", "shop.buyCash"],
      (x) => {
        const p = x.cfg.equipmentFinance.purchase;
        const fixed = p.cure?.enabled ? " and isn't put right by the next weekly check" : "";
        return p.enabled
          ? `This buys it, for cash or on a loan. A loan takes a down payment now, then a payment every week for up to ${p.termWeeks} weeks, whether the truck works or not. Miss ${p.missedToDefault} in a row${fixed}, and the lender takes the truck. A purchase can't be undone.`
          : "This buys it, for cash: the whole price leaves your cash at once. A purchase can't be undone, so read the figures on the card that asks first.";
      },
      {
        open: go.dealer("lot"),
        notHere: "This would be the button that buys the truck in view, for cash or on a loan, with one card that asks first. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      },
    ),
    show(
      ["shop.loanTerms", "shop.payLoan"],
      (x) =>
        `Pick Loan, and a fold of its terms appears below: the price, sales tax of ${fig.pct(x.cfg.costs.salesTax.pct)}, the down payment, a stake of ${fig.pct(x.cfg.equipmentFinance.purchase.stakeShare)} of the loan held until it's paid, and each week's payment.${x.cfg.equipmentFinance.purchase.collateral.enabled ? " A young company, or an older truck with more miles, puts more down." : ""}`,
      {
        open: go.dealer("lot"),
        notHere: (x) => {
          const k = x.cfg.equipmentFinance.purchase.collateral;
          return k.enabled
            ? `The loan's terms open under a truck on the Dealer once you pick Loan. The lender declines a truck over ${k.declineOverYears} years old or past ${fig.n(k.declineOverMiles)} miles: those are cash only. The Dealer opens when you can afford your first truck, or when I bring it up.`
            : "The loan's terms open under a truck on the Dealer once you pick Loan. The Dealer opens when you can afford your first truck, or when I bring it up.";
        },
      },
    ),
    say((x) =>
      x.cfg.assets.handOverAtTruck
        ? "A truck bought while you lease takes the lease's place where it waits: at the dealer in your home city, or a listed truck in its own town. Your leased truck turns in there once it stands idle there. The lease, and the lessor's share, run until that hand-over."
        : "A truck bought while you lease takes the lease's place at the hand-over. The lease, and the lessor's share, run until then.",
    ),
    say((x) => {
      const k = x.cfg.token.payment;
      return `My rule of thumb: buy when the truck leaves about ${x.cfg.guide.gapCushionWeeks} weeks of your costs in hand. ${k.lessorPaysOnDelivery ? `On a truck of your own, whoever posted the load pays ${k.termsDays} days after delivery, while fuel, wages and the payment go out at once.` : "Fuel, wages and the payment go out every week, busy or not."} Growth you've earned into is growth that lasts.`;
    }),
    ask("The down payment is in reach, with almost nothing left after it. What's the careful move?", [
      right("Wait until a few weeks of costs would still be left.", "That's the one. The first weeks bring a payment, fuel and perhaps a repair before the first invoices are paid."),
      wrong("Buy now: my own truck keeps the lessor's share.", "It does, and that's the prize. But the share comes back load by load, while the payment and the bills come every week from day one."),
      wrong("Take the loan, so I never need cash.", "A loan still wants its down payment, and a payment every week whether the truck works or not. Cash behind it is what keeps it."),
    ]),
  ],
});
