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
    summary: "The yard where your fleet parks and how to make it bigger, extra trailer space, and the four upgrades you can put on a truck, with what each one costs and saves.",
    level: "game",
    body: [
      p(
        `A fleet needs a place to park and trucks that cost less to run. This article covers both: the ${term("yard", "yard")} at your home hub, and the four upgrades you can put on a truck. You buy all of them on the Business screen${yardsDay > 0 ? `, which opens on day ${num(yardsDay)}` : ""}.`,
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
      p(`Every company starts out without a yard, with just a few spaces at the hub. You buy a yard instead of renting it, and it comes in two sizes:`),
      table(
        ["", "Price", "Bond held", "Tractors", "Trailers"],
        [
          yardRow("No yard", null, null, cat.trucksWithoutYard, y.none.trailers),
          yardRow("Small yard", it.yardSmall.priceFd, it.yardSmall.bondFd, it.yardSmall.trucks, y.small.trailers),
          yardRow("Large yard", it.yardLarge.priceFd, it.yardLarge.bondFd, it.yardLarge.trucks, y.large.trailers),
        ],
        `These are prices at a price index of 1, before sales tax. "Tractors" counts every truck you run or have on order, including parked ones.`,
      ),
      p(
        `The tractor count is one of the limits on your fleet, and ${link("fleet-scale", "Fleet size and scale")} compares it with the others. The trailer count is how many trailers you can own, whether they're hooked to a truck or waiting.`,
      ),
      h3("What you pay"),
      list([
        `<b>The price</b> comes out of your cash and leaves the game: ${pct(split.burn)} of it is destroyed, and the rest goes to the game's treasury and reserve. You don't get that money back.${tax.enabled ? ` You also pay a sales tax of ${pct(tax.pct)} on top.` : ""}`,
        `<b>The ${term("yard-bond", "bond")}</b> is different. It's still your money, but it's set aside while you own the yard. You can't spend it, and you get it back when you sell the yard.`,
        `<b>Moving up</b> from a small yard to a large one costs the large yard's full price, and you add enough to bring the bond up to the large yard's.`,
      ]),
      h3("The price index"),
      p(
        `Every price on the Business screen moves with freight rates. The game takes the average rate loads went for over the last four weeks and divides it by a base of ${fd(cat.indexBaseRate, 2)} a mile. The result, which always stays between ${num(ixLo, 1)} and ${num(ixHi, 1)}, is the ${term("price-index", "price index")}. When freight pays well, yards and upgrades cost more. When it pays badly, they cost less. Bonds don't change with it.`,
      ),
      h3("More trailer space"),
      p(
        `Once you have a yard, you can add room for ${num(y.spacePerPurchase)} more trailers at a time, at ${fd(it.trailerSpace.priceFd)} each time before the index, up to ${num(y.maxExtraSpace)} extra in all. If you keep spare trailers, a truck can swap a van for a reefer at home, and you don't have to rent one. ${link("trailers-and-the-yard", "Trailers and the yard")} has the rest.`,
      ),
      h3("Selling a yard"),
      p(
        `A yard can't move, so you can only sell it to a carrier that has the same home hub and doesn't have a yard. You set an asking price, and the yard is yours until someone buys it. The market keeps ${pct(cfg.usedMarket.feePct)} of the price. The buyer puts up the bond from then on, and you get yours back. First, though, you have to sell down to what fits without a yard: ${num(y.none.tractors)} tractors and ${num(y.none.trailers)} trailers.`,
      ),
      julia(`A yard is the first thing in this game that's yours and doesn't move. I'm unreasonably fond of them.`, "proud"),
      h2("Truck upgrades"),
      p(`You can put each upgrade on a truck once, and only on a truck you own. You can't upgrade a truck you lease, whether it's from the game's lessor or from another player.`),
      table(
        ["Upgrade", "Price", "What it does"],
        [
          [`${term("apu", "APU")}`, fd(it.apu.priceFd), `Cuts the truck's idling fuel in half. A truck idles every day it sits with a driver and every night it rests on the road. Without an APU, that burns ${gal(idle)} a day.`],
          ["Aero kit", fd(it.aero.priceFd), "Cuts the fuel the truck burns on the road by a few percent, on every mile."],
          ["Premium tires", fd(it.tires.priceFd), "Cuts the truck's maintenance bill per mile by a fifth."],
          ["Sleeper upgrade", fd(it.sleeper.priceFd), `Cuts the driver's per diem (a daily allowance) in half when the truck lays over away from home. Without the upgrade, it's ${fd(perDiem)} a day.`],
        ],
        `These are prices at a price index of 1, before sales tax.`,
      ),
      p(
        `Upgrades pay for themselves slowly, and only on trucks that work. The aero kit and the tires save you money on miles, the APU on nights, and the sleeper on layovers. A truck that sits at home most of the week won't earn much back from any of them.`,
      ),
      example({
        title: `An APU on a truck that idles or rests ${num(nights)} nights a week`,
        lines: [
          { say: `Diesel saved per night: half of ${gal(idle)}`, fig: gal(idle * 0.5) },
          { say: `Nights per week`, fig: num(nights), op: "×" },
          { say: `At ${fd(cfg.fuel.baseFd, 2)} per gallon`, fig: fd(savedFd), op: "=" },
          { say: `The APU with sales tax`, fig: fd(apuFd) },
        ],
        result: { say: "Weeks to pay for itself", fig: num(weeks), op: "=" },
        note: `This uses a price index of 1 and the base pump price. A night at a player's truck stop already cuts idling to ${pct(stopIdle)} of the usual, so an APU saves less on a truck that sleeps there.`,
      }),
      inLanes({ screen: "More › Business", control: "the yard's next step; Upgrades › a truck" }, [
        p(
          `The Business screen opens with a picture of your place and a line on who's home and who's out. Under that, one card offers the yard's next step, with what you'd get, the full cost and a single button. The upgrades card opens on the truck whose next upgrade would pay for itself soonest. Tap the chips above it to pick another truck. Each upgrade shows what it would save that truck in a week and how soon it would pay for itself. The game works that out from the truck's own recent miles, or from a typical week if the truck doesn't have enough history yet. If nothing would pay for itself within a year, the card says so.`,
        ),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Buy the yard when the limit is close, not before.</b> The price is gone for good, and the bond is money you can't use while you own the yard.`,
        `<b>Upgrade your busiest trucks first.</b> The payback time on the screen comes from how much each truck really works, so the busy ones are already at the top.`,
        `<b>Watch the index.</b> When freight pays well, everything on the Business screen costs more. A quiet month is a cheaper month to buy.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Counting the bond as spent.</b> You get it back when you sell the yard.`,
        `<b>Counting the price as an investment.</b> You don't get it back. You only get what a buyer is willing to pay.`,
        `<b>Putting a sleeper upgrade on a truck that's home every night.</b> It cuts the per diem in half, and that truck doesn't have one to cut.`,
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
