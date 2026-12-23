import { ask, fig, go, lesson, right, say, show, truckIs, worked, wrong } from "../../kit.js";

/** Crash odds against the same driver fresh, at a fatigue share: "×1.50". */
const times = (x: number): string => `×${x.toFixed(2)}`;

/** 5.3: keep drivers rested. How fatigue builds, what it costs, home and days off, per diem and the bus. */
export const FATIGUE_AND_HOME = lesson({
  id: "fatigue-and-home",
  course: "people",
  title: "Fatigue and home",
  aim: "Spot a driver running tired, and get them home for the days off that put them right.",
  minutes: 5,
  wiki: "fatigue-and-home",
  steps: [
    say("Drivers aren't machines, even in a game about machines. Weeks away and long days wear a person down, and a worn-down driver is slower and more likely to crash. The cure is the old one: time at home.", {
      mood: "wave",
      picture: worked(
        [
          { label: "Fresh", value: () => times(1), tone: "good" },
          { label: (x) => `Fatigue ${fig.pct(x.cfg.fatigue.tiredAt)}: tired`, value: (x) => times(1 + x.cfg.fatigue.crashMult * x.cfg.fatigue.tiredAt), tone: "bad" },
          { label: "Fatigue 100%", value: (x) => times(1 + x.cfg.fatigue.crashMult), tone: "bad" },
        ],
        undefined,
        "Crash odds against the same driver fresh",
      ),
    }),
    say((x) => {
      const f = x.cfg.fatigue;
      return `Fatigue builds two ways. After ${f.roadDays} days away from home, every further day adds some, faster the longer it goes. And a day driving more than ${f.longDayHours} hours adds some for each hour over. It eases a little each working day, but home is what clears it.`;
    }),
    show("person.open", "On Staff, a driver's card puts up a word when fatigue starts to matter: Tiring first, then Tired, with the figure. Tap the card for their own page: a Fresh bar, full when rested, and their days out.", {
      open: go.to("person.open"),
      notHere: "This would be a hired driver's card on Staff, and behind it their own page with a Fresh bar and days out. You haven't hired anyone yet, so there's no card to read. You get tired too, mind you.",
      mood: "point",
    }),
    say((x) => {
      const f = x.cfg.fatigue;
      return `A driver is home when the truck ends the day within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of your home city. A day there without driving is a day off: each one takes ${fig.pct(f.recoverAtHome)} off, and ${f.resetDays} in a row clear it completely. Your dispatcher leaves the truck alone while they're off.`;
    }),
    show(["truck.afterHomeDays", "truck.runHomeDays", "truck.homeFold"], "The truck's card has a Home time fold. A truck at work can head home after this load; an idle one away from home can run home now for days off, with the run's price. Either asks once before anything happens.", {
      open: go.truck(truckIs.any, "truck.homeFold"),
      notHere: "Home time shows on a truck away from home or at work. Yours is idle at home, or has no driver yet: the one time there's nowhere to send it. Once a truck is out on a load, take this step again.",
    }),
    say((x) => {
      const d = x.cfg.labor.driver.perDiemFd;
      const bus = x.cfg.labor.busHome;
      const busLine = bus.enabled ? ` A driver left without a truck away from home takes the bus home after ${bus.waitDays} ${bus.waitDays === 1 ? "day" : "days"}, at your cost. Days on the bus are days away, not rest.` : "";
      return `Away from home costs a little too: ${fig.fd(d)} FD a day in per diem, for every full day a truck sits idle out there. Meals and a shower, mostly.${busLine}`;
    }),
    show("staff.send", "A driver of yours with no truck can ride the bus to one that needs them: Send by bus, with the fare and the time before you press. They take the seat when they arrive.", {
      open: go.to("staff.send"),
      notHere: "Send by bus shows for a driver of yours who has no truck, while a truck of yours stands empty in another city. Nobody's stranded today. That's the good news.",
    }),
    ask((x) => `A driver of yours has been out ${x.cfg.fatigue.roadDays + 7} days and reads Tiring. What now?`, [
      right("Get them home for the full days off.", (x) => `Yes. ${x.cfg.fatigue.resetDays} days in a row at home clear fatigue completely, and a load toward home on the way is even better.`),
      wrong("Keep them going: tired only means slower.", "Slower, and more likely to crash, and their mood slips every day they run tired. It's the warning before the dear part."),
      wrong("Two days at home, then back out.", (x) => `Better than none, but two days leave fatigue behind. ${x.cfg.fatigue.resetDays} in a row is what resets it.`),
    ]),
    say((x) => `${x.cfg.fatigue.resetDays} days at home and they come back like new. I've asked about the same deal for myself.`, { mood: "laugh" }),
  ],
});
