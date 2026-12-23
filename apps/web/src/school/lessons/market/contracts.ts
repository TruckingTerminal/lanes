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
  aim: "Know how local shippers pick carriers, how a contract and its tenders work, and what turning one down costs.",
  minutes: 5,
  wiki: "contracts-and-tenders",
  steps: [
    say(
      (x) =>
        `Shippers like carriers they know. When a load posts, a market may hold it for local carriers first: those based within ${fig.n(x.cfg.map.nearbyRadiusMi)} mi. About ${fig.pct(atBalance(x))} in a balanced market, more where trucks pile up, less where they're scarce. Everyone else waits ${held(x)}. Living near your freight is a head start.`,
      { mood: "wave" },
    ),
    say(
      (x) =>
        `The reliable locals also get contract offers: a lane, a number of loads a week, a fixed rate for ${fig.n(x.cfg.contracts.termDays)} days. Offers come weekly, and only through a sales rep on your staff: each rep carries ${fig.n(x.cfg.labor.managers.sales.contractsEach)} contracts. No rep, no offers, however good your record.`,
    ),
    show("contract.staff", "With no sales rep, the Contracts fold says so here, and this button leads to Staff, which opens at your second truck: hire a rep there, under Managers. Auto-staff hires one once the fleet is big enough, and until then lets go one you hired, so switch it off to keep yours. A rep earns a weekly wage.", {
      open: go.fold("company", "company.fold.contracts"),
      notHere: "This would be the Staff button in the Contracts fold, under More's Company screen. It shows while you have no sales rep and no contract. More opens after your first load.",
      mood: "point",
    }),
    show("contract.how", "This fold explains contracts in your own market's terms: how much its shippers hold for locals right now, the term, and your tender acceptance so far.", {
      open: go.to("contract.how"),
      notHere: "This would be How contracts work, in the Contracts fold under More's Company screen. More opens after your first load.",
    }),
    show("contract.sign", (x) => `An offer's card gives the lane, the loads a week, its rate against the board, and a stake: ${fig.n(x.cfg.contracts.direct.stakeWeeks)} weeks of its freight, held while it runs and back at the end. Sign takes it. Declining an offer costs nothing.`, {
      open: go.to("contract.sign"),
      notHere: "This would be Sign, on a contract offer's card. No offer is open to you now. They come weekly to locals with a sales rep and a clean record.",
    }),
    say(
      (x) => {
        const k = x.cfg.contracts;
        return `Each contract load comes to you as a tender, held ${fig.n(k.tenderHours)} hours. Take it, or it goes to the board. A tender turned down or let lapse takes from your stake what the load's Book now pays over your rate, plus ${fig.pct(k.direct.failFee)} of the load at your rate, gone for good. When the stake runs out, the contract ends.`;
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
    show("tender.accept", "A tender waits on the Truck tab. Pick a truck and Accept takes the load at your contract rate. It counts in your acceptance: drop under the cut line and you lose a load a week, and local shippers pass you over for a while.", {
      open: go.to("tender.accept"),
      notHere: "This would be Accept, on a tender waiting on the Truck tab. No tender waits for you now. They come once a contract is signed.",
    }),
    show("desk.tenders", "Or let your dispatcher take offers and answer tenders for you, from its desk's rules. Beside the tick you choose: honor every tender, or let one lapse when the board pays well over the contract. Remember a lapse is paid from the stake.", {
      open: go.to("desk.tenders"),
      notHere: "This would be the dispatcher's rule for tenders, on its desk. The desk shows once your dispatcher is on. Take this step again then.",
    }),
    ask("You've signed a contract, and today's tender pays less than a load on the board. What happens if you let it lapse?", [
      right("It's paid from my stake, and my acceptance drops.", "Right. Sometimes the board's better for a day, but a lapsed tender costs stake and trust. The contract is worth its steady weeks, not one good day."),
      wrong("Nothing: a tender is only a suggestion.", "A signed contract is a promise. A tender turned down is paid from your stake, and it counts against your acceptance."),
      wrong("The contract ends at once.", "Not at once. It's paid from the stake, and the contract ends only once the stake is spent, or it can be cut for too many turned down."),
    ]),
  ],
});
