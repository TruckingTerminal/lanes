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
          ["Your yard", `${num(cat.trucksWithoutYard)} trucks without one, ${num(cat.items.yardSmall.trucks)} with a small yard, ${num(cat.items.yardLarge.trucks)} with a large one`, `Buy a bigger yard on the Business screen${yardsOpenDay > 0 ? `, which opens on day ${num(yardsOpenDay)}` : ""}`],
        ]
      : []),
    ...(stakeOn ? [["Your stake", st.truckTiers.map(([t, s]) => (s > 0 ? `${num(t)} trucks with ${fd(s)} staked` : `${num(t)} trucks with nothing staked`)).join(", "), "Stake more FD on the Finance screen"]] : []),
    ...(mgr.enabled ? [["Operations managers", `Up to ${num(ops.requiredAbove)} trucks with none. After that, one manager for every ${num(ops.span)} trucks`, "Hire one on the Staff screen"]] : []),
    // token.fees: until a person's carrier files its authority (engine fees.ts feeTruckRefusal, feeTruckLimit).
    ...(cfg.token.fees.enabled ? [["Your filed authority", `${num(cfg.token.fees.includedTrucks)} trucks until you file it. After that, it doesn't limit you`, `File it on the Fees page (${link("the-weekly-fee-and-authority-fee", "the authority fee", "the-authority-fee")})`]] : []),
    ["The company limit", `${num(maxTrucks)} trucks`, "You can't. It's the same for every company"],
  ];

  return article({
    id: "fleet-scale",
    section: "growth",
    title: "Fleet size and scale",
    summary: "The limits on how many trucks one company can run and how to raise each one, the stock the dealer holds back for first trucks, and what a bigger fleet saves you.",
    level: "game",
    body: [
      p(
        `Every company in LANES starts with one truck, and many grow. As you grow, you run into limits. You can buy your way past some of them, and there's one you can't. A bigger fleet also gets savings a small company doesn't. This article covers both.`,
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
      p(`The number of trucks you can run is the smallest of these limits. Trucks on order count against them too:`),
      table(["Limit", "What it allows", "How to raise it"], rows),
      p(`Your ${term("truck-limit", "truck limit")} is whichever of these is lowest today.${mgr.enabled ? ` ${stakeOn ? "The managers' limit and the stake limit work" : "The managers' limit works"} a little differently from the rest, as you'll see below.` : ""}`),
      h3("How each limit bites"),
      list([
        cfg.token.fees.enabled ? `<b>The yard, an unfiled authority and the company limit all stop a purchase.</b> Once you're at any of these limits, the Dealer won't sell you a truck and you can't lease one.` : `<b>The yard and the company limit both stop a purchase.</b> Once you're at either limit, the Dealer won't sell you a truck and you can't lease one.`,
        ...(stakeOn
          ? [
              `<b>The stake stops a purchase too.</b> If your stake later falls below what your fleet needs, you have ${days(st.graceDays)} to stake more. After that, the trucks over the limit get parked.`,
            ]
          : []),
        ...(mgr.enabled
          ? [
              `<b>Managers don't stop a purchase.</b> When you're running more than ${num(ops.requiredAbove)} trucks, a notice gives you ${days(st.graceDays)} to hire an operations manager. After that, the trucks over the limit get parked until you do. Parked trucks don't count toward this limit.`,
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
              ladder ? `With one manager you can run ${num(opsLimit(1))} trucks. With two, you can run ${num(opsLimit(2))}.` : undefined,
            ),
          ]
        : []),
      p(`A maintenance manager is a separate hire with its own threshold. ${link("managers", "Managers")} covers what each one does besides raising the limit.`),
      julia(`Most fleets hit the yard limit first. It's the cheapest one to raise and the easiest to forget, so I'll mention it when you're getting close.`),
      h2("The first-truck reserve"),
      p(
        `New trucks are scarce. The dealer gets a set number each month, and one large fleet could buy them all. So the dealer holds back a ${term("starter-reserve", "starter reserve")}. That's ${pct(cfg.starterReserveShare)} of its Workhorse tractors and van trailers, and it's only for companies buying the first truck they'll own. Everyone else can only buy what's left beyond the reserve.`,
      ),
      list([
        `The reserve resets each month when the new stock arrives.`,
        `It covers the dealer's Workhorse tractors and van trailers. The dealer doesn't hold back the bigger tractors, the reefers or the flatbeds.`,
        ...(cfg.assets.leasedInNotOwned ? [`A tractor you lease from someone else doesn't count as one you own, so a company that only runs leased trucks can still buy from the reserve.`] : []),
      ]),
      p(`If the Dealer says a model is sold out while a newcomer can still buy it, the reserve is why. ${link("buying-new", "Buying new")} explains the monthly stock.`),
      h2("What size saves"),
      ...(sd.enabled
        ? [
            p(
              `A bigger fleet earns a ${term("scale-discount", "scale discount")}. It counts every truck you run, whether it's owned or leased, parked or working. With ${num(sd.from)} trucks or fewer, you don't get one. From there it grows to ${pct(sd.at10)} at ten trucks, and then climbs in a straight line toward ${pct(sd.at50)} at fifty. A company can't run more than ${num(maxTrucks)} trucks, so the most any fleet can get is ${pct(scale(maxTrucks), 1)}.`,
            ),
            bars(
              sizes.map((n) => ({ label: `${num(n)} trucks`, value: scale(n), tone: n === maxTrucks ? ("good" as const) : ("plain" as const), text: pct(scale(n), 1) })),
              { caption: "The scale discount by fleet size." },
            ),
            p(`You get it on three bills:`),
            list([
              `<b>Fuel</b> the fleet buys on the road.`,
              `<b>Insurance</b>, but only while the company's record is clean: a satisfactory rating, no open alerts and no crashes on file.`,
              `<b>New trucks and trailers from the game's dealer.</b> You don't get it on used trucks. You don't get it at a dealership a company runs either, even your own, because a dealership sets its own prices.`,
            ]),
            p(
              `Weigh it against the costs of growing: a yard, managers' wages, and the weekly fleet overhead that your first few trucks don't pay (${link("the-weekly-bill", "The weekly bill")}). A few percent off fuel is real money on a big fleet and pocket change on a small one.`,
            ),
          ]
        : [p(`There are no discounts for size in this ruleset: every company pays the same for fuel, insurance and new trucks.`)]),
      ...(stakeOn
        ? [
            p(`Staking FD gets you discounts too, and they work separately from the ones for size. ${link("stakes-and-bonds", "Stakes and bonds")} lists them.`),
          ]
        : []),
      inLanes({ screen: "Truck tab › the yard section, the Dealer, Finance", control: "the line on your limits" }, [
        p(`One line tells you how many trucks you can run and which limit sets that number: your yard, your stake, your managers or the company limit. After that, it lists the higher limits, closest first, so you can see which one you'll hit next. The line turns amber when your fleet is at the limit.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Only raise the limit you'll hit first.</b> If you buy a large yard for a fleet of six, you tie up money you could be putting to work in a truck.`,
        `<b>Hire a manager before the notice, not after.</b> A new manager has to learn on the job, and a truck that's parked because you don't have a manager earns nothing.`,
        `<b>Don't grow for the discount.</b> A truck that doesn't earn its keep costs you more than the small percentage it saves on the others.`,
        `<b>Newcomers still have a way into a crowded market.</b> Even when the dealer looks empty, the first-truck reserve is still there for them.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Ordering a truck the yard can't hold.</b> Trucks on order count too. The Dealer will say no, and the line on your limits tells you why.`,
        `<b>Forgetting that parked trucks count toward the yard limit.</b> A parked truck still takes up a space. It doesn't count toward the managers' limit.`,
        `<b>Counting on the insurance discount with a crash on your record.</b> That part of the discount needs a clean record.`,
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
