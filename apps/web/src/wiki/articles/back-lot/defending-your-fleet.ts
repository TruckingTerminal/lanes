import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/**
 * B7, defending your fleet: where a truck spends the night (sites.ts planNight, parkForTheNight; trips.ts, the night
 * rule Company.nightStop), fittings, a security manager, yard security (pack W7). A future season for the fittings and
 * yard security (`robbery.lot.cuts`, `robbery.lot.yard`; prices `security.items`, `token.catalogue.items`); the security
 * manager and the night rule are live today against the game's own thieves. Each fitting's and each yard piece's effect
 * is given on its own, never added together. Figures from the config.
 */
export default (cfg: EconomyConfig) => {
  const L = cfg.robbery.lot;
  const k = L.cuts;
  const it = cfg.security.items;
  const cat = cfg.token.catalogue.items;
  const sec = cfg.labor.managers.security;
  const odds = (cut: number, mgr = 1) => Math.min(L.maxOdds, L.baseOdds * Math.max(0, 1 - cut) * mgr);
  const Y = L.yard;
  const fleet = 5;
  const perTruck = it.tracker.fd + it.locks.fd;
  const singles: [string, number][] = [
    ["Bare", 0],
    ["Tracker", k.tracker],
    ["Locks", k.locks],
    ["Camera", k.camera],
  ];
  return article({
    id: "defending-your-fleet",
    section: "back-lot",
    title: "Defending your fleet",
    summary: "How your company will make its trucks harder to rob on the Back Lot: where a truck spends the night and what you control about it, plus the three fittings, a security manager and yard security, with what each one costs and does.",
    level: "game",
    future: true,
    body: [
      p(`A crew has good odds against a truck with no protection, and worse odds against one that's well protected. The difference comes down to a handful of choices, and most of them are cheap compared to what a robbery costs. This page covers the defending side of the Back Lot, piece by piece.`),
      p(`<b>Today:</b> two of these already work against the game's own cargo thieves. One is a security manager. The other is the night rule that sends a truck to a town instead of the shoulder. The truck fittings and yard security below arrive with the Back Lot in a future season. Nobody can hire a crew in the game yet.`),

      h2("Where a truck spends the night"),
      p(`A crew can only try when the truck is within reach, and a truck asleep at a truck stop isn't. A truck is within reach when it sleeps at a rest area, in a town or on the shoulder, when it spends the night at a closed dock, or when it's sitting at a market at midnight. ${link("the-night-of-a-strike")} has the full list.`),
      p(`You don't get to pick a truck stop for the night, because the game decides where a truck rests. When the driver is about to run out of driving hours, the truck stops at a rest area or truck stop it can still reach, as long as there's room. A truck stop is a site on the interstate where a company has built one, and a rest area is a site where nobody has. If there's no site within reach, the truck sleeps wherever its hours run out. That's a nearby town if your company's night rule says so, or the shoulder if it doesn't.`),
      p(`Here's what you do control:`),
      list([
        `<b>The night rule.</b> "Stop in a town at night" sends a truck to a town for the night when it can't reach a site and there's a town close enough. If there isn't one, it still sleeps on the shoulder. A crew can still reach a truck in a town, but it's safer than the shoulder against today's thieves, and you won't get a ticket for parking on the shoulder.`,
        `<b>The work.</b> A truck's loads and routes decide where its hours run out, and that decides which sites it passes. A truck that has somewhere to be isn't sitting at a market at midnight.`,
        `<b>A truck stop of your own.</b> Once businesses open, a company can build a truck stop on a site. Like any other truck stop, it's out of a crew's reach, and your own trucks park there free.`,
      ]),
      inLanes({ screen: "Truck", control: "Your dispatcher's card, Stop in a town at night, just under More rules" }, [
        p(`The switch is already in the game. While a truck is rolling, the game also shows you where it plans to stop tonight.`),
      ]),

      h2("Fittings"),
      p(`A truck can carry three ${term("fittings")}, one of each kind. You buy each one once and it stays on for the truck's life. Each one lowers a crew's odds against that truck by its own percentage, wherever the truck is.`),
      table(
        ["Fitting", "Price", "Lowers a crew's odds by"],
        [
          [term("tracker", "Tracker"), fd(it.tracker.fd), pct(k.tracker)],
          [term("locks", "Locks"), fd(it.locks.fd), pct(k.locks)],
          [term("camera", "Camera"), fd(it.camera.fd), pct(k.camera)],
        ],
      ),
      bars(
        singles.map(([label, cut]) => ({ label, value: odds(cut), tone: cut === 0 ? ("bad" as const) : ("plain" as const), text: pct(odds(cut)) })),
        { max: L.baseOdds, caption: "A top crew's odds against one truck on the night it's within reach, with no fitting and then with each one." },
      ),
      p(`We're still tuning these odds, and they'll change before the season opens.`),
      p(`${L.lessorTracker ? `Every truck you lease from the lessor already carries the lessor's tracker, so it starts at the tracker's odds above. ` : ""}Once a truck has all three, you also reach one of the Logbook's honest milestones, "a truck with every security slot fitted".`),
      julia(`You pay for a fitting once. You pay for a bad night every time it happens.`),

      h2("A security manager"),
      p(`A security manager watches your fleet and lowers the odds of any theft, whether it's a crew or the game's own thieves. At full strength, one lowers them by up to ${pct(sec.theftCut)}. Each manager can cover up to ${num(sec.span)} trucks before they're stretched thin. Like every manager, they get better at the job week by week until they reach their potential. They cost ${fd(sec.payPerWeek[0])} to ${fd(sec.payPerWeek[1])} a week depending on who you hire, and they also lower your insurance premium by up to ${pct(sec.premiumCut)}.`),
      p(`A top crew has ${pct(odds(0))} odds against a truck with no protection. With a full-strength manager watching the fleet, that drops to ${pct(odds(0, 1 - sec.theftCut))}.`),
      inLanes({ screen: "Staff", control: "the hall, by role" }, [p(`You hire a security manager from the hall, like any other manager. They already work today, against today's thieves.`)]),

      h2("Yard security"),
      p(`Your home market is where your trucks sit between jobs, and a truck that's sitting there at midnight is within a crew's reach. That's what ${term("yard-security", "yard security")} is for. You need a yard of your own first. A small yard is ${fd(cat.yardSmall.priceFd)} plus a ${fd(cat.yardSmall.bondFd)} bond at the catalog's list price. After that, you buy each piece once.`),
      table(
        ["Piece", "List price", "Weekly", "Lowers a crew's odds at home by"],
        [
          ["Gate", fd(cat.yardGate.priceFd), Y.yardGate.weeklyFd > 0 ? fd(Y.yardGate.weeklyFd) : "none", pct(Y.yardGate.cut)],
          ["Cameras", fd(cat.yardCameras.priceFd), Y.yardCameras.weeklyFd > 0 ? fd(Y.yardCameras.weeklyFd) : "none", pct(Y.yardCameras.cut)],
          ["Lighting", fd(cat.yardLighting.priceFd), Y.yardLighting.weeklyFd > 0 ? fd(Y.yardLighting.weeklyFd) : "none", pct(Y.yardLighting.cut)],
          ["Guard", fd(cat.yardGuard.priceFd), Y.yardGuard.weeklyFd > 0 ? fd(Y.yardGuard.weeklyFd) : "none", pct(Y.yardGuard.cut)],
        ],
        "Prices in the catalog move with the freight market, and you pay sales tax on top.",
      ),
      list([
        `Each piece lowers a crew's odds against a truck sitting at home by its own percentage.`,
        `They only count at home. On the road, what protects a truck is its fittings and your security manager.`,
        `They also lower the odds that the game's own thieves steal a trailer you've dropped in your yard.`,
        `The guard is the only piece that costs you every week: ${fd(Y.yardGuard.weeklyFd)} for as long as your company runs. Once you hire the guard, you can't let them go.`,
      ]),

      h2("Putting it together"),
      example({
        title: `Locks and a tracker on a fleet of ${fleet}`,
        lines: [
          { say: `A tracker at ${fd(it.tracker.fd)} plus locks at ${fd(it.locks.fd)}, for each truck`, fig: fd(perTruck) },
          { say: `${fleet} trucks`, fig: `${fleet}`, op: "×" },
        ],
        result: { say: "What you pay, once", fig: fd(perTruck * fleet), op: "=" },
        note: `That's the whole bill. You never pay for a fitting again.`,
      }),
      h3("A plan by fleet size"),
      table(
        ["Fleet", "Start with", "Then"],
        [
          ["One or two trucks", "Keep them working instead of sitting at a market, and turn on the night rule against today's thieves.", "Add locks, then a tracker if you own the truck (the lessor's trucks already have one)."],
          ["A handful", "Put locks and a tracker on every truck.", "Add a camera on the trucks that carry valuable freight, and a yard gate once you have a yard."],
          [`Ten or more`, "Hire a security manager, who covers the whole fleet at once.", "Add yard security for the trucks that sit at home, and the guard if a lot of them do."],
        ],
      ),
      p(`The order matters more than the shopping list. Start with how your trucks work, because that's free. Then buy the fittings, because you only pay for them once. Save the people and the yard for last, because they cost you every week or take a lot of money up front.`),
      h3("What a hirer sees of all this"),
      p(`Nothing. Whoever hires a crew can't see your fittings, your manager or your yard. Your defenses won't scare anyone off ahead of time. They just make the night go badly for whoever tries.`),

      h2("Common mistakes"),
      list([
        `<b>Securing the yard and forgetting the road.</b> Yard security only works at home.`,
        `<b>Leaving trucks sitting at a market between jobs.</b> At midnight they're within a crew's reach, and away from home there's no yard to protect them.`,
        `<b>Skipping the cheap fixes.</b> Good locks, and trucks that don't sit around, beat most of the expensive answers.`,
        `<b>Hiring a security manager for one truck.</b> Their pay only makes sense for a fleet. With one or two trucks, fittings do more for every FD you spend.`,
      ]),
      p(`Before this: ${link("when-youre-hit")}. Next: ${link("channel-19-and-bounties")}. For how this works today, see ${link("cargo-theft-today")} and ${link("managers")}.`),
    ],
  });
};
