import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, gal, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** C8: Yards and upgrades: the yard's three sizes and its trailer space, the four upgrades a truck can take, and what they cost. */
export default (cfg: EconomyConfig) => {
  const cat = cfg.token.catalogue;
  const it = cat.items;
  const y = cfg.assets.yard;
  const tax = cfg.costs.salesTax;
  const split = cat.split;
  const [ixLo, ixHi] = cat.indexClamp;
  const yardsDay = cfg.unlockLadder.enabled ? cfg.unlockLadder.layers.businesses.afterDays : 0;
  const idle = cfg.costs.idleFuelGalPerDay;
  const perDiem = cfg.labor.driver.perDiemFd;
  const stopIdle = cfg.businesses.kinds.truckStop.idleFuelMult;

  // The worked example: an APU on a truck that idles or rests six nights a week, at the base pump price and a price index of 1.
  const nights = 6;
  const savedGal = idle * 0.5 * nights;
  const savedFd = savedGal * cfg.fuel.baseFd;
  const apuFd = it.apu.priceFd * (1 + (tax.enabled ? tax.pct : 0));
  const weeks = apuFd / savedFd;

  const yardRow = (name: string, price: number | null, bond: number | null, trucks: number, trailers: number) => [
    name,
    price === null ? "—" : fd(price),
    bond === null ? "—" : fd(bond),
    num(trucks),
    num(trailers),
  ];

  return article({
    id: "yards-and-upgrades",
    section: "growth",
    title: "Yards and upgrades",
    summary: "The yard your fleet parks in and how to grow it, extra trailer space, and the four upgrades a truck can take, with what each costs and saves.",
    level: "game",
    body: [
      p(
        `A fleet needs a place to sit and trucks that cost less to run. This article covers both: the ${term("yard", "yard")} at your home hub, and the four upgrades you can fit to a truck. All of them are bought on the Business screen${yardsDay > 0 ? `, which opens on day ${num(yardsDay)}` : ""}.`,
      ),
      fromZero(
        [
          p(
            `A real carrier's yard is a fenced lot where tractors park between runs and trailers wait to be loaded. Small carriers rent a few spaces; big ones own acres. Yard space is often what stops a small fleet from adding the next truck.`,
          ),
          p(
            `Owners also fit their trucks with gear that pays for itself over time: an auxiliary power unit that keeps the cab warm without running the engine, aerodynamic skirts and fairings, better tires, a bigger sleeper cab. Each costs money up front and saves a little every week.`,
          ),
        ],
        "Yards and truck gear",
      ),
      h2("The yard"),
      p(`Every company starts with no yard of its own: a few spaces at the hub. A yard is bought, not rented, and comes in two sizes:`),
      table(
        ["", "Price", "Bond held", "Tractors", "Trailers"],
        [
          yardRow("No yard", null, null, cat.trucksWithoutYard, y.none.trailers),
          yardRow("Small yard", it.yardSmall.priceFd, it.yardSmall.bondFd, it.yardSmall.trucks, y.small.trailers),
          yardRow("Large yard", it.yardLarge.priceFd, it.yardLarge.bondFd, it.yardLarge.trucks, y.large.trailers),
        ],
        `Prices at an index of 1, before sales tax. "Tractors" counts every truck you run or have on order, parked ones too.`,
      ),
      p(
        `The tractor count is one of your fleet's limits; ${link("fleet-scale", "Fleet size and scale")} sets it beside the others. The trailer count is how many trailers you may own, hooked or waiting.`,
      ),
      h3("What you pay"),
      list([
        `<b>The price</b> leaves your cash and leaves the game: ${pct(split.burn)} of it is destroyed, the rest goes to the game's treasury and reserve. It isn't money you get back.${tax.enabled ? ` Sales tax of ${pct(tax.pct)} comes on top.` : ""}`,
        `<b>The ${term("yard-bond", "bond")}</b> is different. It stays yours, held aside while you own the yard. You can't spend it, and it comes back when the yard is sold.`,
        `<b>Moving up</b> from a small yard to a large one costs the large yard's full price, and the bond is topped up to the large yard's.`,
      ]),
      h3("The price index"),
      p(
        `Every price on the Business screen moves with freight. The game takes the average rate loads cleared at over the last four weeks and sets it against a base of ${fd(cat.indexBaseRate, 2)} a mile. That ratio, held between ${num(ixLo, 1)} and ${num(ixHi, 1)}, is the ${term("price-index", "price index")}: when freight pays well, yards and upgrades cost more, and when it pays badly, they cost less. Bonds don't move with it.`,
      ),
      h3("More trailer space"),
      p(
        `Once you have a yard you can add room for ${num(y.spacePerPurchase)} more trailers at a time, at ${fd(it.trailerSpace.priceFd)} each time before the index, up to ${num(y.maxExtraSpace)} extra in all. Spare trailers are how a truck swaps a van for a reefer at home without renting one. ${link("trailers-and-the-yard", "Trailers and the yard")} has the rest.`,
      ),
      h3("Selling a yard"),
      p(
        `A yard stays where it is, so it can only be sold to a carrier based at the same home hub that has no yard. You set an asking price; it stays yours until someone buys. The market keeps ${pct(cfg.usedMarket.feePct)} of the price, and the buyer takes over the bond while yours comes back to you. You must first sell down to what fits without a yard: ${num(y.none.tractors)} tractors and ${num(y.none.trailers)} trailers.`,
      ),
      julia(`A yard is the first thing in this game that's yours and doesn't move. I'm unreasonably fond of them.`, "proud"),
      h2("Truck upgrades"),
      p(`Each truck can take each upgrade once, and only a truck you own takes them. A truck you lease, from the game's lessor or from another player, isn't offered.`),
      table(
        ["Upgrade", "Price", "What it does"],
        [
          [`${term("apu", "APU")}`, fd(it.apu.priceFd), `Halves the diesel the truck burns idling: every day it sits crewed and every night it rests on the road. Idling burns ${gal(idle)} a day without one.`],
          ["Aero kit", fd(it.aero.priceFd), "Cuts the fuel the truck burns on the road by a few percent, on every mile."],
          ["Premium tires", fd(it.tires.priceFd), "Cuts the truck's maintenance bill per mile by a fifth."],
          ["Sleeper upgrade", fd(it.sleeper.priceFd), `Halves the per diem when the truck lays over away from home: ${fd(perDiem)} a day without one.`],
        ],
        `Prices at an index of 1, before sales tax.`,
      ),
      p(
        `Upgrades pay back slowly, and only on trucks that work. The aero kit and the tires pay on miles; the APU pays on nights; the sleeper pays on layovers. A truck that sits at home most of the week earns little back from any of them.`,
      ),
      example({
        title: `An APU on a truck that idles or rests ${num(nights)} nights a week`,
        lines: [
          { say: `Diesel saved a night: half of ${gal(idle)}`, fig: gal(idle * 0.5) },
          { say: `Nights a week`, fig: num(nights), op: "×" },
          { say: `At ${fd(cfg.fuel.baseFd, 2)} a gallon`, fig: fd(savedFd), op: "=" },
          { say: `The APU with sales tax`, fig: fd(apuFd) },
        ],
        result: { say: "Weeks to pay for itself", fig: num(weeks), op: "=" },
        note: `At an index of 1 and the base pump price. A night at a player's truck stop already cuts idling to ${pct(stopIdle)}, so an APU saves less on a truck that sleeps there.`,
      }),
      inLanes({ screen: "More › Business", control: "the yard's next step; Upgrades › a truck" }, [
        p(
          `The Business screen opens with a picture of your place and a line on who's home and who's out. Under it, one card offers the yard's next step, what it brings and its full cost, with a single button. The upgrades card opens on the truck whose next upgrade pays back soonest; chips above it pick another. Each upgrade shows what it would save that truck a week and how soon it pays for itself, worked out from the truck's own recent miles, or from a usual week while it has too little history. When nothing would pay back inside a year, the card says so.`,
        ),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Buy the yard when the limit is close, not before.</b> Its price is gone for good; the bond is money you can't use while you own it.`,
        `<b>Upgrade your busiest trucks first.</b> The screen's payback figure comes from each truck's own weeks, so it already puts the ones that work at the top.`,
        `<b>Watch the index.</b> When freight pays well, everything on the Business screen costs more. A quiet month is a cheaper month to buy.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Counting the bond as spent.</b> It comes back when the yard is sold.`,
        `<b>Counting the price as an investment.</b> It doesn't come back. Only what a buyer will pay does.`,
        `<b>Fitting a sleeper to a truck that's home every night.</b> It halves a bill that truck doesn't pay.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("fleet-scale", "Fleet size and scale")}.`,
        `Alongside: ${link("trailers-and-the-yard", "Trailers and the yard")}, ${link("hours-and-nights", "Hours and nights")}, ${link("fuel", "Fuel")}.`,
        `Next: ${link("businesses", "Businesses")}.`,
      ]),
    ],
  });
};
