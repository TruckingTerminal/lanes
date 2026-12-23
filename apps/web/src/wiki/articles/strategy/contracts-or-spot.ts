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
    if (Math.abs(gap) < 0.005) return `In a new world, a contract signed in an even market pays what the board's reference does on the same lane, ${perMile(rate)} on ${mi(miles)}. The board runs above it as the market tightens and below it as it loosens.`;
    const where = meets === null ? "" : gap > 0 ? ` The board passes the contract once the market tightens past about ${num(meets, 2)} loads a truck, while the contract still trails an even one.` : ` The contract passes the board once the market loosens under about ${num(meets, 2)} loads a truck.`;
    return `In a new world, a contract signed in an even market pays ${perMile(rate)} on a ${mi(miles)} lane, where the board's reference pays ${perMile(evenBoard)}: the contract ${gap > 0 ? `${pct(gap)} more` : `${pct(-gap)} less`}.${gap > 0 ? ` The board's rates carry the world's rate level and a contract's don't.` : ""}${where}`;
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
    summary: "How to choose between a shipper's contract, steady freight at a fixed rate that asks you to show up, and the spot board, where every load is a new price.",
    level: "strategy",
    body: [
      p(`There are two ways to fill a truck. The ${term("spot-market", "spot market")} is the load board: every load a new price, taken one at a time (${link("how-freight-is-priced", "spot and contract", "spot-and-contract")}). A contract is a promise between you and a shipper: a lane, a few loads a week, a fixed rate, for a term. Spot is freedom and risk; a contract is steady work and an obligation. Most good fleets run both. This page is about the mix.`),
      fromZero(
        [
          p(`In real trucking, shippers sign carriers to contract rates for a season or a year, then offer each load to the contracted carrier first: a tender. The carrier accepts or turns it down, and the shipper keeps score. A carrier that turns down too many loses the business.`),
          p(`Contract rates are set ahead and change slowly; spot rates move every day. When freight is tight, spot runs above contract, and carriers are tempted to turn down tenders to chase it. When freight is soft, the contract is the best money on offer. Shippers remember who showed up in the hard months.`),
        ],
        "Contract freight",
      ),

      h2("How you get a contract", "getting-one"),
      list([
        `<b>Be local, or be known.</b> Each week, a city's shippers offer contracts to carriers based within ${mi(radius)}, more of them where trucks pile up.${st.enabled ? ` A carrier at tier ${num(st.perks.contractTier)} of its ${link("standing", "standing")} with a city's shippers is offered first, local or not.` : ""}`,
        `<b>Have room.</b> ${d.enabled ? `Contracts are sold by a sales rep: each carries ${num(sales.contractsEach)}, and wins a slightly better rate, up to ${pct(sales.ratePremium)}. With no sales rep, no offers come.` : `You can hold ${num(k.maxPerCompany)} at a time.`} ${d.enabled ? `An offer is also sized to your trucks: at most ${num(d.loadsPerTruckWeek)} loads a week for each truck of that trailer, less what your contracts already carry${wt.enabled ? `, each truck counted by its work, and whole loads only` : ""}.` : ""}`,
        `<b>Keep a clean record.</b> Shippers favour carriers with a good reputation and a good history of taking tenders, and give a carrier with no contract yet a slightly better look.${k.closedToBadRating ? ` A conditional or unsatisfactory safety rating closes the door.` : ""}`,
      ]),
      om.enabled ? p(`A closed city's shippers offer nothing, and no contract runs to a closed city.`) : "",

      h2("What a contract is", "what-it-is"),
      list([
        `<b>A lane and a volume</b>: from one city to another, ${num(k.loadsPerWeek[0])} to ${num(k.loadsPerWeek[1])} loads a week, for one trailer.`,
        `<b>A rate</b>: the market's ${term("contract-reference", "contract level")} for that lane. It trails the spot market over about ${days(cfg.brokerRisk.contractLagDays)}, so it's late to rise and late to fall.`,
        `<b>A term</b>: ${days(k.termDays)}. The offer stands for ${days(k.offerDays)}.`,
        ...(d.enabled ? [`<b>A ${term("performance-stake", "stake")}</b>: ${num(d.stakeWeeks)} weeks of the contract's freight, held from your cash while it runs and paid back at the end, less anything it paid out (below).`] : []),
      ]),

      h2("Tenders", "tenders"),
      p(`Through the term, the shipper posts the contract's loads as they come, each one tendered to you first, at your contract rate, with the spot price shown beside it. You have ${num(k.tenderHours)} hours.${k.acceptAfterBooking ? ` Book it to a truck and it's accepted.` : ""} Leave it and it goes to the board for anyone, and counts as refused.`),
      h3("Acceptance", "acceptance"),
      p(`The shipper keeps your ${term("acceptance", "tender acceptance")} as a moving average: each tender moves it ${pct(a)} of the way toward taken or refused. After ${num(k.afterTenders)} tenders it counts:`),
      list([
        `Under ${pct(k.cutBelow)} at the week's check, the shipper cuts the contract by a load a week, once, and the city's shippers pass you over as a local carrier for ${days(cfg.leverage.unreliableDays)}. A contract cut to nothing ends.`,
        `At the end of the term, at ${pct(k.renewAbove)} or more, the shipper offers a new term at that day's contract rate. Under it, the contract simply ends.`,
        ...(k.releaseCountsRefused ? [`A tender you took and then released before pickup, or didn't show for, counts as refused, on top of its claim.`] : []),
      ]),
      example({
        title: "One refusal",
        lines: [
          ...seq.map((x, i) => ({ say: `Tender ${num(i + 1)} taken`, fig: pct(x) })),
          { say: `Tender ${num(seq.length + 1)} refused`, fig: pct(refused) },
          ...back.map((x, i) => ({ say: `Tender ${num(seq.length + 2 + i)} taken`, fig: pct(x) })),
        ],
        note: `One refusal after a clean run takes acceptance from ${pct(1)} to ${pct(refused)}, ${refused < k.cutBelow ? `under the ${pct(k.cutBelow)} line` : `just over the line`}. It takes ${num(back.length)} taken tenders in a row to climb back over the ${pct(k.renewAbove)} needed for a new term.`,
      }),
      d.enabled
        ? example({
            title: "What a refusal costs the stake",
            lines: [
              { say: `A ${mi(miles)} contract at`, fig: perMile(rate) },
              { say: `${num(loads)} loads a week: the week's freight`, fig: fd(week) },
              { say: `The stake, ${num(d.stakeWeeks)} weeks of it`, fig: fd(stake) },
              { say: `A tender refused while spot runs at`, fig: perMile(spot) },
              { say: `Paid from the stake: the difference, plus ${pct(d.failFee)} of the contract rate, on every mile`, fig: fd(slash), op: "−" },
            ],
            note: `At the base fuel price and the rate level a world opens with. The stake makes the shipper whole for moving its load at spot. When the stake is spent, the contract ends. Refusing a tender to chase spot hands the difference back to the shipper, and costs acceptance besides.`,
          })
        : "",

      h2("What each pays", "what-each-pays"),
      p(compare()),
      p(`Against that, a contract has its costs: ${d.enabled ? `a sales rep on staff to sell it, a performance stake of ${num(d.stakeWeeks)} weeks of its freight held while it runs, and ` : ""}a promise to haul its loads when they come, at its rate, whatever the board pays that day. The board asks no promise, and every load is a new price.`),
      p(`Rates are retuned from time to time; the figures here follow them.`),
      h2("Choosing the mix", "the-mix"),
      list([
        `<b>Only promise what you can haul.</b> A contract's loads need a truck near the origin when they come. A lane that starts where your trucks already end up is easy to keep; one across the map isn't.`,
        `<b>Treat acceptance like reputation.</b> It takes one refusal to fall under the line and several clean tenders to climb back. Shippers talk.`,
        ...(st.enabled ? [`<b>Contracts build standing.</b> Loads for a city's shippers count toward your tier with them, and the top tier brings a ${term("dedicated-lane", "dedicated lane")}: ${num(st.perks.dedicated.loadsPerWeek)} loads a week for ${days(st.perks.dedicated.termDays)} (${link("standing")}).`] : []),
      ]),
      humansOnly
        ? p(`The other carriers competing for a city's contracts are its other local carriers: in a world of people's companies, other players${cfg.population.humansOnly.standIns > 0 ? ` (and, in a test world, stand-ins)` : ""}.`)
        : p(`The other carriers competing for a city's contracts are its other local carriers, people's and the game's own alike.`),
      julia(`A contract is a promise with your name on it. I'd rather you held one you keep than three you juggle.`),
      inLanes({ screen: "Contracts card, and the tender on the Loads tab", control: "Accept, Decline, Take contracts" }, [
        p(`Offers and running contracts are on the <b>Contracts</b> card, with each one's acceptance. A tender shows on the board with your contract rate and the spot price beside it. The dispatcher's <b>Take contracts</b> order, offered by Julia at your first offer, accepts offers as they come and books tenders inside your limits.`),
      ]),
      h2("Common mistakes"),
      list([
        `Taking a contract on a lane your trucks rarely pass, then refusing its tenders.`,
        `Letting the dispatcher take contracts with a floor that refuses their loads.`,
        `Releasing an accepted tender because a better spot load turned up. It counts as a refusal.`,
        `Reading a low contract rate in a hot month as a bad deal. It trails; it will look better when spot cools.`,
      ]),
      h2("Read next"),
      p(`${link("contracts-and-tenders")} for the screens; ${link("standing")}; ${link("price-a-bid")} for the spot side; ${link("read-a-market")}.`),
    ],
  });
};
