import type { EconomyConfig } from "@lanes/config";
import { article, example, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, stack, table, term } from "../../kit.js";

/** L7: reputation's three parts, its level, and what it moves (engine reputation.ts, standingOrders.ts scoreBid, contracts.ts; config reputation, board.scoreWeights). */
export default (cfg: EconomyConfig) => {
  const rp = cfg.reputation;
  const k = rp.threeParts;
  const three = k?.enabled === true;
  const w = cfg.board.scoreWeights;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  // The bid score's trade: a reputation edge is worth this share of the ceiling in price (scoreBid).
  const edge = 0.1;
  const worth = (w.reputation * edge) / w.price;
  // A new company with three parts on: experience all off.
  const fresh = three ? 1 - k.experience : rp.start;
  const rivals = humansOnly
    ? `the other people bidding on the same load (and in a test world, the stand-ins the game runs)`
    : `the other carriers bidding on the same load, people's companies and AI companies alike`;
  const levelAt = (n: number) => Math.min(rp.maxLevel, Math.floor(Math.sqrt(n / rp.loadsPerLevelSq)));
  const loadsFor = (lv: number) => lv * lv * rp.loadsPerLevelSq;

  return article({
    id: "reputation",
    section: "safety",
    title: "Reputation",
    summary: three
      ? "What your reputation is made of, how each part moves, and what it wins you on the board."
      : "What your reputation is, how deliveries move it, and what it wins you on the board.",
    level: "game",
    body: [
      p(`Shippers and brokers choose carriers partly on price and partly on trust. Your ${term("reputation")} is that trust as a number. A clean, experienced carrier that delivers on time wins loads at a price a careless one can't.`),
      fromZero(
        [
          p(`Before a broker hands a load to a carrier, they check it: is its authority active, its insurance in force, its safety record decent, and has it delivered on time for them before? Carriers with a good name get the first call on good freight and can charge a little more. Carriers with a bad one take what's left.`),
        ],
        "Who gets the call",
      ),

      ...(three
        ? [
            h2("The three parts"),
            p(`Your reputation starts from 100%, and three parts can take some of it off:`),
            table(
              ["Part", "Can take off", "Made of", "Fades"],
              [
                ["The safety record", pct(k.safety, 1), `Violations per inspection, and at-fault crashes per truck, as your ${link("safety-record", "safety record")} counts them`, "As the record does"],
                ["Service", pct(k.service, 1), `No-shows, releases, deliveries past Deliver by and cargo claims, against the loads you deliver`, `Halves every ${num(k.serviceHalfLifeDays)} days`],
                ["Experience", pct(k.experience, 1), `Loads you've hauled for the game's own shippers, directly or through a broker. Freight from a player's facility doesn't count, and that includes your own`, `Halves every ${num(k.experienceHalfLifeDays)} days`],
              ],
            ),
            stack(
              [
                { label: "Safety", value: k.safety, tone: "bad" },
                { label: "Service", value: k.service, tone: "warn" },
                { label: "Experience", value: k.experience, tone: "plain" },
                { label: "Always yours", value: 1 - k.safety - k.service - k.experience, tone: "good" },
              ],
              { unit: (x) => pct(x, 1), caption: "The most each part can take off, and the share you can never lose." },
            ),
            h3("Safety"),
            p(`The safety part adds up your record's three driving areas${k.safetyPoints !== 1 ? ` ÷ ${num(k.safetyPoints)}` : ""}, plus crashes per truck ÷ ${num(k.crashPoints)}. If that comes to 1 or more, you lose the whole part. An alert or a bad rating also holds it down, no matter what the figures say. An open alert takes off at least ${pct(k.floors.alert)} of the part, a conditional rating takes off at least ${pct(k.floors.conditional)}, and an unsatisfactory rating takes off all of it.`),
            h3("Service"),
            p(`Your failures are measured against the loads you deliver, plus a cushion of ${num(rp.priorLoads)} loads that helps a new company the most. If you fail on ${pct(k.serviceWorstShare)} of your loads, you lose the whole part. A failure fades by half every ${num(k.serviceHalfLifeDays)} days, so one bad week is mostly forgotten in a season.`),
            h3("Experience"),
            p(`A new company starts without any of this part and earns it load by load. Each load counts by its miles, and a run of ${num(k.fullLoadMi)} miles or more counts as a whole load. ${num(k.experienceCap)} recent loads give you full experience. If you stop hauling, it fades by half every ${num(k.experienceHalfLifeDays)} days.`),
            example({
              title: "A brand-new company's reputation",
              lines: [
                { say: "Safety: nothing on the record", fig: "−0%" },
                { say: "Service: no failures yet", fig: "−0%" },
                { say: `Experience: no loads yet`, fig: `−${pct(k.experience, 1)}` },
              ],
              result: { say: "Reputation", fig: pct(fresh, 1), op: "=" },
              note: `After about ${num(k.experienceCap)} long loads, clean and on time, it's close to 100%.`,
            }),
          ]
        : [
            h2("How it's set"),
            p(`Your reputation is your on-time record, smoothed out. A new company starts as if it had already hauled ${num(rp.priorLoads)} loads at ${pct(rp.start)}. Every load you deliver on time raises it. A late one brings it down, and so does a load you release or don't pick up.`),
          ]),

      h2("What it wins you"),
      h3("Bids"),
      p(`Every bid on the board gets a score, and the best score wins. Reputation is ${pct(w.reputation)} of the score, along with ${pct(w.price)} for price and ${pct(w.deadhead)} for empty miles. You're compared with ${rivals}.`),
      example({
        title: `Two bids, ${num(edge * 100)} points of reputation apart`,
        lines: [
          { say: `The gap in score: ${num(edge * 100)} points × reputation's weight of ${pct(w.reputation)}`, fig: num(w.reputation * edge, 3) },
          { say: `Price's weight in the score`, fig: num(w.price, 2), op: "÷" },
        ],
        result: { say: "The carrier with the better reputation can bid higher by this much of the ceiling and still tie", fig: pct(worth, 1), op: "=" },
        note: `Same truck, same empty miles. ${link("bidding")} has the whole score.`,
      }),
      h3("Contract offers"),
      p(`When shippers offer contracts, they look at your reputation and at how often you've accepted their tenders, the loads they've offered you (${link("contracts-and-tenders")}).`),

      h2("Your level"),
      p(`You also have a <b>level</b>, which is separate from the percentage. It's the square root of (loads delivered ÷ ${num(rp.loadsPerLevelSq)}), rounded down, up to ${num(rp.maxLevel)}. Level ${num(levelAt(loadsFor(5)))} takes ${num(loadsFor(5))} loads, and level ${num(rp.maxLevel)} takes ${num(loadsFor(rp.maxLevel))}. Your level multiplies the ${link("miles", "Miles")} each delivery earns, from ×${num(cfg.miles.reputationRange[0], 1)} to ×${num(cfg.miles.reputationRange[1], 1)}.`),
      p(`If you go broke, your level resets and your experience starts over, but service failures stay until they fade. ${three ? `If your company loses its authority, it starts again, but for ${num(k.refileLookbackDays)} days the safety part can't be any better than it was before (${link("shutdowns")}).` : ""}`),
      julia(`Reputation is slow to build and quick to dent, like every good name. The good news is that most dents fade within a season.`),

      inLanes({ screen: "More › Company", control: "Reputation" }, [
        p(`This shows the figure and your level, then ${three ? `one line that sums up the three parts ("safety record clean · 2 releases in ${num(k.displayDays)} days · 18 of ${num(k.experienceCap)} recent loads"). Press the figure to see each part and what it takes off.` : "the marks behind it."}`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Deliver what you book.</b> A release or a no-show costs you reputation as well as a claim (${link("delivery-windows")}).`,
        `<b>Your safety record is part of it.</b> Running legal and fixing defects helps you on the board as well as in an audit.`,
        `<b>New companies start a little behind.</b> Experience is the only part you can't help missing at the start, and your first ${num(three ? k.experienceCap : rp.priorLoads)} loads earn it back.`,
      ]),
      h2("Common mistakes"),
      list([
        `Releasing loads freely because the claim is small. The hit to your reputation lasts for weeks.`,
        `Expecting your own facility's freight to build experience. It doesn't.`,
      ]),
      p(`Before this: ${link("how-you-run")}. Next, how it works in a big company: ${link("running-a-big-fleet")}.`),
    ],
  });
};
