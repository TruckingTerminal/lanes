import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** C7: Fleet size and scale: the limits on how many trucks a company runs, the stock held for first trucks, and what size saves. */
export default (cfg: EconomyConfig) => {
  const cat = cfg.token.catalogue;
  const st = cfg.token.staking;
  const stakeOn = st.enabled && !st.lockDiscounts.enabled;
  const mgr = cfg.labor.managers;
  const ops = mgr.ops;
  const ladder = cfg.labor.ladder.enabled;
  const maxTrucks = cfg.company.maxTrucks;
  const sd = cfg.scaleDiscounts;
  const yardsOpenDay = cfg.unlockLadder.enabled ? cfg.unlockLadder.layers.businesses.afterDays : 0;

  // The scale discount for a fleet of n trucks, as the engine works it out (scale.ts): nothing up to `from`, a straight
  // line to at10 at ten trucks, then a straight line to at50 at fifty, flat after.
  const scale = (n: number): number => {
    if (!sd.enabled || n <= sd.from) return 0;
    if (n <= 10) return (sd.at10 * (n - sd.from)) / (10 - sd.from);
    return Math.min(sd.at50, sd.at10 + ((sd.at50 - sd.at10) * (n - 10)) / 40);
  };
  const sizes = [sd.from, 10, 15, 20, 25, maxTrucks].filter((n, i, a) => n <= maxTrucks && a.indexOf(n) === i);
  const opsLimit = (n: number) => (ladder ? Math.max(ops.requiredAbove, ops.span * n) : ops.requiredAbove + ops.span * n);
  const managersFor = (trucks: number) => (trucks <= ops.requiredAbove ? 0 : Math.ceil((ladder ? trucks : trucks - ops.requiredAbove) / ops.span));

  const rows: string[][] = [
    ...(cat.enabled
      ? [
          ["Your yard", `${num(cat.trucksWithoutYard)} trucks without one, ${num(cat.items.yardSmall.trucks)} with a small yard, ${num(cat.items.yardLarge.trucks)} with a large one`, `Buy a bigger yard on the Business screen${yardsOpenDay > 0 ? `, open from day ${num(yardsOpenDay)}` : ""}`],
        ]
      : []),
    ...(stakeOn ? [["Your stake", st.truckTiers.map(([t, s]) => (s > 0 ? `${num(t)} trucks with ${fd(s)} staked` : `${num(t)} trucks with nothing staked`)).join(", "), "Stake more FD on the Finance screen"]] : []),
    ...(mgr.enabled ? [["Operations managers", `Up to ${num(ops.requiredAbove)} trucks with none; then one manager for every ${num(ops.span)} trucks`, "Hire one on the Staff screen"]] : []),
    // token.fees: until a person's carrier files its authority (engine fees.ts feeTruckRefusal, feeTruckLimit).
    ...(cfg.token.fees.enabled ? [["Your filed authority", `${num(cfg.token.fees.includedTrucks)} trucks until you file it, and no limit from it after`, `File it on the Fees page (${link("the-weekly-fee-and-authority-fee", "the authority fee", "the-authority-fee")})`]] : []),
    ["The company limit", `${num(maxTrucks)} trucks`, "None: it holds for every company"],
  ];

  return article({
    id: "fleet-scale",
    section: "growth",
    title: "Fleet size and scale",
    summary: "The limits on how many trucks one company may run and how to lift each, the stock the dealer holds back for first trucks, and what a bigger fleet saves.",
    level: "game",
    body: [
      p(
        `Every company in LANES starts with one truck, and many grow. Growth runs into limits, some you can buy your way past and one you can't. Size also brings savings a small company doesn't get. This article is the map of both.`,
      ),
      fromZero(
        [
          p(
            `A real trucking company grows in steps. Past a few trucks it needs somewhere to park them, an office to run them and people whose job is dispatch, safety and maintenance. Each step costs money before it pays.`,
          ),
          p(
            `Size has its rewards. Big fleets buy fuel through fleet programs at a discount, get better insurance rates when their record is clean, and get fleet pricing from truck dealers. The flip side is that a big fleet's bad month is a big bad month.`,
          ),
        ],
        "Growing a fleet",
      ),
      h2("The limits on your fleet"),
      p(`How many trucks you may run is the smallest of these limits. Trucks on order count against them too:`),
      table(["Limit", "What it allows", "How to lift it"], rows),
      p(`Your ${term("truck-limit", "truck limit")} is whichever is lowest today.${mgr.enabled ? ` The managers' limit${stakeOn ? " and the stake's" : ""} work a little differently from the rest, below.` : ""}`),
      h3("How each limit bites"),
      list([
        cfg.token.fees.enabled ? `<b>The yard, an authority not yet filed and the company limit stop a purchase.</b> The Dealer won't sell you a truck, and you can't take one on lease, past any of them.` : `<b>The yard and the company limit stop a purchase.</b> The Dealer won't sell you a truck, and you can't take one on lease, past either.`,
        ...(stakeOn
          ? [
              `<b>The stake stops a purchase too.</b> If your stake later falls below what your fleet needs, you get ${days(st.graceDays)} to stake more. After that, the trucks over the limit park.`,
            ]
          : []),
        ...(mgr.enabled
          ? [
              `<b>Managers don't stop a purchase.</b> Past ${num(ops.requiredAbove)} trucks running, a notice gives you ${days(st.graceDays)} to hire an operations manager. After that the trucks over the limit park until you do. Parked trucks don't count.`,
            ]
          : []),
      ]),
      ...(mgr.enabled
        ? [
            table(
              ["Trucks running", "Operations managers needed"],
              [ops.requiredAbove, ops.requiredAbove + 1, ops.span, ops.span + 1, maxTrucks]
                .filter((n, i, a) => n <= maxTrucks && a.indexOf(n) === i)
                .sort((a, b) => a - b)
                .map((n) => [num(n), num(managersFor(n))]),
              ladder ? `With one manager you may run ${num(opsLimit(1))}; with two, ${num(opsLimit(2))}.` : undefined,
            ),
          ]
        : []),
      p(`A maintenance manager is a separate hire with its own threshold. ${link("managers", "Managers")} covers what each one does besides lifting the limit.`),
      julia(`Most fleets meet the yard first. It's the cheapest limit to lift and the easiest to forget, so I'll mention it when you're close.`),
      h2("The first-truck reserve"),
      p(
        `New trucks are scarce. The dealer receives a set number each month, and a large fleet could buy every one. So the dealer holds back a ${term("starter-reserve", "starter reserve")}: ${pct(cfg.starterReserveShare)} of its Workhorse tractors and van trailers, sold only to a company buying the first truck it will own. Everyone else can buy only what is left beyond the reserve.`,
      ),
      list([
        `The reserve is set again each month when the new stock arrives.`,
        `It covers the dealer's Workhorse tractors and its vans. The bigger tractors, reefers and flatbeds aren't held back.`,
        ...(cfg.assets.leasedInNotOwned ? [`A tractor you lease from someone else doesn't count as one you own, so a company running only leased trucks still buys from the reserve.`] : []),
      ]),
      p(`If the Dealer says a model is sold out while a newcomer can still buy it, the reserve is why. ${link("buying-new", "Buying new")} explains the monthly stock.`),
      h2("What size saves"),
      ...(sd.enabled
        ? [
            p(
              `A fleet earns a ${term("scale-discount", "scale discount")}. It counts every truck you run, owned or leased, parked or working. Up to ${num(sd.from)} trucks there is none. From there it grows to ${pct(sd.at10)} at ten trucks, then along a straight line toward ${pct(sd.at50)} at fifty. Under the company limit of ${num(maxTrucks)}, the most any fleet gets is ${pct(scale(maxTrucks), 1)}.`,
            ),
            bars(
              sizes.map((n) => ({ label: `${num(n)} trucks`, value: scale(n), tone: n === maxTrucks ? ("good" as const) : ("plain" as const), text: pct(scale(n), 1) })),
              { caption: "The scale discount by fleet size." },
            ),
            p(`It comes off three bills:`),
            list([
              `<b>Fuel</b> the fleet buys on the road.`,
              `<b>Insurance</b>, but only while the company's record is clean: a satisfactory rating, no open alerts and no crashes on file.`,
              `<b>New trucks and trailers from the game's dealer.</b> Not used trucks, or a dealership a company runs, which sets its own prices.`,
            ]),
            p(
              `Set it against the costs of growing: a yard, managers' wages, and the weekly fleet overhead that the first few trucks don't pay (${link("the-weekly-bill", "The weekly bill")}). A few percent off fuel is real money on a big fleet and pocket change on a small one.`,
            ),
          ]
        : [p(`There are no discounts for size in this ruleset: every company pays the same for fuel, insurance and new trucks.`)]),
      ...(stakeOn
        ? [
            p(`Staked FD brings its own discounts, on a separate ladder from size. ${link("stakes-and-bonds", "Stakes and bonds")} has them.`),
          ]
        : []),
      inLanes({ screen: "Truck tab › the yard fold, the Dealer, Finance", control: "the line on your limits" }, [
        p(`One line says how many trucks you may run and which limit sets it: your yard, your stake, your managers or the company limit. After it come the limits above that one, nearest first, so you can see which you meet next. It turns amber when your fleet is at the limit.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Lift the limit you'll hit first, no further.</b> A large yard bought for a fleet of six ties up money a truck could be earning.`,
        `<b>Hire a manager before the notice, not after.</b> A new manager learns on the job, and a truck parked for want of one earns nothing.`,
        `<b>Don't grow for the discount.</b> A truck that doesn't earn its keep costs more than the percent it saves on the others.`,
        `<b>A newcomer has a path in a crowded market.</b> When the dealer looks empty, the first-truck reserve is still there for them.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Ordering a truck the yard can't hold.</b> Trucks on order count. The Dealer refuses, and the line on your limits says why.`,
        `<b>Forgetting parked trucks count for the yard.</b> A parked truck still takes a place. It doesn't count against the managers' limit.`,
        `<b>Counting on the discount while the record has a crash on it.</b> The insurance part needs a clean record.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("your-first-truck", "Your first truck")}, ${link("buying-new", "Buying new")}.`,
        `Alongside: ${link("yards-and-upgrades", "Yards and upgrades")}, ${link("managers", "Managers")}, ${link("stakes-and-bonds", "Stakes and bonds")}.`,
        `Later: ${link("running-a-big-fleet", "Running a big fleet")}.`,
      ]),
    ],
  });
};
