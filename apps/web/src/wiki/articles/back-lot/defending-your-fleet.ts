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
    summary: "How a company will make its trucks hard marks on the Back Lot: where a truck spends the night and what you control about it, the three fittings, a security manager and yard security, with what each costs and does.",
    level: "game",
    future: true,
    body: [
      p(`A crew's odds against a bare truck are high. Against a well-kept one they're lower. The difference is a handful of choices, most of them cheap next to what a hit costs. This page is the defending side of the Back Lot, piece by piece.`),
      p(`<b>Today:</b> two of these already work against the game's own cargo thieves: a security manager, and the night rule that sends a truck to a town rather than the shoulder. The truck fittings and yard security below arrive with the Back Lot in a future season. Hired crews aren't in the game yet.`),

      h2("Where a truck spends the night"),
      p(`A crew can only try when the truck is in reach, and a truck asleep at a truck stop isn't. Rest areas, towns, the shoulder, a night at a closed dock, and standing at a market when the day turns are all in reach. ${link("the-night-of-a-strike")} has the full list.`),
      p(`Nobody picks a truck stop for the night: the game decides where a truck rests. When its driving hours run out, it stops at a rest area or a truck stop with room that its hours still reach. A truck stop is a site on the interstate where a company has built one; a rest area is a site where nobody has. With no site in reach, the truck sleeps where its hours run out: in a nearby town if its company's night rule says so, or else on the shoulder.`),
      p(`What you control is around that:`),
      list([
        `<b>The night rule.</b> "Stop in a town at night" sends a truck to a town for the night when no site is in its reach and a town is near enough; with none near enough, it's still the shoulder. A town is still in a crew's reach, but it beats the shoulder against today's thieves, and it spares you the shoulder's ticket.`,
        `<b>The work.</b> A truck's loads and routes set where its hours run out, and so which sites it passes. A truck with work to go to isn't standing at a market when the day turns.`,
        `<b>A truck stop of your own.</b> Once businesses open, a company can build a truck stop on a site. It's a truck stop like any other, out of a crew's reach, and your own trucks park there free.`,
      ]),
      inLanes({ screen: "Truck", control: "Your dispatcher's card, Stop in a town at night, just under More rules" }, [
        p(`The switch is there today. While a truck is rolling, the game also shows where it plans to stop tonight.`),
      ]),

      h2("Fittings"),
      p(`Three ${term("fittings")} go on a truck, one of each, bought once and kept for the truck's life. Each takes its own share off a crew's odds against that truck, wherever it is.`),
      table(
        ["Fitting", "Price", "Takes off a crew's odds"],
        [
          [term("tracker", "Tracker"), fd(it.tracker.fd), pct(k.tracker)],
          [term("locks", "Locks"), fd(it.locks.fd), pct(k.locks)],
          [term("camera", "Camera"), fd(it.camera.fd), pct(k.camera)],
        ],
      ),
      bars(
        singles.map(([label, cut]) => ({ label, value: odds(cut), tone: cut === 0 ? ("bad" as const) : ("plain" as const), text: pct(odds(cut)) })),
        { max: L.baseOdds, caption: "A top crew's odds against one truck, the night it's in reach, with one fitting each." },
      ),
      p(`These odds are tuned before the season ships, and they will change.`),
      p(`${L.lessorTracker ? `Every truck the lessor leases out already carries the lessor's tracker, so a lessor's rig starts at the tracker's line above. ` : ""}A truck with all three fitted also reaches one of the Logbook's honest milestones, "a truck with every security slot fitted".`),
      julia(`Fittings are paid for once. A bad night is paid for every time it happens.`),

      h2("A security manager"),
      p(`A security manager watches the fleet, up to ${num(sec.span)} trucks each before they're stretched thin, and cuts the odds of any theft, a crew's or the game's own thieves', by up to ${pct(sec.theftCut)} at full strength. Like every manager they grow into the job week by week, toward their potential; they're paid ${fd(sec.payPerWeek[0])} to ${fd(sec.payPerWeek[1])} a week depending on who you hire, and they also trim your insurance premium by up to ${pct(sec.premiumCut)}.`),
      p(`A bare truck facing a top crew is at ${pct(odds(0))}; with a full-strength manager on the fleet, ${pct(odds(0, 1 - sec.theftCut))}.`),
      inLanes({ screen: "Staff", control: "the hall, by role" }, [p(`Security managers are hired from the hall like any manager. This one works today, against today's thieves.`)]),

      h2("Yard security"),
      p(`Your home market is where your trucks stand between jobs, and a truck standing there when the day turns is in a crew's reach. ${term("yard-security", "Yard security")} is for exactly that. It needs a yard of your own (a small yard is ${fd(cat.yardSmall.priceFd)} with a ${fd(cat.yardSmall.bondFd)} bond, at the catalogue's list), and each piece is bought once.`),
      table(
        ["Piece", "List price", "Weekly", "Takes off a crew's odds at home"],
        [
          ["Gate", fd(cat.yardGate.priceFd), Y.yardGate.weeklyFd > 0 ? fd(Y.yardGate.weeklyFd) : "none", pct(Y.yardGate.cut)],
          ["Cameras", fd(cat.yardCameras.priceFd), Y.yardCameras.weeklyFd > 0 ? fd(Y.yardCameras.weeklyFd) : "none", pct(Y.yardCameras.cut)],
          ["Lighting", fd(cat.yardLighting.priceFd), Y.yardLighting.weeklyFd > 0 ? fd(Y.yardLighting.weeklyFd) : "none", pct(Y.yardLighting.cut)],
          ["Guard", fd(cat.yardGuard.priceFd), Y.yardGuard.weeklyFd > 0 ? fd(Y.yardGuard.weeklyFd) : "none", pct(Y.yardGuard.cut)],
        ],
        "Catalogue prices move with the freight market, like every catalogue item, and sales tax applies.",
      ),
      list([
        `Each piece takes its own share off a crew's odds against a truck standing at home.`,
        `They count only at home. On the road, it's the truck's fittings and the security manager.`,
        `They also cut the game's own thieves' odds against trailers dropped in your yard.`,
        `The guard is the one piece with a weekly wage, ${fd(Y.yardGuard.weeklyFd)}, paid every week for as long as the company runs: once hired, the guard stays.`,
      ]),

      h2("Putting it together"),
      example({
        title: `Locks and a tracker on a fleet of ${fleet}`,
        lines: [
          { say: `Tracker, ${fd(it.tracker.fd)}, and locks, ${fd(it.locks.fd)}, per truck`, fig: fd(perTruck) },
          { say: `${fleet} trucks`, fig: `${fleet}`, op: "×" },
        ],
        result: { say: "Bought once", fig: fd(perTruck * fleet), op: "=" },
        note: `That's the whole bill: fittings are never charged again.`,
      }),
      h3("A plan by fleet size"),
      table(
        ["Fleet", "Start with", "Then"],
        [
          ["One or two trucks", "Keep them working rather than standing at a market, and the night rule on against today's thieves.", "Locks, then a tracker if it's your own truck (the lessor's already has one)."],
          ["A handful", "Locks and a tracker on every truck.", "A camera on the trucks that carry the valuable freight; a yard gate once you have a yard."],
          [`Ten or more`, "A security manager, who covers the whole fleet at once.", "Yard security for the trucks that stand at home; the guard if many do."],
        ],
      ),
      p(`The order matters more than the shopping list: how your trucks work first, because it costs nothing; then the fittings, because they're bought once; then the people and the yard, which cost every week or a lot at once.`),
      h3("What a hirer sees of all this"),
      p(`Nothing. A crew's hirer can't see your fittings, your manager or your yard. Your defences don't scare anyone off in advance; they just make the night go badly for whoever tries.`),

      h2("Common mistakes"),
      list([
        `<b>Securing the yard and forgetting the road.</b> Yard security only counts at home.`,
        `<b>Leaving trucks standing at a market between jobs.</b> At the day's turn they're in reach, and away from home there's no yard to help.`,
        `<b>Skipping the cheap fixes.</b> A set of locks, and trucks that don't stand around, beat most expensive answers.`,
        `<b>Hiring a security manager for one truck.</b> They're priced for a fleet. With one or two trucks, fittings do more per FD.`,
      ]),
      p(`Before this: ${link("when-youre-hit")}. Next: ${link("channel-19-and-bounties")}. Today's version of all this: ${link("cargo-theft-today")} and ${link("managers")}.`),
    ],
  });
};
