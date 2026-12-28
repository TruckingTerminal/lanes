import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.10: steady freight at a fixed rate. Local-first (freight.ts, contracts.ts localShare; config leverage), contract offers
 * through a sales rep (contracts.direct, labor.managers.sales), tenders, the stake and acceptance (contracts). Figures from
 * the config (x.cfg); no rate figure.
 */

/** The share of a market's loads held for locals first in a balanced market (leverage.localShareAtBalance). */
const atBalance = (x: Ctx): number => x.cfg.leverage.localShareAtBalance;
/** Rounds a load is held for locals, in words. */
const held = (x: Ctx): string => (x.cfg.leverage.localRounds === 1 ? "one round" : `${fig.n(x.cfg.leverage.localRounds)} rounds`);

export const CONTRACTS = lesson({
  id: "contracts",
  course: "market",
  title: "Contracts",
  aim: "Know how local shippers choose carriers, how a contract and its tenders work, and what it costs to turn one down.",
  minutes: 5,
  wiki: "contracts-and-tenders",
  steps: [
    say(
      (x) =>
        `Shippers like carriers they know. When a load posts, a market sometimes holds it for local carriers first, the ones based within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles. In a balanced market that's about ${fig.pct(atBalance(x))} of loads. It's more where trucks pile up and less where they're scarce. Everyone else waits ${held(x)}. Living near your freight gives you a head start.`,
      { mood: "wave" },
    ),
    say(
      (x) =>
        `Reliable local carriers also get contract offers. A contract is one lane, a set number of loads a week, and a fixed rate for ${fig.n(x.cfg.contracts.termDays)} days. Offers come weekly, but only if you have a sales rep on staff, and each rep can handle ${fig.n(x.cfg.labor.managers.sales.contractsEach)} contracts. Without a rep you don't get offers, no matter how good your record.`,
    ),
    show("contract.staff", "You need a sales rep first. This button goes to Staff, which opens with your second truck. Hire a rep there, under Managers, and pay a weekly wage. Auto-staff hires one for you once your fleet is big enough. Before that, it lets go of any rep you hired, so switch it off if you want to keep yours.", {
      open: go.fold("company", "company.fold.contracts"),
      notHere: "This would be the Staff button in the Contracts section, on the Company screen under More. It's there while you don't have a sales rep or a contract. More opens after your first load.",
      mood: "point",
    }),
    show("contract.how", "This section explains how contracts work in your own market: how much freight its shippers hold for locals right now, how long a contract runs, and your tender acceptance so far, as a percent.", {
      open: go.to("contract.how"),
      notHere: "This would be How contracts work, in the Contracts section on the Company screen under More. More opens after your first load.",
    }),
    show("contract.sign", (x) => `An offer's card shows the lane, the loads a week, how its rate compares with the board, and the stake. The stake is ${fig.n(x.cfg.contracts.direct.stakeWeeks)} weeks of the contract's freight pay. It's held while the contract runs, and you get it back at the end. Press Sign to take the offer. It costs nothing to say no.`, {
      open: go.to("contract.sign"),
      notHere: "This would be Sign, on a contract offer's card. You don't have an offer right now. They come weekly to local carriers with a sales rep and a clean record.",
    }),
    say(
      (x) => {
        const k = x.cfg.contracts;
        return `Each contract load comes to you as a tender, an offer held for ${fig.n(k.tenderHours)} hours. If you say no or let it lapse, it goes to the board and you pay out of your stake: ${fig.pct(k.direct.failFee)} of the load at your rate, plus the difference if its Book now pays more. When the stake runs out, the contract ends.`;
      },
      {
        picture: worked(
          [
            { label: "Tender held", value: (x) => `${fig.n(x.cfg.contracts.tenderHours)} h`, tone: "plain" },
            { label: (x) => `Cut, after ${fig.n(x.cfg.contracts.afterTenders)} tenders`, value: (x) => `under ${fig.pct(x.cfg.contracts.cutBelow)}`, tone: "bad" },
            { label: "New term", value: (x) => `${fig.pct(x.cfg.contracts.renewAbove)} or more`, tone: "good" },
          ],
          undefined,
          "Tenders taken, as the shipper counts them",
        ),
      },
    ),
    show("tender.accept", "A tender waits on the Truck tab. Pick a truck, then press Accept to take the load at your contract rate. Every tender counts toward your acceptance rate. If that drops under the cut line, you lose a load a week, and local shippers pass you over for a while.", {
      open: go.to("tender.accept"),
      notHere: "This would be Accept, on a tender waiting on the Truck tab. You don't have a tender right now. They start coming once you sign a contract.",
    }),
    show("desk.tenders", "You can also let your dispatcher accept offers and answer tenders for you, using the rules on its desk. Next to the checkbox, you choose what it does: honor every tender, or let one lapse when the board pays a lot more than the contract. Remember, you pay for a lapse out of your stake.", {
      open: go.to("desk.tenders"),
      notHere: "This would be the dispatcher's rule for tenders, on its desk. The desk shows up once your dispatcher is on. Come back to this step then.",
    }),
    ask("You've signed a contract, and today's tender pays less than a load on the board. What happens if you let the tender lapse?", [
      right("I pay for it from my stake, and my acceptance drops.", "Right. Some days the board pays better, but a lapsed tender costs you stake and trust. A contract is worth it for the steady weeks, not for one good day."),
      wrong("Nothing. A tender is only a suggestion.", "When you sign a contract, you make a promise. If you turn a tender down, you pay for it from your stake, and it counts against your acceptance."),
      wrong("The contract ends right away.", "Not right away. You pay from the stake each time, and the contract ends when the stake runs out. It can also be cut if you turn down too many."),
    ]),
  ],
});
