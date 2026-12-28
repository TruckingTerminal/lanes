import type { EconomyConfig } from "@lanes/config";
import { article, days, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, term } from "../../kit.js";

/**
 * S5: contracts against the spot board. Offers (contracts.ts weeklyContracts: local carriers by leverage.isLocal or the
 * standing contract tier first, contractSlots with contracts.direct and labor.managers.sales, closedToBadRating, offerVolume
 * and contractRoom with direct.loadsPerTruckWeek and freight.workingTrucks), the rate (contractRate: the market's trailing
 * contract index over brokerRisk.contractLagDays × rateVsIndex, a sales rep's premium), the term, the stake
 * (acceptOffer: direct.stakeWeeks × the week's freight), tenders (tender, tenderHours; acceptAfterBooking), refusals and
 * the moving acceptance (record: acceptanceAdjust; slashFdOf: the spot over the contract plus direct.failFee; afterTenders,
 * cutBelow, leverage.unreliableDays; renewAbove), a release counted as refused (releaseCountsRefused), standing's
 * dedicated lane, and freight.openMap's closed cities.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.contracts;
  const d = k.direct;
  const sales = cfg.labor.managers.sales;
  const a = k.acceptanceAdjust;
  const radius = cfg.map.nearbyRadiusMi;
  const st = cfg.standing;
  const om = cfg.freight.openMap;
  const wt = cfg.freight.workingTrucks;
  const humansOnly = cfg.population.humansOnly.enabled;

  // The example's contract: a day's drive, signed when its market was even, the most loads a week; priced as the engine
  // prices a contract and the board in a new world (kit.ts enginePay).
  const pays = enginePay(cfg);
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const rate = pays.contract({ miles });
  const loads = k.loadsPerWeek[1];
  const week = loads * miles * rate;
  const stake = d.stakeWeeks * week;
  // A tender refused while spot's Book now runs at the tightest of Book now's points.
  const hi = cfg.bookNow.openAtRatio[cfg.bookNow.openAtRatio.length - 1]!;
  const spot = pays.board({ miles, ratio: hi[0] }).bookNow;
  // The contract against the board on the same lane, in words that follow the engine's two prices.
  const evenBoard = pays.board({ miles }).ref;
  const meets = pays.boardMeetsContractAt;
  const compare = (): string => {
    const gap = rate / evenBoard - 1;
    if (Math.abs(gap) < 0.005) return `In a new world, a contract you sign when the market is balanced pays the same as the board's reference rate on the same lane, ${perMile(rate)} over ${mi(miles)}. The board pays more than that when trucks get scarce and less when there are plenty of them.`;
    const where = meets === null ? "" : gap > 0 ? ` The board starts paying more than the contract once the market gets past about ${num(meets, 2)} loads per truck, as long as the contract's rate is still from a balanced market.` : ` The contract starts paying more than the board once the market drops under about ${num(meets, 2)} loads per truck.`;
    return `In a new world, a contract you sign when the market is balanced pays ${perMile(rate)} on a ${mi(miles)} lane. The board's reference rate on that lane is ${perMile(evenBoard)}, so the contract pays ${gap > 0 ? `${pct(gap)} more` : `${pct(-gap)} less`}.${where}`;
  };
  const slash = (Math.max(0, spot - rate) + d.failFee * rate) * miles;
  // The moving acceptance: every tender taken, then one refused, then taken again.
  const seq: number[] = [];
  let acc = 1;
  for (let i = 0; i < k.afterTenders; i++) seq.push((acc = acc * (1 - a) + a));
  const refused = (acc = acc * (1 - a));
  const back: number[] = [];
  while (acc < k.renewAbove && back.length < 12) back.push((acc = acc * (1 - a) + a));

  return article({
    id: "contracts-or-spot",
    section: "strategy",
    title: "Contracts or spot",
    summary: "How to choose between a shipper's contract, which is steady freight at a fixed rate as long as you show up, and the spot board, where every load has a new price.",
    level: "strategy",
    body: [
      p(`There are two ways to fill a truck. The ${term("spot-market", "spot market")} is the load board, where you take loads one at a time and every one has a new price (${link("how-freight-is-priced", "spot and contract", "spot-and-contract")}). A contract is a promise between you and a shipper. You agree to haul a few loads a week on one lane, at a fixed rate, for a set time. Spot gives you freedom and risk. A contract gives you steady work and an obligation. Most good fleets do both, and this page is about finding the right mix.`),
      fromZero(
        [
          p(`In real trucking, shippers sign carriers to contract rates for a season or a year, then offer each load to the contracted carrier first. That offer is called a tender. The carrier accepts it or turns it down, and the shipper keeps score. A carrier that turns down too many loses the business.`),
          p(`Contract rates are set ahead of time and change slowly, while spot rates move every day. When there's more freight than trucks, spot pays more than contract, and carriers are tempted to turn down tenders to chase it. When there isn't enough freight, the contract is the best money you can get. Shippers remember who showed up in the hard months.`),
        ],
        "Contract freight",
      ),

      h2("How you get a contract", "getting-one"),
      list([
        `<b>Be local, or be known.</b> Each week, a city's shippers offer contracts to carriers based within ${mi(radius)}. They offer more of them when there are plenty of trucks around.${st.enabled ? ` If your ${link("standing", "standing")} with a city's shippers is at tier ${num(st.perks.contractTier)}, you get offers first, whether you're local or not.` : ""}`,
        `<b>Have room.</b> ${d.enabled ? `You need a sales rep to get contracts. Each one can handle ${num(sales.contractsEach)}, and gets you a slightly better rate, up to ${pct(sales.ratePremium)} more. Without a sales rep, you won't get any offers.` : `You can hold ${num(k.maxPerCompany)} at a time.`} ${d.enabled ? `The size of an offer also depends on your trucks. You get at most ${num(d.loadsPerTruckWeek)} loads a week for each truck with that kind of trailer, minus the loads your contracts already cover.${wt.enabled ? ` Each truck counts by how much it's working, and you only get whole loads.` : ""}` : ""}`,
        `<b>Keep a clean record.</b> Shippers favor carriers with a good reputation and a good history of taking tenders. They also lean slightly toward a carrier that doesn't have a contract yet.${k.closedToBadRating ? ` If your safety rating is conditional or unsatisfactory, you won't get new offers, you can't accept one you already have, and your contracts won't be renewed.` : ""}`,
      ]),
      om.enabled ? p(`Shippers in a city that hasn't opened yet don't offer contracts, and no contract goes to one of those cities either.`) : "",

      h2("What a contract is", "what-it-is"),
      list([
        `<b>A lane and a volume</b>: from one city to another, ${num(k.loadsPerWeek[0])} to ${num(k.loadsPerWeek[1])} loads a week, for one trailer.`,
        `<b>A rate</b>: the market's ${term("contract-reference", "contract level")} for that lane. It follows the spot market over about ${days(cfg.brokerRisk.contractLagDays)}, so it goes up late and comes down late.`,
        `<b>A term</b>: the contract lasts ${days(k.termDays)}. You have ${days(k.offerDays)} to take the offer.`,
        ...(d.enabled ? [`<b>A ${term("performance-stake", "stake")}</b>: an amount equal to ${num(d.stakeWeeks)} weeks of the contract's freight is held from your cash while the contract runs. You get it back at the end, minus anything it had to pay out (more on that below).`] : []),
      ]),

      h2("Tenders", "tenders"),
      p(`During the term, the shipper posts the contract's loads as they come up. Each one is offered to you first at your contract rate, with the spot price shown next to it. That offer is a tender, and you have ${num(k.tenderHours)} hours to take it.${k.acceptAfterBooking ? ` To accept it, book it to a truck.` : ""} If you don't, it goes to the board for anyone to take, and it counts as refused.`),
      h3("Acceptance", "acceptance"),
      p(`The shipper keeps your ${term("acceptance", "tender acceptance")} as a moving average. Each tender you take moves it ${pct(a)} of the way toward ${pct(1)}, and each one you refuse moves it ${pct(a)} of the way toward zero. Once you've had ${num(k.afterTenders)} tenders, it starts to count:`),
      list([
        `If it's under ${pct(k.cutBelow)} at the weekly check, the shipper cuts the contract by one load a week. That only happens once. The city's shippers also stop treating you as a local carrier for ${days(cfg.leverage.unreliableDays)}. If the cut leaves no loads at all, the contract ends.`,
        `If it's at ${pct(k.renewAbove)} or more at the end of the term, the shipper offers you a new term at that day's contract rate. If it's lower, the contract just ends.`,
        ...(k.releaseCountsRefused ? [`If you take a tender and then release it before pickup or don't show up for it, it counts as refused, and you still pay the claim.`] : []),
      ]),
      example({
        title: "One refusal",
        lines: [
          ...seq.map((x, i) => ({ say: `Tender ${num(i + 1)} taken`, fig: pct(x) })),
          { say: `Tender ${num(seq.length + 1)} refused`, fig: pct(refused) },
          ...back.map((x, i) => ({ say: `Tender ${num(seq.length + 2 + i)} taken`, fig: pct(x) })),
        ],
        note: `One refusal after a perfect run takes your acceptance from ${pct(1)} to ${pct(refused)}, which is ${refused < k.cutBelow ? `below ${pct(k.cutBelow)}` : `just above ${pct(k.cutBelow)}`}. You have to take ${num(back.length)} tenders in a row to get back to the ${pct(k.renewAbove)} you need for a new term.`,
      }),
      d.enabled
        ? example({
            title: "What a refusal costs the stake",
            lines: [
              { say: `The rate on a ${mi(miles)} contract`, fig: perMile(rate) },
              { say: `A week's freight, at ${num(loads)} loads per week`, fig: fd(week) },
              { say: `The stake, which is ${num(d.stakeWeeks)} weeks of that`, fig: fd(stake) },
              { say: `The spot rate when you refuse a tender`, fig: perMile(spot) },
              { say: `What the stake loses on that one load: for every mile, the amount spot is over the contract rate, if any, plus ${pct(d.failFee)} of the contract rate`, fig: fd(slash), op: "−" },
            ],
            note: `This uses the base fuel price and the rate level a world opens with. When the stake runs out, the contract ends. Refusing a tender lowers your acceptance too.`,
          })
        : "",

      h2("What each pays", "what-each-pays"),
      p(compare()),
      p(`A contract also costs you something. ${d.enabled ? `You need a sales rep on staff to get one, and a performance stake worth ${num(d.stakeWeeks)} weeks of its freight is held while it runs. ` : ""}You're promising to haul its loads when they come, at the contract rate, no matter what the board pays that day. The board doesn't ask for any promise, and every load has a new price.`),
      p(`The game's rates get adjusted from time to time, and the figures on this page change with them.`),
      h2("Choosing the mix", "the-mix"),
      list([
        `<b>Only promise what you can haul.</b> When a contract's loads come up, you need a truck near the city they start from. A lane that starts where your trucks already end up is easy to keep. One on the other side of the map isn't.`,
        `<b>Treat acceptance like reputation.</b> One refusal is enough to drop you below ${pct(k.cutBelow)}, and it takes several good tenders to climb back. Shippers talk.`,
        ...(st.enabled ? [`<b>Contracts build standing.</b> Loads for a city's shippers count toward your tier with them, and the top tier brings a ${term("dedicated-lane", "dedicated lane")}: ${num(st.perks.dedicated.loadsPerWeek)} loads a week for ${days(st.perks.dedicated.termDays)} (${link("standing")}).`] : []),
      ]),
      humansOnly
        ? p(`You compete for a city's contracts with its other local carriers. In a world of players' companies, that means other players${cfg.population.humansOnly.standIns > 0 ? ` (and stand-ins, in a test world)` : ""}.`)
        : p(`You compete for a city's contracts with its other local carriers, both the players' companies and the ones the game runs.`),
      julia(`A contract is a promise with your name on it. I'd rather see you keep one than juggle three.`),
      inLanes({ screen: "Contracts card, and the tender on the Loads tab", control: "Accept, Decline, Contracts: take offers from local shippers" }, [
        p(`You'll find your offers and active contracts on the <b>Contracts</b> card, along with your acceptance on each one. A tender shows up on the board with your contract rate and the spot price next to it. Your dispatcher also has a box called <b>Contracts: take offers from local shippers and …</b>. When it's on, the dispatcher accepts offers as they come in and books tenders that fit your limits. Julia suggests it when you get your first offer.`),
      ]),
      h2("Common mistakes"),
      list([
        `Taking a contract on a lane your trucks are rarely near, then refusing its tenders.`,
        `Letting the dispatcher take contracts while your floor is set so high that it refuses their loads.`,
        `Releasing an accepted tender because a better spot load turned up. It counts as a refusal.`,
        `Judging a contract by one month on the board. Its rate stays the same for the whole term while spot rates go up and down.`,
      ]),
      h2("Read next"),
      p(`Read ${link("contracts-and-tenders")} for the screens and ${link("price-a-bid")} for the spot side. ${link("standing")} and ${link("read-a-market")} are worth a look too.`),
    ],
  });
};
