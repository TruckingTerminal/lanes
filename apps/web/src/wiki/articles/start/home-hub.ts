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
    summary: "What your home city does for you and what it costs you, including the local edge with shippers, loads held for locals, crowding, yard rent and insurance, and how to pick one.",
    level: "game",
    body: [
      p(`The first real decision in LANES is where to live. Your ${term("home-hub", "home hub")} is the city your company is based in, and it stays your base for good. It decides which shippers treat you as a local, what you pay to keep trucks there, and part of what you pay for insurance. Here's what each of those means and how to read the city cards before you choose.`),
      fromZero(
        [
          p(`Trucking companies have a home terminal. That's the yard where the trucks park, the drivers start and the office is. Shippers like carriers they know, and nothing says "we know this town" like a yard down the road. A local carrier can show up quickly and is easy to call back next time.`),
          p(`Where a company is based also matters for insurance. Insurers set their prices by where the trucks are kept (that's called ${term("garaging")}), and it costs more to insure a truck in some places than in others.`),
        ],
        "Why carriers have a home",
      ),
      h2("What home does"),
      list([
        `<b>Your trucks start there.</b> Your first truck waits there on day one. ${cfg.assets.handOverAtTruck && cfg.businesses.enabled ? "When you buy or lease another truck later, you pick it up wherever it's waiting. That's often home, but a truck from a player's dealership waits at that dealership's hub." : "A truck you buy or lease later is delivered there too."}`,
        `<b>A local edge.</b> Shippers within ${mi(radius)} of home give your bids a boost.`,
        `<b>Loads held for locals.</b> Some of the loads near home are offered to local carriers first.`,
        `<b>Yard rent.</b> You pay a weekly charge for each truck after your first.`,
        `<b>Insurance.</b> The premium on trucks you own depends on where your home is.`,
      ]),
      h2("The local edge", "the-local-edge"),
      p(`When the board decides which bids win, each one gets a score out of 100 (${link("bidding", "Bidding")} explains it). Your bid gets extra points if the load's pickup city is within ${mi(radius)} of your home hub. It gets ${num(edge * 100)} points when your hub has its fair share of carriers, up to ${num(edgeMax * 100)} when few carriers are based there, and as few as ${num(edgeMin * 100)} when it's crowded.`),
      p(`Points are hard to picture, so here's what they're worth in money. On a load with a ceiling (the highest you can bid) of ${perMile(ceiling)}, a local can bid this much more per mile and still tie with a carrier from out of town:`),
      bars(
        [
          { label: "Crowded hub", value: worth(edgeMin), tone: "warn", text: perMile(worth(edgeMin)) },
          { label: "Fair share", value: worth(edge), tone: "accent", text: perMile(worth(edge)) },
          { label: "Few carriers", value: worth(edgeMax), tone: "good", text: perMile(worth(edgeMax)) },
        ],
        { caption: `What the local edge is worth per mile on a load with a ceiling of ${perMile(ceiling)}. The load is a day's drive out of a balanced market in a new world.` },
      ),
      p(`The edge only helps on loads that start near home. Everywhere else, you're a visitor like everyone else.`),
      h3("Loads held for locals"),
      p(`Some of a market's loads are posted ${term("local-first")}: for their first ${lv.localRounds === 1 ? "round" : `${lv.localRounds} rounds`} on the board, only local carriers can take them. How many loads that covers depends on how many loads per truck the market has had lately. In a balanced market it's about ${pct(lv.localShareAtBalance)} of loads. It goes up when there are plenty of trucks and shippers can be picky, and down when trucks are scarce and shippers take whoever shows up. It's never under ${pct(lv.localShareClamp[0])} or over ${pct(lv.localShareClamp[1])}.`),
      p(`You're a local if you're based within ${mi(radius)} and haven't let the market's shippers down lately. A visitor sees the load with a gray label that says when it opens to everyone.${lv.localHoldHandBids ? ` During the last round of the hold, a visitor can place a bid by hand, and it counts in the round when the load opens.` : ""}`),
      h2("Crowding"),
      p(`Crowding compares how many carriers are based at a hub with its fair share, which depends on how much freight the hub has. A big freight city can have a lot of carriers and still be at its fair share. A small one gets crowded fast. Crowding changes as companies join, so the game checks it again every round.`),
      list([`<b>Few carriers:</b> you get a bigger local edge and cheaper yard rent.`, `<b>A fair share:</b> you get the base edge and pay the base rent.`, `<b>Many:</b> you get a smaller edge and pay more yard rent.`]),
      julia(`Everyone wants to live in the big city. That's exactly why the big city is expensive and the competition is rude.`),
      h2("Yard rent", "yard-rent"),
      p(`Every week, you pay ${term("yard-rent", "yard rent")} for each truck you have after your first. That includes parked trucks, because they still need a spot. Your first truck parks for free. The rent for each truck starts at ${fd(hb.yardPerTruckWeek)}, and then it's multiplied twice:`),
      steps([
        `<b>Times the city's size:</b> ${num(hb.yardTier[0], 1)} plus ${num(hb.yardTier[1], 1)} for each unit of the hub's freight size, so big metro areas cost more.`,
        `<b>Times crowding,</b> which always stays between ×${num(crowdLo, 1)} and ×${num(crowdHi, 1)}.`,
      ]),
      table(
        ["Crowding", "Rent per extra truck, before the city's size"],
        [
          [`Few carriers (×${num(crowdLo, 1)})`, fd(hb.yardPerTruckWeek * crowdLo)],
          ["A fair share (×1)", fd(hb.yardPerTruckWeek)],
          [`Crowded (×${num(crowdHi, 1)})`, fd(hb.yardPerTruckWeek * crowdHi)],
        ],
        "Each city's card shows its actual rent, with the city's size already included.",
      ),
      example({
        title: "Three trucks at a crowded hub",
        lines: [
          { say: `Trucks past the first`, fig: num(2) },
          { say: `Rent per truck at ×${num(crowdHi, 1)} crowding`, fig: fd(hb.yardPerTruckWeek * crowdHi), op: "×" },
        ],
        result: { say: "A week's yard rent, before the city's size", fig: fd(2 * hb.yardPerTruckWeek * crowdHi), op: "=" },
        note: `At a hub with few carriers, the same two trucks would cost you ${fd(2 * hb.yardPerTruckWeek * crowdLo)}. That's not much for one truck, but it adds up for a fleet.`,
      }),
      h2("Insurance and garaging"),
      p(`Insurers set a carrier's price by where its trucks are kept, and lawsuits cost trucking companies a lot more in some states than in others. The city card tells you how far above or below the base rate you'd be if you made your home there. While you're driving the lessor's truck, its insurance is the lessor's problem. Garaging starts to matter with the first truck you own. ${link("insurance", "Insurance")} covers the rest.`),
      h2("Reading a city's card"),
      table(
        ["Part", "What it tells you"],
        [
          ["The season line", "Whether there's little freight, enough or a lot here this month for a new carrier."],
          ["Freight now", "How many loads were posted last round and their average rate. How many loads there are per truck, shown as loose, balanced, tight or hot. Whether the city ships more than it receives. How easily a truck finds its next load there."],
          ["Who's here", "How many carriers are based here (few, a fair share, many), and what share of van loads shippers hold for locals."],
          ["What it costs to live here", "How insurance compares with the base rate, yard rent for each truck after the first, and a security reading."],
          ["Outbound by trailer", "Whether outbound freight for vans, reefers (refrigerated trailers) and flatbeds is strong, even or thin."],
        ],
      ),
      p(`The security reading is quiet, watch or risky. It tells you how often cargo gets stolen around that city. ${link("cargo-theft-today", "Cargo theft today")} explains it.`),
      h2("Choosing, step by step"),
      steps([
        `Julia circles three cities on the map. They're the starter cities with the best freight for a new carrier right now. Tap one to go there, or tap <b>All hubs</b> to see every city, with starters first, then the busiest${openMap ? ", and the cities not open yet last" : ""}.`,
        `Open a card and read it. <b>See the board</b> shows you that city's loads right now, just to look at.`,
        openMap
          ? `Only a starter city the map has opened can be home. If a city isn't open yet, its card says so, and if it's a starter city, the card also lists the starter cities that are open today. Any other city's card tells you it's a fine place to deliver to, but not a place to live yet. On an open starter city's card, tap <b>Start here</b>.`
          : `Only starter cities can be home. Any other city's card tells you it's a fine place to deliver to, but not a place to live yet. On a starter city's card, tap <b>Start here</b>.`,
        `Name the company. The box shows Julia's suggestion in gray. You can type your own or leave hers. Pick your face, then tap <b>Start at</b> with your city's name. Nothing is final until that last tap.`,
      ]),
      inLanes({ screen: "Choose your home", control: "a circled city › Start here" }, [p(`Every button on these screens has a help line, and every step has a Back button that takes you to the one before it. If you want one more look at your city's card, tap <b>About</b> your city, under the name box.`)]),
      h2("After you start"),
      p(`Home keeps mattering long after day one. It's where your yard is, and it's where you start paying yard rent once you get a second truck. You get the local edge on every load that starts near home, so many companies end up running loops. They go out with one load, come back with another, and have the local edge on half the work.`),
      h2("What this means for your decisions"),
      list([
        `Freight leaving home matters most early on. Your first loads usually start near home, and that's where you get the local edge and the locals-only loads.`,
        `If a hub ships more than it receives, you'll find your next load easily. If it receives more than it ships, trucks end up waiting.`,
        `Crowding works both ways. A busy city has more loads and more rivals. A quieter starter city where you get a big edge can be a better home for a one-truck company.`,
        `Yard rent is small now, but it grows with your fleet. Think a year ahead.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Picking the biggest city by reflex.</b> Look at crowding and the season line first.`,
        `<b>Ignoring outbound freight.</b> If you can't get a load out of your home city, you'll have to drive away from it empty.`,
        `<b>Forgetting home is for good.</b> You can't move later. Read two or three cards before you start.`,
      ]),
      julia(`My grandmother said a person who doesn't know where home is will drive past it twice. She meant my uncle, but it works for fleets too.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("the-screen", "The screen and controls")}.`, `Next: ${link("first-load", "Your first load")}.`, `Deeper: ${link("reload-odds", "Reload odds")}, ${link("contracts-and-tenders", "Contracts and tenders")} (local-first in full) and ${link("insurance", "Insurance")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "home").html,
    ],
  });
};
