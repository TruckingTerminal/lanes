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
    summary: "What a tractor or a trailer is worth as it ages and wears, and the four ways it leaves your fleet: sold, traded in, scrapped or written off.",
    level: "game",
    body: [
      p(
        `A truck is the biggest thing most companies own, and it is worth a little less every mile. This article follows one from the day it leaves the dealer to the day it leaves your fleet. It covers what the game says it is worth along the way, and when that figure should change what you do.`,
      ),
      fromZero(
        [
          p(
            `Real trucking companies talk about ${term("depreciation", "depreciation")}: the value a truck loses as it ages and piles on miles. A new tractor loses value fastest in its first years. A worn one is worth less than the same truck freshly overhauled. In the end most go for parts or scrap metal.`,
          ),
          p(`Owners watch that figure because it decides three things: what a lender will lend against the truck, what a buyer will pay for it, and when keeping it costs more than replacing it.`),
        ],
        "Depreciation",
      ),
      h2("What a tractor is worth"),
      p(`The game works out a tractor's ${term("market-value", "market value")} every day from four things:`),
      steps([
        `<b>Its list price.</b> What the same model costs new at the dealer today. For a Workhorse that is ${fd(list0)} before dealer prices move.`,
        `<b>The share of its life used.</b> A tractor has a life of ${mi(tr.lifeMi)}${tr.maxRebuilds > 0 ? ` and ${num(tr.maxRebuilds)} rebuilds` : ""}. The game takes whichever is further along: the miles on the clock against that life, or the rebuilds spent plus today's wear against ${num(tr.maxRebuilds + 1)} rounds of wear.`,
        `<b>Its age.</b> Each year since it was built takes ${pct(dep.perYear)} of the list price off, miles or no miles.`,
        `<b>Its condition.</b> Wear since the last rebuild lowers the value further, by up to ${pct(dep.conditionWeight)} for a truck worn right down.`,
      ]),
      p(
        `The share left after life and age never falls below ${pct(tr.scrapShare)} of the list price. That floor is its ${term("scrap-value", "scrap value")}. When the dealer's prices rise or fall with supply and demand, used values move with them, so a truck can gain value in a month when new ones grow scarce.`,
      ),
      p(`A truck's value on its card also counts the trailer it pulls if you own that trailer.`),
      example({
        title: `A Workhorse, ${num(years, 1)} years old, ${mi(driven)} since new, never rebuilt`,
        lines: [
          { say: "List price new", fig: fd(list0) },
          { say: `Life used: wear outweighs miles (${pct(driven / tr.lifeMi)} of the miles, ${pct(used)} by wear)`, fig: pct(used), op: "−" },
          { say: `Age: ${num(years, 1)} years at ${pct(dep.perYear)}`, fig: pct(years * dep.perYear, 1), op: "−" },
          { say: "Share of the list price left", fig: pct(left, 1), op: "=" },
          { say: `Condition ${pct(cond)}: ${pct(dep.conditionWeight)} × its ${pct(1 - cond)} wear comes off, so it keeps`, fig: pct(1 - dep.conditionWeight * (1 - cond)), op: "×" },
        ],
        result: { say: "Market value", fig: fd(worn), op: "=" },
        note: `Dealer prices at their starting level. After a rebuild the same truck would be worth about ${fd(rebuilt)}.`,
      }),
      p(
        `Look at what moved the figure most. Not the miles: a rig ${mi(driven)} in has barely touched its ${mi(tr.lifeMi)}. Wear did. A tractor ${pct(1 - cond)} worn counts as ${pct(used)} of the way through its working life, and the wear cuts its value again on top.`,
      ),
      bars(
        [
          { label: "New", value: list0, tone: "accent", text: fd(list0) },
          { label: "Rebuilt at the same age", value: rebuilt, tone: "good", text: fd(rebuilt) },
          { label: "Worn, before the rebuild", value: worn, tone: "warn", text: fd(worn) },
          { label: "Scrap", value: scrapFd, tone: "bad", text: fd(scrapFd) },
        ],
        { caption: "The same Workhorse, four ways. Dealer prices at their starting level." },
      ),
      h3("Rebuilds and value"),
      p(
        `A rebuild resets the wear, so it lifts the value at once. On the example truck it adds about ${fd(rebuilt - worn)} of value, for a rebuild that costs ${fd(rebuildFd)} at the shop's list: a rebuild costs more the more miles a tractor has done. A rebuild never makes a truck young again: it spends one of the ${num(tr.maxRebuilds)}, and the age keeps counting. When and whether to rebuild is a running cost question too; ${link("wear-and-repair", "Wear and repair")} has the whole of it.`,
      ),
      h3("Trailers"),
      p(
        `A trailer is valued the same way from its own list price, its own wear and its own life: ${mi(tl.lifeMi.van)} for a van, ${mi(tl.lifeMi.reefer)} for a reefer, ${mi(tl.lifeMi.flatbed)} for a flatbed, with ${num(tl.maxRefurbs)} refurbishment. Trailers age at half a tractor's pace, so an old trailer in good repair holds its value better than an old tractor. ${link("trailers-and-the-yard", "Trailers and the yard")} covers refurbishing.`,
      ),
      h2("Four ways a truck leaves"),
      table(
        ["Way out", "Who decides", "What you get", "Where to read more"],
        [
          ["Sold to another company", "You", "What a buyer pays, less the market's fee", link("the-used-market", "The used market")],
          ["Traded in at a dealership", "You", `${pct(dealer.tradeInShare)} of its market value`, "Below"],
          ["Scrapped", "You, or the end of its life", `${pct(tr.scrapShare)} of the list price`, "Below"],
          ["Written off in a crash", "Bad luck", "Its value, less the deductible", "Below"],
        ],
      ),
      h3("Trade-ins", "trade-ins"),
      p(
        `A ${term("trade-in", "trade-in")} sells your truck straight to a dealership another company runs, for ${pct(dealer.tradeInShare)} of its market value, paid at once${settle.enabled ? `, less the game's ${pct(settle.share)} settlement fee` : ""}. No listing, no waiting for a buyer. The dealership puts the truck on its used lot at its full value and hopes to sell it for more than it paid.`,
      ),
      list([
        `The truck must stand idle or parked at a hub.`,
        `The dealership's used lot must have room: it holds ${num(dealer.lotMax)} trucks.`,
        `Its owner must hold the cash today. If not, the button stays away.`,
        `The offer must cover any loan on the truck, which it pays off first.`,
        `You can't trade in at a dealership you own yourself; list the truck instead.`,
      ]),
      p(`The Trade in button names the best offer among the dealerships that will take the truck, and asks once before it goes. It can't be undone.`),
      h3("Scrapping by hand"),
      p(
        `You can scrap a tractor you own whenever it stands idle or parked at a hub. The scrapyard pays ${pct(tr.scrapShare)} of what that model lists at new, whatever its state. The tractor leaves the game; its trailer waits in your yard for another truck.${lenderHolds ? ` A truck with a loan on it belongs to the lender until the loan is paid, so Scrap stays shut and says why, with a link to the loan.` : ""}`,
      ),
      p(`Scrapping a truck that still has life in it throws value away: compare the scrap figure with the "worth" beside it on the button. Sell or trade in first; scrap what nobody wants.`),
      ...(creditOn
        ? [
            p(
              `There is one reason to scrap that isn't the scrap money. A tractor or trailer you have owned for ${num(credit.scrapCredit.heldDays)} days or more earns a credit when it goes for scrap: your next new one of the same kind skips the new-equipment tax, if you buy it within ${num(credit.scrapCredit.goodForDays)} days. ${link("taxes-and-fees", "Taxes and fees")} has the details.`,
            ),
          ]
        : []),
      h3("The end of its life"),
      p(
        `A tractor reaches the end of its life when it has no rebuild left, either because it has used all ${num(tr.maxRebuilds)} or because its clock has passed ${mi(tr.lifeMi)}, and its condition has fallen to ${pct(tr.scrapAtCondition)}. The next time it stands at a hub it goes for scrap on its own, and a notice tells you its miles and its rebuilds. You get the scrap value, as if you had scrapped it by hand.`,
      ),
      p(`A trailer at the end of its life goes the same way. The truck pulling it takes a spare from your yard if there is one of that type, or a rental.`),
      julia(`A million-mile truck going for scrap is a small funeral. I always say a few words. Then I check whether the yard has a spare.`),
      h3("Written off in a crash"),
      p(
        `A crash can destroy a rig. How likely that is depends on how bad the crash was: ${pct(loss.pdo)} of the crashes that damage only property, ${pct(loss.injury)} of those with an injury, ${pct(loss.fatal)} of fatal ones. A rig ${term("written-off", "written off")} is gone, tractor and its own trailer. Your physical damage cover pays its market value less a ${fd(pd.deductibleFd)} deductible, and any loan on it is settled from that payout first.`,
      ),
      p(`That is one more reason market value matters: it is what the cover pays. ${link("insurance", "Insurance")} and ${link("crashes", "Crashes")} go further.`),
      p(`Trailers can also be stolen from a yard overnight, rarely; cover pays their value less the deductible. ${link("cargo-theft-today", "Cargo theft today")} says where that is likelier.`),
      inLanes({ screen: "Truck tab › a truck's card", control: "Scrap, Trade in, and the value on the card" }, [
        p(`Every truck card shows the truck's value. Scrap sits apart at the foot of the card with the scrap money and the value side by side, and asks before it acts. Trade in appears when a dealership will take the truck, with its offer on the button.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Wear is most of the value you control.</b> Miles and age only go one way. A rebuild at the right time puts value back that a buyer or a trade-in will pay for.`,
        `<b>Sell before the end.</b> A truck's value falls to scrap at the end. A truck sold or traded with a rebuild left is worth far more to someone than its scrap.`,
        `<b>A trade-in is quick money at a discount.</b> ${pct(1 - dealer.tradeInShare)} under value buys you a sale today. Worth it when you need the cash or the yard space now; not when a listing would sell in a week.`,
        `<b>Borrowing follows value.</b> What a lender will lend against a truck shrinks as it wears. ${link("credit-and-loans", "Credit and loans")} explains.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Scrapping a truck with life left.</b> The button shows both figures. If "worth" is many times the scrap, someone will pay more.`,
        `<b>Running a truck to the end without meaning to.</b> At its last rebuild it can't be rebuilt again. Decide then whether to run it out or sell it while it's still worth something.`,
        `<b>Expecting a rebuild to make a truck new.</b> It resets wear, not age or the rebuild count.`,
        `<b>Forgetting the trailer.</b> Scrapping a tractor leaves its trailer in your yard. That's yours to hook to another truck, sell or scrap.`,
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
