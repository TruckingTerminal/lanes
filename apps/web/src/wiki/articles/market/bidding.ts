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
      p(`Book now takes a load at the poster's price. With a ${term("bid", "bid")}, you name your own rate, up to the load's ceiling (the most the poster will pay), and it's settled at the next board round. That's how a carrier that can wait earns more for the same miles. It's also how a good record and a truck in the right place can win a load over a cheaper bid.`),
      fromZero(
        [
          p(`In real life, people mostly haggle over spot freight. A carrier calls about a posted load, and the broker and the carrier talk their way to a price. Bigger shippers run formal bids for steady freight, where carriers submit prices and the shipper weighs price against service.`),
          p(`LANES turns the haggling into sealed bids that are settled twice a game day. Like a careful shipper, it looks at more than price. It also counts who you are and how far your truck is from the pickup.`),
        ],
        "How carriers win freight",
      ),
      h2("The score"),
      p(`In each round, every bid on a load gets a score, and the best score wins. Three things count, plus a fourth for locals:`),
      table(
        ["Part", "Weight", "How it's measured"],
        [
          ["Price", pct(sw.price), "How far your rate is below the load's ceiling, as a share of the ceiling. A bid at the ceiling scores nothing. A lower bid scores more."],
          ["Reputation", pct(sw.reputation), `Your record as a carrier, from 0 to 1: safety, service and experience (${link("reputation", "Reputation")}).`],
          ["Empty miles", pct(sw.deadhead), `How far your truck is from the pickup. With no empty miles, you get the full score. At ${mi(b.deadheadScaleMi)} you score nothing, and past that it counts against you.`],
          ["Home edge", "extra", `You get a few extra points on pickups within ${mi(cfg.map.nearbyRadiusMi)} of your home hub (${link("home-hub", "Choosing your home", "the-local-edge")}).`],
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
      p(`So price matters most, but it isn't everything. Every ten empty miles between your truck and the pickup hurt your score as much as adding about ${perMile(perEmptyMile * 10)} to your price, on a load with a ceiling of ${perMile(ceiling)}. A truck that's far away has to bid a lot lower to beat a truck next door.`),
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
        note: `Scores are in points. The rival bid lower, but its truck was ${mi(themDh - youDh)} farther from the pickup${youHome > 0 ? ", and yours was near home" : ""}. Your reputation was a little lower, like every new company's.`,
      }),
      julia(`The cheapest bid doesn't always win. The nearest truck with a decent record and an honest price wins more than you'd think.`),
      h2("How a round clears", "how-a-round-clears"),
      p(`Board rounds run at ${clock(r1)} and ${clock(r2)} game time. At each one:`),
      steps([
        `The game collects every sealed bid placed since the last round: the ones you made by hand, and the ones dispatchers made from their standing orders.`,
        `Each bid gets a score. All the bids on all the loads are ranked together, best score first. Exact ties are broken by a random draw.`,
        `Going down the list, a bid wins if its load is still open and its truck hasn't already won one. <b>A truck can win only one load per round, and each load goes to only one truck.</b>`,
        `The winners find out. If a bid you made by hand loses, you find out too, and you see what the load went for.`,
        `Then the new freight for the next round is posted.`,
      ]),
      timeline(
        [
          { at: r1, label: "Round", tone: "accent" },
          { at: (r1 + r2) / 2, label: "Bid, rebid or withdraw" },
          { at: r2, label: "Round", tone: "accent" },
        ],
        { from: 0, to: 24, unit: (h) => clock(h), caption: "A game day's two rounds. Book now works any time between them." },
      ),
      p(`Nobody sees anyone else's bid, before or after. You only find out what a load you bid on went for and who took it.`),
      h3("The ceiling"),
      p(`${b.refuseOverCeiling ? `If you bid over a load's ${term("ceiling")}, the game refuses the bid right away. The poster never pays more than its ceiling.` : `A bid over the ceiling, up to ${num(b.overCeilingMax, 2)} times it, wins only if nobody bids within it.`} The sheet shows the ceiling rounded down to the cent, so a bid at the figure shown is always allowed.`),
      h2("Bidding by hand", "bidding-by-hand"),
      list([
        `<b>One bid per truck per round.</b> You can change it or take it back as often as you like until the round clears. Withdrawing costs nothing.`,
        `<b>A ${term("hand-bid", "hand bid")} replaces your dispatcher's bids</b> for that truck that round.`,
        ...(cfg.windows.enabled ? [`<b>A truck on a job</b> can bid on its next load. The game measures from where and when the truck will be free. You can book one load ahead, never two.`] : []),
        `<b>The right trailer, within reach.</b> The truck has to pull the right kind of trailer for the load, and the pickup has to be within the empty miles allowed for a hand bid. If your dispatcher is allowed to look farther than that, you can bid just as far.`,
        ...(floor > 0 ? [`<b>A floor.</b> A hand bid has to be at least ${floor === 0.5 ? "half" : pct(floor)} of the load's Book now. The field won't take less.`] : []),
        ...(cfg.windows.enabled && cfg.windows.claimsOnBookNow ? [`<b>Claims on a cheap win.</b> If your bid wins a load for less than its Book now, you're paid what you bid. But if you release the load, don't show up or deliver late, the claim against you is based on Book now.`] : []),
      ]),
      p(`If the pickup closes at or before the next round, a bid would never be settled in time. The sheet tells you that only Book now can take the load.`),
      h2("The bid rail", "the-bid-rail"),
      p(`Right above the Bid button is the ${term("bid-rail", "bid rail")}. It's a line that runs from the lowest bid allowed up to the ceiling, with a handle for your rate. Drag the handle, use the arrow keys, or type a rate in the box. The line has three marks you can use as shortcuts:`),
      table(
        ["Mark", "What it is"],
        [
          ["break-even", `Your ${term("break-even")} on this load. To the left of it, in red, the load loses money (${link("break-even", "Break-even")}).`],
          ["clears", "What loads like this one have usually gone for lately."],
          ["Book now", "The posted price, for comparison."],
        ],
      ),
      p(`Under the rail, the big figure is your profit at the rate you've picked. A line there also says how often a bid at that rate would have won a load out of this market over the last week: about so many in 10, or hardly any, or nearly every one. If too few loads have cleared there to tell, it says that instead.`),
      h2("The result"),
      table(
        ["You see", "What happened"],
        [
          [`"Won … at …/mi"`, "Your bid won. The truck heads out. If it's still on a job, the load waits for it."],
          [`"Nobody took it this round"`, "No bid won the load, including yours. It stays on the board."],
          ["Lost, with a carrier's name", "Another bid won. Tap the name to see the winner. The line says what beat you."],
        ],
      ),
      p(`If a higher bid beat yours, the result names the one thing that helped it the most: its <b>record</b>, its truck being <b>nearer</b> the pickup, or its <b>home</b> being nearby. If a lower bid beat yours, it simply asked for less. From the result, <b>Bid again</b> sorts the board by what loads like it usually clear at, and the next best load for the truck is one tap away. If one carrier keeps taking loads you bid on, a message tells you how many and since when.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet › the bid rail › Bid" }, [p(`Set the rate, press Bid and confirm. A short message tells you the bid went in. The sheet then shows your bid, when it will be settled and how long that is from now, along with Change bid and Withdraw.`)]),
      h2("What each part is worth in money"),
      p(`The score adds price to the other parts, so you can turn each part into a rate per mile. Here's what they're worth on a load with a ceiling of ${perMile(ceiling)}:`),
      table(
        ["Your advantage", "Lets you bid this much higher and still tie"],
        [
          [`${mi(b.deadheadScaleMi / 2)} closer to the pickup`, perMile((sw.deadhead * 0.5 / sw.price) * ceiling)],
          [`A home hub within ${mi(cfg.map.nearbyRadiusMi)} of the pickup that's neither crowded nor short of carriers`, perMile((hb.preference / sw.price) * ceiling)],
          ...(three?.enabled ? [[`A full record of experience, compared to a new company's`, perMile(((sw.reputation * three.experience) / sw.price) * ceiling)]] : []),
        ],
      ),
      p(`${three?.enabled ? `A new company's reputation starts a little below the top, but only because it has no experience yet. That fills in as you deliver loads, and a clean record keeps the rest. ` : ""}Distance is the big one. A truck near the pickup can ask for a good bit more than a truck far away and still win.`),
      h2("Usually clears near", "usually-clears-near"),
      p(`The sheet's <b>Usually clears near</b> is the board's best guess at the winning price. It's based on what loads on the same lane, and from the same market, have actually gone for over the last day or so, compared to their own reference rates. When there are only a few loads to go on, the guess leans toward the reference rate. It's never above the load's ceiling. A rate near it is a fair bid. A rate well above it is wishful thinking.`),
      ...(cfg.leverage.localHoldHandBids
        ? [h3("A load held for locals"), p(`While a load is held for local carriers, a visitor can't book it. In the last round of the hold, though, a visitor can bid on it by hand. That bid is saved for the round when the load opens to everyone, and it competes with the rest then. If a local takes the load first, the bid simply doesn't win.`)]
        : []),
      h2("What this means for your decisions"),
      list([
        `A truck close to the pickup and a clean record are worth real money in a round. Bid with trucks that are already nearby.`,
        `"Usually clears near" is the best guide to the price. If you bid far above it, you'll mostly lose. If you bid far below it, you're leaving money on the table.`,
        `A bid is a bet that nobody books the load first. On a load that's already green at Book now, a bid risks a sure thing for a little more.`,
        `If your truck is idle, a lost bid costs you a round of waiting. Bid on loads you'd be happy to win.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Bidding at the ceiling everywhere.</b> It scores nothing on price, and it rarely wins.`,
        `<b>Bidding under break-even to win.</b> You'll win, and lose money hauling it. The rail turns red to warn you.`,
        `<b>Forgetting the dispatcher.</b> A hand bid replaces your dispatcher's bids for that one truck in that one round, not for the rest of the fleet.`,
        `<b>Bidding a far truck against near ones.</b> Empty miles count against you twice: once in the score, and again in the fuel.`,
      ]),
      julia(`Lose a bid, find out why, and bid better next round. That's the whole curriculum. You just repeat it a few hundred times.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("book-now", "Book now")}.`, `Next: ${link("break-even", "Break-even")}.`, `Deeper: ${link("reputation", "Reputation")}, ${link("you-vs-your-dispatcher", "You and your dispatcher")}, ${link("price-a-bid", "Pricing a bid")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "board").html,
    ],
  });
};
