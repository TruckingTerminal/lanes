import type { EconomyConfig } from "@lanes/config";
import { FEES } from "../../../copy-fees.js";
import { perMile as fdMile, SALE } from "../../../copy-sale.js";
import { allowancePerMileAt, potRate, saleRate } from "../../feefacts.js";
import { article, bars, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";

/**
 * X7, the allowance on FD sold (engine allowance.ts, token.ts sellFd, settleSale and quoteSale; the filing: fees.ts
 * feeFree): what loaded miles earn (noteDelivery, allowancePerMile), the charge beyond it (allowanceRate), the haulers'
 * pot (HAUL_POT, dailyAllowance, feePaidUp) and the cash-out fee (feeCashOutShare). Selling itself (the exchange, the
 * bridge) is F12's, the-token. Rates: wiki/feefacts.ts.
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
      summary: "An allowance that ties FD sold to miles hauled, and the haulers' pot it feeds, both switched off in this world.",
      body: [
        p(`This world has the allowance on ${term("fd")} sold switched off. Loaded miles earn no allowance here, no sale is charged for going beyond one, and there is no haulers' pot.`),
        p(`Where it's on, a company may sell at the exchange's normal fee only as much FD as its loaded miles have earned it, and most of what's charged beyond that is paid out to the carriers still hauling.`),
        p(`How FD is sold in this world is in ${link("the-token")}.`),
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
    summary: "How loaded miles earn a company the right to sell FD at the normal fee, what a sale beyond that is charged, and the haulers' pot the charge feeds.",
    body: [
      p(`After the token's launch, a company can sell ${term("fd")} on the game's own exchange. How much it may sell at the normal fee depends on one thing: the freight it has hauled. That amount is its ${term("selling-allowance", "allowance")}. Selling more is possible, and very expensive, and most of the extra charge is paid out to the carriers who are still hauling.`),
      p(`Nothing sells before the launch, which comes at the end of the world's year ${num(year)}. If you've just started, all you need from this page is that your miles already count for something.`),
      fromZero(
        [
          p(`Picture a farmers' market where every stall may sell what it grew. Bring your own harvest and you pay the ordinary stall fee. Turn up with a truckload you didn't grow and you may still sell it, but the fee takes nearly all of it, and the takings go to the people who did the growing.`),
        ],
        "Sell what you grew",
      ),

      h2("How miles earn it", "how-miles-earn-it"),
      p(`Each load your own company's trucks deliver adds to the allowance by its loaded miles: the miles with freight aboard. The leased truck you started with counts as yours. Empty miles add nothing, and neither does a load that spoiled.`),
      p(`How much a mile adds depends on your ${term("haul-odometer")}, which counts the loaded miles your company has delivered, each load's divided by the trucks you had in service then. A fleet climbs at the pace of its average truck, so a big one gets there no sooner than a small one that works as hard. The rate climbs with it, from nothing to the full ${fdMile(a.perMile)} FD a mile at ${mi(ramp)}:`),
      bars(
        points.map((x) => ({ label: `${num(x)} mi`, value: allowancePerMileAt(cfg, x) })),
        { unit: (x) => `${fdMile(x)} FD`, max: a.perMile, caption: "What a loaded mile adds to the allowance, by haul odometer, once the token trades." },
      ),
      p(`A sale inside the allowance takes it down by what you sold. The next delivery starts filling it again. It doesn't run out with time.`),
      h3("Before the launch", "before-the-launch"),
      a.beforeLaunch > 0
        ? p(`A mile delivered before the launch adds ${pct(a.beforeLaunch)} of what it would add after it. It counts in full on the haul odometer.`)
        : p(`Miles delivered before the launch add nothing to the allowance itself. They do turn the haul odometer, in full. So a company that has hauled through the beta starts the launch with an empty allowance and a better rate for filling it.`),
      h3("The filing comes first", "the-filing-comes-first"),
      p(`Selling waits for a filed authority (${link("the-weekly-fee-and-authority-fee", undefined, "the-authority-fee")}). Miles delivered after the launch and before you file aren't lost: what they earn is set aside, and all of it counts the day you file.${k.launchEndsBetaPaid ? " A filing paid in FD before the launch ended there, so everyone who paid that way files again." : ""}`),
      p(`A brokerage has no trucks and no allowance of its own. It sells on its carrier's, and its sales take that one down.`),

      h2("What a sale is charged", "what-a-sale-is-charged"),
      flow(
        [
          { label: "FD you sell" },
          { label: "Inside the allowance", sub: "the exchange's normal fee", tone: "good" },
          { label: "Beyond it", sub: `${pct(top)}`, tone: "bad" },
        ],
        { caption: "One sale, two rates: the allowance is used first." },
      ),
      list([
        `<b>Inside:</b> the exchange's normal fee. It starts at ${pct(normal)} and rises with the size of the sale and with how often you sell, to ${pct(ex.sellFeeMax)} at most.${meetsLaunchFee ? ` For the first ${days(ex.launchFee.days)} after the launch the exchange has a launch fee, which starts at ${pct(ex.launchFee.startPct)} and falls a little each day, and no sale pays less than it.` : ""} The normal fee is burned.`,
        `<b>Beyond:</b> ${pct(top)}. The part that a normal fee would have been is burned, and the rest goes to the haulers' pot.`,
      ]),
      p(`FD you bought is treated the same as FD you earned: selling it uses the allowance too. ${bridge.enabled ? `A sale doesn't clear at once: one asked for on launch day waits ${days(wait.start)}, and the wait shrinks to ${days(wait.end)} over the ${days(wait.overDays)} after. ` : ""}The rates are read on the day a sale clears, not on the day you ask for it.`),
      example({
        title: `Selling ${fd(sale)} with ${fd(cleared)} of allowance`,
        lines: [
          { say: `${fd(cleared)} inside, at the normal ${pct(normal)}`, fig: fd(inside) },
          { say: `${fd(sale - cleared)} beyond, at ${pct(top)}`, fig: fd(beyond), op: "+" },
        ],
        result: { say: `The fee. ${fd(sale - fee)} reaches the market`, fig: fd(fee), op: "=" },
        note: `Of that fee ${fd(inside + beyondNormal)} is burned and ${fd(beyond - beyondNormal)} goes to the haulers' pot. Stopping at ${fd(cleared)} would have put ${fd(cleared - inside)} on the market: the last ${fd(sale - cleared)} added ${fd(sale - fee - (cleared - inside))}. The example leaves out what size and frequency add to the normal fee.`,
      }),
      h3("The cash-out fee", "the-cash-out-fee"),
      cash > 0
        ? p(`A cash-out also pays ${pct(cash / 100, 1)} of the dollars it brings, to the studio.`)
        : p(`There is none today: the game's setting for a share of a cash-out's dollars stands at ${num(cash)}%. The charges above are the whole of it.`),

      h2("The haulers' pot", "the-haulers-pot"),
      p(`The ${term("haulers-pot", "haulers' pot")} collects FD from two places: the charge on FD sold beyond an allowance, and part of what companies closed for unpaid fees forfeit (${link("when-a-fee-goes-unpaid", undefined, "what-is-forfeited")}). It pays it out to carriers for loaded miles.`),
      table(
        ["Question", "Answer"],
        [
          [`Who is paid?`, `Every person's carrier that's paid up, whether or not it has filed its authority.`],
          [`For what?`, `Each loaded mile delivered by its own trucks, paid with the delivery. A spoiled load isn't counted.`],
          [`At what rate?`, `One rate for everyone, in FD a mile, set every ${days(a.payEveryDays)}: what the pot holds, shared over the loaded miles paid-up carriers delivered in the ${days(a.payEveryDays)} just ended. It pays through the next ${days(a.payEveryDays)}, and never more than the pot holds.`],
          [`Who is left out?`, `A company with a fee unpaid, one that's closed or being wound up, one whose authority is revoked, and brokerages, which haul nothing.${cfg.population.humansOnly?.enabled === true ? " Stand-ins aren't paid either, and their miles don't count in the sum." : ""}`],
        ],
      ),
      example({
        title: "One turn of the pot, with made-up figures",
        lines: [
          { say: `In the pot as the period ends`, fig: fd(potFd) },
          { say: `Loaded miles paid-up carriers delivered in it`, fig: num(potMiles), op: "÷" },
        ],
        result: { say: `The rate for the next ${days(a.payEveryDays)}`, fig: `${fdMile(rate)} FD a mile`, op: "=" },
        note: `A load of ${mi(load)} would then draw ${fd(rate * load, 2)} on top of its own pay. The pot is only as big as what has been paid into it. It can be empty, and then the rate is nothing.`,
      }),
      p(`Before the launch the only thing that can fill the pot is a closed company's forfeit. Whatever it holds on launch day becomes FD you can spend in the game but not sell, and is paid out as that.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "FD exchange" }, [
        p(`Until the launch the card counts down the days, with a line on filing your authority. After it, <b>${SALE.allowRow}</b> shows how much you may sell at the normal fee, <b>${SALE.heldRow}</b> what's set aside until you file, and <b>${SALE.howFold}</b> your rate a mile and your haul odometer. Type an amount and the quote splits it into the part inside and the part beyond before you press anything. If some is beyond, a button offers the sale that fits.`),
      ]),
      inLanes({ screen: "Money tab", control: SALE.potTitle }, [p(`<b>${SALE.potRowIn}</b>, <b>${SALE.potRowRate}</b>, and what you've drawn this period and in all.`)]),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees} › ${SALE.fileTitle}` }, [p(`The filing, with today's price on its button.`)]),
      julia(`People ask me for the trick to the allowance. It's freight. You put some on a truck and take it somewhere. I realise that's a disappointing answer.`),

      h2("What it means for your decisions"),
      list([
        `<b>Loaded miles are the only way to fill it.</b> Not cash, not trucks standing in a yard, not time.`,
        `<b>Read the quote's split.</b> If any of the sale is beyond the allowance, sell the part that fits and let the rest wait for more miles.`,
        `<b>Growing doesn't speed the odometer up.</b> A truck that sits lowers the pace for the others. The allowance itself does fill faster with more trucks, since every loaded mile adds to it.`,
        `<b>Stay paid up.</b> A stopped company sells nothing and draws nothing from the pot.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking FD you bought sells free of it.`,
        `Taking the pot's rate for a fixed bonus. It's reset every ${days(a.payEveryDays)}.`,
        `Counting all your miles. Only the ones with freight aboard are loaded miles.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-fee-and-authority-fee")} and ${link("the-token")}, for how selling FD works.`,
        `After this: ${link("the-open-economy")}.`,
        `Related: ${link("lanes-and-empty-miles")}, for keeping your miles loaded.`,
      ]),
    ],
  });
};
