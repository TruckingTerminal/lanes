import type { EconomyConfig } from "@lanes/config";
import { article, days, enginePay, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term, timeline } from "../../kit.js";

// The offer card's fit words (contractsui.ts fleetFit): truck-days a week for each truck. Screens only, not config.
const FIT_OK = 5;
const FIT_TIGHT = 7;

/** M14: Contracts and tenders: local-first, contract offers, tenders, acceptance and direct contracts. Engine: contracts.ts, freight.ts (local-first). */
export default (cfg: EconomyConfig) => {
  const k = cfg.contracts;
  const lv = cfg.leverage;
  const dir = k.direct;
  const sales = cfg.labor.managers.sales;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const openMap = cfg.freight.openMap?.enabled === true;
  const working = cfg.freight.workingTrucks?.enabled === true;
  const standingOn = cfg.standing.enabled === true;
  const rounds = cfg.time.boardRoundHours.length;
  // The share of a market's loads held for locals first, by its loads per truck lately (contracts.ts localShare).
  const localShare = (ratio: number) => Math.max(lv.localShareClamp[0], Math.min(lv.localShareClamp[1], lv.localShareAtBalance - lv.localShareSlope * Math.log2(ratio)));
  const ratios = [0.5, 0.7, 1, 1.5, 2, 4];
  // The worked example: a two-truck dry-van company with a sales rep (an illustrative lane). The rate and the busy day's
  // Book now as the engine prices a contract and the board in a new world (kit.ts enginePay): the contract signed when its
  // market was even, no sales premium; the busy day at the tightest of Book now's points.
  const trucks = 2;
  const room = trucks * dir.loadsPerTruckWeek;
  const perWeek = Math.min(k.loadsPerWeek[1], 2);
  const laneMi = 450;
  const pay = enginePay(cfg);
  const rate = pay.contract({ miles: laneMi }); // the contract rate on the offer
  const weekly = perWeek * laneMi * rate;
  const stake = dir.stakeWeeks * weekly;
  const busy = cfg.bookNow.openAtRatio[cfg.bookNow.openAtRatio.length - 1]!;
  const spot = pay.board({ miles: laneMi, ratio: busy[0] }).bookNow; // the tender's Book now on a busy day
  const slash = (Math.max(0, spot - rate) + dir.failFee * rate) * laneMi;
  // Acceptance after a turned-down tender and the ones taken after it (contracts.ts record).
  const a = k.acceptanceAdjust;
  const trail: number[] = [1];
  trail.push(trail[0]! * (1 - a)); // turned down
  for (let i = 0; i < 4; i++) trail.push(trail.at(-1)! * (1 - a) + a); // taken
  const term91 = k.termDays;
  const firstAt = (line: number) => trail.findIndex((x, i) => i > 1 && x >= line) - 1;
  const backOverCut = firstAt(k.cutBelow);
  const backOverRenew = firstAt(k.renewAbove);

  return article({
    id: "contracts-and-tenders",
    section: "market",
    title: "Contracts and tenders",
    summary: "Local carriers get first pick of some of a market's loads, and the good ones get contract offers: how offers are made, what a tender is, why acceptance matters, and what a direct contract's stake is for.",
    level: "game",
    body: [
      p(`The board is open to everyone, but not everyone can take a load at the same moment. Shippers favor the carriers near them. The carriers they trust get offered a contract, which is steady freight at a fixed rate. That's how a small company gets a base of work it doesn't have to fight for every round.`),
      fromZero(
        [
          p(`Most real freight moves under contracts, not on the spot board. A shipper and a carrier agree on a rate for a lane (a route from one market to another), often for months. Then the shipper sends each load as a <b>tender</b>, which is an offer of that one load at the agreed rate. The carrier accepts it or declines it. A carrier that declines too often loses the lane, because a contract is only worth something if the truck shows up.`),
          p(`Contract rates are steadier than spot rates. In a hot market, a contract pays less than the board. In a cold one, it pays more. Shippers also lean on carriers based nearby, because they know the docks and they're there when they're needed.`),
        ],
        "Contracts in trucking",
      ),
      h2("Locals first"),
      p(`When a shipper posts a load, it can hold it for local carriers first. Those are the carriers whose home ${term("hub")} is within ${mi(cfg.map.nearbyRadiusMi)} of the market${lv.unreliableDays > 0 ? `, and who haven't let its shippers down lately` : ""}. For ${num(lv.localRounds)} board ${lv.localRounds === 1 ? "round" : "rounds"}, only locals can book it or win it. After that, it opens to everyone.`),
      p(`How much gets held depends on how crowded the market is. When trucks pile up, shippers have their pick and hold more for locals. When trucks are scarce, they'll take anyone:`),
      table(
        ["Loads per truck lately", "Share held for locals first"],
        ratios.map((r) => [num(r, 2), pct(localShare(r))]),
        `${pct(lv.localShareAtBalance)} in a balanced market. It drops ${num(lv.localShareSlope * 100)} points each time the ratio doubles, but it's never under ${pct(lv.localShareClamp[0])} or over ${pct(lv.localShareClamp[1])}.`,
      ),
      ...(lv.localHoldHandBids ? [p(`If you're from out of town, you can still bid by hand on a held load in the last round of its hold. Your bid is filed for the round when the load opens to everyone.`)] : []),
      julia(`Your home hub isn't just where you park. It's where shippers know your name. Pick it like you're planning to stay.`),
      h2("Contract offers"),
      p(`Once a week, shippers in each ${openMap ? "open " : ""}market offer contracts to carriers they can rely on.`),
      h3("Who gets offers"),
      p(`To get an offer, all of these have to be true:`),
      list([
        `You're local to the market${standingOn ? `, or its shippers rank you Core (${link("standing", "Standing")}). Core carriers get asked first` : ""}.`,
        `You haven't let its shippers down lately.`,
        ...(k.closedToBadRating ? [`You don't have a conditional or unsatisfactory safety rating (${link("reviews-and-ratings", "Reviews and ratings")}).`] : []),
        ...(dir.enabled
          ? [`You have a free contract slot. You need a sales rep on staff for that, and each rep can carry ${num(sales.contractsEach)} contracts (${link("managers", "Managers")}). If you don't have a rep, you won't get offers.`]
          : [`You have fewer than ${num(k.maxPerCompany)} contracts, counting any offers you haven't answered.`]),
        `You have a truck with the right trailer, and room for at least one more load a week.`,
      ]),
      p(`A market makes more offers when more carriers fit, and when it's holding more of its freight for locals. Among the carriers that fit, it first asks the ones with the best reputation and the best record of taking tenders. A carrier that doesn't have a contract yet gets a boost.${humansOnly ? ` Every carrier in the running is a person's company${cfg.population.humansOnly.standIns > 0 ? ` or, in a test world, one of its computer-run stand-ins` : ""}.` : ""}`),
      h3("What an offer says"),
      list([
        `A lane out of the market, the trailer it needs, and ${num(k.loadsPerWeek[0])} to ${num(k.loadsPerWeek[1])} loads a week. It's never more than your trucks have room for.`,
        `${dir.enabled ? `Your room is ${num(dir.loadsPerTruckWeek)} loads a week for each truck with that trailer, less what your contracts already ask for.` : ""}${working ? ` Each truck counts by how much it has worked lately, so a truck that's been sitting idle adds only a little room. An offer only includes whole loads.` : ""}`,
        `A rate per mile that stays the same for the whole term of ${days(term91)}. It's built like a load's reference rate (${link("how-rates-are-set", "How rates are set")}), but it starts from the market's contract reference, which runs weeks behind the spot market.${dir.enabled ? ` A sales rep can win you up to ${pct(sales.ratePremium)} more, and a more seasoned rep wins more.` : ""} The card compares the rate with the board today.`,
        ...(dir.enabled ? [`A ${term("performance-stake", "performance stake")}. That's ${num(dir.stakeWeeks)} weeks of the contract's pay, locked when you sign. Whatever is left comes back to you at the end.`] : []),
        `How long you have: ${days(k.offerDays)} to choose Sign or Decline.`,
      ]),
      h3("Will it fit?"),
      p(`The card works out how many truck-days a week the contract needs. It takes the drive there and back for each load, at a legal day's driving, and multiplies by the loads a week. Then it compares that with the trucks you run with that trailer:`),
      table(
        ["The card says", "When the truck-days per week are"],
        [
          ["fits your trucks", `up to ${num(FIT_OK)} for each truck`],
          ["most of your trucks", `up to ${num(FIT_TIGHT)} for each truck`],
          ["more than your trucks can run", `more than that`],
        ],
        `This is a guide, not a rule. The shipper only checks whether you have room for the loads each week. If a contract takes most of your trucks, you won't have much left for the board.`,
      ),
      h2("Tenders"),
      p(`Once you've signed, the shipper sends you each load as a tender. A load can come in any round, so a ${num(perWeek)}-a-week contract sends about ${num(perWeek)} loads a week, but not on a fixed day. A tender is held just for you for ${hours(k.tenderHours)}. If you accept it, it's yours at the contract rate. If you leave it, it goes to the board and pays whatever the board pays.${k.acceptAfterBooking ? ` If you book a tendered load off the board yourself, with Book now or a bid, that counts as taking it too.` : ""}`),
      timeline(
        [
          { at: 0, label: "Offer arrives" },
          { at: k.offerDays, label: "Offer ends", tone: "warn" },
          { at: k.offerDays + 1, label: "Signed: tenders start", tone: "good" },
          { at: k.offerDays + term91, label: "Term ends", tone: "accent" },
        ],
        { from: 0, to: k.offerDays + term91 + 7, unit: (x) => `day ${num(x)}`, caption: `A contract from the offer to the end of its term, signed on the last day of the offer.` },
      ),
      h3("Acceptance"),
      p(`The shipper keeps a running score of the tenders you take, called your ${term("acceptance", "acceptance")}. It starts at ${pct(1)}. Each tender moves it ${pct(a)} of the way toward ${pct(1)} if you take it, or toward ${pct(0)} if you don't, so your latest answers count the most.${k.releaseCountsRefused ? ` If you release an accepted tender before pickup, or don't show up for it, that counts as turning it down, unless a breakdown forced it.` : ""}`),
      list([
        `<b>The cut.</b> Once ${num(k.afterTenders)} tenders have come, a score under ${pct(k.cutBelow)} takes one load a week off the contract. That can happen once a term. Local shippers also pass you over for ${days(lv.unreliableDays)}, so you get no locals-first loads and no new offers. A contract that's cut to nothing ends.`,
        `<b>The renewal.</b> If your score is ${pct(k.renewAbove)} or more at the end of the term, the shipper offers you a new term at whatever the market's contract rate is then${k.closedToBadRating ? ". The exception is a conditional or unsatisfactory safety rating, which keeps you from getting contracts" : ""}. If your score is lower, the shipper lets the contract go.`,
      ]),
      table(
        ["After", "Score"],
        trail.map((x, i) => [i === 0 ? "A fresh contract" : i === 1 ? "One tender turned down" : `${num(i - 1)} taken since`, pct(x, 1)]),
        backOverCut > 0 && backOverRenew > 0 ? `One refusal drops the score under the cut line until you've taken ${num(backOverCut)} ${backOverCut === 1 ? "tender" : "tenders"} after it, and under the renewal line until you've taken ${num(backOverRenew)}.` : `How the score moves after one refusal and the tenders you take after it.`,
      ),
      ...(dir.enabled
        ? [
            h2("The stake"),
            // Page batch P84 (re-cut): the slash leaves the game (contracts.ts slashStake → sink:contract_failure), not to the shipper.
            p(`If you turn down a tender or let it lapse, the shipper has to move the load at the board's price. Your stake covers that. It loses whatever the board's Book now costs over your contract rate, if anything, plus ${pct(dir.failFee)} of the contract rate, for every mile of the load. That money goes to the game. When the stake runs out, the shipper ends the contract.`),
            example({
              title: `A ${num(perWeek)}-a-week dry-van contract for a ${num(trucks)}-truck company`,
              lines: [
                { say: `Room: ${num(trucks)} vans × ${num(dir.loadsPerTruckWeek)} loads per week`, fig: `${num(room)} per week` },
                { say: `The offer: ${num(perWeek)} loads per week, ${mi(laneMi)}, at ${perMile(rate)}`, fig: `${fd(weekly)} per week` },
                { say: `The stake: ${num(dir.stakeWeeks)} weeks of that, locked when you sign`, fig: fd(stake) },
                { say: spot > rate ? `A tender you turn down while its Book now is ${perMile(spot)}: (${perMile(spot - rate)} over + ${pct(dir.failFee)} of the rate) × ${num(laneMi)} mi` : `A tender you turn down while its Book now is ${perMile(spot)}, no higher than the contract rate: ${pct(dir.failFee)} of the rate × ${num(laneMi)} mi`, fig: fd(slash), op: "−" },
              ],
              result: { say: "Left in the stake", fig: fd(stake - slash), op: "=" },
              note: `The contract was signed in an even market. Book now is what the board pays on a day when the market has ${num(busy[0], 1)} loads a truck. Both use the rate level a new world opens with. The lane is just an illustration, and the offer card gives you the real figures. Over the term, a contract like this is about ${num(Math.round((term91 / 7) * perWeek))} loads at a rate you already know.`,
            }),
          ]
        : []),
      ...(openMap ? [p(`Contracts follow the open map. Shippers in a closed city don't offer any, and no contract is offered or renewed from or to a closed city. If that's why a renewal is refused, the game tells you.`)] : []),
      inLanes({ screen: "More › Company", control: "Contracts" }, [
        p(`Offers and tenders show up here, and under More › Standing. An offer card shows the lane, how the rate compares with the board today, whether your trucks have room, the stake, and what it would cost you to turn tenders down. From there you can Sign or Decline. A tender shows its rate against the spot rate, with Accept or "Leave it for the board". "How contracts work" opens the rules on the card.`),
        p(`Your dispatcher can answer tenders for you. You can also tell them to let one go when the board pays a certain percent more, and you set the percent (${link("standing-orders", "Standing orders")}).`),
      ]),
      h2("Declining is allowed"),
      p(`Turning down an offer doesn't cost you anything. There's no mark on your record and no effect on your score. It makes sense to decline when the lane ends in a market where you'd rather not finish the week (${link("reload-odds", "Reload odds")}), when the rate is well under what the board pays you there most weeks, or when it would tie up trucks your best lanes need. A market's shippers make new offers every week, so another one may come along while you're still in the running.`),
      h2("What it means for your decisions"),
      list([
        `Sign for what your trucks can really run. A contract you can't cover costs more than one you never signed.`,
        `Take the tenders, especially the dull ones. Your last few answers count the most.`,
        `A contract's rate stays put for its whole term while the board moves around it. Some weeks the board pays more, and some weeks it pays less. A mix of contract and spot freight evens out your year (${link("contracts-or-spot", "Contracts or spot")}).`,
        `Being local matters even without a contract. The locals-first hold gives you a head start on a share of the market's loads.`,
      ]),
      h2("Common mistakes"),
      list([
        `Letting a tender lapse because your truck was busy. Plan the contract's lane into your week.`,
        `Signing a contract at a market's seasonal peak and expecting the peak rate all term. The contract reference lags behind the market.`,
        `Counting on contracts in markets far from home. Offers go to locals${standingOn ? " and to carriers the market's shippers rank Core" : ""}.`,
      ]),
      p(`Before this: ${link("who-moves-freight", "Who moves freight")} and ${link("brokers", "Brokers")}. Next: ${link("standing", "Standing")} and ${link("contracts-or-spot", "Contracts or spot")}.`),
    ],
  });
};
