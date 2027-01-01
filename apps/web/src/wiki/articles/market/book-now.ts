import type { EconomyConfig } from "@lanes/config";
import { tenderWalk } from "../../../brokerrules.js";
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
  // How long before its close a truck has to be at the pickup, for the round to take its bid (engine windows.ts canMake).
  const spare = w.enabled ? w.planMarginMinutes : 0;
  const walk = tenderWalk(cfg);
  return article({
    id: "book-now",
    section: "market",
    title: "Book now",
    summary: "The posted price on every load: how a poster sets it, how it climbs as the pickup nears, and when taking it beats bidding.",
    level: "game",
    body: [
      p(`Every load on the board carries a price you can take this minute: its ${term("book-now", "Book now")}. Take it and the load is yours. There's no waiting, no bidding round, and nobody to outbid you. It's the simplest way to get a truck moving, and often the right one.`),
      fromZero(
        [
          p(`On a real load board, many loads show a posted rate, and some freight apps let a carrier take a load at that rate with one button. Brokers often post low and come up when nobody bites, especially as the pickup gets close and an empty dock looks worse than a smaller margin.`),
          p(`So the posted price is an opening offer. A carrier that waits might see it go up, or might see someone else take the load. A carrier that has to move takes what's there.`),
        ],
        "The posted rate",
      ),
      h2("How a poster sets it"),
      p(`A load's pay starts from its reference rate, which is what the lane pays right now (${link("how-rates-are-set", "How rates are set")} explains it). The poster opens Book now at a share of that rate. The share depends on the ${term("load-to-truck-ratio")}, which is how many loads there are for each truck in the pickup's market:`),
      table(
        ["Loads per truck at the origin", "Book now opens at", `On a ${mi(dayMi)} dry van load, in a new world`],
        pts.map(([ratio, share]) => [num(ratio, 1), `${pct(share)} of the reference`, perMile(enginePay(cfg).board({ miles: dayMi, ratio }).bookNow)]),
        "Between those ratios, the share moves in proportion. Past the last one, it stays put. It never goes above the load's ceiling.",
      ),
      p(`Where trucks pile up, the poster has its pick of them and opens low. Where trucks are scarce, it opens high, sometimes above the reference.`),
      h3("The ceiling"),
      p(`Every load also has a ${term("ceiling")}: the most its poster will pay per mile. A shipper posting its own freight sets it at ${pct(cfg.rates.npcCeilingMarkup - 1)} over the reference (${perMile(ceiling)} on that load out of an even market, in a new world). A broker's ceiling is what the shipper pays the broker, minus the broker's margin. Book now never goes above the ceiling, and the game won't take a bid over it.`),
      h2("How it climbs"),
      p(`A load's Book now goes up as its pickup window runs out. When nobody has taken the load, the poster gets nervous near the end and offers more to get it moved. The ceiling goes up along with it.`),
      p(`Waiting for the price to go up is a gamble, not a plan. You might get a better price. But another carrier might book the load first, or the pickup might close with nobody on it, and then the load is gone.`),
      ...(w.enabled
        ? [
            // windows.ts urgencyStep: a player poster's pay (a person's company or a player's brokerage, byPlayer) never
            // walks. With population.humansOnly no brokerage is run by the game (game.ts openingPopulation), so the only
            // posters whose price walks are the game's own shippers.
            // brokerage.tenderWalk (walkTender): a shipper's load that a person's brokerage posted walks too.
            walk
              ? p(`${cfg.population.humansOnly.enabled ? "Not every load climbs the same way." : "A broker the game runs pays for the raise out of its own margin, so it only raises its ceiling as long as hauling the load still beats losing it."} When a shipper gave the load to a player's brokerage, Book now climbs toward the brokerage's ceiling. ${walk.raises ? `That ceiling only goes up if the shipper raises what it pays the brokerage (${link("your-brokerage", "Your brokerage", "as-pickup-gets-close")} explains when it does).` : "That ceiling stays where the brokerage set it."} Any other load a player posted keeps the price its owner set.`)
              : cfg.population.humansOnly.enabled
                ? p(`There's one limit on the climb. A load posted by a player or a player's brokerage keeps the price its owner set. Every broker here is a player's, so only the game's own shippers raise their prices.`)
                : p(`There are two limits on the climb. A broker pays for the raise out of its own margin, so it only raises its ceiling as long as hauling the load still beats losing it. And a load posted by a player keeps the price its owner set. Only computer-run posters raise theirs.`),
            p(`If nobody has taken a load by the time its pickup closes, it's gone for good. It never gets reposted. ${lostFreightLifts(cfg) ? `When a shipper's freight goes unhauled in a market, the next rates posted there go up.` : `It also stops counting toward the rates. The next rates posted there depend on the loads waiting and the trucks free near the city, not the load that's gone.`}`),
          ]
        : []),
      // With population.humansOnly every brokerage is a player's (game.ts openingPopulation), which sets its own price; the
      // posters that open low where trucks pile up and pay up near the end are the game's own shippers (windows.ts).
      julia(cfg.population.humansOnly.enabled ? `Shippers fish, the way brokers always have. They open low where they can and pay up when nobody bites. Nothing personal; I fished too, in my day.` : `Brokers fish. They open low where they can and pay up when nobody bites. Nothing personal; I fished too, in my day.`),
      h2("Book now or bid?"),
      p(`The trade-off is simple. Book now is certain, and you get it right now. A bid asks for more, and you have to wait. The details decide which one is better.`),
      table(
        ["Book now", "A bid"],
        [
          ["Yours this minute.", `Settled at the next round, ${clock(r1)} or ${clock(r2)}.`],
          ["Nobody can take it from you.", "Anyone can book the load at its Book now before the round, and it's gone."],
          ["Pays the posted rate.", "Pays your rate if you win, and never more than the ceiling."],
          ["The truck starts right away.", "The truck waits for the round, and a lost bid means more waiting."],
        ],
      ),
      list([
        `<b>Take Book now</b> when the figure is green and you'd be happy with that price, when the truck is sitting, when the pickup closes before the next round or too soon after it for your truck to get there (then only Book now can take it), or when the load is the only good one near you.`,
        `<b>Bid</b> when the pickup is days away, the market is loose, and "Usually clears near" is well above Book now. You have room to ask for more, and time to try.`,
      ]),
      p(`On the sheet, when your bid is below Book now, the bid row tells you how much more Book now pays, and that it pays now. That line is worth reading.`),
      h2("Reading Book now against the other figures"),
      p(`The sheet puts Book now next to three other figures. Each pair tells you something:`),
      table(
        ["Compare Book now with", "If", "It means"],
        [
          ["Your break-even", "Book now is above it", "The load pays at the posted price. The big figure is green."],
          ["Usually clears near", "Clears near is well above Book now", "Bids on loads like this have been winning above the posted price. There may be room to ask for more."],
          ["Usually clears near", "They're close", "The posted price is about what the market pays. You don't give up much by booking."],
          ["The ceiling", "Book now has reached it", "No bid can ask for more. The sheet says so, and Book now is the best price this load will get."],
        ],
      ),
      h2("Your dispatcher and Book now"),
      p(`Your dispatcher can take Book now prices too, between rounds, when a load pays at least your break-even plus the margin you set. It checks every ${hours(bn.autoEveryHours)} of game time. The more a truck needs to move, the lower that margin gets. It drops to nothing after ${hours(d.idleHours)} idle. It can also drop to nothing as the driver's days away from home add up, even if the truck hasn't been idle. The two don't add together. Whichever has lowered the margin more is the one that counts. Near home it only drops ${d.atHomeMult === 0.5 ? "halfway" : `to ${pct(d.atHomeMult)} of that`}. ${link("standing-orders", "Standing orders")} covers the whole order.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet › Book now" }, [p(`The button shows the rate and your profit. The first tap opens a short row that says what will happen, and the button in that row books the load. To back out, press Cancel or Esc, or tap any other button. Nothing gets booked.`)]),
      h2("What this means for your decisions"),
      list([
        `When Book now is far below "Usually clears near", the poster is fishing. You may get more by bidding than by booking.`,
        `When Book now is near the ceiling in a tight market, that's about as good as the load gets. Take it.`,
        `If your truck is sitting, Book now is better than it looks. Every hour of waiting costs you fuel and rent.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Waiting for the price to rise with an idle truck.</b> The truck costs you money every day, and another carrier may book the load first.`,
        `<b>Booking a red figure because the rate looks high.</b> The figure already counts the empty miles. Red is red.`,
        `<b>Counting on a bid when the pickup closes before the round or right after it.</b> The round checks that your truck can still make the pickup from that moment${spare > 0 ? `, with ${spare} minutes to spare` : ""}. If it can't, only Book now can take that load. The sheet tells you so when the truck is free now. For a truck on a job, check when it finishes.`,
      ]),
      h2("Read next"),
      list([`Before: ${link("load-board", "The load board")}.`, `Next: ${link("bidding", "Bidding")} and ${link("break-even", "Break-even")}.`, `Deeper: ${link("how-rates-are-set", "How rates are set")}, ${link("brokers", "Brokers")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "booknow").html,
    ],
  });
};
