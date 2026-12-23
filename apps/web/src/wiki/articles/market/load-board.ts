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
      p(`The Loads tab is where your trucks find work. Every open load your truck could take is there, with what it pays, where it goes, and what it would leave you after its costs. Learn to read it quickly and most of the game gets easier.`),
      fromZero(
        [
          p(`A ${term("load-board", "load board")} is a marketplace for freight. Shippers and brokers post loads that need a truck: where, when, what kind of trailer, sometimes a rate. Carriers search it for work near their trucks. Real boards are mostly listings: a carrier sees a load, calls the broker and haggles over the phone.`),
          p(`LANES keeps the listing and replaces the phone call with two clean ways to take a load: at its posted price now, or by a sealed bid settled at a set time.`),
        ],
        "What a load board is",
      ),
      h2("Who posts and who pays", "who-pays-for-the-board"),
      list([
        // Page batch P85a, item 12: population.humansOnly: the game runs no brokerage.
        `<b>Posters:</b> ${link("brokers", "brokers")}, ${cfg.population.humansOnly?.enabled === true ? "each a brokerage a player runs" : "the AI ones and any brokerage a player runs"}, and shippers posting their own freight direct.`,
        `<b>Carriers</b> (you) pay nothing to look, bid or book.`,
        `<b>The ${term("board-fee", "board fee")}:</b> posters pay ${pct(b.posterFeePct)} of what the freight pays them.${fee > 0 ? ` A carrier pays the ${pct(fee)} settlement fee on what a load pays it, at delivery.` : ""}`,
      ]),
      h2("Whose board you're looking at"),
      p(`The board is always read for one truck: from where it stands, or for a truck on a job, from where and when it comes free. Only loads for its trailer show; a dry van never sees reefer loads. The header names the city, how many loads are in reach and when the next ${term("board-round", "board round")} is (${clock(r1)} and ${clock(r2)} game time). With more than one truck, pick which one at the top.`),
      h2("A load card"),
      table(
        ["Part", "What it tells you"],
        [
          ["The big figure", `FD profit: what the load would leave your company at its Book now, after fuel, driver pay, upkeep, tolls, the lessor's share if any, the empty miles before it and the empty miles you're likely to run after. Green pays; red loses money.`],
          ["The route", "The pickup town and the delivery town."],
          ["Miles and rate", "Loaded miles, empty miles to the pickup, and the rate per loaded mile. With empty miles, the card also gives the rate over all of them together."],
          ["The market tag", "When the load is bound for a market where loads outnumber trucks: market tight, or market hot."],
          ["The strip", "The trip to scale: dashes for the empty miles, solid for the haul, with pick up by and deliver by at its ends."],
          ["A grey label", "You can't take this load yet, and why. See below."],
        ],
      ),
      h3("Loaded rate and all-in rate"),
      p(`A load's ${term("rate-per-mile", "rate per mile")} counts only the loaded miles, because that's what the poster pays for. But your truck drives the empty ones too. Dividing the pay over every mile tells you what the trip really earns per mile driven:`),
      example({
        title: `One load, two ways to read its rate`,
        lines: [
          { say: `Pay: ${mi(loaded)} loaded at ${perMile(rate)}, an even market's rate in a new world`, fig: fd(pay) },
          { say: `Miles driven, with ${mi(empty)} empty first`, fig: mi(loaded + empty), op: "÷" },
        ],
        result: { say: "All-in rate per mile driven", fig: perMile(allIn), op: "=" },
        note: `The same load ${mi(near)} away is ${perMile(allInNear)} all-in. The board shows both figures when a load has empty miles: "${num(rate, 2)}/mi loaded · ${num(allIn, 2)}/mi total".`,
      }),
      bars(
        [
          { label: "Loaded rate", value: rate, tone: "plain", text: perMile(rate) },
          { label: `All-in, ${mi(near)} empty`, value: allInNear, tone: "accent", text: perMile(allInNear) },
          { label: `All-in, ${mi(empty)} empty`, value: allIn, tone: "warn", text: perMile(allIn) },
        ],
        { caption: "Same pay, more empty miles, less per mile driven." },
      ),
      julia(`The profit figure already does this sum, and the fuel, and the rest. I mention it so you can do it in your head on the bus.`),
      h2("Sorting"),
      table(
        ["Sort", "Puts first"],
        [
          ...(cfg.windows.enabled ? [["Pickup", "The loads whose pickup closes soonest. The default."]] : []),
          ["Nearest", "The fewest empty miles to the pickup."],
          ["Best pay", "The highest pay."],
          ["Hot markets", "Loads bound for cities where loads outnumber trucks, so the next load finds you there."],
        ],
      ),
      p(`After a bid that lost, <b>Bid again</b> sorts the board by where loads like that one usually clear, so the next bid lands nearer the mark.`),
      h2("Filtering"),
      p(`<b>Filter</b> opens five fields. With any set, the button says how many, and <b>Widen the search</b> clears them all.`),
      table(
        ["Field", "Shows only"],
        [
          ["Destination", "Loads going to a city (Tampa, or Tampa, FL), a state (FL or Florida), a market, or a zone, Z0 for New England to Z9 for the Pacific. Several at once, with commas."],
          ["Rate per mile, min", "Loads paying at least this per loaded mile."],
          ["Trip miles, max", "Trips no longer than this; short hauls keep a driver near home."],
          ["Empty miles, max", "Pickups no further than this from the truck."],
          ["Commodity or place", "A search: produce, or Tulsa."],
        ],
      ),
      p(`New loads arriving while you look wait above the list under a button, so the cards never jump under your finger.`),
      h2("The table"),
      p(`On a laptop, <b>Table</b> shows the same loads as a dense, sortable table: age on the board, rate, trip length, lane, empty miles${cfg.windows.enabled ? ", ready, pick up by and deliver by" : ""}, trailer, the load, your profit, the poster, and the poster's score (their reputation and on-time record). A row opens in place with the load's trip, rate and company details, with Book now and a bid field. The table finds loads for one idle truck at a time; pick which at its top.`),
      h2("A load's sheet"),
      p(`Tap a card and its sheet opens:`),
      table(
        ["Part", "Lines"],
        [
          ["Route", `Pick up, Deliver by, Miles (loaded and empty), Driving time, and Reload at the destination: how easily the truck finds its next load there and about how far it will run empty for it.`],
          ["The money", `Book now, Your break-even, Profit at book-now, Usually clears near, and the Ceiling.`],
          ["Shipper", `Who posted it, their on-time record and their vetting level.`],
          ["More about this load", `Commodity, cargo value, tolls, two-lane roads, and the season.`],
        ],
      ),
      p(`At the foot: Book now, with its rate and your profit, and Bid with the ${term("bid-rail", "bid rail")} above it. ${link("book-now", "Book now")} and ${link("bidding", "Bidding")} take each in turn; ${link("break-even", "Break-even")} explains the money lines.`),
      h2("Loads you can't take yet"),
      p(`A load with a grey label shows so you know it exists, but something stands between it and your truck. The label says what; the sheet says it in full, starting "Not yet:". The usual reasons:`),
      table(
        ["Label says", "What it means", "What opens it"],
        [
          ["Its broker vets", `The poster wants carriers ${v.standard.minAuthorityDays} days in business.`, "Time. The label gives the date yours gets there."],
          ["Its broker vets strictly", `${v.strict.minAuthorityDays} days in business and ${v.strict.minDelivered} loads delivered.`, "Time and loads delivered."],
          ["Local carriers first", "The shipper offers it to carriers based nearby for a round.", "The next round; the label gives the hour."],
          ["A hot load needs a team", "Its window is too tight for one driver's legal hours.", "A team of two drivers in the truck."],
          ["Reaches it too late", "From where it will be free, the truck can't make the pickup or the deadline.", "A nearer truck, or another load."],
          ["Home time", "The driver is due home, or on days off past the pickup.", "Their days off ending, or calling them off."],
          ["You released it", "You dropped this load after booking it; it's another carrier's now.", "Nothing: it stays theirs."],
        ],
      ),
      p(`When every load in reach fails the same way, one line under the header says so. And when loads are open but none pays, the board says that too, and points to any load where a bid above Book now would pay.`),
      inLanes({ screen: "Loads tab", control: "a card, Sort, Filter, Table" }, [p(`Hold or hover any control for its line. <b>Rates by hub</b> opens Rates, for what each market has paid lately (${link("reading-the-market", "Reading the market")}).`)]),
      h2("How loads arrive and leave"),
      p(`New freight is posted at every board round. Not all of it is for today: a shipper posts a load some days before it's ready at the dock, so the board always holds a mix of now and later.`),
      ...(cfg.windows.enabled
        ? [
            table(
              ["Ready", "Share of new loads"],
              cfg.windows.leadDays.map(([from, to, share]) => [from === 0 && to === 0 ? "The day it's posted" : from === to ? `${from === 1 ? "The next day" : `In ${from} days`}` : `In ${from} to ${to} days`, pct(share)]),
              "How far ahead freight is posted.",
            ),
            p(`From its Ready time, a load's pickup stays open ${cfg.windows.pickupHours.firstCome} hours at a first-come dock and ${cfg.windows.pickupHours.appointment} hours where the dock books appointments; its Deliver by follows from there (${link("delivery-windows", "Delivery windows")}). A load leaves the board when someone books it, when a round awards it, or when its pickup closes untaken: then it's lost, and never posted again.`),
          ]
        : []),
      p(`Intel can also open the board filtered to one poster ("Posted by", with a cross to clear it), for when you want to see a particular broker's freight.`),
      h3("Reading the Reload line"),
      p(`The sheet's Route part ends with <b>Reload at</b> the destination: a word (good, fair or poor) and about how many miles a truck there typically runs empty to its next load. Beside it, the destination's market: its loads per truck, and the word tight or hot when loads outnumber trucks there. The two together answer the question every good dispatcher asks before booking: and then what? ${link("reload-odds", "Reload odds")} explains where the figures come from.`),
      h2("What this means for your decisions"),
      list([
        `Sort by Pickup for what's urgent, Nearest for cheap reloads, Hot markets for where the next load will be easy.`,
        `The big figure already counts the empty runs before and after. Two loads with the same rate can be far apart in profit.`,
        `A grey label isn't a dead end: most open with time, a round, or a record.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Sorting by Best pay and stopping there.</b> Pay isn't profit. Look at the big figure.`,
        `<b>Forgetting filters are on.</b> If the board looks empty, check for "Filter ·" and widen the search.`,
        `<b>Reading the loaded rate as the whole story.</b> Empty miles dilute it.`,
      ]),
      h2("Read next"),
      list([`Before: ${link("first-load", "Your first load")}.`, `Next: ${link("book-now", "Book now")}, ${link("bidding", "Bidding")}, ${link("break-even", "Break-even")}.`, `Deeper: ${link("places-and-commodities", "Places and commodities")}, ${link("delivery-windows", "Delivery windows")}, ${link("vetting", "Vetting")}.`]),
    ],
  });
};
