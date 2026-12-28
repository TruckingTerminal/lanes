import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** A share as a percent with one decimal where it has one (fig.pct rounds 1.5% to 2%). */
const pct1 = (v: number): string => `${+(v * 100).toFixed(1)}%`;

/**
 * 7.2: a new truck from the dealer: the tiers, the taxes on top, the wait, and the early delivery's fee. No do step: the
 * order spends and can't be taken back. Figures from x.cfg.
 */
export const BUYING_NEW = lesson({
  id: "buying-new",
  course: "growing",
  title: "Buying new",
  aim: "Order a new truck knowing its price, its taxes, how long you'll wait and what you can't undo.",
  minutes: 5,
  wiki: "buying-new",
  steps: [
    say("New trucks come in three tiers. The more expensive the tier, the less fuel and upkeep it costs you per mile, and the less often it breaks down. These are list prices, before each month's market moves them.", {
      mood: "wave",
      picture: worked(
        [
          { label: (x) => `Workhorse, ${x.cfg.tractors.workhorse.mpg} mpg`, value: (x) => `${fig.fd(x.cfg.dealerFd.tractor.workhorse)} FD` },
          { label: (x) => `Highway Pro, ${x.cfg.tractors.highwayPro.mpg} mpg`, value: (x) => `${fig.fd(x.cfg.dealerFd.tractor.highwayPro)} FD` },
          { label: (x) => `Flagship, ${x.cfg.tractors.flagship.mpg} mpg`, value: (x) => `${fig.fd(x.cfg.dealerFd.tractor.flagship)} FD` },
        ],
        undefined,
        "A new tractor at list, before its trailer",
      ),
    }),
    show("dealer.floor.new", "This is the New floor. Under the picture, you pick a tier and a trailer. The numbers show what a week costs you, the truck's condition, and its fuel and upkeep per mile next to your own truck's.", {
      open: go.to("dealer.floor.new"),
      notHere: "This would be the Dealer's New floor. The Dealer opens the moment you can afford your first truck, or when I bring it up. Take this step again then.",
      mood: "point",
    }),
    show("dealer.tier", "These buttons switch the tier. A more expensive truck saves you money on every mile it drives, so it only pays for itself if it works. One that sits at home saves nothing, and you still paid full price for it.", {
      open: go.to("dealer.tier"),
      notHere: "The tier buttons are under a new truck on the Dealer's New floor. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
    }),
    say(
      (x) => {
        const n = x.cfg.costs.newEquipmentTax;
        const sales = `On top of the price, you pay sales tax of ${fig.pct(x.cfg.costs.salesTax.pct)}`;
        if (!n.enabled) return `${sales} when you buy. A used truck pays the same tax.`;
        return `${sales}, plus a new-equipment tax of ${fig.pct(n.pct)} on every new tractor and trailer, but never on a used one.${n.firstNewFree ? " Your first new truck, with its trailer, skips the new-equipment tax." : ""}${n.financed ? " If you take a loan, the new-equipment tax goes into the loan, but the sales tax is still cash." : ""}`;
      },
      {
        picture: worked(
          [
            { label: "Workhorse and van", value: (x) => `${fig.fd(x.cfg.dealerFd.tractor.workhorse + x.cfg.dealerFd.trailer.van)} FD` },
            { label: (x) => `Sales tax, ${fig.pct(x.cfg.costs.salesTax.pct)}`, value: (x) => `${fig.fd((x.cfg.dealerFd.tractor.workhorse + x.cfg.dealerFd.trailer.van) * x.cfg.costs.salesTax.pct)} FD`, tone: "bad" },
            { label: (x) => `New-equipment tax, ${fig.pct(x.cfg.costs.newEquipmentTax.enabled ? x.cfg.costs.newEquipmentTax.pct : 0)}`, value: (x) => `${fig.fd((x.cfg.dealerFd.tractor.workhorse + x.cfg.dealerFd.trailer.van) * (x.cfg.costs.newEquipmentTax.enabled ? x.cfg.costs.newEquipmentTax.pct : 0))} FD`, tone: "bad" },
          ],
          {
            label: "Total",
            value: (x) => `${fig.fd((x.cfg.dealerFd.tractor.workhorse + x.cfg.dealerFd.trailer.van) * (1 + x.cfg.costs.salesTax.pct + (x.cfg.costs.newEquipmentTax.enabled ? x.cfg.costs.newEquipmentTax.pct : 0)))} FD`,
            tone: "accent",
          },
          "A second new rig, at list prices",
        ),
      },
    ),
    show(
      ["shop.order", "shop.buyCash", "shop.buyLoan"],
      (x) => {
        const d = x.cfg.dealerDelivery;
        return `This button orders the truck. You pay when you order, and the truck comes later. It takes about ${d.baseDays} days, plus a day for every ${fig.n(Math.round(1 / d.daysPerPendingOrder))} trucks already on order across the country. You can't cancel an order. On a loan, the weekly payments start while you're still waiting for the truck.`;
      },
      {
        open: go.dealer("new"),
        notHere: "This would be the button that orders the new truck you're looking at, for cash or on a loan. A card asks you to confirm first. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      },
    ),
    show(
      "shop.expedite",
      (x) => {
        const e = x.cfg.assets.expedite;
        return `Order early is under Other ways to buy it. The fee is ${pct1(e.feePerWeekSaved)} of the price for each week you save, at least ${fig.fd(e.minFeeFd)} FD and at most ${fig.pct(e.maxFeeShare)} of the price. You pay it right away, and it's never refunded. No truck comes sooner than ${e.floorDays} days.`;
      },
      {
        open: go.to("shop.expedite"),
        notHere: "Order early is under Other ways to buy it, below a new truck on the Dealer. It's there while the dealer has an earlier delivery day to sell. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      },
    ),
    say((x) => {
      const t = x.cfg.tractors;
      const reserve = x.cfg.starterReserveShare > 0 ? ` ${fig.pct(x.cfg.starterReserveShare)} of its Workhorses and vans are saved for companies buying their first truck.` : "";
      const supply = x.cfg.assets.enabled
        ? `Each month, the factory builds new trucks equal to a share of those already on the road, and the dealer stocks up to ${fig.n(x.cfg.assets.factory.stockMonths)} months of them.`
        : `The dealer's whole supply is ${fig.n(t.workhorse.pocCap)} Workhorses, ${fig.n(t.highwayPro.pocCap)} Highway Pros and ${fig.n(t.flagship.pocCap)} Flagships.`;
      const out = x.cfg.assets.enabled ? "When the factory has none left, the next chance is next month." : "When the Dealer says sold out, it means it.";
      return `New trucks are scarce. ${supply}${reserve} ${out}`;
    }),
    ask("You order a new truck on a loan, and you have to wait several weeks for it. When is the first weekly payment due?", [
      right("At the next weekly check, while I'm still waiting for the truck.", "Right. The loan starts when you order, so count the payments for those weeks before you sign."),
      wrong("Once the truck arrives.", "That would be nice of the lender. The payments start at the next weekly check, truck or no truck."),
      wrong("After its first load gets paid.", "The lender doesn't wait for your first load. You make payments every week, starting from the order."),
    ]),
  ],
});
