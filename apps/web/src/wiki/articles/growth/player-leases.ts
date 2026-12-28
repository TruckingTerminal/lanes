import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { article, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, table, term } from "../../kit.js";

/** C6: Leasing a tractor to or from another player: the offer, the rent and its cap, the term, and who pays for what. */
export default (cfg: EconomyConfig) => {
  const k = cfg.assets.playerLeases;
  const [lo, hi] = k.weeklyFdRange;
  const humansOnly = cfg.population.humansOnly.enabled;
  const notOwned = cfg.assets.leasedInNotOwned;
  const lenderHolds = cfg.equipmentFinance.lenderHoldsTruck;
  const rental = cfg.assets.rental;

  // The worked example: a used Workhorse worth half of what a new one lists at, out on lease at the most it may ask.
  const value = 0.5 * cfg.dealerFd.tractor.workhorse;
  const cap = k.maxWeeklyShareOfValue * value;
  const rent = Math.floor(cap / 100) * 100;
  const termWeeks = 4; // the term the truck card's Offer for lease button sets (Yard.tsx)
  const leftAt = 1;
  const early = (termWeeks - leftAt) * rent;

  const whoOffers = humansOnly
    ? `In the shared world, every offer comes from another player's company. The game doesn't run any companies there. In a test world, the only other companies are the ${standInsSaid(cfg, "stand-in carriers the game runs")}, so you'll see few offers there, if any.`
    : `Offers come from other players and from carriers the game runs, which park a spare tractor and put it up for lease the same way you would. You'll see both kinds side by side.`;

  return article({
    id: "player-leases",
    section: "growth",
    title: "Leasing to and from players",
    summary: "How to rent a spare tractor to another carrier by the week, or rent one yourself, and what the rent, the term and the costs add up to on each side.",
    level: "game",
    body: [
      p(
        `LANES has two kinds of lease. The first comes from the lessor, the game's own leasing company, which puts a newcomer in a truck in return for a share of each load. ${link("leasing", "Leasing")} covers that one. This article is about the second kind, where one carrier rents a tractor to another by the week, for a term they agree on.`,
      ),
      fromZero(
        [
          p(
            `Real carriers lease trucks too, mostly through leasing companies and sometimes from each other. A company with a truck sitting idle would rather have it earn something. A company with more freight than trucks would rather rent than buy. The rent is usually a flat amount per week or month, the lease has a minimum term, and the contract says who pays for fuel, repairs and insurance.`,
          ),
          p(`The owner keeps the title. The renter gets to use the truck and pays all the costs of running it.`),
        ],
        "Renting equipment",
      ),
      h2("The deal in one picture"),
      flow(
        [
          { label: "Owner", sub: "a spare tractor, parked", tone: "accent" },
          { label: "Offer", sub: "weekly rent, minimum term", via: "offers" },
          { label: "Lessee", sub: "takes it where it's parked", via: "takes", tone: "good" },
          { label: "Weekly rent", sub: "lessee to owner", via: "pays" },
        ],
        { caption: "The tractor works for the lessee, the carrier that rents it. The rent goes to the owner every week." },
      ),
      h2("Offering a tractor"),
      p(`You can offer a tractor you own when it's idle or parked at a hub and you run more than one truck.`),
      steps([
        `<b>Set a weekly rent.</b> It has to be between ${fd(lo)} and ${fd(hi)}.${k.cashBacked ? ` A player's company can't charge more than ${pct(k.maxWeeklyShareOfValue)} of the tractor's value, not counting the trailer. You'll see that maximum under the field.` : ""}`,
        `<b>Offer it.</b> The Offer for lease button on the truck's card puts it up for lease with a minimum term of four weeks.`,
        `<b>It comes off the road.</b> Its driver leaves the truck, its trailer stays in your yard, and the tractor sits parked where it is until someone takes it.`,
      ]),
      p(
        `You can't offer a truck that's already for sale or already up for lease.${lenderHolds ? ` A truck with a loan on it belongs to the lender until the loan is paid, so you can't lease it out either. The button stays locked and tells you why.` : ""}`,
      ),
      h3("While it's out"),
      list([
        `<b>Every week</b>, the lessee pays you the rent. The game's settlement fee comes out of what you receive.`,
        `<b>You keep the title.</b> The lessee can't sell it, borrow against it, rebuild it or scrap it.`,
        `<b>If it's written off</b> in a crash, the payout goes to you. If it reaches the end of its life, you get the scrap value.`,
        ...(lenderHolds ? [] : [`<b>Any loan on it is still yours</b>, and so is the weekly payment.`]),
        `<b>You can't call it back.</b> Only the lessee can hand it back. Make sure you can live without the truck for the whole term.`,
      ]),
      h2("Taking a tractor on lease"),
      p(`${whoOffers} You'll find them on the Dealer's floor, next to the new and used trucks. Each one shows its rent and term.`),
      steps([
        `<b>Room for it.</b> It has to fit under your company's truck limit, counting any trucks on order. ${link("fleet-scale", "Fleet size and scale")} explains the limits.`,
        `<b>Rent in hand.</b>${k.cashBacked ? ` Your company needs ${num(k.takeWeeks)} weeks' rent on hand to take it. You'll see how much you need and how much you have by the button.` : " You need enough to pay the first week."}`,
        `<b>One last check.</b> The first tap shows the rent, the minimum term, the total, and the first day you can hand it back free. The second tap takes the lease, and then you're committed.`,
      ]),
      p(
        `The tractor joins your fleet right where it's parked, so it might be a long way from your home. It needs one of your trailers: a spare from your yard, or a rental if you don't have one (from ${fd(Math.min(rental.weeklyFd.van, rental.weeklyFd.flatbed, rental.weeklyFd.reefer))} a week). From then on, it's your truck to run. You put a driver in it, fuel it, repair it and insure it, and you pay the rent every week whether it hauls or not.`,
      ),
      ...(notOwned
        ? [
            p(
              `You don't own a tractor you lease from another company. It doesn't count as yours when owning matters. One example is the stock the dealer holds back for first-time buyers.`,
            ),
          ]
        : []),
      h3("Handing it back"),
      p(
        `You hand it back from the truck's card when it's idle at a hub. After the minimum term, that's free. Before the term is up, you have to pay the rest of it: the rent for every week that's left, with a partial week counted as a full one. A player's company can only do that if it has enough money on hand. If yours doesn't, the card says what it would cost, how much you have, and the day you can hand it back free.`,
      ),
      p(`The owner gets the tractor back wherever it's parked. You keep your trailer.`),
      example({
        title: `A spare Workhorse worth ${fd(value)}, leased out for ${num(termWeeks)} weeks`,
        lines: [
          { say: `The most the rent can be: ${pct(k.maxWeeklyShareOfValue)} of ${fd(value)}`, fig: fd(cap) },
          { say: "The rent the owner sets", fig: fd(rent) },
          { say: `${num(k.takeWeeks)} weeks' rent, which the lessee needs on hand to take it`, fig: fd(k.takeWeeks * rent) },
          { say: `The lessee hands it back with ${num(termWeeks - leftAt)} full weeks of the term left`, fig: `${num(termWeeks - leftAt)} × ${fd(rent)}`, op: "×" },
        ],
        result: { say: "Paid to the owner for the early return", fig: fd(early), op: "=" },
        note: `This leaves out settlement fees.`,
      }),
      h2("Who pays for what"),
      table(
        ["", "Owner", "Lessee"],
        [
          ["Weekly rent", "Receives it", "Pays it"],
          ["Fuel, tolls, repairs", "—", "Pays"],
          ["Driver", "—", "Hires and pays"],
          ["Insurance", "—", "Pays, at its own rates"],
          ["Trailer", "Its own waits in the yard", "Brings its own, or rents one"],
          ...(lenderHolds ? [] : [["Loan on the tractor", "Pays", "—"]]),
          ["Payout on a write-off, scrap value", "Receives", "—"],
          ["Ending the lease", "Can't", "Any time it's idle. Before the term is up, pays the rest of it"],
        ],
      ),
      julia(`A lease is a promise with a truck attached. I like them best when both sides could walk away and still choose not to.`),
      inLanes({ screen: "Truck tab › a truck's card", control: "Offer for lease /wk, Return to its owner" }, [
        p(`When a truck you own is at a hub, its card has the rent field and the Offer for lease button. A truck you're leasing from someone else shows Return to its owner instead.`),
      ]),
      inLanes({ screen: "More › Dealer › the floor", control: "a tractor offered for lease › Lease" }, [p(`Each offer shows its rent and term. The first tap shows the terms. The second tap takes the lease.`)]),
      h2("What it means for your decisions"),
      list([
        `<b>As an owner</b>, a lease turns a parked tractor into steady money with no driver, fuel or repair bills. The catch is that the truck is gone for the term, and its wear piles up on someone else's watch.`,
        `<b>As a lessee</b>, a lease gets you a truck without a purchase or a loan. Compare the rent with what a truck earns you in a week, after fuel, driver and insurance. If the gap is small, be careful. You still owe the rent in a bad week.`,
        `<b>The minimum term is the real price.</b> Before you take a lease, add up the rent for the whole term, not just one week.`,
        `<b>Where it's parked matters.</b> A tractor parked far from your freight starts its first week with an empty run.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Offering the truck you'll need next week.</b> Only the lessee can end the lease.`,
        `<b>Taking a lease when you don't have a trailer for it.</b> The tractor will get a rental trailer, and that comes with its own weekly bill.`,
        `<b>Handing back a week early to save a week's rent.</b> Before the term is up, you pay for every week that's left.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("leasing", "Leasing")}, ${link("your-first-truck", "Your first truck")}.`,
        `See also ${link("a-trucks-life", "A truck's life")}, for what a tractor is worth.`,
        `Next: ${link("fleet-scale", "Fleet size and scale")}, ${link("yards-and-upgrades", "Yards and upgrades")}.`,
      ]),
      p(`Two terms to know: a ${term("player-lease", "player lease")} is the deal between two carriers that this article describes, and the ${term("lessor", "lessor")} is the game's own leasing company.`),
    ],
  });
};
