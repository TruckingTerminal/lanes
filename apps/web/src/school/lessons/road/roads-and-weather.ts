import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";
import type { Ctx } from "../../kit.js";

/** A multiplier as the card writes it: ×1.6, ×3.04. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/**
 * 4.2: what a route costs and risks. Routing and tolls (cfg.roads.routing, tollsInRates), mountains and passes
 * (cfg.roads.terrain; trips.ts beginLeg), winter up north (cfg.roads.winter; safety.ts roadRisk), and where the sheet shows
 * them (Board.tsx: Route, More about this load).
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The winter months in calendar order from December, joined: "December, January and February". */
const winterSaid = (x: Ctx): string => {
  const m = [...x.cfg.roads.winter.months].sort((a, b) => ((a + 1) % 12) - ((b + 1) % 12)).map((i) => MONTHS[i]!);
  return m.length > 1 ? `${m.slice(0, -1).join(", ")} and ${m.at(-1)}` : (m[0] ?? "winter");
};

export const ROADS_AND_WEATHER = lesson({
  id: "roads-and-weather",
  course: "road",
  title: "Roads and weather",
  aim: "Know which road a truck takes, what tolls and mountains cost, and how winter up north raises the risk.",
  minutes: 5,
  wiki: "roads-tolls-weather",
  steps: [
    say(
      (x) => {
        const [i, h] = x.cfg.roads.routing.mph;
        return `A load says one city to another, but a truck drives real roads. Every lane runs over the interstates and the old two-lane highways, by the quickest way. Interstates run about ${i} mph; two-lane stretches about ${h}, through towns and crossings, so a truck leaves the interstate only for a real shortcut.`;
      },
      {
        mood: "wave",
        picture: worked(
          [
            { label: "Interstate", value: (x) => `${x.cfg.roads.routing.mph[0]} mph`, tone: "good" },
            { label: "Two-lane", value: (x) => `${x.cfg.roads.routing.mph[1]} mph`, tone: "plain" },
            { label: "Steep grade", value: (x) => (x.cfg.roads.terrain.enabled ? `${x.cfg.roads.terrain.mountainMph} mph` : "as its road"), tone: "bad" },
          ],
          undefined,
          "A road's own speed",
        ),
      },
    ),
    say((x) => {
      const r = x.cfg.roads;
      return `Some roads charge tolls, by the mile. The routing counts every ${fig.fd(r.routing.timeValueFdPerHour)} FD of toll as an hour of driving, so a toll road wins only when it saves more time than it costs. ${r.tollsInRates ? "Shippers know it: a toll lane's rate carries its tolls, so it isn't a worse lane." : "Shippers don't add tolls to their rates, so on a toll lane the toll is yours."}`;
    }),
    show("sheet.route", "On a load's sheet, Route opens the trip: pickup and delivery times, the miles, and Driving, the route's own hours at its roads' speeds. The delivery deadline is built from that time, so a slow road gets a longer window. Fair to the road, not to a breakdown.", {
      open: go.loadSheet("sheet.route"),
      notHere: "This would be a load's Route, with its driving hours. There's no load your trucks can take right now: they're busy, or the company is still being set up. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("sheet.more", "More about this load has the road's rows: Tolls, on the way to the pickup and on the route, and Two-lane, the share of the route off the interstate. The break-even already counts the tolls, so trust it over the map.", {
      open: go.loadSheet("sheet.more"),
      notHere: "This would be a load's More fold, with its Tolls and Two-lane rows. No load's sheet can open now, as no truck is free for a load.",
    }),
    say((x) => {
      const t = x.cfg.roads.terrain;
      return t.enabled
        ? `Mountains cost too. A climb burns extra fuel${t.inRates ? ", which the shipper's rate carries" : ""}, steep grades crawl at ${t.mountainMph} mph, and they're hard on a truck: more breakdowns and crashes. In winter a high pass can close under a chain law for ${t.closureHours[0]} to ${t.closureHours[1]} hours. The card says "held by weather" until it opens.`
        : "Every road here is flat as far as the truck is concerned: no climbs, no passes. What changes a route is its roads, its tolls and the season.";
    }),
    say(
      (x) => {
        const w = x.cfg.roads.winter;
        return `Winter on the roads is ${winterSaid(x)}. North of ${w.fromLat}° the odds of a crash climb with the latitude, to their full rise at ${w.toLat}°: ${fig.pct(w.gain.interstate)} more on an interstate, ${fig.pct(w.gain.highway)} more on a two-lane. Weather doesn't move rates or freight; it moves risk. A crash is rare, but the north in winter rolls more dice.`;
      },
      {
        picture: worked(
          [
            { label: "Interstate", value: () => times(1), tone: "plain" },
            { label: "Interstate, winter", value: (x) => times(1 + x.cfg.roads.winter.gain.interstate), tone: "accent" },
            { label: "Two-lane", value: (x) => times(x.cfg.roads.crashHighwayMult), tone: "plain" },
            { label: "Two-lane, winter", value: (x) => times(x.cfg.roads.crashHighwayMult * (1 + x.cfg.roads.winter.gain.highway)), tone: "bad" },
          ],
          undefined,
          "Crash odds by road, far north, against a dry interstate",
        ),
      },
    ),
    show("map.zoomIn", "Zoom the map in and you'll see your trucks on the real roads. A truck stopped on the way says why on its card: held by weather near a town, or broken down near one, with about when it moves again.", {
      open: go.map(),
      notHere: "This would be the map's zoom, at its edge. The map isn't on screen yet; it is once your company is set up.",
    }),
    ask((x) => `It's ${MONTHS[x.cfg.roads.winter.months[1] ?? 0] ?? "January"}. Which leg carries the most crash risk?`, [
      right("A two-lane highway near the northern border.", "Right. Two-lane roads start riskier, and a northern winter raises them most. Give loads there room in the window, and your best drivers."),
      wrong("An interstate in the far south.", "That's the calm one. In the south winter changes nothing, and an interstate is the safest road there is."),
      wrong("They're all the same; winter only lowers rates.", "Winter here doesn't touch rates or freight at all. It raises crash odds, and only up north."),
    ]),
    say("That's the road. You don't pick it, the routing does, the same way for every truck. Your part is picking loads with room in them, and keeping a sweater in the cab up north.", { mood: "laugh" }),
  ],
});
