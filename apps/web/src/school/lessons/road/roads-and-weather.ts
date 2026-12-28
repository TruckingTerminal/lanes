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
        return `A load lists two cities, but a truck drives real roads. Every route runs over the interstates and the old two-lane highways, whichever way is quickest. Interstates run about ${i} mph. Two-lane roads run about ${h}, through towns and crossings, so a truck only leaves the interstate for a real shortcut.`;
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
          "How fast each road runs",
        ),
      },
    ),
    say((x) => {
      const r = x.cfg.roads;
      return `Some roads charge tolls by the mile. The routing counts every ${fig.fd(r.routing.timeValueFdPerHour)} FD of toll as an hour of driving, so it only picks a toll road when that saves more time than it costs. ${r.tollsInRates ? "Shippers know that, so the rate on a toll route covers its tolls. You're no worse off there." : "Shippers don't add tolls to their rates, so on a toll route you pay the toll yourself."}`;
    }),
    show("sheet.route", "On a load's sheet, Route opens the trip: pickup and delivery times, the miles, and Driving, which is how many hours the route takes at its roads' speeds. The delivery deadline is built from that time, so a slow road gets you a longer window. A breakdown doesn't buy you any extra time, though.", {
      open: go.loadSheet("sheet.route"),
      notHere: "This would be a load's Route, with its driving hours. None of your trucks can take a load right now: they're busy, or your company is still being set up. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("sheet.more", "More about this load has two rows about the road. Tolls covers the way to the pickup and the route itself. Two-lane is the share of the route that's off the interstate. The break-even already counts the tolls, so trust it over the map.", {
      open: go.loadSheet("sheet.more"),
      notHere: "This would be a load's More section, with its Tolls and Two-lane rows. You can't open a load's sheet right now, because none of your trucks is free to take a load.",
    }),
    say((x) => {
      const t = x.cfg.roads.terrain;
      return t.enabled
        ? `Mountains cost you too. A climb burns extra fuel${t.inRates ? ", which the shipper's rate covers" : ""}. Trucks crawl up steep grades at ${t.mountainMph} mph, and they break down and crash more often. In winter, a high pass can close for ${t.closureHours[0]} to ${t.closureHours[1]} hours under a chain law. The truck's card says "held by weather" until it opens.`
        : "Every road here is flat as far as the truck is concerned, with no climbs and no passes. What makes one route different from another is its roads, its tolls and the season.";
    }),
    say(
      (x) => {
        const w = x.cfg.roads.winter;
        return `Winter on the roads is ${winterSaid(x)}. North of ${w.fromLat}°, crash odds climb the farther north you go, and they top out at ${w.toLat}°: ${fig.pct(w.gain.interstate)} more on an interstate, ${fig.pct(w.gain.highway)} more on a two-lane. Weather doesn't change rates or freight. It changes risk. A crash is still rare, but winter up north makes one more likely.`;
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
          "Crash odds by road, far north, compared to a dry interstate",
        ),
      },
    ),
    show("map.zoomIn", "Zoom in on the map and you'll see your trucks on the real roads. If a truck has stopped on the way, its card says why: it's held by weather near a town, or broken down near one. It also gives a rough time for when it'll move again.", {
      open: go.map(),
      notHere: "This would be the map's zoom button, at the edge of the map. The map isn't on screen yet. It will be once your company is set up.",
    }),
    ask((x) => `It's ${MONTHS[x.cfg.roads.winter.months[1] ?? 0] ?? "January"}. Which trip carries the most crash risk?`, [
      right("A two-lane highway near the northern border.", "Right. Two-lane roads are riskier to start with, and a northern winter raises their odds the most. For loads up there, leave extra time and send your best drivers."),
      wrong("An interstate in the far south.", "That's the calm one. Winter changes nothing in the south, and an interstate is the safest road there is."),
      wrong("They're all the same. Winter only lowers rates.", "Winter here doesn't touch rates or freight at all. It raises the odds of a crash, and only up north."),
    ]),
    say("That's the road. You don't pick the route. The routing does, the same way for every truck. Your part is to pick loads with time to spare, and to keep a sweater in the cab up north.", { mood: "laugh" }),
  ],
});
