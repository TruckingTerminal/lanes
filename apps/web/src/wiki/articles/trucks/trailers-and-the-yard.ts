import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/**
 * O6, trailers and the yard (outline: E trailers, assets; C assets.trailer, assets.yard, assets.rental). Written to the
 * engine: a trailer's condition and life (trailers.ts trailerCondition, trailerLifeUsed, trailerWornOut), what its wear
 * costs (wear.ts maintenancePerMile: the trailer's upkeep rises with its wear, and nothing else does), a truck that needs
 * one (trailers.ts fitTrailer: a spare at the home yard, else a rental), the rentals (trailers.ts rentTrailer, billRentals,
 * handBack: the week from cash, the minimum term owed on return), the yard's room (trailers.ts trailerCap; items.ts
 * yardTrucks), the actions and their refusals (actions.ts buy_trailer, swap_trailer, rent_trailer, refurbish_trailer,
 * scrap_trailer), the end of a trailer's life (assets.ts endOfLife) and a theft from the yard (trailers.ts yardTheftTonight;
 * assets.ts stolenFromYard; insurance.ts physical damage). The yard's price is C's (yards-and-upgrades), not this.
 */
export default (cfg: EconomyConfig) => {
  const a = cfg.assets;
  const t = a.trailer;
  const r = a.rental;
  const y = a.yard;
  const k = cfg.token.catalogue;
  const eqs = ["van", "reefer", "flatbed"] as const;
  const eqName = { van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" } as const;
  const yardName = { none: "No yard", small: "Small yard", large: "Large yard" } as const;
  const trucksIn = { none: k.trucksWithoutYard, small: k.items.yardSmall.trucks, large: k.items.yardLarge.trucks };

  // Worked example 1 (scenario): a reefer rented for a single week and handed back.
  const oneWeek = r.weeklyFd.reefer * Math.max(r.minWeeks, 1);
  // Worked example 2 (scenario): a reefer rented for a year, against the dealer's price for one.
  const yearRent = r.weeklyFd.reefer * 52;
  const reeferNew = cfg.dealerFd.trailer.reefer;
  const pdYear = a.physicalDamage.annualShareOfValue * reeferNew;
  // Worked example 3 (scenario): a reefer's upkeep at its worst before a refurbishment.
  const reeferUpkeep = (wear: number) => cfg.trailers.reefer.maintPerMile * (1 + t.maintRiseWorn * wear);

  return article({
    id: "trailers-and-the-yard",
    section: "trucks",
    title: "Trailers and the yard",
    summary: "What a trailer is to a truck, how trailers wear, when to rent one, and what the yard at your home hub is for.",
    level: "game",
    body: [
      p(`A truck in LANES is two things: the tractor, which drives, and the trailer behind it, which carries. The trailer decides which loads the truck can take. A dry van can't haul frozen food, and a flatbed can't haul anything that minds the rain. When you own your trucks, you own (or rent) their trailers too, and the yard at your home hub is where the spares wait.`),
      fromZero(
        [
          p(`Real fleets usually have more trailers than tractors. A spare trailer can sit at a shipper's dock being loaded while the tractor does something else, and a tractor can swap one trailer for another at the yard to take a different kind of freight. Carriers also rent trailers from leasing companies when they need one for a while: for a season's freight or while their own is in the shop.`),
          p(`Trailers last longer than tractors, since they have no engine, but they wear: floors, tires, doors, and on a reefer the cooling unit.`),
        ],
        "Trailers, from zero",
      ),

      h2("The three trailers"),
      table(
        ["Trailer", "Wears out in", "Life", "Refurbishment", "Rent a week"],
        eqs.map((e) => [eqName[e], mi(t.wearMi[e]), mi(t.lifeMi[e]), fd(t.refurbFd[e]), fd(r.weeklyFd[e])]),
        "Wears out in: miles from new (or from its refurbishment) to worn. Life: the most miles it can ever run.",
      ),
      p(`What each one carries, and what it costs to run, is in ${link("reefer-and-flatbed")}. The reefer is the dearest to keep: its cooling unit wears it out fastest and costs the most a mile to maintain.`),

      h2("How a trailer wears"),
      p(`An owned trailer has a condition of its own, like the tractor (${link("wear-and-repair")}): it falls from ${pct(1)} to ${pct(0)} over its wear miles. A worn trailer costs more to maintain, up to ×${num(1 + t.maintRiseWorn, 0)} its upkeep a mile at ${pct(0)}. Unlike a worn tractor, it doesn't burn more fuel or break down more.`),
      h3("Refurbishment"),
      p(`A trailer can be refurbished ${num(t.maxRefurbs)} ${t.maxRefurbs === 1 ? "time" : "times"}, once it's down to ${pct(t.refurbMaxCondition)} or less. It goes back to ${pct(1)} and spends ${num(t.refurbDays)} ${t.refurbDays === 1 ? "day" : "days"} in the shop, either from the yard or behind a truck standing idle at a hub (the truck waits with it).`),
      h3("The end of its life"),
      p(`A trailer is done when it passes its life's miles, or when it's worn to ${pct(t.scrapAtCondition)} with its refurbishment spent. The next time its truck stands at a hub, it goes for scrap at ${pct(t.scrapShare)} of a new one's price. If the truck is at home, it takes a spare from the yard: one of the same kind if there is one, otherwise whatever spare is waiting. With no spare there, or away from home, it takes a rental of the same kind. A notice tells you which.`),
      example({
        title: `A reefer's upkeep over its life`,
        lines: [
          { say: `New`, fig: perMile(reeferUpkeep(0), 3) },
          { say: `Down to ${pct(t.refurbMaxCondition)}, ready for its refurbishment`, fig: perMile(reeferUpkeep(1 - t.refurbMaxCondition), 3) },
          { say: `Run on to ${pct(0)}`, fig: perMile(reeferUpkeep(1), 3) },
        ],
        note: `The trailer's share of the upkeep only: the tractor's comes on top. A refurbishment at ${fd(t.refurbFd.reefer)} pays for itself only if the trailer has plenty of miles left to run.`,
      }),

      h2("Renting"),
      p(`The game's trailer lessor rents any of the three at any hub, by the week, and always hands over one at ${pct(r.condition)}. A rental:`),
      list([
        `bills its week from your cash every week while it's out;`,
        `has a minimum of ${num(r.minWeeks)} weeks: hand it back sooner and you pay the rest of the minimum then;`,
        `goes back to the lessor whenever its truck hooks something else.`,
      ]),
      example({
        title: `A reefer for one week, and for a year`,
        lines: [
          { say: `Rented and handed back after one week (the ${num(r.minWeeks)}-week minimum)`, fig: fd(oneWeek) },
          { say: `Rented for 52 weeks`, fig: fd(yearRent) },
          { say: `A new reefer at the dealer, before tax`, fig: fd(reeferNew) },
          { say: `Physical-damage cover on that new reefer for a year`, fig: fd(pdYear) },
        ],
        note: `Renting is right for a season or a trial. A trailer you'll pull all year is usually cheaper to own, if you have the cash and a place to keep the spares. What it's worth when you sell it is in ${link("the-used-market")}.`,
      }),
      p(`A truck you lease from the game keeps the lessor's trailer: you can't swap it or rent another for it. Renting and swapping are for trucks you own.`),

      h2("The yard"),
      p(`Your ${term("yard")} is at your home hub. It's where your owned trailers wait when no truck pulls them, and where your trucks can swap one trailer for another. Its size sets how many tractors your company can run and how many trailers it can own:`),
      table(
        ["", "Tractors", "Trailers"],
        (["none", "small", "large"] as const).map((s) => [yardName[s], num(trucksIn[s]), num(y[s].trailers)]),
        `Each purchase of more trailer space adds ${num(y.spacePerPurchase)}, up to ${num(y.maxExtraSpace)} more.`,
      ),
      p(`Without a yard you can own a trailer for each tractor, but there's nowhere to keep a spare: every trailer has to be behind a truck. A spare trailer needs a yard. Buying a yard and more space is in ${link("yards-and-upgrades")}.`),
      h3("Swapping"),
      p(`A truck you own, idle at your home hub, can hook any spare waiting in the yard. Its old trailer drops into the yard in its place (a rental goes back to the lessor). Away from home it can't swap; it can rent, but only if its own trailer is already in the yard, so a truck pulling your own trailer away from home keeps it.`),
      h3("A trailer in the yard overnight"),
      p(`A trailer standing in a yard can be stolen overnight. It's rare, and rarer still in a city with little cargo theft than in one of the theft hotspots. Your physical-damage cover pays its value less the ${fd(a.physicalDamage.deductibleFd)} deductible, and a notice tells you. Theft on the road is a different matter: ${link("cargo-theft-today")}.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "The yard" }, [
        p(`<b>The yard</b> card says what it <b>Holds</b> and what you're <b>Running</b>, lists the spare trailers with their condition, and has <b>Refurbish</b>, <b>Sell</b> and <b>Scrap</b> for each. <b>Buy a trailer</b> opens the Dealer's trailers; <b>More yard space</b> leads to where yards are bought.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Hook the …, Rent" }, [
        p(`On a truck you own: <b>Hook the</b> spare (with its condition) when the truck is idle at home, and <b>Rent</b> with the trailer picked from the list, its week's price beside it. The card's fold shows the trailer pulled: whose it is, its condition and its miles of life.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Match the trailer to the freight you see.</b> If your home market posts more reefer loads than you can take, a reefer is worth hooking (${link("places-and-commodities")}).`,
        `<b>Rent for a season, own for the year.</b> Reefer freight swells in the produce months (${link("seasons")}); a rental covers the swell without a trailer standing idle after it.`,
        `<b>Swap at home.</b> A truck can only change trailers at your yard, so plan the swap for when it's back.`,
        `<b>Refurbish once, at the right time.</b> It's a one-time reset; spend it when the trailer still has most of its life's miles ahead.`,
      ]),
      h2("Common mistakes"),
      list([
        `Renting for a week to try a load, and forgetting the minimum term.`,
        `Buying a spare with no yard to keep it in. The Dealer says no.`,
        `Expecting to swap trailers away from home.`,
      ]),
      julia(`A yard full of spare trailers looks very professional. It looks less professional on the monthly report if none of them move.`),
      h2("Where LANES keeps it simpler"),
      list([
        `One trailer per truck, always hooked. There's no drop-and-hook at a shipper's dock: the trailer stays with its truck from pickup to delivery.`,
        `Trailers wear in one figure; tires, floors and a reefer's unit aren't separate.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("wear-and-repair")}.`,
        `After this: ${link("reefer-and-flatbed")}.`,
        `Related: ${link("trucks-and-trailers")}, ${link("yards-and-upgrades")}, ${link("the-used-market")}, ${link("insurance")}.`,
      ]),
    ],
  });
};
