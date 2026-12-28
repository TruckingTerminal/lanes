import type { Ctx, Opener } from "../../kit.js";
import { ask, flow, go, lesson, loadIs, right, say, show, wrong } from "../../kit.js";

/**
 * The poster's line: a load posted by a company opens on its sheet with the Shipper fold open (sheet.poster); where none
 * is in reach, any load a free truck can take, the same fold open (sheet.shipper). Both open the Shipper fold.
 */
const posterOrShipper: Opener = {
  id: "loadCard:poster",
  screen: "loads",
  unfold: ["sheet.shipper"],
  open: (x) => go.sheetWhere(loadIs.posted, "sheet.shipper").open(x) || go.loadSheet("sheet.shipper").open(x),
};

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "You don't have a company yet, so there's no truck and no board. Pick a home and name your company, and your truck will be waiting there with a board of loads. Then take this step again.";

/** 1.4: read every figure on a load's card and its sheet. No figure typed; none needed. */
export const LOAD_CARD = lesson({
  id: "load-card",
  course: "basics",
  title: "Reading a load",
  aim: "Read a load's card and its sheet: the profit, the route, the miles, the rate, the poster, and what comes after.",
  minutes: 4,
  wiki: "load-board",
  steps: [
    say("Every load answers the same questions. Where does it start and end, and by when? What does it pay, and what's left after costs? The card gives you the quick answers, and the sheet gives you all of them. The strip draws the trip to scale, with dashes for the empty part and a solid line for the haul.", {
      mood: "wave",
      picture: flow(["Your truck", "Pickup", "Delivery"], ["empty, unpaid", "loaded, paid"], "A trip, as a card's strip draws it"),
    }),
    show(
      ["board.card", "table.row"],
      (x) =>
        `The big figure is your profit. It's what you'd keep at Book now, the load's posted price, after fuel, driver pay, upkeep, tolls, the share for the lessor (who you lease from)${x.cfg.token.settlementFee?.enabled ? ", the settlement fee" : ""} and the empty miles before and after. Green makes money. Red loses it. Next to it are the route, the miles and the rate.`,
      {
        open: go.to("board.card"),
        notHere: board("This would be a load's card on the board. None of your trucks can take a load right now. They're either busy, or your company is still being set up. Once a truck is free, take this step again."),
        mood: "point",
      },
    ),
    say("A rate only counts loaded miles, because that's all the poster pays for. Your truck still drives the empty ones. So if there are any, the sheet's Book now line adds a second rate, the /mi total, which counts every mile. It's the same pay spread over more miles. The profit figure already does that math for you."),
    show(["board.dest", "board.filter"], "Filter narrows down the board. You can set a destination town or state, a minimum rate, the longest trip, the most empty miles, or a word like produce. If the board ever looks strangely empty, check whether a filter is still on before you panic.", {
      open: go.to("board.filter"),
      notHere: board("Filter is at the top of the board when one of your trucks is free. Once one is, take this step again."),
    }),
    show("sheet.route", "Tap a card and its sheet opens. Route shows the pickup, Deliver by, loaded and empty miles, and the driving time. It also shows Reload at the destination, which is how easily the truck will find its next load there. Before booking, a good dispatcher always asks: and then what?", {
      open: go.loadSheet("sheet.route"),
      notHere: board("This would be a load's sheet with its Route open. None of your trucks can take a load right now. As soon as one is free, the board opens a sheet for it."),
    }),
    show(["sheet.poster", "sheet.shipper"], "Shipper tells you who posted the load, and that's who pays you. If a company posted it, you'll see its name and its on-time record, and you can tap the name to open its card. Vetting says how picky the poster is about the carriers it uses.", {
      open: posterOrShipper,
      notHere: board("This would be the poster's part of a load's sheet. No sheet can open right now, because none of your trucks is free for a load."),
    }),
    ask("Two loads pay the same rate per mile. What's the best way to tell them apart?", [
      right("The big profit figure on each card.", "Yes. It counts the empty miles before and after, the tolls and everything else, so two loads at the same rate can leave you with very different money."),
      wrong("The one going farther, since it pays more.", "It pays more, but it also uses more fuel and more of the driver's hours. The profit figure weighs all of that for you."),
      wrong("Nothing. Same rate, same load.", "Close, but the empty miles to each pickup and the next load after it can be miles apart. The profit figure counts both."),
    ]),
  ],
});
