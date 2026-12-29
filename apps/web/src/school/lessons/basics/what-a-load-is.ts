import { localFreightRuns } from "../../../localfreight.js";
import { ask, fig, flow, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";

/** The first lesson: what a load is, who is in it, and who pays whom. Its figures come from the config (x.cfg). */
export const WHAT_A_LOAD_IS = lesson({
  id: "what-a-load-is",
  course: "basics",
  title: "What a load is, and who pays whom",
  aim: "Read a load on the board, and know who pays you for it, how much of it you get, and when.",
  minutes: 4,
  wiki: "who-moves-freight",
  steps: [
    // Round story1: why there is freight and hardly anyone to haul it (the wiki's the-story-so-far tells the whole story).
    say("Before we start, here's why the freight needs you. Machines used to run trucking. Then, one night, a hack wiped out everything they knew. People call it the Wipe. Factories, farms and ports still need loads moved, but hardly anyone is left who knows how to do it. I do, and soon you will too.", { mood: "wave" }),
    say("A load is one job: getting goods from one town to another by a set time. The shipper has the goods, the receiver wants them, and the carrier moves them. The carrier is you. You get paid for the miles you drive with cargo on board. The miles you drive empty to get to a pickup don't pay anything.", {
      picture: flow(["Shipper", "Your truck", "Receiver"], ["picks up", "delivers"], "One load"),
    }),
    say(
      (x) =>
        `Often there's a broker in the middle, a company that finds trucks for freight. ${localFreightRuns(x.cfg) ? `Brokers get the first offer on at most ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of a busy city's freight, and far less where few trucks work.` : `About ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of the market's own freight goes through brokers here.`} The shipper pays the broker, and the broker keeps a cut and pays you. As a rule of thumb, whoever posted the load pays you.`,
      { picture: flow(["Shipper", "Broker", "You"], ["pays", "pays you"], "Who pays whom") },
    ),
    say(
      (x) =>
        x.cfg.token.settlementFee?.enabled
          ? `The board charges the poster ${fig.pct(x.cfg.board.posterFeePct)} of what the freight pays. Bidding doesn't cost you anything. When you deliver, the game takes a settlement fee of ${fig.pct(x.cfg.token.settlementFee.share)} of your pay. Here's a load that pays 1,000 FD, before fuel, wages and the rest.`
          : `The board charges the poster ${fig.pct(x.cfg.board.posterFeePct)} of what the freight pays. Bidding doesn't cost you anything. Here's a load that pays 1,000 FD, before fuel, wages and the rest.`,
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
    say("About those letters, FD. It's short for Freight Dollars, but it isn't a dollar. LANES is a crypto game, and FD is its crypto token. Loads pay you in it, and you spend it to run your trucks. That's all you need for your first load. The next course, FD, the token, explains the rest."),
    say(
      (x) => {
        const k = x.cfg.token.payment;
        return k.lessorPaysOnDelivery
          ? `So when do you get paid? On the truck you lease at the start, you're paid the day you deliver. On a truck of your own, the poster pays ${k.termsDays} days after delivery, but you still pay for fuel and wages as you go. That gap is why a careful owner keeps a month of costs in cash.`
          : `So when do you get paid? The poster pays ${k.termsDays} days after delivery, but you still pay for fuel and wages as you go. That gap is why a careful owner keeps a month of costs in cash.`;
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
      wrong("The receiver, when the goods arrive.", "That's a fair guess, since they're the ones who wanted it. But the money comes from whoever posted the load."),
      wrong("The load board, for a fee.", "The board only takes its fee, and it gets that from the poster. Your pay comes from whoever posted the load."),
    ]),
    show(["board.card", "table.row"], "This is the load board. It shows every load your truck can take from where it is. Each card gives you the route, the pay and what you'd have left after costs. Green is good news.", {
      open: go.board(),
      notHere: "This would be the load board, but none of your trucks can take a load right now. They're either busy, or your company is still being set up. The board fills up again when a truck is free.",
      mood: "point",
    }),
    show("sheet.route", "And this is one load's sheet. The route opens the details: where it picks up and delivers, by when, the miles, and how easily the truck will find its next load after that.", {
      open: go.loadSheet(),
      notHere: "This would be a load's sheet, but there's no load your trucks can take right now. The board opens one as soon as a truck is free.",
    }),
    show("sheet.shipper", "This line says who posted the load, and that's who pays you. It opens their record, on time and otherwise. A poster who pays slowly is still a poster who pays, but it's nice to know ahead of time.", {
      open: go.loadSheet(),
      notHere: "This would be the line on a load's sheet that says who posted it. No sheet can open right now, because none of your trucks is free for a load.",
    }),
    ask("You drive 80 miles empty to reach a pickup. What do those miles earn?", [
      right("Nothing. Only loaded miles pay.", "Right. Empty miles burn fuel and pay nothing, which is why a pickup close by is worth a lot."),
      wrong("The same as the loaded miles.", "I wish. Only loaded miles pay. The empty ones are a cost, and the board counts them in your break-even, the rate that covers your costs."),
    ]),
    say("That's the whole trade in a nutshell. Someone has goods, someone pays to move them, and you move them for less than you're paid. Everything else is detail. Lovely, profitable detail.", { mood: "laugh" }),
  ],
});
