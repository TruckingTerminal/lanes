import type { EconomyConfig } from "@lanes/config";
import { article, bars, clock, days, enginePay, example, fd, flow, fromGuide, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, mph, num, p, pct, perMile, stack, steps, table, term, timeline } from "../../kit.js";
import { DISTRICT } from "../../../copy-district.js";
import { districtLine } from "../../../network.js";

/** The writers' example: it uses every helper in kit.ts. Rewrite it freely; keep it using them all, or move the uses. */
export default (cfg: EconomyConfig) => {
  // One day's driving at the nominal pace, on the first truck (the lessor's Workhorse).
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  // What it pays: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const rate = enginePay(cfg).board({ miles }).ref;
  const pay = miles * rate;
  const lessor = pay * cfg.costs.npcLeaseShareOfGross;
  const gallons = miles / cfg.tractors.workhorse.mpg;
  const fuel = gallons * cfg.fuel.baseFd;
  const left = pay - lessor - fuel;
  const [r1] = cfg.time.boardRoundHours;
  const terms = cfg.token.payment.termsDays;
  // freight.districts: a load starts and ends at a big city's districts, its suburbs and the towns around it.
  const districts = cfg.freight.districts?.enabled === true;
  return article({
    id: "what-a-load-is",
    section: "from-zero",
    title: "What a load is, and who pays whom",
    summary: "A load is one shipment, one truck, one pay: who wants it moved, who finds the truck, who drives it, and where the money goes.",
    level: "basics",
    body: [
      p(`Almost everything you can buy was on a truck at least once. Every one of those trips is a ${term("load")}: one shipment, picked up at one place, delivered at another, for a price agreed before the wheels turn.`),
      fromZero(
        [
          p(`A big-box store needs a trailer of paper towels from a factory two states away. The factory doesn't own trucks, and neither does the store. Somebody with a truck is paid to move it, by the mile, more or less. That somebody is a ${term("carrier")}.`),
          p(`Trucking runs on that deal, a few million times a day.`),
        ],
        "A trailer of paper towels",
      ),
      h2("Who is who"),
      table(
        ["Who", "What they do", "In LANES"],
        [
          [term("shipper", "Shipper"), "Has the goods and pays to have them moved.", districts ? DISTRICT.loadShipper : "The towns and metros under each market, and any company that buys a facility."],
          [term("broker", "Broker"), "Takes the shipper's load, finds a carrier for it, keeps the difference.", cfg.population.humansOnly?.enabled === true ? "Players with a brokerage. The game runs none." : "AI brokers, and later players with a brokerage."],
          [term("carrier", "Carrier"), "Owns or leases the truck, hires the driver, hauls the load.", "You."],
        ],
      ),
      flow(
        [
          { label: "Shipper", sub: "has the goods" },
          { label: "Broker", sub: "finds a truck", via: "posts" },
          { label: "Carrier", sub: "you", tone: "accent", via: "books" },
          { label: "Delivered", tone: "good", via: "hauls" },
        ],
        { caption: "A load's road: posted, booked, hauled." },
      ),
      h3("Money goes the other way"),
      p(`The shipper pays the broker, the broker pays the ${term("carrier")}, and the carrier pays for the fuel, the driver and the truck. What's left is the carrier's. Some loads skip the broker and come straight from the shipper.`),
      h2("A load's life"),
      steps([
        `The shipper (or its broker) posts the load on the board, with its pay, its pickup and its deadline.`,
        `A carrier takes it at the posted price, or bids for more and waits for the round.`,
        `The truck drives empty to the pickup (that's ${term("deadhead")}), loads, and drives to the delivery.`,
        `It delivers on time, or pays for being late.`,
        `The carrier is paid: on the lessor's truck the same day, on its own truck ${days(terms)} later.`,
      ]),
      ...(districts ? [p(districtLine(cfg, DISTRICT.loadWhere))] : []),
      timeline(
        [
          { at: 0, label: "Posted and booked" },
          { at: 1, label: "Picked up" },
          { at: 2, label: "Delivered", tone: "good" },
          { at: 2 + terms, label: "Paid, on your own truck", tone: "sun" },
        ],
        { from: 0, to: 2 + terms, unit: (d) => `Day ${d}`, caption: "One example load, from the board to the bank." },
      ),
      h2("What one day pays"),
      p(`Trucking talks in ${term("rate-per-mile", "rates per mile")}: a load's pay divided by its miles. A driver gets ${hours(cfg.hos.drivingHoursPerDay)} at the wheel a day at about ${mph(cfg.hos.avgMph)}, so a good day is about ${mi(miles)}.`),
      example({
        title: `One day's load on the lessor's truck`,
        lines: [
          { say: `${mi(miles)} at an even market's rate in a new world, ${perMile(rate)}`, fig: fd(pay) },
          { say: `The ${term("lessor")}'s share, ${pct(cfg.costs.npcLeaseShareOfGross)}`, fig: fd(lessor), op: "−" },
          { say: `Fuel: ${gal(gallons, 1)} at ${fd(cfg.fuel.baseFd, 2)} a gallon`, fig: fd(fuel), op: "−" },
        ],
        result: { say: "Left for the company", fig: fd(left), op: "=" },
        note: `It leaves out the fuel surcharge (paid on top), the empty miles to the pickup and the week's costs, like insurance. ${link("how-rates-are-set", "How shippers price freight")} has them all.`,
      }),
      stack(
        [
          { label: "The lessor's share", value: lessor, tone: "plain" },
          { label: "Fuel", value: fuel, tone: "warn" },
          { label: "Left for the company", value: left, tone: "good" },
        ],
        { unit: (x) => fd(x), caption: `Where ${fd(pay)} goes.` },
      ),
      p(`A better truck burns less. Miles a gallon, by tractor:`),
      bars(
        (["workhorse", "highwayPro", "flagship"] as const).map((t) => ({
          label: t === "workhorse" ? "Workhorse" : t === "highwayPro" ? "Highway Pro" : "Flagship",
          value: cfg.tractors[t].mpg,
          tone: t === "workhorse" ? "accent" : "plain",
          text: `${num(cfg.tractors[t].mpg, 1)} mpg`,
        })),
        { caption: "Fuel is the biggest cost a load has." },
      ),
      julia(`Read the miles before the money. A rich load that starts four hundred miles away is often a poor one in a nice coat.`),
      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        list([`<b>Pay</b> and its rate per mile`, `<b>Pickup</b> and <b>delivery</b>, with their times`, `<b>Empty miles</b> from your truck`, `<b>What you'd keep</b>, after its costs`]),
        p(`Bids clear twice a game day, the first round at ${clock(r1)}; ${link("load-board", "how a round clears")} has the rest.`),
      ]),
      h2("How LANES puts it"),
      p(`The in-game Guide's own words, the same here as there:`),
      fromGuide(cfg, "booknow").html,
      julia(`Your first load is the hardest one to pick. After that, it's only the second hardest.`, "proud"),
    ],
  });
};
