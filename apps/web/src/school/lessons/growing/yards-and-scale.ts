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
  aim: "Know which limit stops your next truck, what a yard costs and gives back, and which upgrades pay.",
  minutes: 4,
  wiki: "yards-and-upgrades",
  steps: [
    say(
      (x) =>
        `How many trucks you may run is the smallest of a few limits: your yard, your stake, your operations managers, and the company limit of ${x.cfg.company.maxTrucks}. Trucks on order count too. The first one you meet is the one that counts.`,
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
    show("dealer.fold.limits", "Your yard and truck limits, on the Dealer: how many trucks you may run now, which limit sets it, and the one you'd meet next. It turns amber when you're at the limit.", {
      open: go.fold("market", "dealer.fold.limits"),
      notHere: "This would be your yard and truck limits, folded on the Dealer; at the limit it stands open on its own. The Dealer opens the moment you can afford your first truck, or when I bring it up.",
      mood: "point",
    }),
    show(
      "business.yardNext",
      (x) =>
        `The yard's next step: what it lets you run and keep, its price, sales tax of ${fig.pct(x.cfg.costs.salesTax.pct)}, and a bond. The price leaves your cash for good. The bond is held aside, out of reach, and comes back when you sell the yard. Buy it when the limit is close, not before.`,
      {
        open: go.more("business"),
        notHere: (x) => `This would be your yard's next step, on the Business screen.${businessOpens(x)} Once your yard is as large as yards come, this card says so instead.`,
      },
    ),
    show(
      "business.yardAsk",
      (x) =>
        `A yard stays where it is, so you can sell it only to a carrier at your home city that has none. Set an asking price; the yard stays yours until one buys. The market's fee${settlementShare(x.cfg) > 0 ? " and the settlement fee take" : " takes"} ${fig.pct(x.cfg.usedMarket.feePct + settlementShare(x.cfg))}, and your bond comes back. First you sell down to what fits without a yard.`,
      {
        open: go.fold("business", "business.otherYard"),
        notHere: (x) => `Selling a yard stands under Other yard options on the Business screen, once you own one.${businessOpens(x)}`,
      },
    ),
    show(
      ["business.fit", "business.upTruck"],
      "Upgrades for a truck you own: each fits once, with what it saves that truck a week and how soon it pays for itself. They pay only on trucks that work: the aero kit and tires on miles, the APU, which halves an idle cab's fuel, on nights out, the sleeper on layovers. Start with your busiest truck.",
      {
        open: go.more("business"),
        notHere: (x) => `Upgrades stand on the Business screen for each truck you own; a leased truck isn't offered them.${businessOpens(x)}`,
      },
    ),
    say((x) => {
      const ops = x.cfg.labor.managers.ops;
      const sd = x.cfg.scaleDiscounts;
      const mgr = x.cfg.labor.managers.enabled ? `Past ${ops.requiredAbove} trucks running you'll need an operations manager, one for every ${ops.span} trucks; without one, the trucks over the line park after a notice. ` : "";
      const disc = sd.enabled ? `A fleet past ${sd.from} trucks gets a small discount on fuel, insurance and new trucks. ` : "";
      return `${mgr}${disc}Grow for the freight, not the discount: a truck that doesn't earn costs more than it saves the others.`;
    }),
    ask("Your fleet is one truck under the yard's limit, and the next yard is within your cash. When's the time to buy it?", [
      right("When a truck I can keep busy needs the room.", "That's it. Room for trucks you can't keep busy is money parked for nothing."),
      wrong("Now: the bond comes back anyway.", "The bond does; the price doesn't. It leaves the game for good, so buy the room when a truck needs it."),
      wrong("Never: a yard is pure cost.", (x) => `Past ${x.cfg.token.catalogue.trucksWithoutYard} trucks there's no way on without one, and it makes room for spare trailers too. It's a cost to time, not to dodge.`),
    ]),
  ],
});
