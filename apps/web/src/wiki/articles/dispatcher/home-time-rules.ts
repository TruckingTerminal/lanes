import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, steps, term, timeline, type Mark } from "../../kit.js";

/**
 * D5: the home rule (the homeTime order; labor.dueHomePlan, labor.homeRun leadNoFarther/noticeRounds/callOff/
 * ownerOutEndsDaysOff; standingOrders.ts homePlan, homeTakes, homeward; board.ts maybeReposition's home branch with
 * fatigue.homeward; labor.ts startHomeTime, homeArrival, callOffHome; actions.ts send_home with labor.sendHomeWhileMoving,
 * sendHomeToWork, turnWhileEmpty; labor.homeAtOnce, homeNeedsDispatcher, homeTimeHolds, pastDueRefuses). The example's rule
 * is a player's choice, here set at the days a driver can be out before fatigue starts to build (fatigue.roadDays).
 */
export default (cfg: EconomyConfig) => {
  const L = cfg.labor;
  const hw = cfg.fatigue.homeward;
  const radius = cfg.map.nearbyRadiusMi;
  const rounds = cfg.time.boardRoundHours.length;
  const plan = L.dueHomePlan.enabled;
  const lead = L.dueHomePlan.leadDays;
  const hr = L.homeRun;
  const noFarther = plan && hr?.leadNoFarther === true;
  const notice = hr?.noticeRounds ?? 0;
  const callOff = hr?.callOff === true;
  const after = cfg.fatigue.roadDays; // the example's rule: a player's choice
  const rest = cfg.fatigue.resetDays;

  const marks: Mark[] = [
    { at: 0, label: "Leaves home", tone: "plain" },
    ...(plan ? [{ at: after - lead, label: noFarther ? "Lead days: loads no farther from home" : "Loads toward home only", tone: "sun" as const }] : []),
    { at: after, label: "Due: loads toward home only", tone: "warn" },
    { at: after + 2, label: `Home: ${days(rest)} off`, tone: "good" },
  ];

  return article({
    id: "home-time-rules",
    section: "dispatcher",
    title: "Home time rules",
    summary: "How the home rule gets a driver home: the days out, the lead days, which loads count as toward home, the run home and the notice you get first, how to call off days off, and how to use Send home.",
    level: "game",
    body: [
      p(`Drivers go home. In LANES, a rule on the dispatcher card decides when. The dispatcher works the truck toward home so it gets there with freight instead of empty. This page walks you through that rule step by step, along with the buttons that let you overrule it.`),
      fromZero(
        [
          p(`A long-haul driver lives in the truck for weeks at a time. Most fleets keep their drivers out for a stretch and then bring them home for a few days. A good dispatcher plans the last loads of a stretch so they end near the driver's house. Bringing a driver home empty from across the country is burning money.`),
          p(`Time at home isn't just about being kind. A tired driver is slower and more likely to crash, and a driver who never sees home quits.`),
        ],
        "Home time",
      ),

      h2("The home rule", "the-home-rule"),
      p(`On the dispatcher card, <b>Head for home after … days</b> sets the rule. It says how many days a driver can be out before the dispatcher brings them home, and how many days off they get there. If the truck is within ${mi(radius)} of home at the end of a day, the driver's days out go back to 0, whether they get days off or not.`),
      steps([
        plan
          ? noFarther
            ? `<b>Lead days.</b> Starting ${days(lead)} before the driver is due home, the dispatcher only takes loads that end within ${mi(radius)} of home, or no farther from home than where the truck will be free.`
            : `<b>Lead days.</b> Starting ${days(lead)} before the driver is due home, the dispatcher only takes loads toward home.`
          : `<b>No lead days.</b> In this world, the dispatcher works normally until the driver is due home.`,
        `<b>Due.</b> Once the days are up, the dispatcher only takes loads toward home. That means a load that ends within ${mi(radius)} of home, or at least ${mi(hw.closerByMi)} closer to home than where the truck is free.`,
        `<b>The way home.</b> If none of those loads pay enough, the truck runs home empty once it's within ${mi(hw.deadheadWithinMi)} of home, or after it sits idle for ${num(hw.deadheadAfterRounds)} rounds${notice > 0 ? `. You get a notice ${num(notice)} round ahead, which is covered below` : ""}.`,
        `<b>Home.</b> When the truck is idle within ${mi(radius)} of home, the driver's days off start${L.homeAtOnce ? " right away" : " at the next round"}. ${plan ? "Once a driver is due and inside that circle, the truck doesn't leave home." : ""} A loaded truck passing through home doesn't stop.`,
        `<b>Days off.</b> The driver gets the days off that your rule sets, or ${days(rest)} if it doesn't set any. If they drove that day, their days off start tomorrow. After ${days(rest)} at home, a driver is fully rested (${link("fatigue-and-home")}).`,
      ]),
      timeline(marks, { from: 0, to: after + 2 + rest, unit: (d) => `Day ${num(d)}`, caption: `This example uses a rule of ${days(after)}. The trip home can take more or less time than shown here, depending on the loads.` }),
      example({
        title: `A rule of ${days(after)} out, ${days(rest)} off`,
        lines: [
          ...(plan ? [{ say: "The lead days begin on", fig: `Day ${num(after - lead)}` }] : []),
          { say: "Due home on", fig: `Day ${num(after)}` },
          { say: "A load counts as toward home if it ends within this distance, or this much closer to home", fig: `${mi(radius)} · ${mi(hw.closerByMi)}` },
          { say: "Runs home empty once it's within", fig: mi(hw.deadheadWithinMi) },
          { say: "…or, from anywhere, after this many idle rounds", fig: `${num(hw.deadheadAfterRounds)} (${days(hw.deadheadAfterRounds / rounds)})` },
          { say: "Days off at home", fig: days(rest) },
        ],
        note: `The example's rule is set to the number of days a driver can be out before the time away itself starts to wear on them. Long driving days can tire them sooner. You can set yours however you like.`,
      }),

      h2("The run home and its notice", "the-run-home"),
      notice > 0
        ? p(`You see the empty run home on the truck's card ${num(notice)} round before it starts, with its miles and about what it costs: "This truck heads home to … for … days off. Until …, your dispatcher still takes a load that ends closer to home. With none by then, it runs home empty." The notice goes away if the truck gets a load in the meantime, or if you do anything with the truck yourself, like placing a bid for it. Changing any of the dispatcher's rules clears the notices on all your trucks. Either way, it goes in the log.`)
        : p(`In this world, the run home starts right away, without notice.`),
      L.homeNeedsDispatcher
        ? p(`The run home is the dispatcher's job. When the dispatcher is off, the game never drives a truck home. Near home, the days off still start. Anywhere else, the truck waits for you to press <b>Send home</b>.${L.pastDueRefuses ? ` Meanwhile, a hired driver who's past due only takes loads toward home, even when you book by hand.` : ""}`)
        : p(`The home rule runs the truck home even when the dispatcher is off.`),

      h2("Calling it off", "call-off"),
      callOff
        ? p(`Changed your mind? <b>Call off</b> on the truck cancels days off that have been ordered, any time until they start. ${term("call-off", "Calling off")} keeps the driver on the road. If the truck is already running home, it keeps going as an empty move that you ordered${L.turnWhileEmpty ? ", and you can send it somewhere else on the way" : ""}. A driver who's past the home rule's days is still due, so the rule can order the days off again at any round when the truck is idle.`)
        : p(`In this world, you can't call off days off once they've been ordered.`),

      h2("Send home", "send-home"),
      p(`<b>Send home</b> on a truck's card brings its driver home now, no matter what the rule says:`),
      list([
        `If the truck is idle and more than ${mi(radius)} from home, it runs home empty, and the days off start when it gets there. If it's closer than that, the days off start right where it is.`,
        L.sendHomeWhileMoving ? `If the truck is on a load, it finishes the load first, and then the driver goes home.` : `If the truck is on a load, you have to wait until it's idle.`,
        ...(L.sendHomeToWork ? [`<b>Run home after this load, then keep working</b> brings the truck home without any days off. Use it when you want the truck back in your home market and the driver doesn't need the rest.`] : []),
      ]),
      h3("Drivers on days off", "on-days-off"),
      list([
        ...(L.homeTimeHolds ? [`You can't call a hired driver in on their days off. If you book a load for that truck by hand, it has to pick up after the days off end.`] : []),
        ...(hr?.ownerOutEndsDaysOff ? [`If you drive the truck yourself, you can cut your own days off short. Book a load, and they end the moment the truck leaves.`] : []),
        `A truck that sits idle away from home costs a layover's per diem (a daily allowance for the driver) of ${num(L.driver.perDiemFd)} FD for each full day after its first night, or half that with a sleeper cab. Days off at home don't cost any.`,
      ]),

      inLanes({ screen: "The dispatcher card and the truck's card", control: "Head for home after, Home time, Send home, Call off" }, [
        p(`You set the rule at <b>Head for home after</b> on the dispatcher card, and the line under it says what it does with your figures. <b>Home time</b> and <b>Send home</b> are on each truck's card. <b>Call off</b> shows up there when days off have been ordered but haven't started. The call slip may also offer <b>Send home</b> for a tired driver (${link("the-dispatcher-at-work", "Your call", "your-call")}).`),
      ]),
      julia(`Plan the last week, not the last day. If a driver is due home in ${days(lead)} and is taking loads that end near home, that costs you nothing. If one is due today on the far coast, that costs you a long empty run.`),
      h2("What it means for your decisions"),
      list([
        `<b>Set the rule to fit your region.</b> A small ${link("the-owners-limits", "home region", "home-region")} and a short rule keep your trucks close and your drivers fresh. A big region needs a longer rule, or every stretch ends in a long run home.`,
        `<b>Expect the lead days to look different.</b> The truck's loads get shorter and closer to home. That's the rule working, not a bad market.`,
        `<b>Owner-operators are drivers too.</b> If you drive, you get tired just like anyone else.`,
      ]),
      h2("Common mistakes"),
      list([
        `Turning the dispatcher off and expecting the rule to bring trucks home.${L.homeNeedsDispatcher ? " It won't, unless the truck is already near home." : ""}`,
        `Calling off days off for a driver who's past due. They're still due, so the rule orders them again.`,
        `Sending a driver home from far away on a whim. The run home is all empty miles. It's usually cheaper to take a few days of loads toward home.`,
      ]),
      h2("Read next"),
      p(`${link("fatigue-and-home")} explains what time on the road does to a driver. ${link("the-owners-limits")} covers the region. ${link("drivers")} is about the people behind the wheel.`),
    ],
  });
};
