import { layerOpen, settlementShare } from "@lanes/engine";
import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** When the Business screen opens (the unlock ladder's businesses layer), for a not-here line. */
const opens = (x: Ctx): string => {
  const l = x.cfg.unlockLadder;
  if (x.w && layerOpen(x.w, "businesses")) return "";
  return l.enabled || l.beta.enabled ? ` The Business screen opens on day ${l.layers.businesses.afterDays} of the world.` : " The Business screen is under More.";
};

/**
 * 7.6: owning a business that serves other carriers: what each costs before it earns, building a truck stop, and pricing
 * what you own. No do step: building spends money that doesn't come back and binds you to weekly upkeep. Figures from x.cfg.
 */
export const BUSINESSES = lesson({
  id: "businesses",
  course: "growing",
  title: "Businesses",
  aim: "Know what a shop, a fuel station, a truck stop or a dealership costs before it earns anything, and how to price one.",
  minutes: 5,
  wiki: "businesses",
  steps: [
    say(
      (x) =>
        `Every carrier needs repairs, fuel, a place to sleep and, sooner or later, a truck. You can own the place that sells them: a shop, a fuel station, a truck stop or a dealership, up to ${x.cfg.businesses.maxPerCompany} in all. Each has a price that's gone for good, a bond that's held while you own it, and upkeep every week.`,
      {
        mood: "wave",
        picture: worked(
          [
            { label: "Shop", value: (x) => `${fig.fd(x.cfg.businesses.kinds.shop.upkeepPerWeekFd)} FD` },
            { label: "Fuel station", value: (x) => `${fig.fd(x.cfg.businesses.kinds.fuelStation.upkeepPerWeekFd)} FD` },
            { label: "Truck stop", value: (x) => `${fig.fd(x.cfg.businesses.kinds.truckStop.upkeepPerWeekFd)} FD` },
            { label: "Dealership", value: (x) => `${fig.fd(x.cfg.businesses.kinds.dealership.upkeepPerWeekFd)} FD` },
          ],
          undefined,
          "Weekly upkeep, sales or no sales",
        ),
      },
    ),
    say(
      (x) => {
        const k = x.cfg.businesses.kinds;
        return `A business has to cover its upkeep before it earns anything. A shop at list price keeps ${fig.pct(1 - k.shop.partsShare)} of each job, so it needs ${fig.fd(k.shop.upkeepPerWeekFd / (1 - k.shop.partsShare))} FD of work a week to break even. A fuel station keeps ${fig.pct(k.fuelStation.marginPct)} of each sale, so it needs ${fig.fd(k.fuelStation.upkeepPerWeekFd / k.fuelStation.marginPct)} FD in weekly sales. That only stops the loss. Earning back the price comes after.`;
      },
      {
        picture: worked(
          [
            { label: "Shop's upkeep", value: (x) => `${fig.fd(x.cfg.businesses.kinds.shop.upkeepPerWeekFd)} FD`, tone: "bad" },
            { label: "Kept of each job, at list", value: (x) => fig.pct(1 - x.cfg.businesses.kinds.shop.partsShare) },
          ],
          { label: "Work per week to cover it", value: (x) => `${fig.fd(x.cfg.businesses.kinds.shop.upkeepPerWeekFd / (1 - x.cfg.businesses.kinds.shop.partsShare))} FD`, tone: "accent" },
          "A shop's week, before its price",
        ),
      },
    ),
    show(
      "business.sites",
      (x) =>
        `Truck stops go on sites along the interstates near a city, and the busiest are listed first. A busy site costs more, up to ${x.cfg.businesses.sites.priceRange[1]} times the list price, because more trucks pass it. A cheap site is cheap for a reason, so buy where the freight is.`,
      {
        open: go.more("business"),
        notHere: (x) => `This would be the list of sites near a city, on the Business screen.${opens(x)} If a city has no interstate site nearby, the list is empty.`,
        mood: "point",
      },
    ),
    show(
      "business.build",
      (x) =>
        `Build buys a truck stop on the site. The price and the sales tax leave your cash for good. The bond is held while you own it, and upkeep runs every week whether trucks stop or not. You can sell it later at your asking price, minus ${fig.pct(x.cfg.usedMarket.feePct + settlementShare(x.cfg))} in fees.`,
      {
        open: go.fold("business", "business.sites"),
        notHere: (x) =>
          `Build is on a site that's for sale, under the sites near a city on the Business screen. Only the busiest ${fig.n(x.cfg.businesses.sites.openAtStart)} sites are for sale at first. More open up as fleets grow and stops get built.${opens(x)}`,
      },
    ),
    show(
      "business.markupSet",
      (x) => {
        const k = x.cfg.businesses.kinds;
        return `This slider sets prices at a shop or dealership you own. A shop charges ${fig.pct(k.shop.markupRange[0])} to ${fig.pct(k.shop.markupRange[1])} of list. Other carriers with work in the city go to its cheapest shop, and your own trucks pay only for parts. A dealership sells new trucks at ${fig.pct(k.dealership.markupRange[0])} to ${fig.pct(k.dealership.markupRange[1])} of list. Every point you cut comes out of your margin.`;
      },
      {
        open: go.more("business"),
        notHere: (x) => `This would be the price on a shop or dealership you own, on the Business screen. It shows up once you own one.${opens(x)}`,
      },
    ),
    show(
      "business.parkingSet",
      (x) => {
        const p = x.cfg.businesses.parking;
        return `This sets the price of parking at your truck stop, from ${fig.fd(p.priceRange[0])} to ${fig.fd(p.priceRange[1])} FD a night. Each night a truck parks there, its company pays your price. Your own trucks park for free. A truck resting there burns only ${fig.pct(x.cfg.businesses.kinds.truckStop.idleFuelMult)} of its usual idle fuel, and that saving is what the company is paying for.`;
      },
      {
        open: go.more("business"),
        notHere: (x) => `This would be the parking price on a truck stop you own, on the Business screen. It shows up once you own one.${opens(x)}`,
      },
    ),
    show(
      "business.addSpaces",
      (x) => {
        const p = x.cfg.businesses.parking;
        return `This adds spaces to your truck stop, ${p.spacesPerPurchase} at a time. Each space costs ${fig.fd(p.spacePriceFd)} FD before prices move. The money leaves your cash right away. Add spaces when you're filling up at night, not before.`;
      },
      {
        open: go.fold("business", "business.more"),
        notHere: (x) => `Add spaces is under More on a truck stop you own, on the Business screen. It shows up once you own one.${opens(x)}`,
      },
    ),
    ask("You open a shop in a city where few trucks break down. What happens to its upkeep in a quiet week?", [
      right("It's due anyway, every week.", "Right. Upkeep doesn't wait for customers, so look at the traffic before you look at the price tag."),
      wrong("It's waived until the shop earns.", "Nobody waives it. Upkeep leaves your cash every week, busy or quiet."),
      wrong("It comes out of the bond.", "The bond stays where it is, and you get it back when you sell. Upkeep comes out of your cash every week."),
    ]),
  ],
});
