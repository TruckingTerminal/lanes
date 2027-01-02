import { ask, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 7.1: a first truck of the company's own: when it's within reach, which one, and what buying it binds you to. No do step:
 * the course's presses spend or borrow, so the lesson rings them and the player decides. Figures from x.cfg.
 */
export const YOUR_FIRST_TRUCK = lesson({
  id: "your-first-truck",
  course: "growing",
  title: "Your first truck",
  aim: "Know when you can afford a truck of your own, which one to pick, and what you're signing up for when you buy it.",
  minutes: 5,
  wiki: "your-first-truck",
  steps: [
    say(
      (x) =>
        `While you drive the lessor's truck, the lessor takes ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of every load's pay. With a truck of your own, you keep that share. You also get the bills the lessor was paying, like major repairs, and maybe a loan payment every week. The trick is to buy when the truck can pay its own way.`,
      { mood: "wave" },
    ),
    say(
      (x) => {
        const b = x.cfg.freeEntry.leases.byValue;
        return b.enabled && b.depositToPurchase
          ? `While you lease, the lessor holds back ${fig.pct(b.escrowShareOfPay)} of each load's pay until it has ${fig.pct(b.depositShare)} of the truck's value. That money isn't a cost. It's still yours, and it counts toward your first truck the day you buy.`
          : "While you lease, you get every load's pay less the lessor's share. The cash you save is what you'll put toward your first truck.";
      },
      { picture: flow(["Load pay", "Deposit", "Your truck"], ["part held", "counts toward"], "The lease's deposit") },
    ),
    show(
      "dealer.floor.lot",
      (x) => {
        const lot = x.cfg.usedMarket.npcLot;
        return `The Used floor is the cheapest way to get started. It has Workhorses about ${lot.ageYears} years old with ${fig.n(lot.odometer)} miles on them. A worn truck burns more fuel, costs more to keep up and breaks down more often. Every truck shows its condition. I call one sound at ${fig.pct(x.cfg.guide.soundCondition)} or better.`;
      },
      {
        open: go.to("dealer.floor.lot"),
        notHere: "This would be the Dealer's Used floor. The Dealer opens as soon as you can afford your first truck, or when I bring it up. Come back to this step then. The cheapest truck in good shape for the freight you haul is a good one to look at first.",
        mood: "point",
      },
    ),
    show(["dealer.aim", "dealer.takes"], "Under each truck, What it takes breaks down the price and shows your cash and how much you still need. Press Aim Money at this truck, and the Money tab counts down to it. That's free, and you can switch to another truck any time.", {
      open: go.dealer("lot", "dealer.takes"),
      notHere: "This would be What it takes, under a truck on the Dealer, along with Aim Money at this truck. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
    }),
    show(
      ["shop.buyLoan", "shop.buyCash"],
      (x) => {
        const p = x.cfg.equipmentFinance.purchase;
        const fixed = p.cure?.enabled ? " and don't catch up by the next weekly check" : "";
        return p.enabled
          ? `This buys the truck, with cash or a loan. With a loan, you make a down payment now, then pay every week for up to ${p.termWeeks} weeks, whether the truck works or not. If you miss ${p.missedToDefault} in a row${fixed}, the lender takes the truck. You can't undo a purchase.`
          : "This buys the truck with cash, and the whole price leaves your cash right away. You can't undo a purchase, so read the numbers on the card that asks you to confirm.";
      },
      {
        open: go.dealer("lot"),
        notHere: "This would be the button that buys the truck you're looking at, with cash or a loan. A card asks you to confirm first. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
      },
    ),
    show(
      ["shop.loanTerms", "shop.payLoan"],
      (x) =>
        `Pick Loan, and its terms open below. You'll see the price, ${fig.pct(x.cfg.costs.salesTax.pct)} sales tax, the down payment and each week's payment. There's also a stake, ${fig.pct(x.cfg.equipmentFinance.purchase.stakeShare)} of the loan, that's held until you've paid the loan off.${x.cfg.equipmentFinance.purchase.collateral.enabled ? " If your company is young, or the truck is older with more miles, you put more down." : ""}`,
      {
        open: go.dealer("lot"),
        notHere: (x) => {
          const k = x.cfg.equipmentFinance.purchase.collateral;
          return k.enabled
            ? `The loan's terms open under a truck on the Dealer when you pick Loan. The lender won't finance a truck that's over ${k.declineOverYears} years old or past ${fig.n(k.declineOverMiles)} miles, so those are cash only. The Dealer opens as soon as you can afford your first truck, or when I bring it up.`
            : "The loan's terms open under a truck on the Dealer when you pick Loan. The Dealer opens as soon as you can afford your first truck, or when I bring it up.";
        },
      },
    ),
    say((x) =>
      x.cfg.assets.handOverAtTruck
        ? "If you buy a truck while you lease, it replaces the leased one. It waits for you at the dealer in your home city, or in its own town if it was listed. The swap happens by itself once your leased truck is idle there. Until then you keep paying the lease and the lessor's share."
        : "If you buy a truck while you lease, it replaces the leased one at the hand-over. Until then the lease keeps running, and so does the lessor's share.",
    ),
    say((x) => {
      const k = x.cfg.token.payment;
      return `Here's my rule of thumb. Buy when you'd still have about ${x.cfg.guide.gapCushionWeeks} weeks of costs in the bank afterward. ${k.lessorPaysOnDelivery ? `With your own truck, whoever posted the load pays you ${k.termsDays} days after delivery, but fuel, wages and the truck payment go out right away.` : "Fuel, wages and the truck payment go out every week, busy or not."} Grow only as fast as you can pay for.`;
    }),
    ask("You can make the down payment, but you'd have almost nothing left. What's the careful move?", [
      right("Wait until I'd still have a few weeks of costs left.", "That's the one. In the first weeks you'll have a payment, fuel and maybe a repair before your first invoices get paid."),
      wrong("Buy now, because I'd keep the lessor's share.", "You would, and that's the prize. But you earn that share back one load at a time, while the payment and the bills start in the first week."),
      wrong("Take the loan, so I never need cash.", "A loan still needs a down payment, then a payment every week whether the truck works or not. Cash in the bank is how you keep the truck."),
    ]),
  ],
});
