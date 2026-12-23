import type { EconomyConfig } from "@lanes/config";
import { article, days, enginePay, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/** M13: Brokers: who they are in LANES, how their loads are priced, shippers who don't pay, and new brokers. Engine: freight.ts tenderToBroker, trips.ts collectUpstream, brokerEntry.ts. */
export default (cfg: EconomyConfig) => {
  const br = cfg.brokerRisk;
  const en = br.entry;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const brokerages = cfg.brokerage.enabled === true;
  const share = cfg.freight.npcBrokerOnlyShare;
  const rounds = cfg.time.boardRoundHours.length;
  const vet = cfg.fraud.botBrokerVetting;
  // How far the contract index has caught up with a jump in the spot market after so many days (freight.ts: alpha a round).
  const alpha = 1 / (br.contractLagDays * rounds);
  const caughtUp = (d: number) => 1 - (1 - alpha) ** (d * rounds);
  // The worked example: a lane out of an even market whose market jumps (its rate factor ×1.25), a week on, priced as the
  // engine prices it in a new world (kit.ts enginePay): the shipper's own load at today's reference, and the broker's
  // contract (freight.ts contractRefOf: contracts.ts's terms) at the contract index a week after the jump, the shipper
  // paying the broker the same markup over it a shipper's own ceiling has (tenderToBroker), less the broker's margin.
  const mk = cfg.rates.npcCeilingMarkup;
  const miles = 600;
  const jump = 1.25;
  const sinceDays = 7;
  const pay = enginePay(cfg);
  const ex = cfg.windows.enabled ? cfg.windows.ratioExponent : cfg.rates.ratioExponent;
  const spot = pay.board({ miles, ratio: jump ** (1 / ex) });
  const followed = caughtUp(sinceDays);
  const contract = pay.contract({ miles, level: 1 + (jump - 1) * followed });
  const margin = 0.1;
  const paid = contract * mk; // what the shipper pays the broker
  const ceiling = paid * (1 - margin);

  return article({
    id: "brokers",
    section: "market",
    title: "Brokers",
    summary: "Half the shippers' freight goes through a broker: who the brokers are, how a broker's load is priced, why their rates lag the market, what happens when a shipper doesn't pay, and where new brokers come from.",
    level: "game",
    body: [
      p(`A ${term("broker")} owns no trucks. It holds the shipper's business, posts the load, finds a ${term("carrier")}, pays it, and keeps the difference. In LANES about ${pct(share)} of the freight shippers post goes through a broker first; the rest the shipper posts itself.`),
      fromZero(
        [
          p(`In real trucking, brokers move a large share of the freight. A shipper with loads in many places would rather call one broker than a hundred carriers, and a small carrier would rather call one broker than a hundred shippers. The broker earns its margin by matching them.`),
          p(`A broker usually agrees a rate with the shipper for a stretch of time, then buys trucks on the spot market. When spot rates rise faster than its contracts, its margin shrinks or vanishes; when they fall, it widens. And it's the broker that pays the carrier, whether or not the shipper has paid the broker yet.`),
        ],
        "What a broker does",
      ),
      h2("Who the brokers are"),
      p(
        humansOnly
          ? `Every brokerage in the shared world is a person's: a player who opened one beside their trucking company${brokerages ? "" : " (once brokerages open)"}. There are no computer-run brokers. When a shipper hands a load to brokers and no player's brokerage can take it, the shipper posts it on the board itself.`
          : `Most brokers on the board are run by the computer, each with its own style: some fish for a wide margin, some keep it thin to win volume. Each posts with a vetting level of its own: about ${pct(vet[0]!)} open to anyone, ${pct(vet[1]!)} standard, ${pct(vet[2]!)} strict (${link("vetting", "Vetting")}).${brokerages ? ` Players can open brokerages too, and win shippers' loads the same way (${link("your-brokerage", "Your brokerage")}).` : ""}`,
      ),
      h2("How a broker's load is priced"),
      flow(
        [
          { label: "Shipper", sub: "posts a load" },
          { label: "Broker", sub: "at its contract rate", via: "tenders" },
          { label: "The board", sub: "at the contract less margin", via: "posts" },
          { label: "You", sub: "book or bid", via: "" },
        ],
        { caption: "A broker's load, from the shipper to your truck." },
      ),
      steps([
        `When a shipper hands a load to brokers, it goes to one that can take it: licensed, under its own limit of open loads, with room under the limit on what it owes, and not losing too many of the loads it already takes in that market. Among those, the shipper leans toward brokers with better credit and thinner margins.`,
        `The shipper pays the broker its <b>contract rate</b> for the lane: the lane's ${term("contract-reference", "contract reference")}, which follows the market slowly (below), with the same ${pct(mk - 1)} on top a shipper's own ceiling has. Not today's spot reference.`,
        `The load's ${term("ceiling")}, the most it will pay a carrier, is that contract rate less the broker's margin. Book now opens at or below the ceiling, like any load (${link("book-now", "Book now")}).`,
        `If no broker can take the load, the shipper posts it itself, as its own load.`,
      ]),
      h3("Why broker rates lag"),
      p(`A broker's contract rates follow the spot market slowly: each round they move a little of the way toward it, so after ${days(br.contractLagDays)} they've caught up about ${pct(caughtUp(br.contractLagDays))} of a jump, and after ${days(br.contractLagDays * 2)}, ${pct(caughtUp(br.contractLagDays * 2))}. So when rates have been climbing, a broker's loads fall behind the shipper's own loads on the same lane; when rates have been falling, the broker's hold up better.`),
      table(
        ["Days after the market jumps", "How far broker contracts have followed"],
        [7, 15, br.contractLagDays, br.contractLagDays * 2, br.contractLagDays * 3].map((d) => [days(d), pct(caughtUp(d))]),
      ),
      example({
        title: `A broker's load ${days(sinceDays)} after rates jump`,
        lines: [
          { say: `The lane's reference today, ${days(sinceDays)} after its market's rate factor jumped ×${num(jump, 2)}`, fig: perMile(spot.ref) },
          { say: `A shipper's own load on it: its ceiling, ${pct(mk - 1)} over`, fig: perMile(spot.ceiling) },
          { say: `The lane's contract reference, ${pct(followed)} of the way after the jump`, fig: perMile(contract) },
          { say: `The shipper pays the broker, ${pct(mk - 1)} over`, fig: perMile(paid) },
          { say: `Less the broker's margin, ${pct(margin)}`, fig: perMile(paid * margin), op: "−" },
        ],
        result: { say: "The broker's ceiling", fig: perMile(ceiling), op: "=" },
        note: `On ${num(miles)} miles, the most this broker will pay is ${fd(ceiling * miles)}, where a shipper's own load on the lane would go to ${fd(spot.ceiling * miles)}. The lane came out of an even market, at the rate level a new world opens with. The figures are illustrations; read the ceiling and Book now on the load itself.`,
      }),
      julia(`A broker isn't cheap because it's mean. It's cheap because it signed a deal last month. Some weeks that works in your favor.`),
      h2("When a shipper doesn't pay"),
      p(`Some shippers never pay the broker: about ${pct(br.defaultRate)} of brokered loads in an ordinary market, more in a slump, ${num(br.downturnSensitivity)} times as fast as the country's freight demand falls below normal (${link("booms-and-busts", "Booms and busts")}). <b>The broker still owes you, and pays you.</b> The loss is the broker's.`),
      p(`How and when a broker pays, and your options to be paid sooner, are in ${link("getting-paid", "Getting paid")}.`),
      ...(en.enabled
        ? humansOnly
          ? [
              h2("New brokers"),
              p(`In a world of people's companies, new brokerages come from players. No computer-run brokerage is founded, however much freight there is.`),
            ]
          : [
              h2("New brokers"),
              p(`When brokers have more freight than they can comfortably handle, new ones open. Once a week the game reads two things: how many shipper loads each trading broker was handed over the last ${num(en.flowWeeks)} weeks, against the same figure in the world's early weeks, and the computer-run brokers' margin after costs over the last ${num(en.marginWeeks)} weeks. When the first is over ${num(en.flowRatio, 1)} times the early figure and the margin is over ${pct(en.marginMin)}, a new brokerage is founded, at most ${num(en.maxPerWeek)} a week.`),
              list([
                `It opens ${days(en.lagDays)} later, with a new name, new authority and no payment history.`,
                `For ${days(en.newLabelDays)} its loads and card say "New broker", with the day it started.`,
                ...(en.playersFirst.yields && brokerages ? [`Players come first: when a player opens a brokerage, the newest brokerage still waiting to open steps aside.`] : []),
                ...(en.playersFirst.signal && brokerages ? [`The brokerage screen and the monthly report show the reading, so anyone thinking of opening one can see whether the market has room.`] : []),
              ]),
              ...(br.windUpDormant ? [p(`Computer-run brokers that can no longer trade, under their licence's stake with nothing open and no cash to restore it, are wound up after ${num(br.dormantWeeks)} weeks of checks.`)] : []),
            ]
        : []),
      inLanes({ screen: "Loads", control: "a load's poster" }, [
        p(`Each load names its poster: a shipper's own load or a broker's. A broker's load says it builds no ${term("standing")} with the shipper, carries the broker's vetting, and marks a new broker as new.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `In a rising market, look first at shippers' own loads; broker ceilings are behind. In a falling market, broker loads can be the better pay.`,
        `Broker loads build no standing with the market's shippers. If you're building standing somewhere, the shippers' own loads count; the broker's don't (${link("standing", "Standing")}).`,
        `A broker that vets is closed to a brand-new company for a while: standard posters open once your authority is ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old, strict ones later still (${link("vetting", "Vetting")}). Until then you run on open posters.`,
      ]),
      h2("Common mistakes"),
      list([
        `Bidding over a broker's ceiling. It won't be taken; the ceiling is the contract less the margin, whatever the lane pays today.`,
        `Expecting the same pay from a broker and a shipper on the same lane. They're priced from different numbers.`,
        `Worrying that a shipper's default lands on you. It doesn't; the broker carries it.`,
      ]),
      p(`Before this: ${link("who-moves-freight", "Who moves freight")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("contracts-and-tenders", "Contracts and tenders")}, ${link("vetting", "Vetting")} and ${link("your-brokerage", "Your brokerage")}.`),
    ],
  });
};
