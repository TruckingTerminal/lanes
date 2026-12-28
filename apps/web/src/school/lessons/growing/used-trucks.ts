import { settlementShare } from "@lanes/engine";
import { ask, bars, fig, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/** What a sale gives up: the market's fee and, while it's on, the settlement fee, as the Sell confirm says them (confirmspecs.ts sell). */
const feeShare = (x: Ctx): number => x.cfg.usedMarket.feePct + settlementShare(x.cfg);
const fees = (x: Ctx): string => (settlementShare(x.cfg) > 0 ? "The market's fee and the settlement fee take" : "The market's fee takes");

/**
 * 7.3: used trucks between companies: what sets a used truck's value, buying a listing, and listing your own. No do step:
 * a purchase spends and a sale, once a buyer takes it, can't be undone. Figures from x.cfg.
 */
export const USED_TRUCKS = lesson({
  id: "used-trucks",
  course: "growing",
  title: "Used trucks",
  aim: "Buy a used truck knowing what its numbers mean, and sell one knowing what you'll get and what you'll give up.",
  minutes: 4,
  wiki: "the-used-market",
  steps: [
    say(
      (x) => {
        const d = x.cfg.depreciation;
        const a = x.cfg.assets;
        return a.enabled
          ? `A used truck loses value as it uses up its life: its miles toward ${fig.n(a.tractor.lifeMi)}, or its rebuilds. Age takes another ${fig.pct(d.perYear)} a year, but the value never drops below scrap, ${fig.pct(a.tractor.scrapShare)} of new. Then wear takes off up to ${fig.pct(d.conditionWeight)}. It all starts from today's new price, so when trucks are scarce, used ones cost more too.`
          : `A used truck loses value as its miles climb toward ${fig.n(d.lifetimeMiles)}. It loses another ${fig.pct(d.perYear)} a year with age, but never drops below ${fig.pct(d.floorPct)} of new. Then wear takes off up to ${fig.pct(d.conditionWeight)}. It all starts from today's new price, so when trucks are scarce, used ones cost more too.`;
      },
      {
        mood: "wave",
        picture: bars(
          [
            { label: "New", value: 1, tone: "good" },
            { label: (x) => `${fig.n((x.cfg.assets.enabled ? x.cfg.assets.tractor.lifeMi : x.cfg.depreciation.lifetimeMiles) / 2)} mi`, value: (x) => Math.max(0.5, x.cfg.assets.enabled ? x.cfg.assets.tractor.scrapShare : x.cfg.depreciation.floorPct), tone: "plain" },
            { label: (x) => `${fig.n(x.cfg.assets.enabled ? x.cfg.assets.tractor.lifeMi : x.cfg.depreciation.lifetimeMiles)} mi`, value: (x) => (x.cfg.assets.enabled ? x.cfg.assets.tractor.scrapShare : x.cfg.depreciation.floorPct), tone: "bad" },
          ],
          "A tractor's value by miles alone, before age and wear",
        ),
      },
    ),
    show(
      "dealer.floor.listing",
      (x) =>
        `This is the Listed floor. These are trucks that ${x.cfg.population.humansOnly.enabled ? "other players" : "other companies, players and the game's own,"} have put up for sale, plus a few that a lender took back. Each one shows its miles, its condition and the town where it's parked. It's yours the day you buy it, right where it is, with ${fig.pct(x.cfg.costs.salesTax.pct)} sales tax on top.`,
      {
        open: go.to("dealer.floor.listing"),
        notHere: "This would be the Dealer's Listed floor, where other companies sell their used trucks. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
        mood: "point",
      },
    ),
    say("Read a listing the way you'd look over a stranger's car. The condition tells you about fuel, upkeep and breakdowns. The miles tell you how long the truck has left. And check the town. If the truck is far from your freight, its first trip for you will be an empty one."),
    show(
      "truck.sell",
      (x) =>
        `Sell lists a truck you own at its current value. The price drops weekly to a floor, and then the truck comes off sale. ${fees(x)} ${fig.pct(feeShare(x))} of the price. A listed truck can't work, its driver gets out, and after ${x.cfg.costs.idleFeeAfterDays} days unused it costs you the idle fee. A sale is final.`,
      {
        open: go.to("truck.sell"),
        notHere: "Sell is on the card of a truck you own while it's idle or parked, as long as you run another truck too. A company can't sell its last one. Come back when you have two and one of them is sitting.",
      },
    ),
    show("truck.offSale", "Did you change your mind before anyone bought it? Take it off sale here. You get the truck back, parked, and its driver climbs back in if they're free. There's no charge for changing your mind.", {
      open: go.to("truck.offSale"),
      notHere: "Take off sale is on the card of a truck you've listed for sale. You don't have one listed now, so there's nothing to take back.",
    }),
    say((x) =>
      x.cfg.equipmentFinance.lenderHoldsTruck
        ? "You can sell a truck that has a loan on it, but the money pays off the loan first. So the price can't drop below what it takes to pay that loan off. Selling a truck to raise cash should be your last move, not your first, because you also lose everything that truck would have earned."
        : "Selling a truck to raise cash should be your last move, not your first, because you also lose everything that truck would have earned.",
    ),
    ask("A buyer takes your listed truck at its asking price. How much of that do you get?", [
      right("The price, less the fees and whatever I still owe on its loan.", (x) => `Right. ${fees(x)} ${fig.pct(feeShare(x))}, and you don't get that back. If there's a loan on the truck, the sale pays it off first.`),
      wrong("The whole asking price.", (x) => `I wish. ${fees(x)} ${fig.pct(feeShare(x))} of every sale, and the seller gets what's left.`),
      wrong("The price, paid out over the next few weeks.", "You get paid all at once, the day the buyer takes the truck. The waiting comes before that, while the price drops week by week."),
    ]),
  ],
});
