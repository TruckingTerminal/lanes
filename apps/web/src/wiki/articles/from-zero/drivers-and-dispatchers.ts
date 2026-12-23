import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, stack, table, term } from "../../kit.js";

/** Z13: the people who move the freight: how drivers are paid and kept, what a dispatcher does, and how LANES staffs a carrier. */
export default (cfg: EconomyConfig) => {
  const lab = cfg.labor;
  const drv = lab.driver;
  const dsp = lab.dispatcher;
  const lerp = (a: number, b: number, s: number) => a + (b - a) * s;
  const mid = 0.5; // a three-star driver: halfway up the skill range
  const rate = lerp(drv.payPerMile[0], drv.payPerMile[1], mid);
  const soloMiles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const teamMiles = cfg.safety.hos.teamHours * cfg.hos.avgMph;
  const soloDay = soloMiles * rate;
  const teamPerMile = 2 * drv.teamPayShare * rate;
  const teamDay = teamMiles * teamPerMile;
  const dspSpan = dsp.span[0] === dsp.span[1] ? `${dsp.span[0]}` : `${dsp.span[0]}–${dsp.span[1]}`;

  return article({
    id: "drivers-and-dispatchers",
    section: "from-zero",
    title: "Drivers and dispatchers",
    summary: "Who drives and who decides where: how drivers are paid, why home time matters, why people quit, what a dispatcher does all day, and how LANES staffs a company.",
    level: "basics",
    body: [
      p(`A truck is a very expensive chair until somebody sits in it. Trucking is a people business wearing a machinery costume: the driver moves the freight, the dispatcher decides which freight, and most of a carrier's troubles start when either of them is tired, underpaid or gone.`),
      fromZero(
        [
          p(`A long-haul driver lives in the truck for weeks at a time: sleeps in the cab, eats at truck stops, showers where they can. The dispatcher sits at a desk, often hundreds of miles away, juggling a board of trucks and loads and phone calls. They talk all day. The good pairs are like a pilot and a control tower who've learned to finish each other's sentences.`),
        ],
        "The cab and the desk",
      ),
      h2("Drivers"),
      h3("Who they are"),
      p(`To drive a tractor-trailer you need a ${term("cdl")}, a commercial driver's licence for combination vehicles, plus a medical card and a clean enough record that an insurer will cover you. Drivers come in a few kinds: <b>long-haul</b> (out for weeks, the whole country), <b>regional</b> (a few states, home most weekends) and <b>local</b> (home every night). An ${term("owner-operator")} owns their own truck and either runs their own authority or leases onto a bigger carrier.`),
      h3("How they're paid"),
      p(`Most long-haul drivers are paid by the mile: so many cents for every mile driven. A driver who sits at a dock for six hours earns nothing for those hours unless the carrier pays extra, which is why drivers care about docks almost as much as carriers do. Experience pays more. A carrier often also pays something for a night stuck away from home, a ${term("layover")}, and many drivers get a ${term("per-diem")} for meals and incidentals on the road.`),
      p(`Two drivers can share one truck as a team: one drives while the other sleeps, so the truck rolls nearly around the clock. Teams split a per-mile rate and are how the fastest freight gets across the country legally (${link("hours-of-service")}).`),
      h3("Home time and turnover"),
      p(`Weeks on the road wear people down. Home time, the days a driver spends at home between runs, is as much a part of the job offer as pay. Carriers that bring drivers home when promised keep them; the ones that don't, don't. Driver turnover at big long-haul fleets has long been famously high, and every driver who leaves takes the cost of recruiting and training their replacement with them.`),
      julia(`I knew a driver who quit over a missed birthday and came back over a pay raise. Both were the right call. Drivers can count, and so can their families.`),
      h2("Dispatchers"),
      p(`A ${term("dispatcher")} finds loads for the trucks and tells each driver where to go next. Behind that one sentence sit a hundred small decisions: which load pays best once the empty miles are counted, which truck can make the appointment, which driver is due home, which shipper is worth keeping happy even on a thin week. In bigger fleets the job splits in two: a load planner matches trucks and freight, and a driver manager looks after the people.`),
      p(`A dispatcher has a span: how many trucks they can run well at once. Past it, decisions get slower and worse. A great dispatcher is worth a lot of money; a bad one can sink a profitable fleet one cheap load at a time.`),
      h2("How LANES does it"),
      h3("You, at the start"),
      p(`You start as an owner-operator: you drive your first truck yourself, at a fixed owner's draw of ${perMile(lab.owner.driverPayPerMile)}${lab.owner.drawStays ? `, which stays with your company (it's your own pay) but is still counted in every break-even so you don't bid your own labor away` : ""}. You never quit on yourself. You also dispatch: you run up to ${num(lab.owner.span)} trucks yourself, and your own dispatching skill grows as you book loads.`),
      h3("Hired drivers"),
      p(`Every other seat is a hire, from a shared pool of people with skill, potential, a record and a price. Market pay runs from ${perMile(drv.payPerMile[0])} for a beginner to ${perMile(drv.payPerMile[1])} for the best, times a wage index that rises to ×${lab.wageIndex.range[1]} when the pool of unemployed drivers runs thin and falls to ×${lab.wageIndex.range[0]} when it's deep. Skill moves fuel economy, maintenance, speed and crash odds, and drivers grow into their potential with miles (${link("drivers")}).`),
      list([
        `<b>Teams.</b> Seat a co-driver and the truck drives ${num(cfg.safety.hos.teamHours)} hours a day legally. Each driver earns ${pct(drv.teamPayShare)} of their rate on every mile.`,
        `<b>Layovers.</b> Once a truck has sat idle a full day away from your home market, every day it goes on sitting there costs ${fd(drv.perDiemFd)} of per diem for each of its drivers: the hotel, the parking, the meals. A sleeper cab fitted to the truck halves it. On the road, wages cover it.`,
        `<b>Fatigue.</b> Past ${days(cfg.fatigue.roadDays)} in a row away from home, a driver's fatigue builds every day; ${days(cfg.fatigue.resetDays)} off at home resets it. Fatigue raises crash odds, slows the truck and wears morale (${link("fatigue-and-home")}).`,
        `<b>Morale and quitting.</b> Morale follows pay against the market, tenure, the truck's condition, your safety rating, whether you have them run illegal hours or speed, and how tired they are. Unhappy people quit, and anyone working for you can be hired away by a better offer unless you match it.${lab.payFloorShareOfMarket > 0 ? ` Nobody may be paid less than ${pct(lab.payFloorShareOfMarket)} of their market rate.` : ""}`,
      ]),
      example({
        title: "What a three-star driver costs",
        lines: [
          { say: `Market pay, halfway up the range`, fig: perMile(rate) },
          { say: `A legal solo day: ${mi(soloMiles)}`, fig: fd(soloDay), op: "=" },
          { say: `A team of two such drivers, per mile: ${pct(drv.teamPayShare)} of the rate each`, fig: perMile(teamPerMile) },
          { say: `A legal team day: ${mi(teamMiles)}`, fig: fd(teamDay), op: "=" },
        ],
        note: `At the market's usual wage index. The team costs ${pct(teamPerMile / rate - 1)} more a mile and covers twice the ground or more. A day stuck idle away from home adds ${fd(drv.perDiemFd)} of per diem a driver on top.`,
      }),
      stack(
        [
          { label: "Solo day", value: soloDay, tone: "accent" },
          { label: "Team's extra", value: teamDay - soloDay, tone: "sun" },
        ],
        { unit: (x) => fd(x), caption: "A team day against a solo day, in wages." },
      ),
      h3("Dispatchers"),
      p(`Your dispatcher in LANES runs your standing orders: the rules it bids and books by for every idle truck you don't handle by hand. Past your own ${num(lab.owner.span)} trucks you hire dispatchers, each running up to ${dspSpan} trucks, quoted at ${fd(dsp.payPerWeek[0])}–${fd(dsp.payPerWeek[1])} a week for a full span and billed for the trucks they actually run. ${cfg.dispatcher.limits.enabled ? "Yours reads your costs exactly; skill sets how much of the empty run out it prices in and how far ahead it looks." : `A green one misjudges costs by about ${pct(dsp.noise[0])}; the best by about ${pct(dsp.noise[1], 1)}.`} They learn with every load, and so do you.`),
      p(`You can always out-bid them by hand: you see the same board and more. ${link("you-vs-your-dispatcher")} explains why, and ${link("standing-orders")} the rules it follows.`),
      table(
        ["Real world", "LANES"],
        [
          ["A CDL and a medical card", "Every driver in the pool can drive"],
          ["Cents per mile, plus extras", "A rate per mile by skill, times the wage index"],
          ["Per diem for meals", `A layover cost of ${fd(drv.perDiemFd)} a driver a day for a truck left idle away from home`],
          ["Turnover", "Morale, quitting and poaching"],
          ["Load planner and driver manager", "One dispatcher, and managers for bigger fleets"],
        ],
      ),
      h2("What it means for your decisions"),
      list([
        `<b>Pay at the market or above.</b> Underpaid people leave, and the ones who leave first are the good ones with offers.`,
        `<b>Bring them home.</b> A home-time rule on your dispatcher keeps fatigue down and morale up.`,
        `<b>Hire a dispatcher before you need one.</b> Past your span, some idle trucks simply sit out each round.`,
        `<b>A skilled driver pays for themselves</b> in fuel, repairs and fewer crashes.`,
      ]),
      h2("Common mistakes"),
      list([
        `Hiring the cheapest driver in the pool for your newest truck.`,
        `Leaving a truck idle far from home for days: the per diem adds up.`,
        `Ignoring a Match button on a person's page in Staff: someone is trying to hire them away.`,
      ]),
      julia(`The best fleets I ever saw were run by people who knew their drivers' kids' names. It isn't a rule in LANES. It's just good advice.`, "proud"),
      inLanes({ screen: "Staff tab", control: "your people, the pool, auto-staff" }, [
        p(`Staff lists everyone you employ, their pay, skill, morale and fatigue, the pool to hire from, and offers to match. Your dispatcher's rules are on the Truck tab, under Dispatcher.`),
        p(`<b>What LANES keeps:</b> per-mile pay by skill, teams, layovers, fatigue, home time, morale, quitting and poaching, dispatchers with a span. <b>What it simplifies:</b> no licences, medical cards or training, one pay scale, and the dispatcher's job rolled into one role. <b>Read next:</b> ${link("drivers")}, ${link("dispatchers")}, ${link("hiring-and-keeping")}.`),
      ]),
      p(`Before this: ${link("seasons-and-cycles")}. After it: ${link("how-carriers-grow-and-fail")}.`),
    ],
  });
};
