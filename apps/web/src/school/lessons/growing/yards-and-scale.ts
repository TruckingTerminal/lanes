import { layerOpen, settlementShare } from "@lanes/engine";
import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** The Business screen's own words for when it opens (the unlock ladder's businesses layer), for a not-here line. */
const businessOpens = (x: Ctx): string => {
  const l = x.cfg.unlockLadder;
  if (x.w && layerOpen(x.w, "businesses")) return "";
  return l.enabled || l.beta.enabled ? ` The Business screen opens on day ${l.layers.businesses.afterDays} of the world.` : " The Business screen is under More.";
};

/**
 * 7.5: the limits on a fleet, the yard that lifts the first of them, selling a yard, and the upgrades a truck takes. No do
 * step: a yard and an upgrade spend money that doesn't come back. Figures from x.cfg.
 */
export const YARDS_AND_SCALE = lesson({
  id: "yards-and-scale",
  course: "growing",
  title: "Yards and scale",
  aim: "Know which limit is stopping your next truck, what a yard costs and gives you back, and which upgrades pay off.",
  minutes: 4,
  wiki: "yards-and-upgrades",
  steps: [
    say(
      (x) =>
        `A few things limit how many trucks you can run: your yard, your stake, your operations managers, and the company limit of ${x.cfg.company.maxTrucks}. Whichever one is lowest is the one that applies. Trucks you've ordered count too, even before they show up.`,
      {
        mood: "wave",
        picture: worked(
          [
            { label: "No yard", value: (x) => `${x.cfg.token.catalogue.trucksWithoutYard} trucks` },
            { label: "Small yard", value: (x) => `${x.cfg.token.catalogue.items.yardSmall.trucks} trucks` },
            { label: "Large yard", value: (x) => `${x.cfg.token.catalogue.items.yardLarge.trucks} trucks` },
          ],
          { label: "Any company", value: (x) => `${x.cfg.company.maxTrucks} at most`, tone: "accent" },
          "What a yard lets you run",
        ),
      },
    ),
    show("dealer.fold.limits", "Your yard and truck limits are here on the Dealer. You can see how many trucks you can run now, which limit is holding you there, and which one you'd hit next. It turns amber when you're at the limit.", {
      open: go.fold("market", "dealer.fold.limits"),
      notHere: "This would be your yard and truck limits, on the Dealer. When you're at the limit, it opens by itself. The Dealer opens as soon as you can afford your first truck, or when I bring it up.",
      mood: "point",
    }),
    show(
      "business.yardNext",
      (x) =>
        `This is the next yard up. It shows how many trucks and trailers you could keep, the price, ${fig.pct(x.cfg.costs.salesTax.pct)} sales tax, and a bond. You don't get the price back. The bond is only held: you can't use that money until you sell the yard, and then it comes back. Buy when you're close to the limit, not before.`,
      {
        open: go.more("business"),
        notHere: (x) => `This would be the next yard up, on the Business screen.${businessOpens(x)} Once you have the largest yard there is, this card tells you that instead.`,
      },
    ),
    show(
      "business.yardAsk",
      (x) =>
        `A yard can't move, so you can only sell it to a carrier based in your home city that doesn't have one. You set the price, and the yard stays yours until someone buys. The market's fee${settlementShare(x.cfg) > 0 ? " and the settlement fee take" : " takes"} ${fig.pct(x.cfg.usedMarket.feePct + settlementShare(x.cfg))}, and your bond comes back. First, sell trucks and trailers until you fit without a yard.`,
      {
        open: go.fold("business", "business.otherYard"),
        notHere: (x) => `You can sell a yard under Other yard options on the Business screen, once you own one.${businessOpens(x)}`,
      },
    ),
    show(
      ["business.fit", "business.upTruck"],
      "These are upgrades for trucks you own. Each one fits once. You'll see what it saves a week and how soon it pays off. The aero kit and tires save on miles, the APU halves idling fuel on nights out, and the sleeper saves on layovers. They only pay off on trucks that work, so start with your busiest.",
      {
        open: go.more("business"),
        notHere: (x) => `Upgrades are on the Business screen, for each truck you own. You can't upgrade a leased truck.${businessOpens(x)}`,
      },
    ),
    say((x) => {
      const ops = x.cfg.labor.managers.ops;
      const sd = x.cfg.scaleDiscounts;
      const mgr = x.cfg.labor.managers.enabled ? `Past ${ops.requiredAbove} trucks, you need an operations manager for every ${ops.span}. Without one, you get a notice, and then the extra trucks are parked. ` : "";
      const disc = sd.enabled ? `Past ${sd.from} trucks, fuel, insurance and new trucks cost a little less. ` : "";
      return `${mgr}${disc}Grow because you have the freight, not for the discount. A truck that doesn't earn costs more than it saves on the others.`;
    }),
    ask("You're one truck under your yard's limit, and you have the cash for the next yard. When should you buy it?", [
      right("When I have a truck to add and can keep it busy.", "That's it. If you can't keep more trucks busy, you're paying for empty parking spots."),
      wrong("Now. The bond comes back anyway.", "The bond comes back, but the price doesn't. That money is gone for good, so buy the room when a truck needs it."),
      wrong("Never. A yard is pure cost.", (x) => `You can't go past ${x.cfg.token.catalogue.trucksWithoutYard} trucks without one, and it gives you room for spare trailers too. The trick is to buy it at the right time, not to avoid it.`),
    ]),
  ],
});
