import type { EconomyConfig } from "@lanes/config";
import { FEES } from "../../../copy-fees.js";
import { perMile as fdMile, SALE } from "../../../copy-sale.js";
import { allowancePerMileAt, potRate, saleRate } from "../../feefacts.js";
import { article, bars, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";

/**
 * X7, the allowance on FD sold (engine allowance.ts, token.ts sellFd, settleSale and quoteSale; the filing: fees.ts
 * feeFree): what loaded miles earn (noteDelivery, allowancePerMile), the charge beyond it (allowanceRate), the haulers'
 * pot (HAUL_POT, dailyAllowance, feePaidUp) and the cash-out fee (feeCashOutShare). Selling itself (the exchange, the
 * bridge) is X8's, buying-and-selling-fd. Rates: wiki/feefacts.ts.
 */
export default (cfg: EconomyConfig) => {
  const ex = cfg.token.exchange;
  const a = ex.allowance;
  const k = cfg.token.fees;
  const head = {
    id: "selling-fd-and-the-allowance",
    section: "money" as const,
    title: "The allowance on FD sold",
    level: "game" as const,
  };
  if (!a.enabled || !k.enabled)
    return article({
      ...head,
      summary: "The allowance ties how much FD a company can sell to the miles it hauls, and it feeds the haulers' pot, but both are switched off in this world.",
      body: [
        p(`The allowance on ${term("fd")} sold is switched off in this world. Loaded miles don't earn an allowance here, no sale is charged for going over one, and there's no haulers' pot.`),
        p(`In a world where it's on, a company can sell only as much FD at the exchange's normal fee as its loaded miles have earned it. Anything beyond that is charged much more, and most of the charge is paid out to the carriers that are still hauling.`),
        p(`To see how selling FD works in this world, read ${link("buying-and-selling-fd")}.`),
      ],
    });
  const normal = ex.sellFeePct;
  const top = Math.max(normal, a.penaltyPct);
  const year = cfg.token.betaYears;
  const ramp = a.rampMiles;
  const points = [0, ramp / 4, ramp / 2, ramp];
  const cash = k.cashOutFeePct;
  // A company's sale waits in the bridge (token.ts bridgeDelayDays, dailyBridge): while that is longer than the exchange's launch fee runs, no sale of a company's meets it.
  const bridge = cfg.token.bridge;
  const wait = bridge.delayDays;
  const meetsLaunchFee = ex.launchFee.enabled && !(bridge.enabled && wait.start >= ex.launchFee.days);
  // The sale of the example: more than the allowance, and the same allowance sold to the last FD and no further.
  const cleared = 3_000;
  const sale = 3_600;
  const fee = sale * saleRate(cfg, sale, cleared, normal);
  const inside = cleared * saleRate(cfg, cleared, cleared, normal);
  const beyond = fee - inside;
  const beyondNormal = (sale - cleared) * normal;
  // The pot's sum: figures made up for the sum alone.
  const potFd = 60_000;
  const potMiles = 400_000;
  const load = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const rate = potRate(cfg, potFd, potMiles);
  return article({
    ...head,
    summary: "How loaded miles earn a company the right to sell FD at the normal fee, what a sale beyond that costs, and how the haulers' pot pays that charge back to carriers.",
    body: [
      p(`After the token's launch, a company can sell ${term("fd")} on the game's own exchange. How much it can sell at the normal fee depends on one thing: the freight it has hauled. That amount is its ${term("selling-allowance", "allowance")}. You can sell more than that, but it's very expensive. Most of the extra charge goes to the carriers that are still hauling.`),
      p(`Nobody can sell FD before the launch, which comes at the end of the world's year ${num(year)}. If you've just started, here's all you need to know from this page: the miles you haul now already count for something.`),
      fromZero(
        [
          p(`Picture a farmers' market where every stall can sell what it grew. If you bring your own harvest, you pay the ordinary stall fee. If you show up with a truckload you didn't grow, you can still sell it, but the fee takes almost all of it, and most of that money goes to the people who did the growing.`),
        ],
        "Sell what you grew",
      ),

      h2("How miles earn it", "how-miles-earn-it"),
      p(`Each load your own company's trucks deliver adds to your allowance, based on its loaded miles. Those are the miles you drive with freight on board. The leased truck you started with counts as yours. Empty miles don't add anything, and neither does a load that spoiled.`),
      p(`How much a mile adds depends on your ${term("haul-odometer")}. It counts the loaded miles your company has delivered, and it divides each load's miles by the number of trucks you had in service at the time. That means it climbs at the pace of your average truck, so a big fleet doesn't get there any sooner than a small one that works just as hard. As the odometer climbs, the rate climbs with it, from nothing to the full ${fdMile(a.perMile)} FD a mile at ${mi(ramp)}:`),
      bars(
        points.map((x) => ({ label: `${num(x)} mi`, value: allowancePerMileAt(cfg, x) })),
        { unit: (x) => `${fdMile(x)} FD`, max: a.perMile, caption: "What each loaded mile adds to your allowance after the launch, by your haul odometer." },
      ),
      p(`When you sell within your allowance, it goes down by the amount you sold. Your next delivery starts filling it again. It never expires.`),
      h3("Before the launch", "before-the-launch"),
      a.beforeLaunch > 0
        ? p(`A mile you deliver before the launch adds ${pct(a.beforeLaunch)} of what it would add afterward. It counts in full on the haul odometer.`)
        : p(`Miles you deliver before the launch don't add to the allowance itself, but they do count in full on your haul odometer. So if you've hauled through the beta, you start the launch with an empty allowance and a better rate for filling it.`),
      h3("The filing comes first", "the-filing-comes-first"),
      p(`You can't sell until you've filed your authority (${link("the-weekly-fee-and-authority-fee", undefined, "the-authority-fee")}). You don't lose the miles you deliver between the launch and the day you file. What they earn is set aside, and all of it counts the day you file.${k.launchEndsBetaPaid ? " If you filed before the launch and paid in FD, that filing ended at the launch, so you'll need to file again." : ""}`),
      p(`A brokerage doesn't have trucks, so it doesn't earn an allowance. It uses its carrier's allowance, and whatever the brokerage sells comes off it.`),

      h2("What a sale is charged", "what-a-sale-is-charged"),
      flow(
        [
          { label: "FD you sell" },
          { label: "Inside the allowance", sub: "the exchange's normal fee", tone: "good" },
          { label: "Beyond it", sub: `${pct(top)}`, tone: "bad" },
        ],
        { caption: "One sale can have two rates. Your allowance is used up first." },
      ),
      list([
        `<b>Inside:</b> the exchange's normal fee. It starts at ${pct(normal)} and goes up with the size of the sale and with how often you sell, to ${pct(ex.sellFeeMax)} at most.${meetsLaunchFee ? ` For the first ${days(ex.launchFee.days)} after the launch, the exchange has a launch fee. It starts at ${pct(ex.launchFee.startPct)} and drops a little each day, and no sale pays less than that.` : ""} The normal fee is burned, which means it's gone from the game for good.`,
        `<b>Beyond:</b> ${pct(top)}. The part you'd have paid as a normal fee is burned, and the rest goes to the haulers' pot.`,
      ]),
      p(`FD you bought is treated the same as FD you earned, so selling it uses up your allowance too. ${bridge.enabled ? `A sale doesn't go through right away. If you ask for one on launch day, it waits ${days(wait.start)}, and the wait shrinks to ${days(wait.end)} over the ${days(wait.overDays)} after that. ` : ""}You pay the rates of the day the sale goes through, not the day you ask for it.`),
      example({
        title: `Selling ${fd(sale)} with ${fd(cleared)} of allowance`,
        lines: [
          { say: `${fd(cleared)} inside, at the normal ${pct(normal)}`, fig: fd(inside) },
          { say: `${fd(sale - cleared)} beyond, at ${pct(top)}`, fig: fd(beyond), op: "+" },
        ],
        result: { say: `The fee. That leaves ${fd(sale - fee)} to go on the market`, fig: fd(fee), op: "=" },
        note: `Of that fee, ${fd(inside + beyondNormal)} is burned and ${fd(beyond - beyondNormal)} goes to the haulers' pot. If you'd stopped at ${fd(cleared)}, you'd have put ${fd(cleared - inside)} on the market, so the last ${fd(sale - cleared)} only added ${fd(sale - fee - (cleared - inside))}. This example leaves out what the size of the sale and how often you sell add to the normal fee.`,
      }),
      h3("The cash-out fee", "the-cash-out-fee"),
      cash > 0
        ? p(`When you cash out, you also pay ${pct(cash / 100, 1)} of the dollars you get to the studio.`)
        : p(`Right now there isn't one. The game has a setting that takes a share of the dollars from a cash-out, and it's set to ${num(cash)}%. The charges above are all you pay.`),

      h2("The haulers' pot", "the-haulers-pot"),
      p(`The ${term("haulers-pot", "haulers' pot")} collects FD from two places: the charge on FD sold beyond an allowance, and part of what companies lose when they're closed for unpaid fees (${link("when-a-fee-goes-unpaid", undefined, "what-is-forfeited")}). It pays that FD out to carriers for the loaded miles they haul.`),
      table(
        ["Question", "Answer"],
        [
          [`Who is paid?`, `Every carrier that's run by a person and has its fees paid up, whether or not it has filed its authority.`],
          [`For what?`, `Each loaded mile its own trucks deliver. The money comes with the delivery. A spoiled load doesn't count.`],
          [`At what rate?`, `Everyone gets the same rate, in FD a mile, and it's set every ${days(a.payEveryDays)}. The game takes what's in the pot and divides it by the loaded miles that paid-up carriers delivered in the ${days(a.payEveryDays)} that just ended. That rate applies for the next ${days(a.payEveryDays)}. The pot never pays out more than it holds.`],
          [`Who is left out?`, `Any company that has a fee unpaid, that's closed or being liquidated (shut down and sold off), or whose authority is revoked. Brokerages are left out too, because they don't haul.${cfg.population.humansOnly?.enabled === true ? " Stand-ins aren't paid either, and their miles don't count in the math." : ""}`],
        ],
      ),
      example({
        title: "One turn of the pot, with made-up figures",
        lines: [
          { say: `In the pot when the period ends`, fig: fd(potFd) },
          { say: `Loaded miles that paid-up carriers delivered in that period`, fig: num(potMiles), op: "÷" },
        ],
        result: { say: `The rate for the next ${days(a.payEveryDays)}`, fig: `${fdMile(rate)} FD per mile`, op: "=" },
        note: `At that rate, a ${mi(load)} load would get you ${fd(rate * load, 2)} on top of its own pay. The pot is only as big as what has been paid into it. It can be empty, and then the rate is zero.`,
      }),
      p(`Before the launch, the only thing that can fill the pot is what a closed company loses. On launch day, whatever is in the pot becomes FD you can spend in the game but can't sell, and that's how it's paid out.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "FD exchange" }, [
        p(`Until the launch, the card counts down the days and has a line about filing your authority. After the launch, <b>${SALE.allowRow}</b> shows how much you can sell at the normal fee, <b>${SALE.heldRow}</b> shows what's set aside until you file, and <b>${SALE.howFold}</b> shows your rate a mile and your haul odometer. When you type an amount, the quote shows how much of it is inside your allowance and how much is beyond it before you press anything. If some of it is beyond, a button offers the sale that fits.`),
      ]),
      inLanes({ screen: "Money tab", control: SALE.potTitle }, [p(`<b>${SALE.potRowIn}</b>, <b>${SALE.potRowRate}</b>, and what it has paid you this period and in total.`)]),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees} › ${SALE.fileTitle}` }, [p(`This is where you file, with today's price on the button.`)]),
      julia(`People ask me what the trick to the allowance is. It's freight. You put some on a truck and take it somewhere. I realize that's a disappointing answer.`),

      h2("What it means for your decisions"),
      list([
        `<b>Loaded miles are the only way to fill it.</b> Cash won't do it, and neither will time or trucks sitting in a yard.`,
        `<b>Look at how the quote splits your sale.</b> If any of it is beyond your allowance, sell the part that fits and let the rest wait until you've hauled more miles.`,
        `<b>Growing doesn't speed up the odometer.</b> A truck that sits slows the pace for all the others. The allowance itself does fill faster with more trucks, because every loaded mile adds to it.`,
        `<b>Keep your fees paid up.</b> A stopped company can't sell and doesn't get anything from the pot.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking the allowance doesn't apply to FD you bought.`,
        `Treating the pot's rate as a fixed bonus. It's reset every ${days(a.payEveryDays)}.`,
        `Counting all your miles. Only miles with freight on board are loaded miles.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-fee-and-authority-fee")} and ${link("buying-and-selling-fd")}, for how selling FD works.`,
        `After this: ${link("the-open-economy")}.`,
        `Related: ${link("lanes-and-empty-miles")}, for keeping your miles loaded.`,
      ]),
    ],
  });
};
