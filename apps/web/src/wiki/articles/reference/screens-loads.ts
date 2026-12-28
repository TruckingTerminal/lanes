import type { EconomyConfig } from "@lanes/config";
import { article, clock, h2, h3, julia, link, list, num, p, pct, term } from "../../kit.js";
import { BOARD, LOAD, ROUND } from "../../../copy.js";
import { BIDRAIL } from "../../../copy-bid.js";
import { PENDING } from "../../../copy-pending.js";
import { controls, said, screenFirst, screenIntro, ui } from "../../w6b-shared.js";

/**
 * R5, the Loads tab. True to ui/panels/Board.tsx (the cards and the table, the profit figure, the trip strip, the
 * chips, the sheet, bids out and results), the bid rail (rail.*), the city page (city.*), config time.boardRoundHours,
 * board.maxBidsPerTruckPerRound and board.handBidFloor (engine actions.ts handBidFloorBlock: a share of the load's Book
 * now, for a person's hand bids only). The control lines are the game's own (helplines.ts).
 */
export default (cfg: EconomyConfig) => {
  const rounds = cfg.time.boardRoundHours.map((h) => clock(h));
  const floor = cfg.board.handBidFloor ?? 0;
  return article({
    id: "screens-loads",
    section: "reference",
    title: "The Loads tab, card by card",
    summary: "Every part of the Loads tab: the board as cards or a table, the filters, a load's card and its sheet, the bid rail, your bids and their results, and a city's page.",
    level: "reference",
    body: [
      p(
        `Loads is the ${term("load-board")}: freight that's waiting for a truck. What you see depends on where and when your truck will be free. You can book a load at its ${term("book-now")} price and it's yours right away, or you can bid and wait for the round, when all the bids are settled. Rounds close at ${rounds.join(" and ")} every game day. This page goes through the tab part by part. ${link("load-board")}, ${link("book-now")} and ${link("bidding")} explain the rules.`,
      ),
      h2("The board"),
      screenIntro("loads"),
      p(
        "The top of the board names the truck you're finding a load for. If you have more than one, press another truck's chip to switch. Below that, you choose the view (cards or a table), the sort and the filters. If new loads come in while you're reading, they wait behind a pill that counts them, so the list doesn't shuffle under your finger.",
      ),
      controls([
        ["a truck's chip, at the top of the board", "board.truck", "1"],
        [ui(PENDING.boardCards), "board.cards"],
        [ui(BOARD.table), "board.table"],
        [`the list beside ${ui(BOARD.sortLabel)}`, "board.sort"],
        [`${ui(BOARD.filter)}, with how many filters are on`, "board.filter"],
        [`the box under ${ui(BOARD.destination)}`, "board.dest"],
        [`the box under ${ui(BOARD.minRpm)}`, "board.minRpm"],
        [`the box under ${ui(BOARD.maxMiles)}`, "board.maxMiles"],
        [`the slider under ${ui(BOARD.maxEmpty)}`, "board.maxEmpty"],
        [`the box under ${ui(BOARD.query)}`, "board.query"],
        [`the pill that counts the ${said("new loads", "copy-menus.ts")}`, "board.newLoads"],
        [ui(BOARD.widen), "board.widen"],
        [`${said("Show", "copy.ts")} and how many more`, "board.more"],
        [ui(BOARD.ratesByHub), "board.rates"],
      ]),
      h3("A load's card"),
      p(
        "Each card leads with one big figure: what you'd have left at the Book now price after the costs of the run. It's green when the load pays and red when it doesn't. Beside it are the route, the loaded miles, the empty miles to the pickup and the rate. Below that is a picture of the trip, drawn to scale from the time the truck is free. It shows the empty run, the wait at the shipper, the haul and the wait at the receiver. Small marks show when the pickup closes and when the load is due.",
      ),
      p("You may also see small notes about:"),
      list([
        "a bid that would make a red load pay, if there is one;",
        "a hot or tight market at the destination, or one with few loads going out;",
        "a destination where your trucks have recently sat for a day or more;",
        "a same-day window;",
        ...(cfg.dispatcher.limits.enabled ? ["on a truck you drive yourself, your own pay for the run, in small gray print. It isn't part of the profit."] : []),
      ]),
      p(
        "A load the truck can't take is grayed out, with the reason under it. It might need a different trailer, have a window the truck can't make, or break a rule. If every load in view is blocked for the same reason, one line above the list says so instead.",
      ),
      h3("The table"),
      p("The table shows the same loads in columns, so they're easy to compare. Press a row, and Book now and a bid box open under it."),
      controls([
        [`the list under ${said("Truck", "ui/panels/Loads.tsx")}`, "table.truck"],
        [`the box under ${said("Origin", "ui/panels/Loads.tsx")}`, "table.origin"],
        [`the box under ${said("Empty miles, max", "ui/panels/Loads.tsx")}`, "table.maxEmpty"],
        [`the list under ${said("Destination", "ui/panels/Loads.tsx")}`, "table.dest"],
        [`the box under ${said("Equipment", "ui/panels/Loads.tsx")}`, "table.equip"],
        [`the box under ${said("Commodity or place", "ui/panels/Loads.tsx")}`, "table.query"],
        ["a column's head", "table.sort", "that column"],
        ["a load's row", "table.row"],
        [`${said("Bid", "ui/panels/Loads.tsx")} (${said("Change bid", "ui/panels/Loads.tsx")} once yours is in)`, "table.bid"],
        [`${said("Withdraw bid", "ui/panels/Loads.tsx")} and the bid`, "table.withdraw"],
      ]),
      h2("A load's sheet"),
      screenIntro("load"),
      p(
        `The sheet shows you everything about the load: the route with its times and driving hours, the money line by line, the shipper and the poster with their records, and the cargo with its value and anything special on the road. Book now and the bid stay at the bottom of the sheet.${
          floor > 0 ? ` A bid you place by hand has to be at least ${pct(floor)} of the load's Book now price. If yours is lower, the sheet turns it down and tells you the lowest bid it will take.` : ""
        }`,
      ),
      controls([
        [ui(LOAD.route), "sheet.route"],
        [`${ui(LOAD.shipper)}, with the poster's name`, "sheet.shipper"],
        ["the poster's name, inside that section", "sheet.poster"],
        [ui(LOAD.more), "sheet.more"],
        [`${said("Book now", "copy-bid.ts")}, with the profit or the rate`, "sheet.book"],
        [`${ui(PENDING.bidChipEmpty)}, with your rate once you set one`, "sheet.bid"],
        [said("−", "ui/panels/Board.tsx"), "sheet.down"],
        [said("+", "ui/panels/Board.tsx"), "sheet.up"],
        ["the bid box between them", "sheet.bidField"],
        ["the bid rail's slider", "rail.slider"],
        [`a mark on the rail (${Object.values(BIDRAIL.mark).map(ui).join(", ")}), with its rate`, "rail.mark", "market"],
        [ui(LOAD.withdraw), "sheet.withdraw"],
      ]),
      p(
        `The ${term("bid-rail")} is a slider with your break-even and other useful rates marked on it, so you can see at a glance where your bid falls. When your dispatcher bids for a truck, it places up to ${num(cfg.board.maxBidsPerTruckPerRound)} bids for it each round. ${link("break-even")} explains the red zone, and ${link("price-a-bid")} explains where to set a bid.`,
      ),
      h2("Your bids, and what happened to them"),
      p(
        "Your bid waits until the round. Until then, it shows on the board as a ticket. You can open it and change your bid or take it back for free. After the round, each result flips over once and tells you if you won, or who beat you. If you lost, you can open the truck's next-best load, or sort the board by what loads like that one usually go for, so your next bid has a better chance.",
      ),
      controls([
        ["a bid's card, while it waits for the round", "board.bidOut"],
        [ui(BIDRAIL.takeBack), "board.takeBack"],
        ["the line naming who won it, and at what rate", "board.lostTo"],
        [`${said("Next best", "copy-bid.ts")}, with the load and its profit`, "board.nextBest"],
        [ui(ROUND.bidAgain), "board.bidAgain"],
        [`${ui(BIDRAIL.skip)}, with how many more`, "board.nextResult"],
        [ui(ROUND.ok), "board.resultOk"],
        [`${said("Book now", "copy.ts")}, with the rate and the profit, on a truck's next pick`, "next.book"],
        [`${said("Bid", "copy-pending.ts")} and the rate a mile, on a truck's next pick`, "next.bid"],
      ]),
      h3("A poster's loads"),
      p(
        `From a company's page in Intel, you can open the board with only that company's loads showing. A chip tells you whose loads you're looking at. Press its ✕ to see every load again. ${link("intel")} has more.`,
      ),
      controls([["✕ on the poster's chip", "board.showEvery"]]),
      h2("A city's page"),
      screenIntro("city"),
      p(
        `Press a city on the map, or its name anywhere in the game, and its page opens over the map. It shows the loads leaving the city now, its market in figures, the companies based there and your trucks in town. ${link("reading-the-market")} explains the figures.`,
      ),
      controls([
        [said("Board", "ui/CityPane.tsx"), "city.board"],
        [`${said("Every load here", "ui/CityPane.tsx")} and how many`, "city.every", "this city"],
        [said("The market in figures", "ui/CityPane.tsx"), "city.figures"],
        [`${said("Open", "ui/CityPane.tsx")} and the big city a town trades with`, "city.openHub", "the hub"],
        [`${said("Send to", "copy.ts")} and the city`, "city.sendTo", "this city"],
        [`${said("Truck", "ui/CityPane.tsx")} and its number, among your trucks here`, "city.yourTruck", "1"],
        ["a company's name, among those based here", "city.company", "a company"],
        ["your company's name, among them", "city.yourCompany", "your company"],
      ]),
      julia(`New here? ${screenFirst("loads")}`),
    ],
  });
};
