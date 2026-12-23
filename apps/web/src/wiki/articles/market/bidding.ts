import type { EconomyConfig } from "@lanes/config";
import { article, clock, enginePay, example, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, stack, steps, table, term, timeline } from "../../kit.js";

/** M3: bidding: the score, the round, the ceiling, hand bids, the bid rail and the results. */
export default (cfg: EconomyConfig) => {
  const b = cfg.board;
  const sw = b.scoreWeights;
  const [r1, r2] = cfg.time.boardRoundHours;
  // The example load: a day's drive out of an even market, priced as the engine prices it in a new world (kit.ts enginePay).
  const load = enginePay(cfg).board({ miles: cfg.hos.drivingHoursPerDay * cfg.hos.avgMph });
  const ref = load.ref;
  const ceiling = load.ceiling;
  const hb = cfg.homeBase;
  // A new company's reputation (reputation.ts): every part clean, no experience yet; a seasoned rival's: clean, experienced.
  const three = cfg.reputation.threeParts;
  const newRep = three?.enabled ? 1 - three.experience : cfg.reputation.start;
  const oldRep = 1;
  // The scoring, as the board clears it (standingOrders.ts scoreBid).
  const score = (rate: number, rep: number, dh: number, home = 0) => ({
    price: sw.price * ((ceiling - rate) / ceiling),
    rep: sw.reputation * rep,
    dh: sw.deadhead * (1 - dh / b.deadheadScaleMi),
    home,
  });
  const total = (s: ReturnType<typeof score>) => s.price + s.rep + s.dh + s.home;
  const youRate = ref;
  const youDh = b.reloadDeadheadMi;
  const youHome = hb.preference;
  const themRate = ref * cfg.bookNow.openAtRatio[1]![1];
  const themDh = b.deadheadScaleMi;
  const you = score(youRate, newRep, youDh, youHome);
  const them = score(themRate, oldRep, themDh);
  const pts = (x: number) => num(x * 100, 1);
  // What one empty mile and one point of reputation are worth in price.
  const perEmptyMile = ((sw.deadhead / b.deadheadScaleMi) / sw.price) * ceiling;
  const floor = b.handBidFloor ?? 0;
  return article({
    id: "bidding",
    section: "market",
    title: "Bidding",
    summary: "How a sealed bid wins or loses: the score that ranks bids, how a round settles, the ceiling, bidding by hand, the bid rail and reading the result.",
    level: "game",
    body: [
      p(`Book now takes a load at the poster's price. A ${term("bid", "bid")} names your own rate, up to the load's ceiling, settled at the next board round. It's how a carrier that can wait earns more for the same miles, and how a good record and a well-placed truck win loads that a cheaper bid doesn't.`),
      fromZero(
        [
          p(`Real spot freight is mostly haggled: a carrier calls about a posted load and the broker and carrier talk their way to a price. Bigger shippers run formal bids for steady freight, where carriers submit prices and the shipper weighs price against service.`),
          p(`LANES turns the haggling into a sealed bid, settled twice a game day, and weighs more than price, as a careful shipper does: who you are, and how far your truck is from the pickup.`),
        ],
        "How carriers win freight",
      ),
      h2("The score"),
      p(`At a round, every bid on a load gets a score, and the best score wins. Three things count, plus a fourth for locals:`),
      table(
        ["Part", "Weight", "How it's measured"],
        [
          ["Price", pct(sw.price), "How far your rate is under the load's ceiling, as a share of it. At the ceiling it scores nothing; lower scores more."],
          ["Reputation", pct(sw.reputation), `Your record as a carrier, from 0 to 1: safety, service and experience (${link("reputation", "Reputation")}).`],
          ["Empty miles", pct(sw.deadhead), `How far your truck is from the pickup. None scores in full; at ${mi(b.deadheadScaleMi)} it scores nothing, and past that it counts against you.`],
          ["Home edge", "extra", `Within ${mi(cfg.map.nearbyRadiusMi)} of your home hub, a few points more (${link("home-hub", "Choosing your home", "the-local-edge")}).`],
        ],
      ),
      stack(
        [
          { label: "Price", value: sw.price, tone: "accent" },
          { label: "Reputation", value: sw.reputation, tone: "good" },
          { label: "Empty miles", value: sw.deadhead, tone: "warn" },
        ],
        { unit: (x) => pct(x), caption: "What a bid's score is made of." },
      ),
      p(`So price matters most, but it isn't everything. Every ten empty miles between your truck and the pickup cost as much score as about ${perMile(perEmptyMile * 10)} of price, on a load with a ceiling of ${perMile(ceiling)}. A truck a long way off has to bid a lot lower to beat a truck next door.`),
      example({
        title: "Two bids on one load",
        lines: [
          { say: `Ceiling on the load: a day's drive out of an even market, in a new world`, fig: perMile(ceiling) },
          { say: `<b>You</b>: bid ${perMile(youRate)}, new company (reputation ${num(newRep, 3)}), ${mi(youDh)} away, near home`, fig: "" },
          { say: `Price · reputation · empty miles · home`, fig: `${pts(you.price)} + ${pts(you.rep)} + ${pts(you.dh)} + ${pts(you.home)}` },
          { say: `Your score`, fig: pts(total(you)), op: "=" },
          { say: `<b>A rival</b>: bid ${perMile(themRate)}, seasoned (reputation ${num(oldRep, 3)}), ${mi(themDh)} away`, fig: "" },
          { say: `Price · reputation · empty miles`, fig: `${pts(them.price)} + ${pts(them.rep)} + ${pts(them.dh)}` },
          { say: `Their score`, fig: pts(total(them)), op: "=" },
        ],
        result: { say: total(you) > total(them) ? "You win, at the higher rate" : "They win", fig: total(you) > total(them) ? perMile(youRate) : perMile(themRate) },
        note: `Scores in points. The rival bid lower, but its truck was ${mi(themDh - youDh)} further from the pickup${youHome > 0 ? " and yours was at home" : ""}. Your reputation was a little lower, as every new company's is.`,
      }),
      julia(`The cheapest bid does not always win. The nearest truck with a decent record and an honest price wins more than you'd think.`),
      h2("How a round clears", "how-a-round-clears"),
      p(`Board rounds run at ${clock(r1)} and ${clock(r2)} game time. At each one:`),
      steps([
        `Every sealed bid placed since the last round is collected: yours by hand, and the ones dispatchers place by their standing orders.`,
        `Each is scored. All bids on all loads are ranked together, best score first; exact ties are broken by a draw.`,
        `Going down the list, a bid wins if its load is still open and its truck hasn't won already. <b>A truck wins at most one load a round, and a load goes to one truck.</b>`,
        `Winners are told, and so are losing hand bids, with what the load went for.`,
        `Then the next round's new freight is posted.`,
      ]),
      timeline(
        [
          { at: r1, label: "Round", tone: "accent" },
          { at: (r1 + r2) / 2, label: "Bid, rebid or withdraw" },
          { at: r2, label: "Round", tone: "accent" },
        ],
        { from: 0, to: 24, unit: (h) => clock(h), caption: "A game day's two rounds. Book now works any time between them." },
      ),
      p(`Nobody sees anyone else's bid, before or after: you learn only what a load you bid on went for, and who took it.`),
      h3("The ceiling"),
      p(`${b.refuseOverCeiling ? `A bid over a load's ${term("ceiling")} is refused when you place it; the poster never pays more than its ceiling.` : `A bid over the ceiling, up to ${num(b.overCeilingMax, 2)} times it, wins only if nobody bids within it.`} The sheet shows the ceiling rounded down to the cent, so a bid at the figure shown is always allowed.`),
      h2("Bidding by hand", "bidding-by-hand"),
      list([
        `<b>One bid per truck per round.</b> You can change it or take it back as often as you like until the round clears. Withdrawing costs nothing.`,
        `<b>A ${term("hand-bid", "hand bid")} replaces your dispatcher's bids</b> for that truck that round.`,
        ...(cfg.windows.enabled ? [`<b>A truck on a job</b> can bid for the load after it, measured from where and when it will be free: one load ahead, never two.`] : []),
        `<b>The right trailer, within reach.</b> The truck must pull the load's trailer, and the pickup must be within the empty miles a hand bid may run; where your dispatcher would look further, you may bid as far.`,
        ...(floor > 0 ? [`<b>A floor.</b> A hand bid is at least ${floor === 0.5 ? "half" : pct(floor)} of the load's Book now; the field won't take less.`] : []),
        ...(cfg.windows.enabled && cfg.windows.claimsOnBookNow ? [`<b>Claims on a cheap win.</b> A load your bid wins under its Book now pays your bid, but a release, no-show or late claim on it is priced on Book now.`] : []),
      ]),
      p(`If the pickup closes at or before the next round, a bid could never clear, and the sheet says only Book now can take it.`),
      h2("The bid rail", "the-bid-rail"),
      p(`Above the Bid button sits the ${term("bid-rail", "bid rail")}: one line from the lowest bid allowed to the ceiling, with a handle for your rate. Drag it, or use the arrow keys, or type a rate in the box. Three marks on the line are shortcuts:`),
      table(
        ["Mark", "What it is"],
        [
          ["break-even", `Your ${term("break-even")} on this load. Left of it, in red, the load loses money (${link("break-even", "Break-even")}).`],
          ["clears", "What loads like this one have usually cleared at lately."],
          ["Book now", "The posted price, for comparison."],
        ],
      ),
      p(`Under the rail, the big figure is your profit at the handle's rate, and a line says how often a bid at that rate would have won out of this market over the last week: about so many in 10, or hardly any, or nearly every one. When too few loads have cleared there to say, it says that instead.`),
      h2("The result"),
      table(
        ["You see", "What happened"],
        [
          [`"Won … at …/mi"`, "Your bid won. The truck sets out, or for a truck on a job the load waits for it."],
          [`"Nobody took it this round"`, "No bid won it, including yours; it stays on the board."],
          ["Lost, with a carrier's name", "Another bid won. Tap the name to see the winner; the line says what beat you."],
        ],
      ),
      p(`When a higher bid beat yours, the result names the one thing that gave it the most: its <b>record</b>, its truck <b>nearer</b> the pickup, or its <b>home</b> nearby. When a lower bid beat yours, it simply asked less. From a result, <b>Bid again</b> sorts the board by where loads like it clear, and the next best load for the truck is one tap away. When one carrier keeps taking loads your company bid on, a message says how many and since when.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet › the bid rail › Bid" }, [p(`Set the rate, press Bid, confirm. The sheet then shows your bid, when it clears and how long until then, with Change bid and Withdraw. A short message confirms it went in.`)]),
      h2("What each part is worth in money"),
      p(`Because the score adds price to the other parts, each part can be turned into a rate per mile. On a load with a ceiling of ${perMile(ceiling)}:`),
      table(
        ["Your advantage", "Lets you bid this much higher and still tie"],
        [
          [`${mi(b.deadheadScaleMi / 2)} nearer the pickup`, perMile((sw.deadhead * 0.5 / sw.price) * ceiling)],
          [`Your home within ${mi(cfg.map.nearbyRadiusMi)}, with a fair share of carriers there`, perMile((hb.preference / sw.price) * ceiling)],
          ...(three?.enabled ? [[`A full record of experience over a new company's`, perMile(((sw.reputation * three.experience) / sw.price) * ceiling)]] : []),
        ],
      ),
      p(`${three?.enabled ? `A new company's reputation starts a little below the top only because it has no experience yet; loads delivered fill that in over time, and a clean record keeps the rest. ` : ""}Distance is the big one. A truck near the pickup can ask noticeably more than a truck far away and still win.`),
      h2("Usually clears near", "usually-clears-near"),
      p(`The sheet's <b>Usually clears near</b> is the board's best guess at the winning price. It's read from what loads on the same lane, and from the same market, have actually cleared at over the last day or so, measured against their own reference rates and blended toward the reference when there are only a few to go on. It's never above the load's ceiling. A rate near it is a fair bid; a rate well above it is a hope.`),
      ...(cfg.leverage.localHoldHandBids
        ? [h3("A load held for locals"), p(`A load in its locals-first round can't be booked by a visitor, but in that last round a visitor's hand bid is filed for the round where the load opens to everyone, and competes there with the rest. If a local takes it first, the bid simply doesn't win.`)]
        : []),
      h2("What this means for your decisions"),
      list([
        `A near truck and a clean record are worth real money in a round. Bid from trucks close to the pickup.`,
        `"Usually clears near" is the best guide to the price. Far above it, you'll mostly lose; far below, you're leaving money behind.`,
        `A bid is a bet that nobody books the load first. On a load that's already green at Book now, a bid risks a sure thing for a little more.`,
        `If your truck is idle, a lost bid costs a round of waiting. Bid where you'd be happy to win.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Bidding at the ceiling everywhere.</b> It scores nothing on price and seldom wins.`,
        `<b>Bidding under break-even to win.</b> You'll win, and lose money hauling it. The rail turns red to warn you.`,
        `<b>Forgetting the dispatcher.</b> A hand bid stands in for its bids on that truck that round, not for the rest of the fleet.`,
        `<b>Bidding a far truck against near ones.</b> Empty miles count against you twice: in the score, and in the fuel.`,
      ]),
      julia(`Lose a bid, read why, and bid better at the next round. That is the whole curriculum, repeated a few hundred times.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("book-now", "Book now")}.`, `Next: ${link("break-even", "Break-even")}.`, `Deeper: ${link("reputation", "Reputation")}, ${link("you-vs-your-dispatcher", "You and your dispatcher")}, ${link("price-a-bid", "Pricing a bid")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "board").html,
    ],
  });
};
