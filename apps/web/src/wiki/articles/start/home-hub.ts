import type { EconomyConfig } from "@lanes/config";
import { article, bars, enginePay, example, fd, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/** G4: the home hub: the choice, the local edge, local-first loads, crowding, yard rent, garaging and naming. */
export default (cfg: EconomyConfig) => {
  const hb = cfg.homeBase;
  const radius = cfg.map.nearbyRadiusMi;
  const edge = hb.preference;
  const edgeMax = hb.preference * hb.preferenceClamp[1];
  const edgeMin = hb.preference * hb.preferenceClamp[0];
  const w = cfg.board.scoreWeights;
  // What the edge is worth in price: the score's price term is weight × (ceiling − rate) ÷ ceiling.
  // A shipper's load out of an even market, a day's drive long, in a new world (kit.ts enginePay).
  const ceiling = enginePay(cfg).board({ miles: cfg.hos.drivingHoursPerDay * cfg.hos.avgMph }).ceiling;
  const worth = (e: number) => (e / w.price) * ceiling;
  const lv = cfg.leverage;
  const [crowdLo, crowdHi] = hb.yardCrowdClamp;
  // freight.openMap: only an open starter can be home (game.ts joinCompany, closedHubRefusal); All hubs lists the open
  // starters, then the other open cities busiest first, then the closed ones (ui/ChooseHub.tsx AllHubs), and a closed
  // starter's card names the starters open today (copy.ts NAMING.startOpen).
  const openMap = cfg.freight.openMap?.enabled === true;
  return article({
    id: "home-hub",
    section: "start",
    title: "Choosing your home",
    summary: "What your home city does for you and costs you: the local edge with shippers, loads held for locals, crowding, yard rent and insurance, and how to pick one.",
    level: "game",
    body: [
      p(`The first real decision in LANES is where to live. Your ${term("home-hub", "home hub")} is the city your company is based in, and it stays your base for good. It decides which shippers treat you as a local, what you pay to keep trucks there, and part of what you pay for insurance. Here's what each of those means, and how to read the city cards before you choose.`),
      fromZero(
        [
          p(`Trucking companies have a home terminal: a yard where trucks park, drivers start and the office sits. Shippers like carriers they know, and nothing says "we know this town" like a yard down the road. A local carrier can show up quickly and is easy to call back next time.`),
          p(`Where a company is based also matters for insurance: insurers price by where the trucks are kept (that's ${term("garaging")}), and some places are costlier to insure than others.`),
        ],
        "Why carriers have a home",
      ),
      h2("What home does"),
      list([
        `<b>Your trucks start there.</b> Your first truck waits there on day one. ${cfg.assets.handOverAtTruck && cfg.businesses.enabled ? "A truck you buy or lease later is handed over where it waits: often home, but a truck from a player's dealership waits at that dealership's hub." : "A truck you buy or lease later is delivered there too."}`,
        `<b>A local edge.</b> Shippers within ${mi(radius)} of home favor your bids.`,
        `<b>Loads held for locals.</b> A share of nearby loads is offered to local carriers first.`,
        `<b>Yard rent.</b> A weekly charge for each truck past your first.`,
        `<b>Insurance.</b> Premiums on trucks you own follow where your home is.`,
      ]),
      h2("The local edge", "the-local-edge"),
      p(`When the board settles bids, each one gets a score out of 100 (${link("bidding", "Bidding")} explains it). A bid on a load whose pickup city is within ${mi(radius)} of your home hub gets extra points: ${num(edge * 100)} when your hub has its fair share of carriers, up to ${num(edgeMax * 100)} when few carriers live there, and as little as ${num(edgeMin * 100)} when it's crowded.`),
      p(`Points sound abstract, so here they are in money. On a load with a ceiling of ${perMile(ceiling)}, the edge lets a local bid this much more per mile and still tie with an outsider:`),
      bars(
        [
          { label: "Crowded hub", value: worth(edgeMin), tone: "warn", text: perMile(worth(edgeMin)) },
          { label: "Fair share", value: worth(edge), tone: "accent", text: perMile(worth(edge)) },
          { label: "Few carriers", value: worth(edgeMax), tone: "good", text: perMile(worth(edgeMax)) },
        ],
        { caption: `The local edge as price, on a load whose ceiling is ${perMile(ceiling)}: a day's drive out of an even market in a new world.` },
      ),
      p(`The edge only helps on loads that start near home. Out on the road, everyone is a visitor.`),
      h3("Loads held for locals"),
      p(`Some of a market's loads are posted ${term("local-first")}: for their first ${lv.localRounds === 1 ? "round" : `${lv.localRounds} rounds`} on the board only local carriers may take them. How many depends on the market's loads per truck, read over the last while: about ${pct(lv.localShareAtBalance)} of loads in a balanced market, more where trucks pile up and shippers can pick, fewer where trucks are scarce and shippers take whoever comes, never under ${pct(lv.localShareClamp[0])} or over ${pct(lv.localShareClamp[1])}.`),
      p(`A local is a carrier based within ${mi(radius)} that hasn't let the market's shippers down lately. A visitor sees the load with a grey label saying when it opens to everyone${lv.localHoldHandBids ? `; in the hold's last round, a visitor's bid by hand is filed and joins the round where the load opens` : ""}.`),
      h2("Crowding"),
      p(`Crowding compares the carriers based at a hub with its fair share of all carriers, by how much freight it has. A big freight city can hold many carriers and still be fair; a small one gets crowded fast. Crowding moves as companies join, so it's read again every round.`),
      list([`<b>Few carriers:</b> a bigger local edge and cheaper yards.`, `<b>A fair share:</b> the base edge and the base rent.`, `<b>Many:</b> a smaller edge and dearer yards.`]),
      julia(`Everyone wants to live in the big city. That is exactly why the big city is expensive and the competition is rude.`),
      h2("Yard rent", "yard-rent"),
      p(`Every week, ${term("yard-rent", "yard rent")} is charged for each truck you keep past your first, parked ones too: they still need a spot. Your first truck lives free. The rent per truck starts from ${fd(hb.yardPerTruckWeek)}, then:`),
      steps([
        `<b>Times the city's size:</b> ${num(hb.yardTier[0], 1)} plus ${num(hb.yardTier[1], 1)} for each unit of the hub's freight size. Big metros cost more.`,
        `<b>Times crowding,</b> held between ×${num(crowdLo, 1)} and ×${num(crowdHi, 1)}.`,
      ]),
      table(
        ["Crowding", "Rent per extra truck, before the city's size"],
        [
          [`Few carriers (×${num(crowdLo, 1)})`, fd(hb.yardPerTruckWeek * crowdLo)],
          ["A fair share (×1)", fd(hb.yardPerTruckWeek)],
          [`Crowded (×${num(crowdHi, 1)})`, fd(hb.yardPerTruckWeek * crowdHi)],
        ],
        "Each city's card shows its own figure, the size counted in.",
      ),
      example({
        title: "Three trucks at a crowded hub",
        lines: [
          { say: `Trucks past the first`, fig: num(2) },
          { say: `Rent per truck at ×${num(crowdHi, 1)} crowding`, fig: fd(hb.yardPerTruckWeek * crowdHi), op: "×" },
        ],
        result: { say: "A week's yard rent, before the city's size", fig: fd(2 * hb.yardPerTruckWeek * crowdHi), op: "=" },
        note: `At a hub with few carriers the same two trucks would pay ${fd(2 * hb.yardPerTruckWeek * crowdLo)}. Small sums for one truck; they add up for a fleet.`,
      }),
      h2("Insurance and garaging"),
      p(`Insurers price a carrier by where its trucks are kept, and some states' courts are far costlier for trucking companies than others. The city card says how far above or below the base rate a home there puts you. While you drive the lessor's truck its insurance is the lessor's problem; garaging starts to matter on your first truck of your own. ${link("insurance", "Insurance")} has the rest.`),
      h2("Reading a city's card"),
      table(
        ["Part", "What it tells you"],
        [
          ["The season line", "Whether freight here is thin, fine or busy this month for a new carrier."],
          ["Freight now", "Loads posted last round and their average rate; loads per truck, read as loose, balanced, tight or hot; whether it ships more than it receives; how easily a truck reloads there."],
          ["Who's here", "Carriers based here (few, a fair share, many), and the share of van loads shippers hold for locals."],
          ["What it costs to live here", "Insurance against the base rate, yard rent per truck past the first, and a security reading."],
          ["Outbound by trailer", "Whether van, reefer and flatbed freight leaving is strong, even or thin."],
        ],
      ),
      p(`The security reading, quiet, watch or risky, is about how often cargo goes missing around that city. ${link("cargo-theft-today", "Cargo theft today")} explains it.`),
      h2("Choosing, step by step"),
      steps([
        `Julia rings three cities: the starter cities with the best freight for a new carrier right now. Tap one to land there, or tap <b>All hubs</b> to see every city, starters first and the busiest after${openMap ? ", and the cities not open yet last" : ""}.`,
        `Open a card and read it. <b>See the board</b> shows that city's loads right now, read-only.`,
        openMap
          ? `Only a starter city the map has opened can be home. A city not open yet says so on its card, and a starter among them names the starters open today; any other city's card says it's a fine place to deliver to, not yet a place to live. On an open starter's card, tap <b>Start here</b>.`
          : `Only starter cities can be home; any other city's card says it's a fine place to deliver to, not yet a place to live. On a starter's card, tap <b>Start here</b>.`,
        `Name the company. The box shows Julia's suggestion in grey; type your own or leave it. Pick your face, then <b>Start at</b> your city. Nothing is final until that last tap.`,
      ]),
      inLanes({ screen: "Choose your home", control: "a ringed city › Start here" }, [p(`Every press on these screens has its help line, and every step has a Back to the one before. <b>About</b> your city, under the name box, goes back to its card if you want one more look.`)]),
      h2("After you start"),
      p(`Home keeps mattering long after day one. It's where your yard is, and where yard rent starts once a second truck arrives. The local edge travels with every load that starts near it, so many companies end up running loops that come back through home: out with a load, back with another, and the local edge on half the work.`),
      h2("What this means for your decisions"),
      list([
        `Freight leaving home matters most early: your first loads usually start near home, and your local edge and locals-only loads are there.`,
        `A hub that ships more than it receives reloads you easily; one that takes in more than it ships leaves trucks waiting.`,
        `Crowding cuts both ways: a busy city has more loads and more rivals. A quieter starter with a big edge can be the better home for a one-truck company.`,
        `Yard rent is small now and grows with the fleet. Think a year ahead.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Picking the biggest city by reflex.</b> Look at crowding and the season line first.`,
        `<b>Ignoring outbound freight.</b> A home you can't leave with a load is a home you drive away from empty.`,
        `<b>Forgetting home is for good.</b> There's no moving day later. Read two or three cards before you start.`,
      ]),
      julia(`My grandmother said a person who doesn't know where home is will drive past it twice. She meant my uncle. It applies to fleets.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("the-screen", "The screen and controls")}.`, `Next: ${link("first-load", "Your first load")}.`, `Deeper: ${link("reload-odds", "Reload odds")}, ${link("contracts-and-tenders", "Contracts and tenders")} (local-first in full) and ${link("insurance", "Insurance")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "home").html,
    ],
  });
};
