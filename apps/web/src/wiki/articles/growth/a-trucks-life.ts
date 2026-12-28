import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/** C5: A truck's life: what a tractor and a trailer are worth as they age and wear, and the four ways one leaves a fleet. */
export default (cfg: EconomyConfig) => {
  const dep = cfg.depreciation;
  const tr = cfg.assets.tractor;
  const tl = cfg.assets.trailer;
  const wear = cfg.wear;
  const list0 = cfg.dealerFd.tractor.workhorse;
  const dealer = cfg.businesses.kinds.dealership;
  const pd = cfg.assets.physicalDamage;
  const loss = cfg.assets.totalLoss;
  const credit = cfg.costs.newEquipmentTax;
  const creditOn = credit.enabled && credit.scrapCredit.enabled;
  const lenderHolds = cfg.equipmentFinance.lenderHoldsTruck;

  // The worked example: a Workhorse a year and a half old, driven to 90% of the miles between rebuilds, never rebuilt.
  const years = 1.5;
  const driven = 0.9 * wear.lifeMiles;
  const cond = Math.max(0, 1 - driven / wear.lifeMiles);
  const lifeUsed = (miles: number, rebuilds: number, c: number) => Math.min(1, Math.max(miles / tr.lifeMi, (rebuilds + 1 - c) / (tr.maxRebuilds + 1)));
  const valueOf = (miles: number, rebuilds: number, c: number, y: number) =>
    list0 * Math.max(tr.scrapShare, 1 - lifeUsed(miles, rebuilds, c) - y * dep.perYear) * (1 - dep.conditionWeight * (1 - c));
  const used = lifeUsed(driven, 0, cond);
  const left = Math.max(tr.scrapShare, 1 - used - years * dep.perYear);
  const worn = valueOf(driven, 0, cond, years);
  const rebuilt = valueOf(driven, 1, 1, years);
  // What the rebuild costs at the shop's list on this truck: more the further its odometer (engine wear.ts rebuildCost).
  const rebuildFd = wear.rebuildFd.workhorse * (1 + driven / wear.rebuildAgeMi);
  const scrapFd = tr.scrapShare * list0;
  const tradeFd = worn * dealer.tradeInShare;
  const settle = cfg.token.settlementFee;
  const milesBetween = wear.lifeMiles;

  return article({
    id: "a-trucks-life",
    section: "growth",
    title: "A truck's life",
    summary: "What a tractor or a trailer is worth as it ages and wears out, and the four ways it can leave your fleet: sold, traded in, scrapped or written off.",
    level: "game",
    body: [
      p(
        `A truck is the biggest thing most companies own, and it's worth a little less with every mile. This article follows one from the day it leaves the dealer to the day it leaves your fleet. It covers what the game says the truck is worth along the way, and when that figure should change what you do.`,
      ),
      fromZero(
        [
          p(
            `Real trucking companies talk about ${term("depreciation", "depreciation")}: the value a truck loses as it ages and piles on miles. A new tractor loses value fastest in its first years. A worn-out one is worth less than the same truck fresh from an overhaul. In the end, most trucks are sold for parts or scrap metal.`,
          ),
          p(`Owners keep an eye on that value because it decides three things: what a lender will lend against the truck, what a buyer will pay for it, and when keeping it costs more than replacing it.`),
        ],
        "Depreciation",
      ),
      h2("What a tractor is worth"),
      p(`The game works out a tractor's ${term("market-value", "market value")} every day from four things:`),
      steps([
        `<b>Its list price.</b> This is what the same model costs new at the dealer today. For a Workhorse, that's ${fd(list0)} before dealer prices move.`,
        `<b>The share of its life used.</b> A tractor has a life of ${mi(tr.lifeMi)}${tr.maxRebuilds > 0 ? ` and ${num(tr.maxRebuilds)} rebuilds` : ""}. The game looks at two things and uses whichever is further along. One is the miles on the odometer out of that life. The other is the rebuilds you've used, plus today's wear, out of ${num(tr.maxRebuilds + 1)} rounds of wear.`,
        `<b>Its age.</b> The truck loses ${pct(dep.perYear)} of the list price for each year since it was built, even if it never moves.`,
        `<b>Its condition.</b> Wear since the last rebuild lowers the value further, by up to ${pct(dep.conditionWeight)} for a truck that's completely worn out.`,
      ]),
      p(
        `The share that's left after life and age never drops below ${pct(tr.scrapShare)} of the list price. That floor is the truck's ${term("scrap-value", "scrap value")}. When the dealer's prices go up or down with supply and demand, used values move with them. So a truck can gain value in a month when new ones are hard to get.`,
      ),
      p(`The value on a truck's card also includes the trailer it pulls, if you own that trailer.`),
      example({
        title: `A Workhorse, ${num(years, 1)} years old, ${mi(driven)} since new, never rebuilt`,
        lines: [
          { say: "List price new", fig: fd(list0) },
          { say: `Life used: ${pct(driven / tr.lifeMi)} by miles, ${pct(used)} by wear, so the wear counts`, fig: pct(used), op: "−" },
          { say: `Age: ${num(years, 1)} years at ${pct(dep.perYear)}`, fig: pct(years * dep.perYear, 1), op: "−" },
          { say: "Share of the list price left", fig: pct(left, 1), op: "=" },
          { say: `Condition ${pct(cond)}: the wear takes off ${pct(dep.conditionWeight)} × ${pct(1 - cond)}, which leaves`, fig: pct(1 - dep.conditionWeight * (1 - cond)), op: "×" },
        ],
        result: { say: "Market value", fig: fd(worn), op: "=" },
        note: `This uses dealer prices at their starting level. After a rebuild, the same truck would be worth about ${fd(rebuilt)}.`,
      }),
      p(
        `Look at what changed the value the most. It wasn't the miles. A rig that has gone ${mi(driven)} has barely touched its ${mi(tr.lifeMi)}. It was the wear. A tractor that's ${pct(1 - cond)} worn counts as ${pct(used)} of the way through its working life, and then the wear cuts its value a second time.`,
      ),
      bars(
        [
          { label: "New", value: list0, tone: "accent", text: fd(list0) },
          { label: "Rebuilt at the same age", value: rebuilt, tone: "good", text: fd(rebuilt) },
          { label: "Worn, before the rebuild", value: worn, tone: "warn", text: fd(worn) },
          { label: "Scrap", value: scrapFd, tone: "bad", text: fd(scrapFd) },
        ],
        { caption: "The same Workhorse at four points, with dealer prices at their starting level." },
      ),
      h3("Rebuilds and value"),
      p(
        `A rebuild resets the wear, so the truck's value goes up right away. On the example truck, it adds about ${fd(rebuilt - worn)} of value and costs ${fd(rebuildFd)} at the shop's list price. The more miles a tractor has on it, the more a rebuild costs. A rebuild never makes a truck young again. It uses up one of the ${num(tr.maxRebuilds)} rebuilds the truck can have, and the truck keeps getting older. A rebuild also changes what the truck costs to run, and ${link("wear-and-repair", "Wear and repair")} covers that side of the decision.`,
      ),
      h3("Trailers"),
      p(
        `The game values a trailer the same way, using the trailer's list price, wear and life. That life is ${mi(tl.lifeMi.van)} for a van, ${mi(tl.lifeMi.reefer)} for a reefer and ${mi(tl.lifeMi.flatbed)} for a flatbed, with ${num(tl.maxRefurbs)} refurbishment. Trailers age half as fast as tractors, so an old trailer in good repair holds its value better than an old tractor. ${link("trailers-and-the-yard", "Trailers and the yard")} covers refurbishing.`,
      ),
      h2("Four ways a truck leaves"),
      table(
        ["Way out", "Who decides", "What you get", "Where to read more"],
        [
          ["Sold to another company", "You", "What a buyer pays, minus the market's fee", link("the-used-market", "The used market")],
          ["Traded in at a dealership", "You", `${pct(dealer.tradeInShare)} of its market value`, "Below"],
          ["Scrapped", "You, or the end of its life", `${pct(tr.scrapShare)} of the list price`, "Below"],
          ["Written off in a crash", "Bad luck", "Its value, minus the deductible", "Below"],
        ],
      ),
      h3("Trade-ins", "trade-ins"),
      p(
        `A ${term("trade-in", "trade-in")} sells your truck straight to a dealership that another company runs. You get ${pct(dealer.tradeInShare)} of its market value right away${settle.enabled ? `, minus the game's ${pct(settle.share)} settlement fee` : ""}. You don't have to list the truck or wait for a buyer. The dealership puts the truck on its used lot at its full value and hopes to sell it for more than it paid.`,
      ),
      list([
        `The truck has to be idle or parked at a hub.`,
        `The dealership's used lot has to have room. A lot holds ${num(dealer.lotMax)} trucks.`,
        `The dealership's owner has to have the cash today. If they don't, you won't see the button.`,
        `The offer has to cover any loan on the truck. The loan gets paid off first.`,
        `You can't trade in a truck at a dealership you own. List the truck for sale instead.`,
      ]),
      p(`The Trade in button shows the best offer from the dealerships that will take the truck, and it asks you to confirm once. You can't undo a trade-in.`),
      h3("Scrapping by hand"),
      p(
        `You can scrap a tractor you own whenever it's idle or parked at a hub. The scrapyard pays ${pct(tr.scrapShare)} of what that model lists for new, no matter what shape yours is in. The tractor leaves the game for good, and its trailer waits in your yard for another truck.${lenderHolds ? ` A truck with a loan on it belongs to the lender until the loan is paid, so the Scrap button stays locked. It tells you why and links to the loan.` : ""}`,
      ),
      p(`Scrapping a truck that still has life in it throws money away. Compare the scrap figure with the "worth" figure next to it on the button. Try to sell the truck or trade it in first, and only scrap what nobody wants.`),
      ...(creditOn
        ? [
            p(
              `There's one more reason to scrap besides the scrap money. If you've owned a tractor or trailer for ${num(credit.scrapCredit.heldDays)} days or more, you earn a credit when it goes for scrap. Your next new one of the same kind skips the new-equipment tax, as long as you buy it within ${num(credit.scrapCredit.goodForDays)} days. ${link("taxes-and-fees", "Taxes and fees")} has the details.`,
            ),
          ]
        : []),
      h3("The end of its life"),
      p(
        `A tractor reaches the end of its life when two things are true. First, it can't be rebuilt anymore, either because it has already had ${num(tr.maxRebuilds)} rebuilds or because its odometer has passed ${mi(tr.lifeMi)}. Second, its condition has dropped to ${pct(tr.scrapAtCondition)}. The next time it's at a hub, it goes for scrap automatically, and a notice tells you its miles and its rebuilds. You get the scrap value, just as if you had scrapped it by hand.`,
      ),
      p(`A trailer at the end of its life goes the same way. The truck pulling it takes a spare of the same type from your yard, or a rental if you don't have one.`),
      julia(`A million-mile truck going for scrap is a small funeral. I always say a few words. Then I check whether the yard has a spare.`),
      h3("Written off in a crash"),
      p(
        `A crash can destroy a rig. How likely that is depends on how bad the crash is. It happens in ${pct(loss.pdo)} of crashes that only damage property, ${pct(loss.injury)} of crashes with an injury, and ${pct(loss.fatal)} of fatal crashes. When a rig is ${term("written-off", "written off")}, the tractor is gone, and so is its trailer if you own it. Your physical damage coverage pays the rig's market value minus a ${fd(pd.deductibleFd)} deductible, and any loan on it gets paid off from that money first.`,
      ),
      p(`That's one more reason market value matters. It's what your insurance pays. ${link("insurance", "Insurance")} and ${link("crashes", "Crashes")} explain more.`),
      p(`Once in a while, a trailer gets stolen from a yard overnight. Your insurance pays its value minus the deductible. ${link("cargo-theft-today", "Cargo theft today")} says where that's more likely.`),
      inLanes({ screen: "Truck tab › a truck's card", control: "Scrap, Trade in, and the value on the card" }, [
        p(`Every truck card shows the truck's value. The Scrap button is off by itself at the bottom of the card. It shows the scrap money and the value side by side, and it asks you to confirm before it does anything. The Trade in button shows up when a dealership will take the truck, with the offer right on it.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Wear is the biggest part of the value you can control.</b> Miles and age only go one way. A rebuild at the right time puts value back into the truck, and a buyer or a dealership will pay you for it.`,
        `<b>Sell before the end.</b> At the end of its life, a truck is only worth scrap. While it still has a rebuild left, it's worth far more than that to someone.`,
        `<b>A trade-in is quick money at a discount.</b> You give up ${pct(1 - dealer.tradeInShare)} of the value to sell today. That's worth it when you need the cash or the yard space now. It isn't when a listing would sell in a week.`,
        `<b>Borrowing follows value.</b> The more a truck wears, the less a lender will lend against it. ${link("credit-and-loans", "Credit and loans")} explains how that works.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Scrapping a truck with life left.</b> The button shows both figures. If "worth" is many times the scrap, someone will pay more.`,
        `<b>Running a truck to the end without meaning to.</b> After its last rebuild, a truck can't be rebuilt again. That's the time to decide whether to run it until it's done or sell it while it's still worth something.`,
        `<b>Expecting a rebuild to make a truck new.</b> It resets wear, not age or the rebuild count.`,
        `<b>Forgetting the trailer.</b> Scrapping a tractor leaves its trailer in your yard. You can hook it to another truck, sell it or scrap it.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("buying-new", "Buying new")} and ${link("the-used-market", "The used market")}.`,
        `Alongside: ${link("wear-and-repair", "Wear and repair")}, ${link("trailers-and-the-yard", "Trailers and the yard")}.`,
        `Next: ${link("player-leases", "Leasing to and from players")}, ${link("fleet-scale", "Fleet size and scale")}.`,
      ]),
    ],
  });
};
