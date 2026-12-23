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
    summary: "How the home rule brings a driver home: the days out, the lead days, the loads that count as toward home, the run home and its notice, calling days off off, and Send home.",
    level: "game",
    body: [
      p(`Drivers go home. In LANES a rule on the dispatcher card decides when, and the dispatcher works the truck toward home so it gets there with freight rather than empty. This page is that rule, step by step, and the buttons that let you overrule it.`),
      fromZero(
        [
          p(`A long-haul driver lives in the truck for weeks at a time. Most fleets run their drivers out for a stretch and then bring them home for a few days, and a good dispatcher plans the last loads of a stretch so they end near the driver's house. Bringing a driver home empty from across the country is money burned.`),
          p(`Time at home isn't kindness alone. A tired driver is slower and more likely to crash, and a driver who never sees home quits.`),
        ],
        "Home time",
      ),

      h2("The home rule", "the-home-rule"),
      p(`On the dispatcher card, <b>Head for home after … days</b> sets the rule: how many days a driver may be out before the dispatcher brings them home, and the days off they get there. A driver's days out count from 0 again at the end of any day the truck stands within ${mi(radius)} of home, days off or not.`),
      steps([
        plan
          ? noFarther
            ? `<b>Lead days.</b> From ${days(lead)} before the days are up, the dispatcher takes only a load that ends within ${mi(radius)} of home, or no farther from home than where the truck will be free.`
            : `<b>Lead days.</b> From ${days(lead)} before the days are up, the dispatcher takes only loads toward home.`
          : `<b>No lead days</b> in this world: the dispatcher works normally until the days are up.`,
        `<b>Due.</b> Once the days are up, it takes only loads toward home: a load that ends within ${mi(radius)} of home, or at least ${mi(hw.closerByMi)} nearer home than where the truck is free.`,
        `<b>The way home.</b> If no such load pays, the truck runs home empty once it is within ${mi(hw.deadheadWithinMi)} of home, or after ${num(hw.deadheadAfterRounds)} rounds idle${notice > 0 ? `, posted ${num(notice)} round ahead (below)` : ""}.`,
        `<b>Home.</b> When the truck stands idle within ${mi(radius)} of home, the driver's days off start${L.homeAtOnce ? " at once" : " at the next round"}. ${plan ? "At or past due inside that circle, nothing leaves home." : ""} A loaded truck passing through home doesn't stop.`,
        `<b>Days off.</b> The rule's days off, or ${days(rest)} if it names none; if the driver drove that day, they start tomorrow. A driver home ${days(rest)} is fully rested (${link("fatigue-and-home")}).`,
      ]),
      timeline(marks, { from: 0, to: after + 2 + rest, unit: (d) => `Day ${num(d)}`, caption: `A rule of ${days(after)}, for example. The trip home is quicker or slower than shown, depending on the loads.` }),
      example({
        title: `A rule of ${days(after)} out, ${days(rest)} off`,
        lines: [
          ...(plan ? [{ say: "The lead days begin on", fig: `Day ${num(after - lead)}` }] : []),
          { say: "Due home on", fig: `Day ${num(after)}` },
          { say: "Counts as toward home: ends within, or this much nearer home", fig: `${mi(radius)} · ${mi(hw.closerByMi)}` },
          { say: "Runs home empty when within", fig: mi(hw.deadheadWithinMi) },
          { say: "…or after this many idle rounds anywhere", fig: `${num(hw.deadheadAfterRounds)} (${days(hw.deadheadAfterRounds / rounds)})` },
          { say: "Days off at home", fig: days(rest) },
        ],
        note: `The example's rule is set at the days a driver can be out before the weeks out start to tire them. Yours is your choice.`,
      }),

      h2("The run home and its notice", "the-run-home"),
      notice > 0
        ? p(`The empty run home is posted on the truck's card ${num(notice)} round before it goes, with its miles and about what it costs: "Heads home … for … days off. Till … your dispatcher still takes a load that ends nearer home; with none by then it runs home empty." If a load is booked or won for the truck in the meantime, or you act on the truck, the notice is withdrawn. Either way it goes in the log.`)
        : p(`In this world the run home goes at once, without notice.`),
      L.homeNeedsDispatcher
        ? p(`The run home is the dispatcher's job. With the dispatcher off, the game never drives a truck home: inside the home circle the days off still start, but anywhere else the truck waits for your <b>Send home</b>.${L.pastDueRefuses ? ` Meanwhile a hired driver past due takes, even by hand, only loads toward home.` : ""}`)
        : p(`The home rule runs the truck home even with the dispatcher off.`),

      h2("Calling it off", "call-off"),
      callOff
        ? p(`Changed your mind? <b>Call off</b> on the truck cancels ordered days off, any time until they start. ${term("call-off", "Calling off")} keeps the driver on the road; a truck already running home runs on as your own empty move${L.turnWhileEmpty ? ", and you can turn it" : ""}. A driver past the home rule's days stays due, so the rule can order the days off again at a round the truck stands idle.`)
        : p(`In this world ordered days off can't be called off.`),

      h2("Send home", "send-home"),
      p(`<b>Send home</b> on a truck's card brings its driver home now, whatever the rule says:`),
      list([
        `An idle truck more than ${mi(radius)} from home runs home empty, and the days off start when it arrives. Inside that circle the days off start where it stands.`,
        L.sendHomeWhileMoving ? `A truck on a load finishes it first; the driver goes home after.` : `A truck on a load must be idle first.`,
        ...(L.sendHomeToWork ? [`<b>Run home after this load, then keep working</b> brings the truck home with no days off, for when you want it back in the home market rather than the driver at rest.`] : []),
      ]),
      h3("Drivers on days off", "on-days-off"),
      list([
        ...(L.homeTimeHolds ? [`A hired driver on days off isn't called out: a load booked by hand for that truck must pick up after the days off end.`] : []),
        ...(hr?.ownerOutEndsDaysOff ? [`If you drive the truck yourself, you may cut your own days off: book a load and they end the moment the truck sets out.`] : []),
        `A truck that sits idle away from home costs a layover's per diem of ${num(L.driver.perDiemFd)} FD for each full day after its first night, half that with a sleeper cab; days off at home cost none.`,
      ]),

      inLanes({ screen: "The dispatcher card and the truck's card", control: "Head for home after, Home time, Send home, Call off" }, [
        p(`The rule is <b>Head for home after</b> on the dispatcher card; the line under it says what it does with your figures. <b>Home time</b> and <b>Send home</b> are on each truck's card, and <b>Call off</b> appears there while days off are ordered but not started. The call slip may also offer <b>Send home</b> for a tired driver (${link("the-dispatcher-at-work", "Your call", "your-call")}).`),
      ]),
      julia(`Plan the last week, not the last day. A driver due home in ${days(lead)} who's taking loads that end near home costs you nothing. One due today on the far coast costs a long empty run.`),
      h2("What it means for your decisions"),
      list([
        `<b>Set the rule to your region.</b> A tight ${link("the-owners-limits", "home region", "home-region")} and a short rule keep trucks close and drivers fresh; a wide region needs a longer rule, or every stretch ends in a long run home.`,
        `<b>Watch the lead days.</b> The truck's loads get shorter and closer to home. That's the rule working, not a bad market.`,
        `<b>Owner-operators are drivers too.</b> If you drive, your fatigue builds like anyone's.`,
      ]),
      h2("Common mistakes"),
      list([
        `Turning the dispatcher off and expecting the rule to bring trucks home. ${L.homeNeedsDispatcher ? "It won't, outside the home circle." : ""}`,
        `Calling off days off for a driver who is past due. They stay due; the rule orders them again.`,
        `Sending a driver home from far away on a whim. The run home is empty miles; a few days of loads toward home is usually cheaper.`,
      ]),
      h2("Read next"),
      p(`${link("fatigue-and-home")} for what time out does to a driver; ${link("the-owners-limits")} for the region; ${link("drivers")} for the people behind the wheel.`),
    ],
  });
};
