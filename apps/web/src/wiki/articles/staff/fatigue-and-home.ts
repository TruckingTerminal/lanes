import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * P2, fatigue and home (outline: E labor, safety; C fatigue, labor.busHome, labor.driver.perDiemFd; the Guide's home-time
 * page is the stand-in this replaces). Written to the engine: the daily round (labor.ts dailyDrivers: a day off at home,
 * the days out, the long days and their streak, the weeks on the road, the daily recovery, the banked reserve, the tired
 * notice, the mood), what fatigue does (safety.ts crashMultiplier: 1 + crashMult × fatigue; mphFor: the pace), a team's
 * halves (labor.ts creditDriving), home within the home radius (labor.ts standingAtHome, map.nearbyRadiusMi), days off
 * (labor.ts startHomeTime: the home-time order's days, else resetDays), per diem, and the bus home (labor.ts busHome,
 * busRide). The home rule the dispatcher follows is D's (home-time-rules); this links there.
 */
export default (cfg: EconomyConfig) => {
  const f = cfg.fatigue;
  const bus = cfg.labor.busHome;
  const perDiem = cfg.labor.driver.perDiemFd;
  const radius = cfg.map.nearbyRadiusMi;

  // Worked example 1 (scenario): a driver who never goes home, driving a full legal week (the weekly clock in equal days)
  // and taking the restart day on the road, from the day they leave home.
  const weekDays = 7;
  const perDay = cfg.hos.cycleHours / weekDays;
  const sim = (days: number) => {
    let fat = 0;
    let away = 0;
    let streak = 0;
    const out: number[] = [];
    for (let day = 1; day <= days; day++) {
      const hours = day % (weekDays + 1) === 0 ? 0 : perDay;
      away++;
      let acc = 0;
      if (hours > f.longDayHours) {
        acc += f.perHourOver * (hours - f.longDayHours) * (1 + f.consecutiveMult * Math.min(streak, f.consecutiveCap));
        streak++;
      } else streak = 0;
      if (away > f.roadDays) acc += f.roadPerDay * (1 + (away - f.roadDays) / f.roadDays);
      fat = Math.min(1, Math.max(0, fat + acc - (hours === 0 ? f.restDayOnRoad : f.recoverPerDay)));
      out.push(fat);
    }
    return out;
  };
  const run = sim(70);
  const firstAt = (x: number) => run.findIndex((v) => v >= x) + 1;
  const tiringDay = firstAt(f.tiredAt / 2);
  const tiredDay = firstAt(f.tiredAt);
  const marks = [14, 21, 28, 35, 42].filter((d) => d <= run.length);

  // Worked example 2 (scenario): a long day's cost, one 13-hour day after a streak of long days.
  const longH = 13;
  const longFirst = f.perHourOver * (longH - f.longDayHours);
  const longStreak = longFirst * (1 + f.consecutiveMult * f.consecutiveCap);
  // Worked example 3 (scenario): the bus home from 800 and from 1,600 miles.
  const fare = (miles: number) => perDiem * (bus.fareDays + miles / bus.miPerDay);

  return article({
    id: "fatigue-and-home",
    section: "staff",
    title: "Fatigue and home",
    summary: "How drivers get tired on the road, what a tired driver costs you, and how days off at home fix that.",
    level: "game",
    body: [
      p(`A driver isn't a machine, even in a game about machines. Weeks away from home and long days behind the wheel wear a person down, and a worn-down driver is slower and far more likely to crash. In LANES that's ${term("fatigue")}, and the cure is the same as in real life: time at home.`),
      fromZero(
        [
          p(`Long-haul drivers live in their trucks for days or weeks at a time, sleeping in the cab, eating at truck stops. The hours-of-service rules limit each day's driving, but they can't stop the weeks from adding up. Carriers that hold on to their drivers usually promise them regular time at home, and they keep that promise.`),
          p(`Drivers away from home also get <i>per diem</i>: a daily allowance for meals and the costs of the road.`),
        ],
        "Life on the road, from zero",
      ),

      h2("How fatigue builds"),
      p(`Fatigue runs from 0 (fresh) to 100% (exhausted). Two things make it build up:`),
      list([
        `<b>Weeks on the road.</b> After ${num(f.roadDays)} days away from home, every extra day adds fatigue, and it builds faster the longer the trip lasts. By ${num(f.roadDays * 2)} days out, each day adds about twice what it did at first.`,
        `<b>Long days.</b> Driving more than ${num(f.longDayHours)} hours in a day adds fatigue for every hour over. A streak of long days makes each one count more, up to ×${num(1 + f.consecutiveMult * f.consecutiveCap, 1)} after ${num(f.consecutiveCap)} in a row.`,
      ]),
      p(`Fatigue also drops a little every day: by ${pct(f.recoverPerDay)} on a working day and by ${pct(f.restDayOnRoad)} on a day the truck doesn't move.`),
      ...(cfg.hos.drivingHoursPerDay > f.longDayHours
        ? [p(`A full legal day is ${num(cfg.hos.drivingHoursPerDay)} hours of driving, so full days count as long days. One or two hardly matter, but a string of them adds up.`)]
        : []),
      example({
        title: `A driver who never goes home: about ${num(perDay, 0)} hours a day for a week, a day off on the road, then the same again`,
        lines: [
          ...marks.map((d) => ({ say: `${num(d)} days out`, fig: pct(run[d - 1]!) })),
        ],
        result: { say: `Tiring from day ${num(tiringDay)}, tired from day ${num(tiredDay)}`, fig: tiredDay > 0 ? `day ${num(tiredDay)}` : "never", op: "=" },
        note: `Three weeks out costs nothing. It's the fourth and fifth that hurt.`,
      }),
      example({
        title: `A ${num(longH)}-hour day`,
        lines: [
          { say: `On its own`, fig: pct(longFirst, 0) },
          { say: `After ${num(f.consecutiveCap)} long days in a row`, fig: pct(longStreak, 0) },
        ],
        note: `You only see days like that at a company that runs its drivers past the legal limit (${link("how-you-run")}).`,
      }),
      h3("Teams"),
      p(`On a team truck, two drivers share the driving, and each one is counted for half of it. That means the truck can run up to ${num(2 * f.longDayHours)} hours in a day before either driver has a long day (${link("hot-loads-and-teams")}).`),

      h2("What a tired driver costs"),
      table(
        ["Fatigue", "Crash odds", "Speed"],
        [0, f.tiredAt / 2, f.tiredAt, 1].map((x) => [pct(x), `×${num(1 + f.crashMult * x, 2)}`, `−${pct(f.paceLoss * x, 0)}`]),
        "Compared with the same driver when they're fresh.",
      ),
      list([
        `At ${pct(f.tiredAt)}, you get a notice that the driver is running tired. It shows how many days they've been out and any streak of long days.`,
        `When fatigue is over half, the driver's mood drops a little every day, and unhappy drivers quit (${link("drivers")}).`,
        `A slower driver delivers later, so a tired crew can miss a tight window.`,
      ]),

      h2("Home"),
      p(`A driver is home when their truck is within ${mi(radius)} of your home hub at the end of the day. That resets their days out to zero, and you don't owe any per diem.`),
      h3("Days off"),
      p(`A day at home without driving is a ${term("day-off")}, and days off are what clear fatigue:`),
      list([
        `Each day off takes ${pct(f.recoverAtHome)} off their fatigue.`,
        `${num(f.resetDays)} days off in a row clear it completely.`,
        `Each day off after the first ${num(f.resetDays)} builds up a reserve. It soaks up fatigue on the next trip before it shows, up to ${num(f.bufferMax / f.bufferPerExtraDay)} extra days' worth.`,
      ]),
      p(`While a truck's drivers are on days off, your dispatcher leaves the truck alone. The day they drive home isn't a day off. Their days off start the next morning.`),
      h3("Getting them home"),
      list([
        `<b>Send home:</b> the truck runs home empty now for its days off, or runs home and keeps working from there. If the truck is already moving, it becomes <b>Head home after this load</b>.`,
        `<b>The home rule:</b> your dispatcher can bring a driver home after a set number of days out, with a load toward home or empty (${link("home-time-rules")}).`,
        `If a driver has a load booked when they're due home, they haul it first. The days off start when they're home with nothing booked.`,
      ]),
      ...(bus.enabled
        ? [
            h3("The bus home"),
            p(`If a driver is left without a truck away from home (because you sold it, scrapped it or gave it to someone else), they take the bus home after ${num(bus.waitDays)} ${bus.waitDays === 1 ? "day" : "days"}, and you pay for it. The bus covers ${mi(bus.miPerDay)} a day. The fare is ${num(bus.fareDays)} day's per diem, plus a day's per diem for every day on the bus.`),
            example({
              title: `The bus home`,
              lines: [
                { say: `From ${mi(800)} away`, fig: `${fd(fare(800))} · ${num(Math.ceil(800 / bus.miPerDay))} day` },
                { say: `From ${mi(1600)} away`, fig: `${fd(fare(1600))} · ${num(Math.ceil(1600 / bus.miPerDay))} days` },
              ],
              note: `The days on the bus are days away, not rest.`,
            }),
          ]
        : []),

      h2("What it costs to keep drivers out"),
      p(`A driver away from home costs ${fd(perDiem)} a day in per diem whenever their truck sits there for a full day. That's small compared with the crash risk of a tired driver, or the cost of an empty seat when a driver quits.`),

      h2("Where it is in the game"),
      inLanes({ screen: "More › Staff", control: "a driver's card" }, [
        p(`<b>Fresh</b> is the fatigue bar. It's full when the driver is rested. Next to it, you'll see how many days they've been out, or <b>home</b>. <b>Tiring</b> and <b>Tired</b> warn you in words.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Send home" }, [
        p(`You can choose <b>Run home now for</b> the days off, or <b>Run home now, then keep working</b>. On a moving truck, you'll see <b>Head home after this load</b>. A truck that's due home says so on its card.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Plan home time before it's needed.</b> When a driver has been out for three weeks, it's time to look for a load toward home.`,
        `<b>Give the full ${num(f.resetDays)} days.</b> Fewer days leave some fatigue behind, and a few extra build up a reserve for the next trip.`,
        `<b>Watch for Tiring.</b> It's the warning before the expensive part.`,
        `<b>Use teams for long hauls,</b> not long days.`,
      ]),
      h2("Common mistakes"),
      list([
        `Calling a driver home for two days and expecting them fresh.`,
        `Keeping a tired driver on a hot load.`,
        `Forgetting that days on the bus are days away.`,
      ]),
      julia(`Five days at home and they come back like new. I've asked about getting the same deal for myself.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Fatigue is one figure. The game doesn't track sleep, nights and the body clock separately.`,
        `Home is the area around your home hub. Drivers don't live anywhere else.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("drivers")}. The hours themselves: ${link("hours-and-nights")}.`,
        `After this: ${link("dispatchers")}.`,
        `Related: ${link("home-time-rules")}, ${link("crashes")}, ${link("hot-loads-and-teams")}, ${link("hiring-and-keeping")}.`,
      ]),
    ],
  });
};
