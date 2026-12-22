import { ask, fig, flow, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";

/** The first lesson: what a load is, who is in it, and who pays whom. Its figures come from the config (x.cfg). */
export const WHAT_A_LOAD_IS = lesson({
  id: "what-a-load-is",
  course: "basics",
  title: "What a load is, and who pays whom",
  aim: "Read a load on the board and say who pays you for it, how much of it reaches you, and when.",
  minutes: 4,
  wiki: "who-moves-freight",
  steps: [
    say("A load is one job: goods that have to get from one town to another by a set time. A shipper has the goods, a receiver wants them, and a carrier moves them. The carrier is you. You're paid for the miles with cargo aboard; miles driven empty to a pickup earn nothing.", {
      mood: "wave",
      picture: flow(["Shipper", "Your truck", "Receiver"], ["picks up", "delivers"], "One load"),
    }),
    say(
      (x) =>
        `Often there's a broker in the middle: a firm that finds trucks for freight. About ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of the market's own freight goes through brokers here. The shipper pays the broker, the broker keeps a margin and pays you. The rule of thumb: whoever posted the load pays you.`,
      { picture: flow(["Shipper", "Broker", "You"], ["pays", "pays you"], "Who pays whom") },
    ),
    say(
      (x) =>
        x.cfg.token.settlementFee?.enabled
          ? `The board charges the poster ${fig.pct(x.cfg.board.posterFeePct)} of what the freight pays; bidding costs you nothing. The game takes a settlement fee of ${fig.pct(x.cfg.token.settlementFee.share)} of your pay at delivery. Here's a load that pays 1,000 FD, before fuel, wages and the rest.`
          : `The board charges the poster ${fig.pct(x.cfg.board.posterFeePct)} of what the freight pays; bidding costs you nothing. Here's a load that pays 1,000 FD, before fuel, wages and the rest.`,
      {
        picture: worked(
          [
            { label: "The load pays you", value: () => fig.fd(1000), tone: "good" },
            { label: "Settlement fee", value: (x) => `−${fig.fd(x.cfg.token.settlementFee?.enabled ? 1000 * x.cfg.token.settlementFee.share : 0)}`, tone: "bad" },
            { label: "The poster's board fee (theirs)", value: (x) => fig.fd(1000 * x.cfg.board.posterFeePct), tone: "plain" },
          ],
          { label: "Reaches you", value: (x) => fig.fd(1000 * (1 - (x.cfg.token.settlementFee?.enabled ? x.cfg.token.settlementFee.share : 0))), tone: "accent" },
          "A 1,000 FD load, in round figures",
        ),
      },
    ),
    say(
      (x) => {
        const k = x.cfg.token.payment;
        return k.lessorPaysOnDelivery
          ? `When: on the truck you lease at the start, you're paid the day you deliver. On a truck of your own, the poster pays ${k.termsDays} days after delivery, while fuel and wages go out as they come. That gap is why a careful owner keeps a month of costs in cash.`
          : `When: the poster pays ${k.termsDays} days after delivery, while fuel and wages go out as they come. That gap is why a careful owner keeps a month of costs in cash.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Delivered" },
            { at: (x) => x.cfg.token.payment.termsDays, label: (x) => `Paid, day ${x.cfg.token.payment.termsDays}` },
          ],
          "An invoice on a truck of your own",
        ),
      },
    ),
    ask("Who pays you for a load you haul?", [
      right("Whoever posted it: the shipper, or the broker in between.", "Right. The poster's name is on the load's sheet, so you always know who owes you."),
      wrong("The receiver, when the goods arrive.", "A fair guess, they're the ones who wanted it. But the money comes from whoever posted the load."),
      wrong("The load board, for a fee.", "The board only takes its fee, and from the poster. Your pay comes from whoever posted the load."),
    ]),
    show(["board.card", "table.row"], "This is the load board: every load your truck can take from where it stands. Each card gives the route, the pay and what it would leave you after costs. Green is good news.", {
      open: go.board(),
      notHere: "This would be the load board, but none of your trucks can take a load right now: they're busy, or the company is still being set up. It fills again as a truck comes free.",
      mood: "point",
    }),
    show("sheet.route", "And this is one load's sheet. The route opens the details: where it picks up and delivers, by when, the miles, and how easily the truck finds its next load after.", {
      open: go.loadSheet(),
      notHere: "This would be a load's sheet, but there's no load your trucks can take right now. The board opens one as soon as a truck is free.",
    }),
    show("sheet.shipper", "Here is who posted it: the one who pays you. It opens their record, on time and otherwise. A poster who pays slowly is still a poster who pays, but it's nice to know.", {
      open: go.loadSheet(),
      notHere: "This would be the poster's line on a load's sheet. No sheet can open right now, as no truck is free for a load.",
    }),
    ask("You drive 80 miles empty to reach a pickup. What do those miles earn?", [
      right("Nothing: only loaded miles pay.", "Right. Empty miles burn fuel and pay nothing, which is why a pickup nearby is worth a lot."),
      wrong("The same as the loaded miles.", "I wish. Only loaded miles pay; the empty ones are a cost, and the board counts them in your break-even."),
    ]),
    say("That's the whole trade in a nutshell: someone has goods, someone pays to move them, and you move them for more than it costs. Everything else is detail. Lovely, profitable detail.", { mood: "laugh" }),
  ],
});
