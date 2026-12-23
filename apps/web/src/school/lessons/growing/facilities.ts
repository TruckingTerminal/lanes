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
  aim: "Know how a facility's freight pays you, what it costs to keep, and what makes its goods go unsold.",
  minutes: 3,
  wiki: "facilities",
  steps: [
    say((x) => `Most companies haul other people's freight. A facility makes its own: a warehouse, a cold store or a factory in ${x.cfg.freight.openMap.enabled ? "an open" : "a"} city ships loads every round. When a load arrives, the market buys the goods. You pay whoever hauled them and keep the difference. Suddenly you're the one hoping a carrier shows up.`, {
      mood: "wave",
      picture: flow(["Your facility", "A carrier", "The market"], ["posts a load", "delivers"], "The goods pay you; you pay the haul"),
    }),
    say(
      (x) => {
        const [lo, hi] = lift(x);
        return `The goods sell for ${lo === hi ? fig.pct(lo) : `${fig.pct(lo)} to ${fig.pct(hi)}`} more than the haul pays at the lane's reference rate. Out of that come the carrier's pay and the board's fee of ${fig.pct(x.cfg.board.posterFeePct)} of the goods. A load booked near its ceiling can leave nothing, or less.`;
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
    show("dealer.fold.facilities", "Facilities, on the Dealer: each kind's price, its weekly upkeep and how many are left in the world. Under each, the three cities where it would ship most today.", {
      open: go.to("dealer.fold.facilities"),
      notHere: "This would be Facilities, folded on the Dealer. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      mood: "point",
    }),
    show(
      "dealer.facility",
      (x) => {
        const t = Object.values(x.cfg.facilities.types).map((k) => k.upkeepPerWeekFd);
        const tiers = x.cfg.token.staking.facilityTiers;
        const stake = x.cfg.token.staking.enabled && tiers.length ? ` How many you may own rises with your stake, to ${x.cfg.facilities.maxPerCompany} at most.` : "";
        return `This opens one in that city. The price, with sales tax of ${fig.pct(x.cfg.costs.salesTax.pct)}, leaves your cash, and upkeep of ${fig.fd(Math.min(...t))} to ${fig.fd(Math.max(...t))} FD a week runs whether its loads move or not.${stake} I ask once before anything is final.`;
      },
      {
        open: go.to("dealer.facility"),
        notHere: "This would be a city's button under a facility on the Dealer. It stands while that kind has some left in the world. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      },
    ),
    say((x) => `A load nobody books before its pickup closes is lost, and its goods go unsold: no pay at all. And a city's facilities may take only ${fig.pct(x.cfg.facilities.maxPlayerShareOfHub)} of its freight. Past that, every facility there ships less. A crowded city pays each owner less.`),
    ask("Nobody books your warehouse's load before its pickup closes. What do the goods bring?", [
      right("Nothing: the load is lost and the goods go unsold.", "Right. Freight carriers want to haul is freight that sells, so pick the city for its lanes, and don't make who may haul it so strict that nobody can."),
      wrong("The market buys them anyway, a little late.", "The market buys on delivery only. No delivery, no sale."),
      wrong("The game hauls it at the posted pay.", "Nobody steps in. A load that isn't booked in time is lost, goods and all."),
    ]),
  ],
});
