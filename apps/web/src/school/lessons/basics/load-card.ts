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
  x.c ? busy : "There's no company yet, so no truck and no board. Pick a home and name your company: your truck waits there with a board of loads. Then take this step again.";

/** 1.4: read every figure on a load's card and its sheet. No figure typed; none needed. */
export const LOAD_CARD = lesson({
  id: "load-card",
  course: "basics",
  title: "Reading a load",
  aim: "Read a load's card and its sheet: the profit, the route, the miles, the rate, the poster, and what comes after.",
  minutes: 4,
  wiki: "load-board",
  steps: [
    say("Every load answers the same questions: where from, where to, by when, what it pays, and what it leaves you once the costs are paid. The card answers them at a glance; the sheet answers them in full. Its strip draws the trip to scale: dashes for the empty run, solid for the haul.", {
      mood: "wave",
      picture: flow(["Your truck", "Pickup", "Delivery"], ["empty, unpaid", "loaded, paid"], "A trip, as a card's strip draws it"),
    }),
    show(
      ["board.card", "table.row"],
      (x) =>
        `The big figure is profit: what the load would leave you at Book now, its posted price, after fuel, driver pay, upkeep, tolls, the lessor's share (the firm you lease from)${x.cfg.token.settlementFee?.enabled ? ", the settlement fee" : ""} and the empty runs before and after. Green pays; red loses money. Beside it: the route, the miles and the rate.`,
      {
        open: go.to("board.card"),
        notHere: board("This would be a load's card on the board. No truck of yours can take a load right now: it's busy, or the company is still being set up. Once a truck comes free, take this step again."),
        mood: "point",
      },
    ),
    say("A rate counts loaded miles only, because that's what the poster pays for. Your truck drives the empty ones too. So where there are empty miles, the sheet's Book now line adds a second rate, over every mile driven: the /mi total. Same pay, more empty miles, less per mile. The profit figure already did that sum for you."),
    show(["board.dest", "board.filter"], "Filter narrows the board: a destination town or state, a least rate, the longest trip, the most empty miles, or a word like produce. If the board ever looks oddly empty, check whether a filter is still on before you despair.", {
      open: go.to("board.filter"),
      notHere: board("Filter stands at the head of the board, once a truck of yours is free to read it for. Once a truck comes free, take this step again."),
    }),
    show("sheet.route", "Tap a card and its sheet opens. Route gives the pickup, Deliver by, loaded and empty miles, the driving time and Reload at the destination: how easily the truck finds its next load there. Every good dispatcher asks it before booking: and then what?", {
      open: go.loadSheet("sheet.route"),
      notHere: board("This would be a load's sheet, its Route open. No truck of yours can take a load right now; as soon as one is free, the board opens a sheet for it."),
    }),
    show(["sheet.poster", "sheet.shipper"], "Shipper is about who posted the load, the one who pays you. Where a company posted it, it's named here with its on-time record, and its card opens from the name. Vetting says how strictly the poster picks its carriers.", {
      open: posterOrShipper,
      notHere: board("This would be the poster's part of a load's sheet. No sheet can open right now, as no truck of yours is free for a load."),
    }),
    ask("Two loads pay the same rate per mile. What tells them apart best?", [
      right("The big profit figure on each card.", "Yes. It counts the empty miles before and after, the tolls and the rest, so the same rate can leave very different money."),
      wrong("The one going further, since it pays more.", "More pay, but also more fuel and more of the driver's hours. The profit figure weighs it all for you."),
      wrong("Nothing: same rate, same load.", "Close, but the empty miles to each pickup and the reload after can be miles apart. The profit figure sees both."),
    ]),
  ],
});
