import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { article, days, enginePay, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";
import { DISTRICT } from "../../../copy-district.js";
import { districtLine } from "../../../network.js";

/** Z1. The cast of the freight business, real and in LANES. */
export default (cfg: EconomyConfig) => {
  const L = cfg.freeEntry.leases;
  const share = cfg.costs.npcLeaseShareOfGross;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const starterValue = L.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van);
  const deposit = L.byValue.depositShare * starterValue;
  const brokered = cfg.freight.npcBrokerOnlyShare;
  const entry = cfg.brokerRisk.entry;
  // Page batch P85a, item 12: with population.humansOnly the game runs no company in the shared world, and a test world
  // holds only its one-truck stand-in carriers (game.ts openingPopulation: no fleets, no brokers; broker entry founds none).
  const ho = cfg.population.humansOnly?.enabled === true;
  // freight.districts: a load starts and ends at a big city's districts, its suburbs and the towns around it.
  const districts = cfg.freight.districts?.enabled === true;
  const [dLo, dHi] = cfg.labor.driver.payPerMile;
  const [sLo, sHi] = cfg.labor.dispatcher.span;
  // The worked example: one load on the lessor's truck, at the lane's base rate.
  const MI = 500;
  // What the load pays: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const rate = enginePay(cfg).board({ miles: MI }).ref;
  const pay = MI * rate;
  const feeFd = pay * fee;
  const lessorFd = pay * share;
  const held = L.byValue.enabled ? Math.min(deposit, pay * L.byValue.escrowShareOfPay) : 0;
  const left = pay - feeFd - lessorFd - held;
  return article({
    id: "who-moves-freight",
    section: "from-zero",
    title: "Who moves freight",
    summary: "The cast of the freight business (shipper, receiver, broker, carrier, lessor, dispatcher, driver) and who plays each part in LANES.",
    level: "basics",
    body: [
      p(`Every truck you pass on the highway is in the middle of a deal between several people who will never meet. One has goods. One wants them. One finds the truck. One owns the truck. One tells it where to go, and one drives it. Sometimes one person wears three of those hats. This article introduces the cast, so the rest of the wiki reads like a story and not a list of strangers.`),
      fromZero(
        [
          p(`A cereal plant in the Midwest has made forty thousand boxes of cereal. A grocery chain's warehouse three states away wants them by Thursday. The plant doesn't own trucks. Neither does the warehouse. The plant calls a company that arranges freight, which calls a small trucking company, which sends its one truck and its one driver. On Thursday the cereal is unloaded, papers are signed, and a few weeks later everybody gets paid.`),
          p(`That's the whole business in a paragraph. Everything else is detail, and the details are where the money is.`),
        ],
        "Forty thousand boxes of cereal",
      ),
      h2("The cast"),
      table(
        ["Who", "What they do in the real world", "In LANES"],
        [
          [term("shipper", "Shipper"), "Owns the goods and pays to have them moved.", districts ? DISTRICT.castShipper : "The towns and metros under each market (computer-run), and later any company that buys a facility."],
          [term("receiver", "Receiver"), "Takes delivery at the other end and signs for the goods.", districts ? DISTRICT.castReceiver : "The town at the load's far end. It keeps dock hours and signs off the delivery."],
          [term("broker", "Broker"), "Takes the shipper's load and finds a carrier for it, keeping the difference.", ho ? "Players who open a brokerage. The game runs none." : "AI brokers, and later players who open a brokerage."],
          [term("carrier", "Carrier"), "The trucking company: runs the trucks, hires the drivers, hauls the loads.", ho ? `You and every other player; in a test world, ${standInsSaid(cfg, "one-truck stand-ins the game runs")}.` : "You, the AI carriers and every other player."],
          [term("owner-operator", "Owner-operator"), "A driver who runs their own one-truck business.", "How every player starts."],
          [term("lessor", "Lessor"), "Rents trucks to carriers and drivers.", "The NPC lessor that lends you your first truck."],
          [term("dispatcher", "Dispatcher"), "Finds the next load for each truck and plans its days.", "You, at first. Later, hired dispatchers."],
          ["Driver", "Drives the truck, within the legal hours.", "You, at first. Later, hired drivers."],
        ],
      ),
      flow(
        [
          { label: "Shipper", sub: "has the goods" },
          { label: "Broker", sub: "finds a truck", via: "tenders" },
          { label: "Carrier", sub: "hauls it", tone: "accent", via: "books" },
          { label: "Receiver", sub: "signs for it", tone: "good", via: "delivers" },
        ],
        { caption: "The goods go left to right. The money goes right to left, a step at a time." },
      ),
      h2("Shippers and receivers"),
      p(`The ${term("shipper")} is where a ${term("load")} starts: a factory, a farm, a port, a warehouse. The ${term("receiver")} is where it ends: a store's distribution center, another factory, a cold store. Shippers pay; receivers mostly just want it on time and in one piece. A shipper with a lot of freight often signs a carrier or a broker to a rate for months at a time and calls on them load by load. Anything left over goes to the open market.`),
      p(`In LANES the shippers and receivers are the ${districts ? DISTRICT.castPlaces : "towns and metros"} under each market, run by the game.${districts ? ` ${districtLine(cfg, DISTRICT.castWhere)}` : ""} A load shows the shipper's town and the receiver's town, and the truck drives the real roads between them. The game decides what each town makes and buys, and when, so freight follows the map and the calendar. Later in a company's life it can buy a facility and become a shipper itself (${link("facilities", "becoming a shipper")}).`),
      h2("Brokers"),
      p(`A ${term("broker")} owns no trucks. It holds the shipper's relationship and a phone book of carriers. The shipper pays the broker; the broker pays the carrier; the broker keeps what's in between. In the United States a broker needs its own operating licence and has to post a bond, a guarantee that carriers get paid even if the broker doesn't.`),
      p(`In LANES, about ${pct(brokered)} of the freight the computer-run shippers post goes through ${ho ? "the brokerages players run" : "AI brokers"} first${ho ? ", and with none to take it, it stays on the board as the shipper's own" : ""}. A broker takes it at a contract rate that trails the open market by about ${days(cfg.brokerRisk.contractLagDays)}, then reposts it on the board for carriers. When the market spikes, brokers can end up paying carriers more than their contracts bring in; when it slides, the contracts pad their margin. Now and then a shipper doesn't pay its broker (about ${pct(cfg.brokerRisk.defaultRate)} of brokered loads in a normal market, more in a slump). The broker still pays its carrier.`),
      ...(entry?.enabled && ho
        ? [p(`The game founds no brokerage of its own: every broker on the board is a player's. Players can open a brokerage of their own once that part of the game opens (${link("your-brokerage", "your brokerage")}).`)]
        : entry?.enabled
        ? [p(`The brokers' market renews itself. When brokered freight per broker runs well over its early level and the brokers' margins are healthy, a new AI brokerage is founded, and it opens ${days(entry.lagDays)} later. Its loads say "New broker" for its first ${days(entry.newLabelDays)}. Players can open a brokerage of their own once that part of the game opens (${link("your-brokerage", "your brokerage")}).`)]
        : []),
      p(`Brokers choose which carriers they'll load. A new company is not on every broker's list on day one: ${link("vetting", "vetting")} explains who loads whom.`),
      h2("Carriers"),
      p(`A ${term("carrier")} is a trucking company. It holds the operating authority (the licence to haul for pay), insures the trucks, hires the drivers and takes the loads. Some carriers run thousands of trucks. Most run a handful, and a great many run exactly one, driven by the owner: the ${term("owner-operator")}.`),
      h3("Owner-operators and leasing on"),
      p(`In real trucking an owner-operator often doesn't haul under their own name. They ${term("lease-on", "lease on")} to a bigger carrier: they drive their own truck under that carrier's authority and insurance, and the carrier keeps a share of each load's pay for the loads, the paperwork and the cover. Other drivers start with a lease-purchase deal, renting a truck from a company and paying it off as they haul.`),
      p(`LANES starts you in a cousin of that arrangement. You are the carrier, with your own authority, but the truck is rented from the ${term("lessor")}: a Workhorse with a ${term("dry-van")}, whose breakdown repairs and insurance the lessor pays; the upkeep by the mile is yours. In exchange the lessor keeps ${pct(share)} of every load's pay${L.byValue.enabled ? `, with a weekly minimum: a week whose shares come to less than ${pct(L.byValue.weeklyShareOfValue, 1)} of the truck's value (about ${fd(L.byValue.weeklyShareOfValue * starterValue)}) pays the difference` : ""}. It also pays you the day you deliver, so a new company never waits for its money. ${L.byValue.enabled ? `It holds back ${pct(L.byValue.escrowShareOfPay)} of each load's pay until it holds a deposit of ${pct(L.byValue.depositShare)} of the truck's value (about ${fd(deposit)}). The deposit isn't a cost: it's yours${L.byValue.depositToPurchase ? ", and it counts toward your first truck of your own" : ""}.` : ""}`),
      example({
        title: `One ${mi(MI)} load on the lessor's truck`,
        lines: [
          { say: `The load pays, at an even market's reference rate in a new world, ${perMile(rate)}`, fig: fd(pay) },
          ...(fee > 0 ? [{ say: `The ${term("settlement-fee")}, ${pct(fee)}`, fig: fd(feeFd), op: "−" as const }] : []),
          { say: `The lessor's share, ${pct(share)}`, fig: fd(lessorFd), op: "−" },
          ...(held > 0 ? [{ say: `Held toward the deposit (still yours)`, fig: fd(held), op: "−" as const }] : []),
        ],
        result: { say: "In your cash on delivery, before fuel and your own pay", fig: fd(left), op: "=" },
        note: `Fuel, your driver's pay and the rest come out of that. ${link("what-a-truck-costs", "What a truck costs")} adds them up.`,
      }),
      h2("Dispatchers and drivers"),
      p(`A ${term("dispatcher")} is the person on the phone and the screen: they read the load boards, call brokers, book the next load for each truck and keep the drivers' hours, homes and moods in their head. A good one makes a fleet; a tired one leaves trucks sitting empty in the wrong city. The driver does the driving, the loading paperwork and a great deal of waiting.`),
      p(`At the start of LANES you are both. You drive the one truck and you dispatch it, by hand or with standing rules your dispatcher follows. Your own pay as a driver is a draw of ${perMile(cfg.labor.owner.driverPayPerMile)}, counted in every cost so you never bid your own labor away. As you grow you hire drivers (the market pays them from about ${perMile(dLo)} for a rookie to ${perMile(dHi)} for the best, before the wage index moves it) and, past ${num(cfg.labor.owner.span)} trucks, dispatchers, each able to run ${sLo === sHi ? `up to ${num(sLo)}` : `${num(sLo)} to ${num(sHi)}`} trucks. ${link("drivers-and-dispatchers", "Drivers and dispatchers")} has their side of the story.`),
      h2("Who else is out there"),
      list([
        ho ? `<b>Stand-ins</b>: in a test world, ${standInsSaid(cfg, "one-truck carriers the game runs")} bid against you, standing in for other players. The shared world has none.` : `<b>AI carriers</b> bid against you for the same loads, from one-truck operators to fleets.`,
        ho ? `<b>Players' brokerages</b> are offered about ${pct(brokered)} of the computer-run shippers' freight first, as above.` : `<b>AI brokers</b> post about ${pct(brokered)} of the computer-run shippers' freight, as above.`,
        `<b>The lessor</b>, the <b>dealer</b> and its <b>used lot</b>, the <b>lender</b> behind purchase loans, the <b>insurer</b> and the <b>factor</b> that buys invoices: the businesses that keep the market's lights on.`,
        `<b>Other players</b>, every one of them in the same shared world.`,
      ]),
      p(`${link("who-else-is-out-there", "Who else is out there")} lists them all.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`Each load's sheet names who posted it: a shipper's town for direct freight, or a broker's name. The receiver's town is the far end of its route. The Truck tab shows your truck, the lessor's for now, and the Staff screen under More shows the people you hire.`),
      ]),
      h2("What it means for you"),
      list([
        `<b>Who posted a load matters.</b> Freight straight from a shipper builds your ${cfg.standing.enabled ? term("standing") : "standing"} with that market; a broker keeps that relationship for itself (${link("standing")}).`,
        `<b>The lessor's share is the price of starting with nothing.</b> It ends the day you own a truck, and so does the lessor's help with repairs and cover.`,
        `<b>You wear every hat at first.</b> That's cheap and it's slow. Growing means handing hats to people you pay.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking the broker is the customer who matters. The shipper's freight pays everyone; the broker is a middleman with its own margin to protect.`,
        `Treating the deposit the lessor holds back as money lost. It's savings, parked.`,
        `Hiring before the trucks need it. Every person you hire is paid whether the trucks earn or not.`,
      ]),
      julia(`I like to think of freight as a relay race where everyone runs with someone else's baton. Your leg is the one with the diesel.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> shippers, receivers, brokers and carriers in their real roles; brokers posting a share of freight and paying carriers even when a shipper doesn't pay them; owner-operators who drive and dispatch at once.`,
        `<b>Simplified:</b> shippers and receivers are ${districts ? DISTRICT.castSimplified : "towns"} run by the game, not companies you call; leasing on to another carrier is replaced by the lessor's truck under your own authority.`,
        `<b>Read next:</b> ${link("life-of-a-load", "the life of a load")}, then ${link("how-freight-is-priced", "how freight is priced")}.`,
      ]),
    ],
  });
};
