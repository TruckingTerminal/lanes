import { cleanLoads, countWord } from "../../../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { article, bars, clock, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** M1: the load board: cards, the table, filters, sorts, the load's sheet and the loads a truck can't take yet. */
export default (cfg: EconomyConfig) => {
  const [r1, r2] = cfg.time.boardRoundHours;
  const b = cfg.board;
  const v = cfg.fraud.vetting;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  // A worked load: a day's driving loaded out of an even market, priced as the engine prices it in a new world (kit.ts
  // enginePay), with the empty run at the score's zero point.
  const loaded = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const empty = b.deadheadScaleMi;
  const rate = enginePay(cfg).board({ miles: loaded }).ref;
  const pay = loaded * rate;
  const allIn = pay / (loaded + empty);
  const near = cfg.board.reloadDeadheadMi;
  const allInNear = pay / (loaded + near);
  return article({
    id: "load-board",
    section: "market",
    title: "The load board",
    summary: "Everything on the Loads tab: what a card says, the table view, the sorts and filters, a load's sheet, and why some loads say \"Not yet\".",
    level: "game",
    body: [
      p(`The Loads tab is where your trucks find work. Every open load your truck could take is there, with what it pays, where it goes, and what you'd have left after its costs. Learn to read it quickly, and most of the game gets easier.`),
      fromZero(
        [
          p(`A ${term("load-board", "load board")} is a marketplace for freight. Shippers and brokers post loads that need a truck. They say where and when, what kind of trailer, and sometimes a rate. Carriers search the board for work near their trucks. Real boards are mostly listings. A carrier sees a load, calls the broker and haggles over the phone.`),
          p(`LANES keeps the listing and replaces the phone call with two simple ways to take a load. You can take it right now at its posted price, or you can put in a sealed bid that gets settled at a set time.`),
        ],
        "What a load board is",
      ),
      h2("Who posts and who pays", "who-pays-for-the-board"),
      list([
        // Page batch P85a, item 12: population.humansOnly: the game runs no brokerage.
        `<b>Posters</b> are ${link("brokers", "brokers")} (${cfg.population.humansOnly?.enabled === true ? "each one is a brokerage run by a player" : "the game's own, plus any brokerage run by a player"}) and shippers posting their own freight directly.`,
        `<b>Carriers</b> (that's you) don't pay anything to look, bid or book.`,
        `<b>The ${term("board-fee", "board fee")}:</b> posters pay ${pct(b.posterFeePct)} of what the freight pays them.${fee > 0 ? ` A carrier pays the ${pct(fee)} settlement fee at delivery, on what the load pays.` : ""}`,
      ]),
      h2("Whose board you're looking at"),
      p(`You're always looking at the board for one truck. It starts from where that truck is now, or, if the truck is on a job, from where and when it will be free. You see only the loads for its trailer, so a dry van never sees reefer loads. The header names the city, how many loads are in reach, and when the next ${term("board-round", "board round")} is (${clock(r1)} and ${clock(r2)} game time). If you have more than one truck, pick which one at the top.`),
      h2("A load card"),
      table(
        ["Part", "What it tells you"],
        [
          ["The big figure", `FD profit. This is what the load would leave your company at its Book now, after fuel, driver pay, upkeep, tolls, the lessor's share if there is one, the empty miles before it and the empty miles you'll probably run after it. Green makes you money. Red loses it.`],
          ["The route", "The pickup town and the delivery town."],
          ["Miles and rate", "Loaded miles, empty miles to the pickup, and the rate per loaded mile. If there are empty miles, the card also gives you the rate over all the miles together."],
          ["The market tag", "You'll see this when the load is going to a market where loads outnumber trucks. It says market tight or market hot."],
          ["The strip", "The trip drawn to scale. Dashes are the empty miles and the solid line is the haul, with pick up by and deliver by at its ends."],
          ["A gray label", "You can't take this load yet, and the label says why. There's more on this below."],
        ],
      ),
      h3("Loaded rate and all-in rate"),
      p(`A load's ${term("rate-per-mile", "rate per mile")} counts only the loaded miles, because that's what the poster pays for. But your truck drives the empty ones too. Divide the pay by every mile, and you'll see what the trip really earns per mile driven:`),
      example({
        title: `One load, two ways to read its rate`,
        lines: [
          { say: `Pay: ${mi(loaded)} loaded at ${perMile(rate)}, an even market's rate in a new world`, fig: fd(pay) },
          { say: `Miles driven, with ${mi(empty)} empty first`, fig: mi(loaded + empty), op: "÷" },
        ],
        result: { say: "All-in rate per mile driven", fig: perMile(allIn), op: "=" },
        note: `The same load, ${mi(near)} away, comes to ${perMile(allInNear)} all-in. When a load has empty miles, the board shows both figures: "${num(rate, 2)}/mi loaded · ${num(allIn, 2)}/mi total".`,
      }),
      bars(
        [
          { label: "Loaded rate", value: rate, tone: "plain", text: perMile(rate) },
          { label: `All-in, ${mi(near)} empty`, value: allInNear, tone: "accent", text: perMile(allInNear) },
          { label: `All-in, ${mi(empty)} empty`, value: allIn, tone: "warn", text: perMile(allIn) },
        ],
        { caption: "The pay is the same. The more empty miles you run, the less you earn per mile driven." },
      ),
      julia(`The profit figure already does this math, plus the fuel and everything else. I only mention it so you can do it in your head on the bus.`),
      h2("Sorting"),
      table(
        ["Sort", "Puts first"],
        [
          ...(cfg.windows.enabled ? [["Pickup", "The loads whose pickup closes soonest. This is the default."]] : []),
          ["Nearest", "The loads with the fewest empty miles to the pickup."],
          ["Best pay", "The loads that pay the most."],
          ["Hot markets", "Loads going to cities where loads outnumber trucks, so your next load practically finds you."],
        ],
      ),
      p(`After you lose a bid, <b>Bid again</b> sorts the board by what each load would make you at the rate where loads like it usually clear, so your next bid lands closer to the mark.`),
      h2("Filtering"),
      p(`<b>Filter</b> opens five fields. If any are set, the button says how many, and <b>Widen the search</b> clears them all.`),
      table(
        ["Field", "Shows only"],
        [
          ["Destination", "Loads going to a city (Tampa, or Tampa, FL), a state (FL or Florida), a market, or a zone, from Z0 for New England to Z9 for the Pacific. You can enter several at once, with commas between them."],
          ["Rate per mile, min", "Loads that pay at least this much per loaded mile."],
          ["Trip miles, max", "Trips no longer than this. Short hauls keep a driver close to home."],
          ["Empty miles, max", "Pickups no farther than this from the truck."],
          ["Commodity or place", "Loads that match your search, like produce or Tulsa."],
        ],
      ),
      p(`If new loads come in while you're looking, they wait above the list under a button, so the cards never jump under your finger.`),
      h2("The table"),
      p(`On a laptop, <b>Table</b> shows the same loads in one dense table you can sort. It lists age on the board, rate, trip length, lane, empty miles${cfg.windows.enabled ? ", ready, pick up by and deliver by" : ""}, trailer, the load, your profit, the poster, and the poster's score (their reputation and on-time record). A row opens right where it is, with the load's trip, rate and company details, plus Book now and a bid field. The table finds loads for one idle truck at a time. Pick which one at the top.`),
      h2("A load's sheet"),
      p(`Tap a card to open its sheet:`),
      table(
        ["Part", "Lines"],
        [
          ["Route", `Pick up, Deliver by, Miles (loaded and empty), Driving time, and Reload at the destination. That last one tells you how easily the truck finds its next load there, and about how far it will run empty to get it.`],
          ["The money", `Book now, Your break-even, Profit at book-now, Usually clears near, and the Ceiling.`],
          ["Shipper", `Who posted it, their on-time record and their vetting level.`],
          ["More about this load", `Commodity, cargo value, tolls, two-lane roads, and the season.`],
        ],
      ),
      p(`At the bottom you'll find Book now, with its rate and your profit, and Bid, with the ${term("bid-rail", "bid rail")} above it. ${link("book-now", "Book now")} and ${link("bidding", "Bidding")} cover each one, and ${link("break-even", "Break-even")} explains the money lines.`),
      h2("Loads you can't take yet"),
      p(`A load with a gray label is there so you know it exists, but something is keeping your truck from taking it. The label gives you the short version. The sheet gives you the full one, starting with "Not yet:". These are the usual reasons:`),
      table(
        ["Label says", "What it means", "What opens it"],
        [
          cleanLoads(cfg)
            ? ["Its broker vets", `The poster wants carriers that have delivered ${countWord(cleanLoads(cfg))} loads and haven't released or missed one, or have been in business for ${v.standard.minAuthorityDays} days.`, "Deliveries. The label says how many you have. If you've released or missed a load, you'll have to wait, and the label gives the date."]
            : ["Its broker vets", `The poster wants carriers that have been in business for ${v.standard.minAuthorityDays} days.`, "Time. The label gives the date your company reaches that."],
          ["Its broker vets strictly", `The poster wants ${v.strict.minAuthorityDays} days in business and ${v.strict.minDelivered} loads delivered.`, "Time, and more loads delivered."],
          ["Local carriers first", "The shipper offers it to carriers based nearby for a round.", "The next round. The label gives the hour."],
          ["A hot load needs a team", "Its window is too tight for one driver's legal hours.", "A team of two drivers in the truck."],
          ["Reaches it too late", "From where it will be free, the truck can't make the pickup or the deadline.", "A closer truck, or another load."],
          ["Home time", "The driver is due home, or will still be on days off when the pickup closes.", "The days off ending, or you calling them off."],
          ["You released it", "You gave this load back after you booked it, so it's for another carrier now.", "Nothing. You can't get it back."],
        ],
      ),
      p(`When every load in reach fails for the same reason, one line under the header says so. When there are open loads but none of them pays, the board tells you that too, and it points you to any load where a bid above Book now would pay.`),
      inLanes({ screen: "Loads tab", control: "a card, Sort, Filter, Table" }, [p(`Hold or hover over any control to see what it does. <b>Rates by hub</b> opens Rates, which shows what each market has paid lately (${link("reading-the-market", "Reading the market")}).`)]),
      h2("How loads arrive and leave"),
      p(`New freight is posted at every board round, but not all of it is for today. Shippers often post a load a day or more before it's ready at the dock, so the board always has a mix of now and later.`),
      ...(cfg.windows.enabled
        ? [
            table(
              ["Ready", "Share of new loads"],
              cfg.windows.leadDays.map(([from, to, share]) => [from === 0 && to === 0 ? "The day it's posted" : from === to ? `${from === 1 ? "The next day" : `In ${from} days`}` : `In ${from} to ${to} days`, pct(share)]),
              "How far ahead freight is posted.",
            ),
            p(`Once a load is Ready, its pickup stays open for ${cfg.windows.pickupHours.firstCome} hours at a first-come dock, and ${cfg.windows.pickupHours.appointment} hours where the dock books appointments. Its Deliver by follows from there (${link("delivery-windows", "Delivery windows")}). A load leaves the board when someone books it, when a round awards it, or when its pickup closes and nobody has taken it. In that last case it's lost, and it never gets posted again.`),
          ]
        : []),
      p(`Intel can also open the board filtered to one poster ("Posted by", with an X to clear it). That's handy when you want to see one broker's freight.`),
      h3("Reading the Reload line"),
      p(`The sheet's Route part ends with <b>Reload at</b> the destination. It gives you a word (good, fair or poor) and about how many miles a truck there typically runs empty to its next load. Next to it is the destination's market: its loads per truck, and the word tight or hot when loads outnumber trucks there. Together they answer the question every good dispatcher asks before booking: and then what? ${link("reload-odds", "Reload odds")} explains where the figures come from.`),
      h2("What this means for your decisions"),
      list([
        `Sort by Pickup to see what's urgent, by Nearest for cheap reloads, and by Hot markets for places where the next load will be easy to find.`,
        `The big figure already counts the empty runs before and after the load. Two loads with the same rate can be far apart in profit.`,
        `A gray label isn't a dead end. Most of these loads open up with time, another round, or a better record.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Sorting by Best pay and stopping there.</b> Pay isn't profit. Look at the big figure.`,
        `<b>Forgetting that filters are on.</b> If the board looks empty, check for "Filter ·" and widen the search.`,
        `<b>Reading the loaded rate as the whole story.</b> Empty miles water it down.`,
      ]),
      h2("Read next"),
      list([`Before: ${link("first-load", "Your first load")}.`, `Next: ${link("book-now", "Book now")}, ${link("bidding", "Bidding")}, ${link("break-even", "Break-even")}.`, `Deeper: ${link("places-and-commodities", "Places and commodities")}, ${link("delivery-windows", "Delivery windows")}, ${link("vetting", "Vetting")}.`]),
    ],
  });
};
