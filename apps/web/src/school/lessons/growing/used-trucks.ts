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
  aim: "Buy a used truck knowing what its figures say, and sell one knowing what you get and what you give up.",
  minutes: 4,
  wiki: "the-used-market",
  steps: [
    say(
      (x) => {
        const d = x.cfg.depreciation;
        const a = x.cfg.assets;
        return a.enabled
          ? `A used truck's value falls with the life it has used, by its miles toward ${fig.n(a.tractor.lifeMi)} or by its rebuilds, and ${fig.pct(d.perYear)} a year with age, never under scrap at ${fig.pct(a.tractor.scrapShare)} of new. Wear then takes up to ${fig.pct(d.conditionWeight)} off. It's set against what the truck costs new today, so a scarce month lifts used prices too.`
          : `A used truck's value falls with its miles toward ${fig.n(d.lifetimeMiles)}, and ${fig.pct(d.perYear)} a year with age, never under ${fig.pct(d.floorPct)} of new. Wear then takes up to ${fig.pct(d.conditionWeight)} off. It's set against what the truck costs new today, so a scarce month lifts used prices too.`;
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
        `The Listed floor: trucks ${x.cfg.population.humansOnly.enabled ? "other players" : "other companies, players and the game's own,"} have put up for sale, and the odd one a lender took back. Each shows its miles, its condition and the town it stands in. You buy it today, where it stands, with sales tax of ${fig.pct(x.cfg.costs.salesTax.pct)} on top.`,
      {
        open: go.to("dealer.floor.listing"),
        notHere: "This would be the Dealer's Listed floor: used trucks other companies are selling. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
        mood: "point",
      },
    ),
    say("Read a listing as you'd read a stranger's car. Its condition tells you about fuel, upkeep and breakdowns. Its miles tell you how long it has left. And a truck in a town far from your freight starts its life with you on an empty run."),
    show(
      "truck.sell",
      (x) =>
        `Sell lists a truck you own at its value. Its price drops each week to a floor, where it comes off sale. ${fees(x)} ${fig.pct(feeShare(x))} of it. While listed it doesn't work, its driver steps down, and once it has stood ${x.cfg.costs.idleFeeAfterDays} days unused it pays the idle fee. A sale is final.`,
      {
        open: go.to("truck.sell"),
        notHere: "Sell stands on the card of a truck you own while it's idle or parked, as long as you run another truck: a company can't sell its last one. Come back when you have two and one stands still.",
      },
    ),
    show("truck.offSale", "Changed your mind before anyone bought it? Take it off sale here. The truck comes back to you, parked, and its driver sits down in it again if they're free. No fee for asking.", {
      open: go.to("truck.offSale"),
      notHere: "Take off sale stands on the card of a truck you've listed for sale. None of yours is listed now, so there's nothing to take back.",
    }),
    say((x) =>
      x.cfg.equipmentFinance.lenderHoldsTruck
        ? "A truck with a loan on it can be sold, but what it brings pays the loan first, so its floor must cover what's owed. Selling a truck to raise cash is a last step, not a first one: it ends that truck's earnings with it."
        : "Selling a truck to raise cash is a last step, not a first one: it ends that truck's earnings with it.",
    ),
    ask("A buyer takes your listed truck at its asking price. What reaches you?", [
      right("The price, less the fees and anything a loan on it still owes.", (x) => `Right. ${fees(x)} ${fig.pct(feeShare(x))}, gone for good, and a loan on the truck is paid from the sale first.`),
      wrong("The whole asking price.", (x) => `I wish. ${fees(x)} ${fig.pct(feeShare(x))} of every sale; the seller gets what's left.`),
      wrong("The price, paid out over the next few weeks.", "A sale settles in one go, the day the buyer takes the truck. The waiting is all before that, while the price steps down."),
    ]),
  ],
});
