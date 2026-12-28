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
      p(`A truck in LANES is two things: the tractor, which does the driving, and the trailer behind it, which carries the freight. The trailer decides which loads the truck can take. A dry van can't haul frozen food, and a flatbed can't haul anything that has to stay out of the rain. If you own your trucks, you own (or rent) their trailers too, and the spares wait in the yard at your home hub.`),
      fromZero(
        [
          p(`Real fleets usually have more trailers than tractors. A spare trailer can sit at a shipper's dock being loaded while the tractor does something else. A tractor can also swap one trailer for another at the yard to take a different kind of freight. Carriers rent trailers from leasing companies too, when they only need one for a while, like for a season's freight or while their own is in the shop.`),
          p(`Trailers don't have an engine, so they last longer than tractors. But they do wear out: the floors, the tires, the doors, and on a reefer, the cooling unit.`),
        ],
        "Trailers, from zero",
      ),

      h2("The three trailers"),
      table(
        ["Trailer", "Wears out in", "Life", "Refurbishment", "Rent per week"],
        eqs.map((e) => [eqName[e], mi(t.wearMi[e]), mi(t.lifeMi[e]), fd(t.refurbFd[e]), fd(r.weeklyFd[e])]),
        "Wears out in: miles from new (or from its refurbishment) until it's worn out. Life: the most miles it can ever run.",
      ),
      p(`${link("reefer-and-flatbed")} covers what each one carries and what it costs to run. The reefer is the most expensive to keep. Its cooling unit wears it out fastest and costs the most per mile to maintain.`),

      h2("How a trailer wears"),
      p(`A trailer you own has its own condition, just like the tractor (${link("wear-and-repair")}). It drops from ${pct(1)} to ${pct(0)} over its wear miles. A worn trailer costs more to maintain, up to ${num(1 + t.maintRiseWorn, 0)} times the normal upkeep per mile at ${pct(0)}. Unlike a worn tractor, it doesn't burn more fuel or break down more often.`),
      h3("Refurbishment"),
      p(`You can refurbish a trailer ${num(t.maxRefurbs)} ${t.maxRefurbs === 1 ? "time" : "times"}, once its condition is down to ${pct(t.refurbMaxCondition)} or less. It goes back to ${pct(1)} and spends ${num(t.refurbDays)} ${t.refurbDays === 1 ? "day" : "days"} in the shop. You can send it from the yard or from behind a truck that's idle at a hub, and in that case the truck waits with it.`),
      h3("The end of its life"),
      p(`A trailer is finished when it passes its lifetime miles, or when it's worn down to ${pct(t.scrapAtCondition)} and you've already used its refurbishment. The next time its truck is at a hub, the trailer goes for scrap at ${pct(t.scrapShare)} of the price of a new one. If the truck is at home, it takes a spare from the yard: one of the same kind if you have it, or whatever spare is waiting. If there's no spare, or the truck is away from home, it takes a rental of the same kind. A notice tells you which one it got.`),
      example({
        title: `A reefer's upkeep over its life`,
        lines: [
          { say: `New`, fig: perMile(reeferUpkeep(0), 3) },
          { say: `Down to ${pct(t.refurbMaxCondition)}, ready to be refurbished`, fig: perMile(reeferUpkeep(1 - t.refurbMaxCondition), 3) },
          { say: `Run all the way down to ${pct(0)}`, fig: perMile(reeferUpkeep(1), 3) },
        ],
        note: `This is only the trailer's share of the upkeep. The tractor's share comes on top. A refurbishment costs ${fd(t.refurbFd.reefer)}, so it only pays for itself if the trailer has plenty of miles left to run.`,
      }),

      h2("Renting"),
      p(`The game's trailer lessor rents out any of the three, at any hub, by the week. The trailer you get is always at ${pct(r.condition)}. Here's how a rental works:`),
      list([
        `you pay for each week in cash, for as long as you have the trailer;`,
        `the minimum is ${num(r.minWeeks)} weeks, and if you hand the trailer back sooner, you pay the rest of the minimum then;`,
        `the trailer goes back to the lessor whenever its truck hooks something else.`,
      ]),
      example({
        title: `A reefer for one week, and for a year`,
        lines: [
          { say: `Rented and handed back after one week (the ${num(r.minWeeks)}-week minimum)`, fig: fd(oneWeek) },
          { say: `Rented for 52 weeks`, fig: fd(yearRent) },
          { say: `A new reefer at the dealer, before tax`, fig: fd(reeferNew) },
          { say: `A year of physical-damage coverage on that new reefer`, fig: fd(pdYear) },
        ],
        note: `Renting makes sense for a season, or to try one out. If you'll pull a trailer all year, it's usually cheaper to own it, as long as you have the cash and a place to keep the spares. To see what it's worth when you sell it, read ${link("the-used-market")}.`,
      }),
      p(`A truck you lease from the game keeps the lessor's trailer. You can't swap that trailer or rent another one for the truck. Renting and swapping are for trucks you own.`),

      h2("The yard"),
      p(`Your ${term("yard")} is at your home hub. It's where the trailers you own wait when no truck is pulling them, and where your trucks can swap one trailer for another. The size of the yard sets how many tractors your company can run and how many trailers it can own:`),
      table(
        ["", "Tractors", "Trailers"],
        (["none", "small", "large"] as const).map((s) => [yardName[s], num(trucksIn[s]), num(y[s].trailers)]),
        `Each time you buy more trailer space, you add ${num(y.spacePerPurchase)}, up to ${num(y.maxExtraSpace)} more in all.`,
      ),
      p(`Without a yard, you can own one trailer for each tractor, but there's nowhere to keep a spare. Every trailer has to be behind a truck. To have a spare trailer, you need a yard. ${link("yards-and-upgrades")} covers buying a yard and adding space.`),
      h3("Swapping"),
      p(`If you own a truck and it's idle at your home hub, it can hook any spare waiting in the yard. Its old trailer drops into the yard in its place (if it was a rental, it goes back to the lessor). Away from home, the truck can't swap. It can rent, but only if it isn't pulling a trailer you own, because yours can only be dropped in your own yard.`),
      h3("A trailer in the yard overnight"),
      p(`A trailer sitting in a yard can be stolen overnight. It's rare, and it's even rarer in a city with little cargo theft than in one of the theft hotspots. Your physical-damage coverage pays what the trailer is worth, minus the ${fd(a.physicalDamage.deductibleFd)} deductible, and a notice tells you about it. Theft on the road works differently: see ${link("cargo-theft-today")}.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "The yard" }, [
        p(`<b>The yard</b> card shows what the yard <b>Holds</b> and what you're <b>Running</b>. It lists your spare trailers with their condition, and has <b>Refurbish</b>, <b>Sell</b> and <b>Scrap</b> for each one. <b>Buy a trailer</b> opens the trailers at the Dealer. <b>More yard space</b> takes you to where you buy yards.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Hook the …, Rent" }, [
        p(`On a truck you own, you'll see <b>Hook the</b> spare (with its condition) when the truck is idle at home, and <b>Rent</b>, where you pick the trailer from a list with the weekly price beside it. Open the section with the truck's condition to see the trailer it's pulling: whose it is, its condition, and how many miles of life it has left.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Match the trailer to the freight you see.</b> If your home market posts more reefer loads than you can take, a reefer is worth hooking (${link("places-and-commodities")}).`,
        `<b>Rent for a season, own for the year.</b> There's a lot more reefer freight in the produce months (${link("seasons")}). A rental gets you through them without leaving you a trailer that sits idle afterward.`,
        `<b>Swap at home.</b> A truck can only swap trailers at your yard, so plan the swap for when it's back.`,
        `<b>Refurbish once, at the right time.</b> You only get to do it once, so use it while the trailer still has most of its lifetime miles ahead.`,
      ]),
      h2("Common mistakes"),
      list([
        `Renting for a week to try a load, and forgetting about the minimum term.`,
        `Trying to buy a spare when you don't have a yard to keep it in. The Dealer will say no.`,
        `Expecting to swap trailers away from home.`,
      ]),
      julia(`A yard full of spare trailers looks very professional. It looks a lot less professional on the monthly report if none of them ever move.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Each truck has one trailer, and it's always hooked. You can't drop a trailer at a shipper's dock and hook another. The trailer stays with its truck from pickup to delivery.`,
        `A trailer's wear is one figure. The tires, the floor and a reefer's unit aren't tracked separately.`,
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
