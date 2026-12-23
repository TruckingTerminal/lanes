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
    ? `In the shared world every offer comes from another player's company: no company there is run by the game. In a test world the ${standInsSaid(cfg, "stand-in carriers run by the game's rules")} are the only other companies, so offers there are few or none.`
    : `Offers come from other players and from carriers the game runs, which park a spare tractor and put it up for lease the same way. Both appear side by side.`;

  return article({
    id: "player-leases",
    section: "growth",
    title: "Leasing to and from players",
    summary: "How to rent a spare tractor out to another carrier by the week, or take one on, and what the rent, the term and the costs come to on each side.",
    level: "game",
    body: [
      p(
        `Two kinds of lease run in LANES. The first is the lessor's: the game's leasing company puts a newcomer in a truck for a share of each load. ${link("leasing", "Leasing")} covers that one. This article is about the second: one carrier renting a tractor to another, by the week, for a term they agree on.`,
      ),
      fromZero(
        [
          p(
            `Real carriers lease trucks in and out too, mostly through leasing companies, and sometimes from one carrier to another. A company with a truck sitting idle would rather it earned something; a company with more freight than trucks would rather rent than buy. The rent is usually a flat weekly or monthly figure, the term has a minimum, and the contract says who pays for fuel, repairs and insurance.`,
          ),
          p(`The owner keeps the title. The renter gets the use of the truck and all the costs of running it.`),
        ],
        "Renting equipment",
      ),
      h2("The deal in one picture"),
      flow(
        [
          { label: "Owner", sub: "a spare tractor, parked", tone: "accent" },
          { label: "Offer", sub: "weekly rent, minimum term", via: "offers" },
          { label: "Lessee", sub: "takes it where it stands", via: "takes", tone: "good" },
          { label: "Weekly rent", sub: "lessee to owner", via: "pays" },
        ],
        { caption: "The tractor works for the lessee; the rent goes to the owner every week." },
      ),
      h2("Offering a tractor"),
      p(`You can offer a tractor you own when it stands idle or parked at a hub and you run more than one truck.`),
      steps([
        `<b>Set a weekly rent.</b> Between ${fd(lo)} and ${fd(hi)}.${k.cashBacked ? ` For a player's company, never more than ${pct(k.maxWeeklyShareOfValue)} of the tractor's value without its trailer; the field shows that ceiling under it.` : ""}`,
        `<b>Offer it.</b> The Offer for lease button on the truck's card offers it for a minimum term of four weeks.`,
        `<b>It comes off the road.</b> Its driver steps down, its trailer stays in your yard, and the tractor parks where it is until someone takes it.`,
      ]),
      p(
        `The game refuses an offer for a truck that is already for sale or already offered.${lenderHolds ? ` A truck with a loan on it belongs to the lender until the loan is paid, so it can't go out on lease either; the button stays shut and says why.` : ""}`,
      ),
      h3("While it's out"),
      list([
        `<b>Every week</b> the lessee pays you the rent. The game's settlement fee comes off what you receive.`,
        `<b>The title stays yours.</b> The lessee can't sell it, borrow against it, rebuild it or scrap it.`,
        `<b>If it is written off</b> in a crash, the payout comes to you. If it reaches the end of its life, the scrap value does too.`,
        ...(lenderHolds ? [] : [`<b>Any loan stays yours</b>, and so does its weekly payment.`]),
        `<b>You can't call it back.</b> Only the lessee hands it back. Plan the term you can live without it.`,
      ]),
      h2("Taking a tractor on lease"),
      p(`${whoOffers} You find them on the Dealer's floor beside new and used trucks, each with its rent and term.`),
      steps([
        `<b>Room for it.</b> It must fit under your company's truck limit, counting trucks on order. ${link("fleet-scale", "Fleet size and scale")} explains the limits.`,
        `<b>Rent in hand.</b>${k.cashBacked ? ` Taking it needs ${num(k.takeWeeks)} weeks' rent in what your company holds. The button says what you need and what you hold.` : " Enough to pay the first week."}`,
        `<b>One ask.</b> The second tap names the rent, the minimum term, its total and the first day it can go back free. Then it binds.`,
      ]),
      p(
        `The tractor joins your fleet where it stands, so it may be a drive from your home. It needs a trailer of yours: a spare from your yard, or a rental if you have none (from ${fd(Math.min(rental.weeklyFd.van, rental.weeklyFd.flatbed, rental.weeklyFd.reefer))} a week). From then on it is your truck to run. You crew it, fuel it, repair it and insure it, and you pay the rent every week whether it hauls or not.`,
      ),
      ...(notOwned
        ? [
            p(
              `A tractor you lease from another company is not one you own. It doesn't count as yours where owning matters, for the dealer's stock held back for first-time buyers, for example.`,
            ),
          ]
        : []),
      h3("Handing it back"),
      p(
        `You hand it back from the truck's card when it stands idle at a hub. After the minimum term it goes back free. Inside the term, handing it back costs the rest of the term: every week left at the rent, a part week counted as a whole one. A player's company can do that only holding that much; if it holds less, the card says how much it would cost, what you hold, and the day it goes back free.`,
      ),
      p(`The tractor goes back to its owner where it stands. Your trailer stays with you.`),
      example({
        title: `A spare Workhorse worth ${fd(value)} out for ${num(termWeeks)} weeks`,
        lines: [
          { say: `Most the rent may be: ${pct(k.maxWeeklyShareOfValue)} of ${fd(value)}`, fig: fd(cap) },
          { say: "Rent the owner sets", fig: fd(rent) },
          { say: `${num(k.takeWeeks)} weeks' rent the lessee needs in hand to take it`, fig: fd(k.takeWeeks * rent) },
          { say: `Lessee hands it back with ${num(termWeeks - leftAt)} whole weeks of the term left`, fig: `${num(termWeeks - leftAt)} × ${fd(rent)}`, op: "×" },
        ],
        result: { say: "Paid to the owner on the early hand-back", fig: fd(early), op: "=" },
        note: `Settlement fees are left out.`,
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
          ["Ending the lease", "Can't", "Any time it stands idle; inside the term, pays the rest"],
        ],
      ),
      julia(`A lease is a promise with a truck attached. I like them best when both sides could walk away and still choose not to.`),
      inLanes({ screen: "Truck tab › a truck's card", control: "Offer for lease /wk, Return to its owner" }, [
        p(`The rent field and Offer for lease sit on the card of a truck you own, when it stands at a hub. A truck you lease in shows Return to its owner instead.`),
      ]),
      inLanes({ screen: "More › Dealer › the floor", control: "a tractor offered for lease › Lease" }, [p(`Each offer shows its rent and term. The first tap opens the terms; the second takes it.`)]),
      h2("What it means for your decisions"),
      list([
        `<b>As an owner</b>, a lease turns a parked tractor into steady money with no driver, fuel or repair bill. The price is that the truck is gone for the term, and its wear piles up on someone else's watch.`,
        `<b>As a lessee</b>, a lease is a truck without a purchase or a loan. Compare the rent with what a truck earns you in a week, after fuel, driver and insurance. If the gap is thin, a bad week costs you the rent anyway.`,
        `<b>The minimum term is the real price.</b> Add up the whole term's rent before you take it, not one week's.`,
        `<b>Where it stands matters.</b> A tractor parked far from your freight starts its first week with an empty run.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Offering the truck you'll need next week.</b> Only the lessee can end the lease.`,
        `<b>Taking a lease with no trailer to give it.</b> It will take a rental, and that has its own weekly bill.`,
        `<b>Handing back a week early to save a week's rent.</b> Inside the term, it costs every week that's left.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("leasing", "Leasing")}, ${link("your-first-truck", "Your first truck")}.`,
        `Alongside: ${link("a-trucks-life", "A truck's life")}, for what a tractor is worth.`,
        `Next: ${link("fleet-scale", "Fleet size and scale")}, ${link("yards-and-upgrades", "Yards and upgrades")}.`,
      ]),
      p(`Words used here: a ${term("player-lease", "player lease")} is the deal between two carriers this article describes; the ${term("lessor", "lessor")} is the game's own leasing company.`),
    ],
  });
};
