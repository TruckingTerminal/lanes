import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** The facilities' goods value over the haul at the reference rate, lowest and highest of the kinds. */
const lift = (x: Ctx): [number, number] => {
  const v = Object.values(x.cfg.facilities.types).map((t) => t.saleValueOfRef - 1);
  return [Math.min(...v), Math.max(...v)];
};

/** A facility load, per 100 FD of haul at the lane's reference rate, for the warehouse (the cheapest kind). */
const per100 = (x: Ctx) => {
  const goods = 100 * x.cfg.facilities.types.warehouse.saleValueOfRef;
  const fee = goods * x.cfg.board.posterFeePct;
  return { goods, fee, kept: goods - 100 - fee };
};

/**
 * 7.7: becoming a shipper: what a facility's freight pays its owner, buying one, and what limits it. No do step: a
 * facility's price leaves cash and its upkeep runs weekly. Figures from x.cfg.
 */
export const FACILITIES = lesson({
  id: "facilities",
  course: "growing",
  title: "Facilities",
  aim: "Know how a facility's freight pays you, what a facility costs to keep, and why its goods sometimes don't sell.",
  minutes: 3,
  wiki: "facilities",
  steps: [
    say((x) => `Most companies haul other people's freight. A facility makes its own. It's a warehouse, a cold storage warehouse or a factory in ${x.cfg.freight.openMap.enabled ? "an open" : "a"} city, and it ships loads every round. When a load arrives, the market buys the goods. You pay whoever hauled it and keep the difference. Now you're the one hoping a carrier shows up.`, {
      mood: "wave",
      picture: flow(["Your facility", "A carrier", "The market"], ["posts a load", "delivers"], "The goods pay you; you pay the haul"),
    }),
    say(
      (x) => {
        const [lo, hi] = lift(x);
        return `The goods sell for ${lo === hi ? fig.pct(lo) : `${fig.pct(lo)} to ${fig.pct(hi)}`} more than the haul costs at the lane's reference rate, its usual pay. That money has to cover the carrier's pay and the board's fee, which is ${fig.pct(x.cfg.board.posterFeePct)} of what the goods sell for. If a carrier books the load near its ceiling, you could make nothing, or even lose money.`;
      },
      {
        picture: worked(
          [
            { label: "The goods sell for", value: (x) => fig.fd(per100(x).goods), tone: "good" },
            { label: "The carrier, at the reference", value: () => `−${fig.fd(100)}`, tone: "bad" },
            { label: (x) => `Board fee, ${fig.pct(x.cfg.board.posterFeePct)} of the goods`, value: (x) => `−${fig.fd(per100(x).fee)}`, tone: "bad" },
          ],
          { label: "Kept", value: (x) => fig.fd(per100(x).kept), tone: "accent" },
          "A warehouse load, per 100 FD of haul",
        ),
      },
    ),
    show("dealer.fold.facilities", "This is Facilities, on the Dealer. It shows each kind's price, its weekly upkeep and how many are left in the world. Under each one you'll see the three cities where it would ship the most today.", {
      open: go.to("dealer.fold.facilities"),
      notHere: "This would be Facilities, on the Dealer. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
      mood: "point",
    }),
    show(
      "dealer.facility",
      (x) => {
        const t = Object.values(x.cfg.facilities.types).map((k) => k.upkeepPerWeekFd);
        const tiers = x.cfg.token.staking.facilityTiers;
        const stake = x.cfg.token.staking.enabled && tiers.length ? ` The more FD you stake, the more you can own, up to ${x.cfg.facilities.maxPerCompany}.` : "";
        return `This button opens one in that city. The price, plus ${fig.pct(x.cfg.costs.salesTax.pct)} sales tax, comes out of your cash. After that you pay ${fig.fd(Math.min(...t))} to ${fig.fd(Math.max(...t))} FD a week in upkeep, whether its loads move or not.${stake} I'll ask you once before anything is final.`;
      },
      {
        open: go.to("dealer.facility"),
        notHere: "This would be a city's button under a facility on the Dealer. It's there as long as that kind isn't sold out. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
      },
    ),
    say((x) => `If nobody books a load before its pickup closes, the load is lost and its goods don't sell. You get nothing for it. Watch out for crowds, too. The facilities in a city can ship only ${fig.pct(x.cfg.facilities.maxPlayerShareOfHub)} of its freight. Past that, every facility there ships less, so each owner earns less.`),
    ask("Nobody books your warehouse's load before its pickup closes. What do you get for the goods?", [
      right("Nothing. The load is lost and the goods don't sell.", "Right. Your goods only sell if a carrier wants to haul them, so pick a city with good lanes. And don't make the rules on who can haul so strict that nobody qualifies."),
      wrong("The market buys them anyway, a little late.", "The market only buys goods that get delivered. No delivery, no sale."),
      wrong("The game hauls it at the posted pay.", "Nobody steps in to save it. If a load isn't booked in time, it's lost, goods and all."),
    ]),
  ],
});
