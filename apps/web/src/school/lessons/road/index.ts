import { course } from "../../kit.js";
import { HOT_LOADS_AND_TEAMS } from "./hot-loads-and-teams.js";
import { HOURS_AND_NIGHTS } from "./hours-and-nights.js";
import { ROADS_AND_WEATHER } from "./roads-and-weather.js";
import { THEFT_ON_THE_ROAD } from "./theft-on-the-road.js";
import { THE_NEXT_THREE_DAYS } from "./the-next-three-days.js";
import { TRAILERS_AND_YARD } from "./trailers-and-yard.js";
import { WEAR_AND_REPAIR } from "./wear-and-repair.js";

/** Course 4: trucks on the road. The hours, the roads, wear, trailers, hot loads, the plan and keeping cargo safe. */
export const ROAD = course({
  id: "road",
  title: "Trucks on the road",
  blurb: "What happens between the pickup and the delivery, and how to keep it cheap, safe and on time.",
  lessons: [HOURS_AND_NIGHTS, ROADS_AND_WEATHER, WEAR_AND_REPAIR, TRAILERS_AND_YARD, HOT_LOADS_AND_TEAMS, THE_NEXT_THREE_DAYS, THEFT_ON_THE_ROAD],
});
