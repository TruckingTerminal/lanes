import type { EconomyConfig } from "@lanes/config";
import { lostFreightLifts } from "../../../rateset.js";
import { article, clock, enginePay, fromGuide, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** M2: Book now: how the posted price is set, how it climbs, and when to take it. */
export default (cfg: EconomyConfig) => {
  const bn = cfg.bookNow;
  const [r1, r2] = cfg.time.boardRoundHours;
  // A day's drive, priced as the engine prices it in a new world (kit.ts enginePay), at each of Book now's readings.
  const dayMi = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const ceiling = enginePay(cfg).board({ miles: dayMi }).ceiling;
  const pts = bn.openAtRatio;
  const w = cfg.windows;
  const d = bn.desperation;
  return article({
    id: "book-now",
    section: "market",
    title: "Book now",
    summary: "The posted price on every load: how a poster sets it, how it climbs as the pickup nears, and when taking it beats bidding.",
    level: "game",
    body: [
      p(`Every load on the board carries a price you can take this minute: its ${term("book-now", "Book now")}. Take it and the load is yours, no waiting, no round, nobody to outbid you. It's the simplest way to get a truck moving, and often the right one.`),
      fromZero(
        [
          p(`On a real load board many loads show a posted rate, and some freight apps let a carrier take a load at that rate with one button. Brokers often post low and come up when nobody bites, especially as the pickup gets close and an empty dock looks worse than a smaller margin.`),
          p(`So the posted price is an opening offer. A carrier that waits may see it rise, or see someone else take the load; a carrier that has to move takes what's there.`),
        ],
        "The posted rate",
      ),
      h2("How a poster sets it"),
      p(`A load's pay starts from its reference rate, what the lane pays right now (${link("how-rates-are-set", "How rates are set")} explains it). The poster opens Book now at a share of that, set by how many loads there are for each truck at the pickup's market, its ${term("load-to-truck-ratio")}:`),
      table(
        ["Loads per truck at the origin", "Book now opens at", `On a ${mi(dayMi)} dry van load, in a new world`],
        pts.map(([ratio, share]) => [num(ratio, 1), `${pct(share)} of the reference`, perMile(enginePay(cfg).board({ miles: dayMi, ratio }).bookNow)]),
        "Between those readings it's in proportion; past the last it stays there. Never above the load's ceiling.",
      ),
      p(`Where trucks pile up, the poster has its pick and opens low. Where trucks are scarce, it opens high, sometimes above the reference.`),
      h3("The ceiling"),
      p(`Every load also has a ${term("ceiling")}: the most its poster will pay per mile. A shipper posting its own freight sets it at ${pct(cfg.rates.npcCeilingMarkup - 1)} over the reference (${perMile(ceiling)} on that load out of an even market, in a new world). A broker's ceiling is what the shipper pays the broker, less the broker's margin. Book now never goes above the ceiling, and no bid over it is taken.`),
      h2("How it climbs"),
      p(`A load's Book now rises as its pickup window closes. A poster with nobody on its load gets nervous near the end and pays more to see it moved, and its ceiling rises with it.`),
      p(`Waiting for that rise is a trade, not a plan: a better price against the chance that another carrier books the load first, or that its pickup closes with nobody on it and the load is gone.`),
      ...(w.enabled
        ? [
            // windows.ts urgencyStep: a player poster's pay (a person's company or a player's brokerage, byPlayer) never
            // walks. With population.humansOnly no brokerage is run by the game (game.ts openingPopulation), so the only
            // posters whose price walks are the game's own shippers.
            cfg.population.humansOnly.enabled
              ? p(`One limit on the climb: a load a player or a player's brokerage posts keeps the price its owner set. Every broker here is a player's, so only the game's own shippers walk.`)
              : p(`Two limits on the climb. A broker pays the raise from its own margin, so it lifts its ceiling only as far as hauling the load still beats losing it. And a load a player posts keeps the price its owner set; only computer-run posters walk.`),
            p(`A load still untaken when its pickup closes is lost for good, never reposted. ${lostFreightLifts(cfg) ? `When a shipper's freight goes unhauled in a market, the rates posted there next go up.` : `It stops counting then, too: the rates posted there next follow the loads waiting and the trucks free near the city, not the load that's gone.`}`),
          ]
        : []),
      // With population.humansOnly every brokerage is a player's (game.ts openingPopulation), which sets its own price; the
      // posters that open low where trucks pile up and pay up near the end are the game's own shippers (windows.ts).
      julia(cfg.population.humansOnly.enabled ? `Shippers fish, the way brokers always have. They open low where they can and pay up when nobody bites. Nothing personal; I fished too, in my day.` : `Brokers fish. They open low where they can and pay up when nobody bites. Nothing personal; I fished too, in my day.`),
      h2("Book now or bid?"),
      p(`The trade is simple to say: Book now is certain and now; a bid asks for more and waits. The details decide it.`),
      table(
        ["Book now", "A bid"],
        [
          ["Yours this minute.", `Settled at the next round, ${clock(r1)} or ${clock(r2)}.`],
          ["Nobody can take it from you.", "Anyone can book the load at its Book now before the round, and it's gone."],
          ["Pays the posted rate.", "Pays your rate if you win; never more than the ceiling."],
          ["The truck starts at once.", "The truck waits for the round, and a lost bid means more waiting."],
        ],
      ),
      list([
        `<b>Take Book now</b> when the figure is green and you'd be glad at that price, when the truck is sitting, when the pickup closes before the next round (then only Book now can take it), or when the load is the only good one near you.`,
        `<b>Bid</b> when the pickup is days away, the market is loose, and "Usually clears near" sits well above Book now: there's room, and time to try.`,
      ]),
      p(`On the sheet, when your bid is under Book now, the bid row says how much more Book now pays and that it pays now. That line is worth reading.`),
      h2("Reading Book now against the other figures"),
      p(`The sheet puts Book now beside three other figures. Each pair tells you something:`),
      table(
        ["Compare Book now with", "If", "It means"],
        [
          ["Your break-even", "Book now is above it", "The load pays at the posted price. The big figure is green."],
          ["Usually clears near", "Clears near is well above Book now", "Bids on loads like this have been winning above the posted price. There may be room to ask more."],
          ["Usually clears near", "They're close", "The posted price is about what the market pays. Booking gives up little."],
          ["The ceiling", "Book now has reached it", "No bid may ask more. The sheet says so, and Book now is the best this load gets."],
        ],
      ),
      h2("Your dispatcher and Book now"),
      p(`Your dispatcher can take Book now prices too, between rounds, when a load clears your break-even plus the margin you set. It looks every ${hours(bn.autoEveryHours)} of game time. The margin eases as a truck needs to move: down to nothing after ${hours(d.idleHours)} idle, or as the driver's days from home run on; near home it eases only ${d.atHomeMult === 0.5 ? "halfway" : `to ${pct(d.atHomeMult)} of that`}. ${link("standing-orders", "Standing orders")} has the order in full.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet › Book now" }, [p(`The button shows the rate and your profit. The first tap opens a short row with what will happen; its button books the load. Its Cancel, Esc, or a tap on any other button closes it, and nothing is booked.`)]),
      h2("What this means for your decisions"),
      list([
        `A Book now far below "Usually clears near" is the poster fishing. A bid may get more than booking does.`,
        `A Book now near the ceiling in a tight market is about as good as that load gets. Take it.`,
        `A sitting truck makes Book now better than it looks: every hour waiting costs fuel and rent.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Waiting for the price to rise with an idle truck.</b> The truck's costs come every day, and another carrier may book the load first.`,
        `<b>Booking a red figure because the rate looks high.</b> The figure already counts the empty miles. Red is red.`,
        `<b>Bidding on a load whose pickup closes before the round.</b> The sheet says so; only Book now can take it.`,
      ]),
      h2("Read next"),
      list([`Before: ${link("load-board", "The load board")}.`, `Next: ${link("bidding", "Bidding")} and ${link("break-even", "Break-even")}.`, `Deeper: ${link("how-rates-are-set", "How rates are set")}, ${link("brokers", "Brokers")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "booknow").html,
    ],
  });
};
