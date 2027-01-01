import { orLoads, reachSaid, tenderWalk, walkSaid } from "../../../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { brokeredSaid, localFreightRuns, tenderMost } from "../../../localfreight.js";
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
  const walk = tenderWalk(cfg);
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
    summary: `${localFreightRuns(cfg) ? "Some of the" : "Half the"} shippers' freight goes through a broker: who the brokers are, how a broker's load is priced, why broker rates lag behind the market, what happens when a shipper doesn't pay, and where new brokers come from.`,
    level: "game",
    body: [
      p(`A ${term("broker")} doesn't own any trucks. It holds the shipper's business, posts the load, finds a ${term("carrier")} (a trucking company like yours), pays it, and keeps the difference. In LANES, ${brokeredSaid(cfg, true)} of the freight shippers post goes through a broker first.${tenderMost(cfg)}${reachSaid(cfg)} The shipper posts the rest itself.`),
      fromZero(
        [
          p(`In real trucking, brokers move a large share of the freight. A shipper with loads in many places would rather call one broker than a hundred carriers, and a small carrier would rather call one broker than a hundred shippers. The broker earns its margin by matching them.`),
          p(`A broker usually agrees on a rate with the shipper for a stretch of time, then finds trucks on the spot market, where each load gets its own price. When spot rates rise faster than its contracts, the broker's margin shrinks or disappears. When they fall, the margin grows. And the broker is the one that pays the carrier, whether or not the shipper has paid the broker yet.`),
        ],
        "What a broker does",
      ),
      h2("Who the brokers are"),
      p(
        humansOnly
          ? `Every brokerage in the shared world belongs to a person: a player who opened one alongside their trucking company${brokerages ? "" : " (once brokerages open)"}. There are no computer-run brokers. When a shipper hands a load to brokers and no player's brokerage can take it, the shipper posts it on the board itself.`
          : `The computer runs most of the brokers on the board, and each one has its own style. Some hold out for a wide margin, and some keep it thin to win volume. Each one also has its own vetting level, which is how picky it is about carriers. About ${pct(vet[0]!)} are open to anyone, ${pct(vet[1]!)} are standard and ${pct(vet[2]!)} are strict (${link("vetting", "Vetting")}).${brokerages ? ` Players can open brokerages too, and they win shippers' loads the same way (${link("your-brokerage", "Your brokerage")}).` : ""}`,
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
        `When a shipper hands a load to brokers, it goes to one that can take it. That broker has to be licensed, under its limit on open loads, and under the limit on what it owes. It also can't be losing too many of the loads it already takes in that market. Among the brokers that qualify, the shipper leans toward the ones with better credit and thinner margins.`,
        `The shipper pays the broker its <b>contract rate</b> for the lane, not today's spot reference. That rate is the lane's ${term("contract-reference", "contract reference")}, which follows the market slowly (see below), plus the same ${pct(mk - 1)} that a shipper adds for the ceiling on its own loads.`,
        `The load's ${term("ceiling")} is the most it will pay a carrier. It's that contract rate less the broker's margin. Book now opens at or below the ceiling, like it does on any load (${link("book-now", "Book now")}).`,
        `If no broker can take the load, the shipper posts it as its own.`,
      ]),
      ...(walk && brokerages ? [p(`${walkSaid(cfg).trim()} ${link("your-brokerage", "Your brokerage", "as-pickup-gets-close")} has the details.`)] : []),
      h3("Why broker rates lag"),
      p(`A broker's contract rates follow the spot market slowly. Each round, they move a little of the way toward it. After ${days(br.contractLagDays)} they've caught up with about ${pct(caughtUp(br.contractLagDays))} of a jump, and after ${days(br.contractLagDays * 2)}, about ${pct(caughtUp(br.contractLagDays * 2))}. So a broker's ceiling doesn't climb or fall as fast as the ceiling on a shipper's own load on the same lane. Either one can be higher, so compare them.`),
      table(
        ["Days after the market jumps", "How far broker contracts have followed"],
        [7, 15, br.contractLagDays, br.contractLagDays * 2, br.contractLagDays * 3].map((d) => [days(d), pct(caughtUp(d))]),
      ),
      example({
        title: `A broker's load ${days(sinceDays)} after rates jump`,
        lines: [
          { say: `The lane's reference rate today, ${days(sinceDays)} after its market's rates jumped ×${num(jump, 2)}`, fig: perMile(spot.ref) },
          { say: `The ceiling on a shipper's own load there, ${pct(mk - 1)} higher`, fig: perMile(spot.ceiling) },
          { say: `The lane's contract reference, which has caught up with ${pct(followed)} of the jump`, fig: perMile(contract) },
          { say: `What the shipper pays the broker, ${pct(mk - 1)} over that`, fig: perMile(paid) },
          { say: `Minus the broker's margin, ${pct(margin)}`, fig: perMile(paid * margin), op: "−" },
        ],
        result: { say: "The broker's ceiling", fig: perMile(ceiling), op: "=" },
        note: `On ${num(miles)} miles, the most this broker will pay is ${fd(ceiling * miles)}. A shipper's own load on the same lane would pay ${fd(spot.ceiling * miles)} at most. The market was even before the jump, at the rate level a new world opens with. These figures are just an illustration, so read the ceiling and Book now on the load itself.`,
      }),
      julia(`A broker's price isn't personal. It comes from rates that run a few weeks behind the board. Some weeks that works in your favor.`),
      h2("When a shipper doesn't pay"),
      p(`Some shippers never pay the broker. It happens on about ${pct(br.defaultRate)} of brokered loads in a normal market, and more often in a slump. The share grows ${num(br.downturnSensitivity)} times as fast as the country's freight demand falls below normal (${link("booms-and-busts", "Booms and busts")}). <b>The broker still owes you, and it still pays you.</b> The broker takes the loss, not you.`),
      p(`${link("getting-paid", "Getting paid")} covers how and when a broker pays, and what you can do to get paid sooner.`),
      ...(en.enabled
        ? humansOnly
          ? [
              h2("New brokers"),
              p(`In a world where every company belongs to a person, new brokerages come from players. No computer-run brokerage ever opens, no matter how much freight there is.`),
            ]
          : [
              h2("New brokers"),
              p(`When brokers have more freight than they can comfortably handle, new ones open. Once a week, the game checks two things. The first is how many shipper loads each working broker was handed over the last ${num(en.flowWeeks)} weeks, compared with the same figure from the world's early weeks. The second is the computer-run brokers' margin after costs over the last ${num(en.marginWeeks)} weeks. When the first is more than ${num(en.flowRatio, 1)} times the early figure and the margin is over ${pct(en.marginMin)}, a new brokerage is founded, at most ${num(en.maxPerWeek)} a week.`),
              list([
                `It opens ${days(en.lagDays)} later, with a new name, a new authority (its license to do business) and no payment history.`,
                `For ${days(en.newLabelDays)}, its loads and card say "New broker" and show the day it started.`,
                ...(en.playersFirst.yields && brokerages ? [`Players come first. When a player opens a brokerage, the newest brokerage still waiting to open steps aside.`] : []),
                ...(en.playersFirst.signal && brokerages ? [`The brokerage screen and the monthly report show the reading, so if you're thinking about opening one, you can see whether the market has room.`] : []),
              ]),
              ...(br.windUpDormant ? [p(`Some computer-run brokers can no longer trade. Their stake has dropped below what their license requires, they have nothing open, and they don't have the cash to fix it. After ${num(br.dormantWeeks)} weekly checks like that in a row, they're liquidated, which means they're closed for good.`)] : []),
            ]
        : []),
      inLanes({ screen: "Loads", control: "a load's poster" }, [
        p(`Each load names its poster, which is either a shipper or a broker. A broker's load tells you that it doesn't build ${term("standing")} with the shipper, shows the broker's vetting, and marks a new broker as new.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Compare the ceilings on broker loads with the ones on shippers' own loads. Broker ceilings move more slowly, so either kind can pay better, depending on the week.`,
        `Broker loads don't build standing with the market's shippers. If you're building standing somewhere, only the shippers' own loads count (${link("standing", "Standing")}).`,
        `A broker that vets its carriers is closed to a brand-new company for a while. Standard posters open up once your authority is ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old${orLoads(cfg, "you")}, and strict ones take longer than that (${link("vetting", "Vetting")}). Until then, you'll be hauling for the open posters.`,
      ]),
      h2("Common mistakes"),
      list([
        `Bidding over a broker's ceiling. Your bid won't be taken. The ceiling is the contract rate less the margin, no matter what the lane pays today.${walk?.raises && brokerages ? " On a load from a player's brokerage, it only goes up if the shipper raises its pay as pickup gets close." : ""}`,
        `Expecting the same pay from a broker and a shipper on the same lane. They start from different numbers.`,
        `Worrying that you'll take the loss when a shipper doesn't pay. You won't. The broker does.`,
      ]),
      p(`Before this: ${link("who-moves-freight", "Who moves freight")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("contracts-and-tenders", "Contracts and tenders")}, ${link("vetting", "Vetting")} and ${link("your-brokerage", "Your brokerage")}.`),
    ],
  });
};
