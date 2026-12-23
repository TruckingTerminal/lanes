import type { EconomyConfig } from "@lanes/config";
import { article, enginePay, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term, timeline } from "../../kit.js";

/**
 * O4, hot loads and teams (outline: E standingOrders, safety; C safety.hotLoads, labor; G hours). Written to the engine:
 * which loads are hot and at what premium (freight.ts makeHot: miles ≥ minMiles, odds share × equipmentShare[eq] ÷
 * freight.equipmentShare[eq], premium a draw in the range on the ceiling and Book now), the deadline (windows.ts openWindow:
 * the hot pace from the ready time, the dock times at their longest, the slack), who may book one (standingOrders.ts
 * canMakeHot; board.ts WALL.hot "A hot load needs a team."), the late pay (trips.ts deliver: lateKeepsPremium of the
 * premium, from the arrival with premiumFromArrival), the vetting floor and cargo value (freight.ts finish), and a team's
 * pay, skill and hours (world.ts syncTruck; safety.ts legalDrivingMin; trips.ts cycleLimitMin; labor.ts creditDriving).
 *
 * Under the live rest rule (hos.restHours) a solo's schedule can come close to the hot window on the shorter long hauls,
 * so this says the window is meant for a team and that the game books it only on one, never that a solo can't make it.
 */
export default (cfg: EconomyConfig) => {
  const hl = cfg.safety.hotLoads;
  const team = cfg.safety.hos.teamHours;
  const solo = cfg.hos.drivingHoursPerDay;
  const share = cfg.labor.driver.teamPayShare;
  const ops = cfg.equipmentOps;
  const humansOnly = cfg.population.humansOnly.enabled;
  const eqName = { van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" } as const;
  const odds = (eq: "van" | "reefer" | "flatbed") => (hl.share * hl.equipmentShare[eq]) / cfg.freight.equipmentShare[eq];
  const midPremium = (hl.premium[0] + hl.premium[1]) / 2;
  const lateFactor = (h: number) => (1 + hl.lateKeepsPremium * (h - 1)) / h;

  // Worked example (scenario): a long hot load on the interstate, paid at its reference before its premium.
  const loadMi = 1200;
  const driveH = loadMi / cfg.roads.routing.mph[0];
  // A reefer load (no flatbed securing), so the docks' longest is the loading's and the unloading's.
  const dwellMax = (cfg.dwell.loadMinutes[1] + cfg.dwell.unloadMinutes[1]) / 60;
  const fullDays = Math.max(0, Math.ceil(driveH / hl.hoursPerDay) - 1);
  const windowH = fullDays * cfg.hos.dutyDayHours + (driveH - fullDays * hl.hoursPerDay) + dwellMax + hl.slackMinutes / 60;
  const loadingH = cfg.dwell.loadMinutes[1] / 60;
  const breakH = cfg.hos.breakMinutes / 60;
  // The fuel stops on the way (fuel.stopEveryMi; none at the arrival itself).
  const fuelStops = cfg.fuel.stopEveryMi > 0 ? Math.max(0, Math.ceil(loadMi / cfg.fuel.stopEveryMi) - 1) : 0;
  const fuelStopsH = (fuelStops * cfg.fuel.stopMinutes) / 60;
  const teamArrive = loadingH + driveH + (driveH > cfg.hos.breakAfterHours ? breakH : 0) + fuelStopsH;
  // The load's pay before the premium: a reefer out of an even market, as the engine prices it in a new world (kit.ts enginePay).
  const baseRate = enginePay(cfg).board({ miles: loadMi, eq: "reefer" }).ref;
  const basePay = loadMi * baseRate;
  const hotPay = basePay * midPremium;
  const latePay = hotPay * lateFactor(midPremium);

  // Team pay (scenario): two drivers at the middle of the market's pay range, at a wage index of 1.
  const midDriver = (cfg.labor.driver.payPerMile[0] + cfg.labor.driver.payPerMile[1]) / 2;
  const teamPerMile = 2 * midDriver * share;

  return article({
    id: "hot-loads-and-teams",
    section: "trucks",
    title: "Hot loads and teams",
    summary: "What a hot load is, what it pays and what happens if it's late, and why it takes a team truck to carry one.",
    level: "game",
    body: [
      p(`Most freight can wait a day. Some can't. A factory line about to stop for want of a part, a store promised a delivery, a shipment that missed its first truck: these go out as rush freight, at a price that makes a carrier pay attention. LANES calls them ${term("hot-load", "hot loads")}.`),
      fromZero(
        [
          p(`In real trucking, rush or "expedited" freight pays well because it's hard: the truck has to keep moving almost around the clock. One driver can't do that legally; the ${term("hours-of-service")} rules make a solo driver stop and rest. So expedited carriers run <i>teams</i>: two drivers in one truck, one driving while the other sleeps in the <i>sleeper berth</i>.`),
          p(`A team truck can cover close to twice the miles in a day. The catch is the payroll: two drivers to pay, and two people who have to get along in a space the size of a walk-in closet for weeks at a time.`),
        ],
        "Rush freight, from zero",
      ),

      h2("Which loads are hot"),
      p(`Only long hauls can be hot: loads of ${mi(hl.minMiles)} or more. About ${pct(hl.share)} of those are posted hot, but not evenly across trailers: cold freight is the likeliest to be in a hurry.`),
      table(
        ["Trailer", "Share of its long loads that are hot"],
        (["van", "reefer", "flatbed"] as const).map((eq) => [eqName[eq], pct(odds(eq), 1)]),
        "Among loads of the minimum length or more, by trailer.",
      ),
      p(humansOnly
        ? `Shippers post them, directly or through a player's brokerage, like the rest of their freight.`
        : `Shippers and brokers post them, like the rest of their freight.`),

      h2("What a hot load pays"),
      p(`A hot load's prices are lifted by its premium, a figure from ×${num(hl.premium[0], 1)} to ×${num(hl.premium[1], 1)} set when it's posted: the most its poster will pay and its Book now price both rise by it.`),
      h3("Late"),
      p(`The premium pays for speed, and only speed. ${hl.premiumFromArrival ? "A hot load whose truck reaches the receiver" : "A hot load delivered"} after its deadline keeps only ${pct(hl.lateKeepsPremium)} of its premium: the base pay, plus half the extra. And it counts as late like any other load, late claim and all (${link("delivery-windows")}).`),
      h3("Who may carry one"),
      list([
        `<b>A team truck.</b> In LANES a truck with one driver can't book a hot load while your company runs legal hours: the board says "A hot load needs a team."`,
        `<b>A vetted company.</b> Hot loads are at least standard-vetted: your authority must be at least ${num(cfg.fraud.vetting.standard.minAuthorityDays)} days old, with no open cargo claim and no unsatisfactory safety rating (${link("vetting")}).`,
        `<b>More to lose.</b> A hot load's cargo is worth more than the same goods on an ordinary load, so a theft or a claim on one costs more (${link("cargo-theft-today")}).`,
      ]),

      h2("The window"),
      p(`An ordinary load's deadline assumes ${hours(solo)} of driving a day. A hot load's assumes ${hours(hl.hoursPerDay)} a day, counted from the moment the load is ready, plus the longest the docks could take and only ${hours(hl.slackMinutes / 60)} of slack. It's a pace meant for a team. Arrive at the pickup late and the clock has already been running.`),
      example({
        title: `A ${mi(loadMi)} hot reefer load on the interstate`,
        lines: [
          { say: `Driving time on the route`, fig: hours(driveH, 1) },
          { say: `The window, from ready: the drive at ${num(hl.hoursPerDay)} hours a day, the docks at their longest, the slack`, fig: hours(windowH, 1) },
          { say: `A team: loading, then straight through${driveH > cfg.hos.breakAfterHours ? `, with one ${num(cfg.hos.breakMinutes)}-minute break` : ""}${fuelStops > 0 ? ` and ${num(fuelStops)} ${fuelStops === 1 ? "fuel stop" : "fuel stops"} of ${num(cfg.fuel.stopMinutes)} minutes` : ""}`, fig: `about ${hours(teamArrive, 0)}` },
        ],
        result: { say: `The team reaches the receiver with time in hand`, fig: `about ${hours(windowH - teamArrive, 0)} spare`, op: "=" },
        note: `${driveH <= team ? `A team truck can drive ${hours(team)} before its rest, so this whole run fits in one stretch. ` : `A team truck drives ${hours(team)} before its rest. `}The spare time is what a breakdown (${hours(cfg.breakdowns.delayHours[0])} or more) eats first.`,
      }),
      timeline(
        [
          { at: 0, label: "Ready at the shipper" },
          { at: Math.round(loadingH), label: "Loaded, rolling" },
          { at: Math.round(teamArrive), label: "The team arrives", tone: "good" },
          { at: Math.round(windowH), label: "Deadline", tone: "warn" },
        ],
        { from: 0, to: Math.ceil(windowH) + 2, unit: (h) => `${h} h`, caption: `The ${mi(loadMi)} example, in hours from when the load is ready.` },
      ),
      example({
        title: `What the premium is worth on that load`,
        lines: [
          { say: `${mi(loadMi)} at an even market's reefer reference of ${perMile(baseRate)}`, fig: fd(basePay) },
          { say: `Hot, at a middling premium of ×${num(midPremium, 1)}`, fig: fd(hotPay) },
          { say: `The same load delivered late: the base plus ${pct(hl.lateKeepsPremium)} of the extra`, fig: fd(latePay) },
        ],
        note: `The reference is an even market's, at the rate level a new world opens with; real rates move with the market, the season and the lane (${link("how-rates-are-set")}). A late hot load still pays more than an ordinary one, but you've given up ${fd(hotPay - latePay)} and put a mark on your record.`,
      }),

      h2("Teams"),
      p(`A team is a truck with a second driver, the ${term("co-driver")}. Seat one on a truck that already has a driver and it runs as a team:`),
      table(
        ["", "One driver", "A team"],
        [
          [`Driving before the rest`, hours(solo), hours(team)],
          [`The weekly clock`, hours(cfg.hos.cycleHours), hours(cfg.hos.cycleHours * 2)],
          [`Pay per mile`, `the driver's rate`, `${pct(share)} of each driver's rate, both paid`],
          [`Skill on the road`, `the driver's`, `the average of the two`],
          [`Hot loads`, `no (on legal hours)`, `yes`],
        ],
      ),
      p(`Each driver of a team earns ${pct(share)} of their rate on every mile, so a team costs about ${pct(share * 2 - 1)} more per mile than one driver at the same rate, and covers close to twice the ground in a day. Each driver's fatigue counts half the truck's driving, and the team rests together when the truck stops.`),
      example({
        title: `What a team costs to run`,
        lines: [
          { say: `One driver at the middle of the market's pay`, fig: perMile(midDriver) },
          { say: `A team of two such drivers: ${pct(share)} of each rate, each`, fig: perMile(teamPerMile) },
        ],
        result: { say: `The team's extra cost per mile`, fig: perMile(teamPerMile - midDriver), op: "=" },
        note: `Market pay moves with skill and with the wage index (${link("drivers")}). The extra cost is per mile; the extra miles a day are what pay for it.`,
      }),
      p(`Teams aren't only for hot loads. Any long haul goes faster with one, and a truck that finishes sooner books its next load sooner. Whether that's worth the second wage depends on how long your lanes are and how often a hot load comes your way.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's row and sheet" }, [
        p(`A hot load says <b>hot</b> beside its cargo value. Its deadline is in its window like any load's (<b>Deliver by</b>). On a truck with one driver, its row is shut with the reason: a hot load needs a team.`),
      ]),
      inLanes({ screen: "More › Staff", control: "a driver's card › Pay, seat, let go" }, [
        p(`Seat a driver on a truck that already has one, at a hub, as its co-driver. The note says "Co-driver seated: the truck runs as a team." The same card takes the co-driver off again.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>A team pays when its truck stays busy on long hauls.</b> On short lanes the second driver mostly rides along.`,
        `<b>Take a hot load only with time in hand.</b> The premium is lost on the first breakdown that pushes you past the deadline.`,
        `<b>Pair drivers you trust.</b> The team drives at its average skill: a rookie beside a veteran drives like neither.`,
        `<b>Watch reefer freight.</b> Cold loads are the likeliest to be hot; a reefer team is the natural fit.`,
      ]),
      h2("Common mistakes"),
      list([
        `Counting the hot window from pickup. It runs from when the load is ready.`,
        `Booking a hot load far from the truck. The empty miles to the pickup come out of the same clock.`,
        `Running a team on short lanes and wondering where the money went.`,
      ]),
      julia(`Two drivers, one cab, twenty-two hours a day. If they're still speaking at the end of the week, give them both a raise.`),
      h2("Read next"),
      list([
        `Before this: ${link("roads-tolls-weather")}. The hours themselves: ${link("hours-and-nights")}.`,
        `After this: ${link("wear-and-repair")}.`,
        `Related: ${link("drivers")}, ${link("delivery-windows")}, ${link("vetting")}, ${link("how-you-run")}.`,
      ]),
    ],
  });
};
