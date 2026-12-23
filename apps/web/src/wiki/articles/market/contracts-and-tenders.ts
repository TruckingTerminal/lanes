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
    summary: "Local carriers get first look at a market's loads and the good ones get contract offers: how offers are made, what a tender is, why acceptance matters, and what a direct contract's stake is for.",
    level: "game",
    body: [
      p(`The board is open to everyone, but not everyone sees it at the same moment. Shippers favor the carriers near them, and the carriers they trust get offered steady freight at a fixed rate: a contract. This is how a small company gets a base of work it doesn't have to fight for every round.`),
      fromZero(
        [
          p(`Most real freight moves under contracts, not on the spot board. A shipper agrees a rate with a carrier for a lane, often for months, and then sends each load as a <b>tender</b>: an offer of that one load at the agreed rate. The carrier accepts or declines. A carrier that declines too often loses the lane, because a contract is only worth something if the truck shows up.`),
          p(`Contract rates are steadier than spot. In a hot market a contract pays less than the board; in a cold one, more. Shippers also lean on carriers based nearby, who know their docks and are there when needed.`),
        ],
        "Contracts in trucking",
      ),
      h2("Locals first"),
      p(`When a shipper posts a load, it may hold it for local carriers first: those whose home ${term("hub")} is within ${mi(cfg.map.nearbyRadiusMi)} of the market${lv.unreliableDays > 0 ? `, and who haven't let its shippers down lately` : ""}. For ${num(lv.localRounds)} board ${lv.localRounds === 1 ? "round" : "rounds"}, only locals can book or win it; after that it opens to everyone.`),
      p(`How much is held depends on how crowded the market is. Where trucks pile up, shippers have their pick and hold more for locals; where trucks are scarce, they take anyone:`),
      table(
        ["Loads per truck lately", "Share held for locals first"],
        ratios.map((r) => [num(r, 2), pct(localShare(r))]),
        `${pct(lv.localShareAtBalance)} in a balanced market, falling ${num(lv.localShareSlope * 100)} points each time the ratio doubles; never under ${pct(lv.localShareClamp[0])} or over ${pct(lv.localShareClamp[1])}.`,
      ),
      ...(lv.localHoldHandBids ? [p(`A visitor can still put a hand bid on a held load in the last round of its hold. The bid is filed for the clearing where the load opens to everyone.`)] : []),
      julia(`Your home hub isn't just where you park. It's where shippers know your name. Pick it like you'll be staying.`),
      h2("Contract offers"),
      p(`Once a week, at each ${openMap ? "open " : ""}market, shippers offer contracts to carriers they can rely on.`),
      h3("Who gets offers"),
      list([
        `Carriers local to the market${standingOn ? `, or ranked Core by its shippers (${link("standing", "Standing")}), who are asked first` : ""}.`,
        `Not passed over for letting its shippers down lately.`,
        ...(k.closedToBadRating ? [`No conditional or unsatisfactory safety rating (${link("reviews-and-ratings", "Reviews and ratings")}).`] : []),
        ...(dir.enabled
          ? [`A free contract slot. Contract offers need a sales rep on staff: each carries ${num(sales.contractsEach)} contracts (${link("managers", "Managers")}). With no rep, no offers.`]
          : [`Fewer than ${num(k.maxPerCompany)} contracts held or offered.`]),
        `A truck with that trailer, and room for at least one more load a week.`,
      ]),
      p(`How many offers a market makes grows with how many carriers fit and how much of its freight it holds for locals. Among those who fit, it asks first the ones with the best reputation and the best record of taking tenders, with a boost for a carrier that holds no contract yet.${humansOnly ? ` Every carrier in the running is a person's company${cfg.population.humansOnly.standIns > 0 ? `, or in a test world one of its computer-run stand-ins` : ""}.` : ""}`),
      h3("What an offer says"),
      list([
        `A lane out of the market, its trailer, and ${num(k.loadsPerWeek[0])} to ${num(k.loadsPerWeek[1])} loads a week, never more than your trucks have room for.`,
        `${dir.enabled ? `Room is ${num(dir.loadsPerTruckWeek)} loads a week for each truck of that trailer, less what your contracts already ask.` : ""}${working ? ` Each truck counts by how much it has worked lately, so a truck that has stood idle adds little room, and an offer carries only whole loads.` : ""}`,
        `A rate per mile, fixed for the term of ${days(term91)}. It's built like a load's reference rate (${link("how-rates-are-set", "How rates are set")}) but from the market's contract reference, which trails the spot market by weeks${dir.enabled ? `, and a sales rep wins up to ${pct(sales.ratePremium)} more, the more seasoned the rep` : ""}. The card sets it against the board today.`,
        ...(dir.enabled ? [`A ${term("performance-stake", "performance stake")}: ${num(dir.stakeWeeks)} weeks of the contract's freight, locked when you sign and returned at the end.`] : []),
        `${days(k.offerDays)} to decide: Sign or Decline.`,
      ]),
      h3("Will it fit?"),
      p(`The card works out how many truck-days a week the contract needs: each load's drive there and back, at a legal day's driving, times the loads a week. It sets that against the trucks you run with that trailer:`),
      table(
        ["The card says", "When the truck-days a week are"],
        [
          ["fits your trucks", `up to ${num(FIT_OK)} for each truck`],
          ["most of your trucks", `up to ${num(FIT_TIGHT)} for each truck`],
          ["more than your trucks can run", `more than that`],
        ],
        `A page guide, not a rule: the shipper only checks your room in loads a week. A contract that takes most of your trucks leaves little for the board.`,
      ),
      h2("Tenders"),
      p(`Once you've signed, the shipper sends each load as a tender. Each round a load may come, so a ${num(perWeek)}-a-week contract sends about ${num(perWeek)} loads a week, not on a fixed day. A tender is held for you alone for ${hours(k.tenderHours)}. Accept it and it's yours at the contract rate. Leave it and it goes to the board, where it pays whatever the board pays.${k.acceptAfterBooking ? ` Booking a tendered load off the board yourself, by Book now or a bid, also counts as taking it.` : ""}`),
      timeline(
        [
          { at: 0, label: "Offer arrives" },
          { at: k.offerDays, label: "Offer ends", tone: "warn" },
          { at: k.offerDays + 1, label: "Signed: tenders start", tone: "good" },
          { at: k.offerDays + term91, label: "Term ends", tone: "accent" },
        ],
        { from: 0, to: k.offerDays + term91 + 7, unit: (x) => `day ${num(x)}`, caption: `A contract from offer to the end of its term, signed on the offer's last day.` },
      ),
      h3("Acceptance"),
      p(`The shipper keeps a running score of the tenders you take, its ${term("acceptance", "acceptance")}, starting at ${pct(1)}. Each tender moves it ${pct(a)} of the way toward ${pct(1)} if you take it, toward ${pct(0)} if you don't, so recent answers count most.${k.releaseCountsRefused ? ` Releasing an accepted tender before pickup, or not showing up for it, counts as turning it down, unless a breakdown forced it.` : ""}`),
      list([
        `<b>The cut.</b> Once ${num(k.afterTenders)} tenders have come, a score under ${pct(k.cutBelow)} costs you a load a week off the contract, once a term, and local shippers pass you over for ${days(lv.unreliableDays)}: no locals-first loads, no new offers. A contract cut to nothing ends.`,
        `<b>The renewal.</b> At the end of the term, a score of ${pct(k.renewAbove)} or more brings the offer of a new term at the market's contract rate then${k.closedToBadRating ? ", unless a conditional or unsatisfactory safety rating keeps contracts from you" : ""}. Under it, the shipper lets the contract go.`,
      ]),
      table(
        ["After", "Score"],
        trail.map((x, i) => [i === 0 ? "A fresh contract" : i === 1 ? "One tender turned down" : `${num(i - 1)} taken since`, pct(x, 1)]),
        backOverCut > 0 && backOverRenew > 0 ? `One refusal drops the score under the cut line until ${num(backOverCut)} ${backOverCut === 1 ? "tender is" : "tenders are"} taken after it, and under the renewal line until ${num(backOverRenew)} are.` : `How one refusal and the tenders taken after it move the score.`,
      ),
      ...(dir.enabled
        ? [
            h2("The stake"),
            // Page batch P84 (re-cut): the slash leaves the game (contracts.ts slashStake → sink:contract_failure), not to the shipper.
            p(`A tender turned down or left to lapse leaves the shipper to move the load at the board's price. Your stake answers for it: it loses what the board's Book now costs over your contract rate, if anything, plus ${pct(dir.failFee)} of the contract rate, over the load's miles, and that money leaves the game. When the stake is spent, the shipper ends the contract.`),
            example({
              title: `A ${num(perWeek)}-a-week dry-van contract for a ${num(trucks)}-truck company`,
              lines: [
                { say: `Room: ${num(trucks)} vans × ${num(dir.loadsPerTruckWeek)} loads a week`, fig: `${num(room)} a week` },
                { say: `The offer: ${num(perWeek)} loads a week, ${mi(laneMi)}, at ${perMile(rate)}`, fig: `${fd(weekly)} a week` },
                { say: `The stake: ${num(dir.stakeWeeks)} weeks of that, locked at signing`, fig: fd(stake) },
                { say: `A tender turned down while Book now on it is ${perMile(spot)}: (${perMile(spot - rate)} over + ${pct(dir.failFee)} of the rate) × ${num(laneMi)} mi`, fig: fd(slash), op: "−" },
              ],
              result: { say: "Left in the stake", fig: fd(stake - slash), op: "=" },
              note: `The contract was signed in an even market, and Book now is the board's on a day its market reads ${num(busy[0], 1)} loads a truck, both at the rate level a new world opens with. The lane is an illustration; the offer card gives the real figures. Over the term, a contract like this is ${num(Math.round((term91 / 7) * perWeek))} or so loads at a known rate.`,
            }),
          ]
        : []),
      ...(openMap ? [p(`Contracts follow the open map: a closed city's shippers offer nothing, and no contract is offered or renewed from or to a closed city. A refusal on a renewal says so.`)] : []),
      inLanes({ screen: "More › Company", control: "Contracts" }, [
        p(`Offers and tenders appear here, and under More › Standing. An offer card shows the lane, the rate against the board today, whether your trucks have room, the stake, and what turning tenders down would cost; Sign or Decline. A tender shows its rate against spot, with Accept or "Leave it for the board". "How contracts work" opens the rules on the card.`),
        p(`Your dispatcher can answer tenders for you, and can be told to let one go when the board pays a set share more (${link("standing-orders", "Standing orders")}).`),
      ]),
      h2("Declining is allowed"),
      p(`Turning down an offer costs nothing: no mark, no score. An offer is worth declining when the lane runs into a market you'd rather not end the week in (${link("reload-odds", "Reload odds")}), when the rate sits well under what the board pays you there most weeks, or when it would tie up trucks your best lanes need. A market's shippers make new offers every week, so another may come while you're still in the running.`),
      h2("What it means for your decisions"),
      list([
        `Sign for what your trucks can really run. A contract you can't cover costs more than one you never signed.`,
        `Take the tenders, especially the dull ones. The score remembers the last few answers most.`,
        `A contract's rate holds for its whole term while the board moves around it: some weeks the board pays more, some weeks less. A mix of contract and spot freight evens out the year (${link("contracts-or-spot", "Contracts or spot")}).`,
        `Being local matters even without a contract: the locals-first hold is a head start on a share of every load.`,
      ]),
      h2("Common mistakes"),
      list([
        `Letting a tender lapse because a truck was busy. Plan the contract's lane into the week.`,
        `Signing a contract at a market's seasonal peak and expecting the peak rate all term. The contract reference trails the market.`,
        `Moving your home far from your contracts. Offers come to locals${standingOn ? " and to carriers its shippers rank Core" : ""}.`,
      ]),
      p(`Before this: ${link("who-moves-freight", "Who moves freight")} and ${link("brokers", "Brokers")}. Next: ${link("standing", "Standing")} and ${link("contracts-or-spot", "Contracts or spot")}.`),
    ],
  });
};
