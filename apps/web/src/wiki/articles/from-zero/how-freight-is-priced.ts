import type { EconomyConfig } from "@lanes/config";
import { balanceDialHeld, lostFreightLifts } from "../../../rateset.js";
import { article, bars, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** Z3. Rate per mile, linehaul, surcharge, accessorials, spot and contract, tightness; and how LANES builds a posted rate. */
export default (cfg: EconomyConfig) => {
  const r = cfg.rates;
  const win = cfg.windows;
  // Under delivery windows the engine reads the ratio with windows.ratioExponent and clamps it at windows.ratioClampTop
  // (freight.ts generateRoundFreight); off, the rates block's own.
  const ex = win.enabled ? win.ratioExponent : r.ratioExponent;
  const [ratioLo, baseTop] = r.ratioClamp;
  const ratioHi = win.enabled ? (win.ratioClampTop ?? baseTop) : baseTop;
  const tight = (ratio: number) => Math.pow(Math.min(ratioHi, Math.max(ratioLo, ratio)), ex);
  // The example: a dry van load out of a balanced market, everything else neutral, priced as the engine prices it in a
  // new world (kit.ts enginePay: the dials at their start).
  const MI = 500;
  const level = enginePay(cfg).level;
  const lane = r.baseRatePerMile + r.shortHaulBonus / MI;
  const even = enginePay(cfg).board({ miles: MI });
  const ref1 = even.ref;
  const ceil1 = even.ceiling;
  const book1 = even.bookNow;
  const TIGHT = 2;
  const tightPay = enginePay(cfg).board({ miles: MI, ratio: TIGHT });
  const ref2 = tightPay.ref;
  const book2 = tightPay.bookNow;
  const reefer = enginePay(cfg).board({ miles: MI, eq: "reefer" }).ref;
  // A contract signed when the market was even, against the board (kit.ts enginePay).
  const contract = enginePay(cfg).contract({ miles: MI });
  const meets = enginePay(cfg).boardMeetsContractAt;
  // A surcharge with diesel a tenth over its base.
  const diesel = cfg.fuel.baseFd * 1.1;
  const fsc = (cfg.fuel.surchargePassThrough * (diesel - cfg.fuel.baseFd)) / cfg.fuel.surchargeMpg;
  const SHORT = 100;
  const shortLane = r.baseRatePerMile + r.shortHaulBonus / SHORT;
  const ratios = [0.5, 1, 2, 4].filter((x) => x <= ratioHi);
  return article({
    id: "how-freight-is-priced",
    section: "from-zero",
    title: "How freight is priced",
    summary: "Rate per mile, linehaul, fuel surcharge, accessorials, spot and contract rates, and market tightness: what sets the price of a load, in trucking and in LANES.",
    level: "basics",
    body: [
      p(`Freight has no price tag. Every load's price is a small negotiation between someone who needs it moved and someone with a truck, and the answer changes by the week, the city and the trailer. The good news: the things that move it are few, and once you can name them you can read any load on the board.`),
      fromZero(
        [
          p(`Think of a taxi on a rainy Friday night. The ride is the same distance it was on Tuesday afternoon, but there are more people wanting cabs and the same number of cabs, so the price goes up. Freight works the same way, except the "rain" is a harvest, a holiday, a port full of ships or a city full of idle trucks.`),
        ],
        "A taxi on a rainy night",
      ),
      h2("The words trucking uses"),
      table(
        ["Word", "What it means"],
        [
          [term("rate-per-mile", "Rate per mile"), "The load's pay divided by its loaded miles. The one number that lets you compare a short load with a long one."],
          [term("linehaul"), "The pay for moving the freight from the pickup to the delivery, before anything is added."],
          [term("fsc", "Fuel surcharge"), "An extra per mile that rises and falls with the price of diesel, so the carrier isn't ruined by a fuel spike."],
          [term("accessorial", "Accessorials"), "Charges for extra work: waiting at a dock, an extra stop, unloading by hand, being kept overnight."],
          [term("all-in-rate", "All-in rate"), "Linehaul, surcharge and accessorials together: what the load really pays."],
          [term("spot-market", "Spot market"), "Loads priced one at a time, today, at whatever the market says."],
          [term("contract-rate", "Contract rate"), "A price agreed ahead of time for steady freight on a lane, held for months."],
        ],
      ),
      h2("Spot and contract"),
      p(`Big shippers sign carriers and brokers to ${term("contract-rate", "contract rates")} on their regular lanes: a fixed price for a season or a year, in exchange for reliable trucks. The rest of the freight, and any contract load a carrier turns down, goes to the ${term("spot-market")}, priced load by load. Contract rates are calm and slow. Spot rates are lively: above the contract when trucks are scarce, below it when trucks are everywhere. Carriers live on a mix of the two.`),
      p(`In LANES, the board is the spot market. There are contracts too. Shippers in your home market offer them to local carriers with a good record, at the market's contract level, which follows the open market with a delay. Brokers take the shippers' freight at contract rates too, and those trail the open market by about ${num(cfg.brokerRisk.contractLagDays)} game days (${link("contracts-and-tenders", "contracts and tenders")}).`),
      h3("Contracts in LANES"),
      p(`A contract here means ${num(cfg.contracts.loadsPerWeek[0])} to ${num(cfg.contracts.loadsPerWeek[1])} loads a week on one lane, at a fixed rate, for ${num(cfg.contracts.termDays)} game days. The rate is the market's contract level when the offer is made, the same one brokers get, and it doesn't move with the board afterward. ${contract > ref1 + 0.005 ? `In a new world, a contract signed in an even market pays ${perMile(contract)} on a ${mi(MI)} dry van load, while the board's reference rate (explained below) pays ${perMile(ref1)}${meets !== null ? `. The board pays more than the contract once the market gets tighter than about ${num(meets, 2)} loads per truck` : ""}.` : contract < ref1 - 0.005 ? `In a new world, a contract signed in an even market pays ${perMile(contract)} on a ${mi(MI)} dry van load, which is less than the board's reference rate (explained below) of ${perMile(ref1)}.` : `In an even market it pays the same as the board's reference rate (explained below). The board pays more when the market tightens and less in a slump.`}`),
      p(`Each load arrives as a ${term("tender")}, an offer that's held for you for ${num(cfg.contracts.tenderHours)} hours. Take it, or let it go to the board. ${cfg.contracts.direct.enabled ? `You only get offers if you have a sales rep on staff, and each rep can handle ${num(cfg.labor.managers.sales.contractsEach)} contracts.` : `Your company can have ${num(cfg.contracts.maxPerCompany)} at a time.`} It's the classic trade-off: steady freight at a steady price, or a shot at a higher rate when the market spikes.`),
      h2("Tightness: trucks against loads"),
      p(`The biggest single force on a spot rate is how many loads there are, compared with how many trucks nearby want them. Load boards publish this as the ${term("load-to-truck-ratio", "load-to-truck ratio")}. When there are lots of loads and few trucks, the market is tight, and shippers pay up to get a truck. When there are few loads and lots of trucks, the market is loose, and carriers undercut each other to get moving.`),
      p(`LANES counts it within ${mi(cfg.map.nearbyRadiusMi)} of each market, for each kind of trailer, every round. Trucks that sat idle because they wouldn't take that round's rates don't count as supply${lostFreightLifts(cfg) ? ", and freight that went unhauled lately counts as extra demand" : win.enabled ? ", and a load nobody hauled stops counting as demand once it's gone" : ""}. The rate doesn't move one for one with the ratio. The effect is softened: the rate moves with the ratio to the power ${num(ex, 2)}, and the ratio is kept between ${num(ratioLo, 1)} and ${num(ratioHi, 1)}.`),
      bars(
        ratios.map((x) => ({ label: `Ratio ${num(x, 1)}`, value: enginePay(cfg).board({ miles: MI, ratio: x }).ref, tone: x === 1 ? ("accent" as const) : x > 1 ? ("good" as const) : ("warn" as const), text: perMile(enginePay(cfg).board({ miles: MI, ratio: x }).ref) })),
        { caption: `The reference rate on a ${mi(MI)} dry van load as the market tightens, everything else even, in a new world.` },
      ),
      h2("How LANES builds a posted rate"),
      p(`Every load a computer-run shipper posts starts from a <b>reference rate</b>. Here's the recipe, in order:`),
      list([
        `<b>The lane's base:</b> ${perMile(r.baseRatePerMile)} for a dry van, plus ${fd(r.shortHaulBonus)} spread over the load's miles, so a short load pays more per mile.`,
        `<b>× tightness</b> at the origin, as above.`,
        `<b>× the world's rate level:</b> three dials that apply to every market. ${balanceDialHeld(cfg) ? `One goes by how much FD is in the game's reserve, and one keeps new FD from being paid out too fast. Those two move slowly as the world runs. The third, the balance dial, is held level, so it doesn't change what loads pay.` : `They move slowly as the world runs. One goes by how much FD is in the game's reserve, one compares what the game pays out with what it takes back, and one keeps new FD from being paid out too fast.`} ${level === 1 ? "In a new world, the three together start at ×1." : `In a new world, the three together start at ×${num(level, 2)}.`}`,
        `<b>× weather</b> at the origin that day.`,
        `<b>× trailer:</b> a ${term("reefer")} ×${num(r.equipmentPremium.reefer, 2)}, a ${term("flatbed")} ×${num(r.equipmentPremium.flatbed, 2)}.`,
        `<b>× season</b> at the origin (${link("seasons-and-cycles", "seasons and cycles")}).`,
        `<b>× destination:</b> freight into a market where trucks pile up pays more, because the carrier will run empty to get out; freight into a busy market pays a little less (×${num(r.reloadClamp[0], 2)} to ×${num(r.reloadClamp[1], 2)}).`,
        `<b>+ costs passed on:</b> the fuel surcharge, the tolls on the route, the fuel to climb its grades, a premium where cargo theft is common, and part of the expected empty run out of a hard destination.`,
        `<b>× extras on the load itself:</b> a pickup far out of town, a high-value cargo${win.enabled ? `, a load ready the same day (×${num(win.sameDayPremium, 2)})` : ""}, a hot load with a tight deadline.`,
      ]),
      p(`Two more prices are built on the reference. The <b>ceiling</b> is the most the poster will pay: the reference ×${num(r.npcCeilingMarkup, 2)}. <b>Book now</b> is what it offers right now, opening at ${pct(cfg.bookNow.openAtRatio[0][1])} of the reference where trucks pile up, ${pct(cfg.bookNow.openAtRatio[1][1])} in a balanced market and ${pct(cfg.bookNow.openAtRatio[2][1])} where they're scarce, but never above the ceiling. It goes up as the load's pickup window runs out. ${link("book-now")} and ${link("bidding")} explain how you take a load.`),
      example({
        title: `A ${mi(MI)} dry van load in a balanced market`,
        lines: [
          { say: `The lane's base: ${perMile(r.baseRatePerMile)} + ${fd(r.shortHaulBonus)} ÷ ${mi(MI)}`, fig: perMile(lane) },
          { say: `× tightness at a ratio of 1`, fig: `×${num(tight(1), 2)}`, op: "×" },
          ...(level !== 1 ? [{ say: `× the rate level of a new world`, fig: `×${num(level, 2)}`, op: "×" as const }] : []),
          { say: "The reference rate", fig: perMile(ref1), op: "=" },
          { say: `Book now opens at ${pct(book1 / ref1)} of it`, fig: perMile(book1) },
          { say: `The ceiling, ×${num(r.npcCeilingMarkup, 2)}`, fig: perMile(ceil1) },
        ],
        result: { say: `Book now on the whole load`, fig: fd(book1 * MI), op: "=" },
        note: `This assumes average weather, season and destination, and diesel at its base price, so there's no surcharge. Out of a market with a ratio of ${num(TIGHT)}, the same load has a reference rate of ${perMile(ref2)}, and Book now opens at ${perMile(book2)}. On a reefer, the reference rate would be ${perMile(reefer)}.`,
      }),
      h3("The fuel surcharge"),
      p(`Real surcharges follow a published weekly diesel price: the two sides agree on a "base" price, and every cent above it gets passed on, divided by an assumed number of miles per gallon. LANES does the same. Diesel starts at ${fd(cfg.fuel.baseFd, 2)} a gallon. The surcharge passes on ${pct(cfg.fuel.surchargePassThrough)} of any rise above that, figured at ${num(cfg.fuel.surchargeMpg, 1)} miles per gallon. With diesel a tenth over its base, at ${fd(diesel, 2)}, that's ${perMile(fsc, 3)} on every loaded mile, or ${fd(fsc * MI)} on the ${mi(MI)} load above. When diesel falls below base, the surcharge goes negative. ${link("fuel")} covers what you pay at the pump.`),
      p(`Notice what the surcharge doesn't do. It passes on ${pct(cfg.fuel.surchargePassThrough)} of the change, not all of it, and it only pays on loaded miles. If your trucks run empty a lot, or get fewer than ${num(cfg.fuel.surchargeMpg, 1)} miles per gallon, you'll still feel a fuel spike. With a fuel-efficient tractor, you'll feel it less.`),
      h3("Who sets the final price"),
      p(`The reference is the shipper's view. The final price is set on the board, between carriers. If you take a load at Book now, it pays the Book now price. If you win it in a round, it pays what you bid. The winning bid isn't simply the cheapest one, because bids are scored on price, the carrier's reputation and how far its truck is from the pickup. A bid can ask anything up to the ceiling${cfg.board.refuseOverCeiling ? ", and never over it" : ""}. That's where your edge is: knowing when the market will pay close to the ceiling, and when someone will grab the load at Book now before the round ever happens (${link("bidding")}).`),
      h3("Short loads pay more per mile", "short-loads-pay-more-a-mile"),
      p(`A truck on a short load spends as long at the docks as one on a long load, and drives fewer paid miles in the day. So short freight pays more per mile. In LANES, the lane's base on a ${mi(SHORT)} load is ${perMile(shortLane)}, compared with ${perMile(lane)} on a ${mi(MI)} one. Don't compare a short load's rate with a long load's as if they were the same thing. Compare what each one leaves you with at the end of the day.`),
      h3("Why rates swing over the months"),
      p(`Tightness doesn't stay put. Harvests move north through the year, stores stock up before the holidays, and the whole economy has good years and bad ones. Real carriers watch those swings as closely as the weather. LANES has them too: each market follows its own freight season, national demand runs in cycles, and when trucks are bought in a boom they tend to arrive as it turns (${link("seasons-and-cycles", "seasons and cycles")}). So when a rate looks high or low today, that's for this season, not for all time.`),
      h2("Accessorials"),
      p(`Real carriers bill extras: ${term("detention")} for waiting at a dock past the free hours, a fee for an extra stop, for unloading by hand, for being kept overnight, for a load canceled after the truck was sent. Shippers and brokers often dispute them. A lot of the grumbling in trucking is about accessorials.`),
      p(cfg.detention.enabled
        ? cfg.detention.fromOpening === true
          ? `LANES doesn't have extras today. There's no detention pay, so time at a dock just costs you hours. Tolls and the fuel for climbing hills aren't billed as extras, because they're in the rate from the start.`
          : `LANES has one: detention. After ${num(cfg.detention.freeHours)} free hours at a closed dock, it pays ${fd(cfg.detention.fdPerHour)} an hour, up to ${num(cfg.detention.maxHours)} hours per stop, and whoever posted the load pays it along with the load's pay. Tolls and the fuel for climbing hills aren't billed as extras, because they're in the rate from the start.`
        : `LANES doesn't have extras. Tolls and the fuel for climbing hills are in the rate from the start.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        list([`<b>Pay</b> and its rate per mile`, `<b>Book now</b>, and the ceiling as the most a bid can ask`, `<b>Break-even</b>: what the load costs your truck, per mile`, `The destination's reload odds`]),
        p(`More › Rates shows each market's rates by trailer, and the map's Markets view colors the country by them.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Read the market, not the load.</b> A rich rate out of a tight market is normal. A rich rate into a dead-end city is the shipper paying you for the empty miles you're about to drive.`,
        `<b>Rate per mile is a ratio.</b> Short loads always look rich and long loads always look poor. What matters is what the truck earns in the day and where it ends up.`,
        `<b>Book now is a first offer.</b> In a loose market, it goes up as the pickup gets closer. In a tight one, somebody else takes the load first.`,
      ]),
      h2("Common mistakes"),
      list([
        `Chasing the highest rate per mile on the board. It's usually a short load, or a load into a place nobody leaves.`,
        `Forgetting the surcharge moves. When diesel jumps, your costs go up the same day. Rates catch up with the next loads that get posted.`,
        `Bidding the ceiling every time. You win less often, and a dispatcher who bids smarter takes the loads you wanted.`,
      ]),
      julia(`The rate is the shipper's opinion of the market. Your break-even is yours. The trick is noticing which one's wrong today.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> rates per mile, the fuel surcharge with a base price, tightness as loads against trucks, spot and contract rates, short loads paying more per mile, the premium on reefer and flatbed freight.`,
        `<b>Simplified:</b> ${cfg.detention.enabled && cfg.detention.fromOpening !== true ? "one accessorial (detention)" : "no accessorials"}; tolls and climbing fuel built into the rate; a shipper's price set by a recipe the whole market shares.`,
        `<b>Read next:</b> ${link("how-carriers-get-paid", "how carriers get paid")}, ${link("lanes-and-empty-miles", "lanes and empty miles")}, then ${link("how-rates-are-set", "how rates are set")} for all the details of how the game does it.`,
      ]),
    ],
  });
};
