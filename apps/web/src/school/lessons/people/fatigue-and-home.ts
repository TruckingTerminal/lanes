import { ask, fig, go, lesson, right, say, show, truckIs, worked, wrong } from "../../kit.js";

/** Crash odds against the same driver fresh, at a fatigue share: "×1.50". */
const times = (x: number): string => `×${x.toFixed(2)}`;

/** 5.3: keep drivers rested. How fatigue builds, what it costs, home and days off, per diem and the bus. */
export const FATIGUE_AND_HOME = lesson({
  id: "fatigue-and-home",
  course: "people",
  title: "Fatigue and home",
  aim: "Spot a driver who's getting tired, and get them home for the days off that fix it.",
  minutes: 5,
  wiki: "fatigue-and-home",
  steps: [
    say("Drivers aren't machines, even in a game about machines. Weeks away and long days wear a person down, and a worn-down driver is slower and more likely to crash. The cure is an old one: time at home.", {
      mood: "wave",
      picture: worked(
        [
          { label: "Fresh", value: () => times(1), tone: "good" },
          { label: (x) => `Fatigue ${fig.pct(x.cfg.fatigue.tiredAt)}: tired`, value: (x) => times(1 + x.cfg.fatigue.crashMult * x.cfg.fatigue.tiredAt), tone: "bad" },
          { label: "Fatigue 100%", value: (x) => times(1 + x.cfg.fatigue.crashMult), tone: "bad" },
        ],
        undefined,
        "Crash odds vs. the same driver when fresh",
      ),
    }),
    say((x) => {
      const f = x.cfg.fatigue;
      return `Fatigue builds in two ways. After ${f.roadDays} days away from home, every extra day adds some, and it adds up faster the longer they're out. Any day with more than ${f.longDayHours} hours of driving also adds some for each hour over. A little wears off each working day, but time at home is what clears it.`;
    }),
    show("person.open", "On Staff, a driver's card shows a word when fatigue starts to matter: Tiring first, then Tired, with the number next to it. Tap the card to open their page. It shows a Fresh bar, which is full when they're rested, and how many days they've been out.", {
      open: go.to("person.open"),
      notHere: "This would be a hired driver's card on Staff, and behind it their page, with a Fresh bar and their days out. You haven't hired anyone yet, so there's no card to read. You get tired too, by the way.",
      mood: "point",
    }),
    say((x) => {
      const f = x.cfg.fatigue;
      return `A driver is home when the truck ends the day within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of your home city. A day there without driving is a day off. Each one takes ${fig.pct(f.recoverAtHome)} off their fatigue, and ${f.resetDays} in a row clear it completely. Your dispatcher leaves the truck alone while they're off.`;
    }),
    show(["truck.afterHomeDays", "truck.runHomeDays", "truck.homeFold"], "The truck's card has a Home time section. A working truck can head home after this load. An idle truck that's away from home can run home now for days off, and you'll see what the run costs. Both ask once before anything happens.", {
      open: go.truck(truckIs.any, "truck.homeFold"),
      notHere: "Home time shows on a truck that's working or away from home. Yours is idle at home, or has no driver yet, so there's nowhere to send it. Once a truck is out on a load, take this step again.",
    }),
    say((x) => {
      const d = x.cfg.labor.driver.perDiemFd;
      const bus = x.cfg.labor.busHome;
      const busLine = bus.enabled ? ` If a driver is away from home without a truck, they take the bus home after ${bus.waitDays} ${bus.waitDays === 1 ? "day" : "days"}, at your cost. Days on the bus count as days away, not rest.` : "";
      return `Being away costs a little too. For every full day a truck sits idle out there, you pay ${fig.fd(d)} FD in per diem, mostly meals and a shower.${busLine}`;
    }),
    show("staff.send", "If one of your drivers has no truck, they can ride the bus to one that needs them. Send by bus shows the fare and the time before you press it. They take the seat when they arrive.", {
      open: go.to("staff.send"),
      notHere: "Send by bus shows when one of your drivers has no truck and one of your trucks sits empty in another city. Nobody's stranded today. That's the good news.",
    }),
    ask((x) => `One of your drivers has been out ${x.cfg.fatigue.roadDays + 7} days, and their card says Tiring. What now?`, [
      right("Get them home for enough days off in a row.", (x) => `Yes. ${x.cfg.fatigue.resetDays} days in a row at home clear fatigue completely, and it's even better if they haul a load toward home on the way.`),
      wrong("Keep them going. Being tired only makes them slower.", "They're slower, but they're also more likely to crash, and their mood slips every day they run tired. This is the warning you get before it gets expensive."),
      wrong("Two days at home, then back out.", (x) => `That's better than nothing, but they'd still be carrying some fatigue. It takes ${x.cfg.fatigue.resetDays} in a row to clear it all.`),
    ]),
    say((x) => `${x.cfg.fatigue.resetDays} days at home and they come back like new. I've asked for the same deal myself.`, { mood: "laugh" }),
  ],
});
