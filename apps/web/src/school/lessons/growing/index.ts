import { course } from "../../kit.js";
import { BUSINESSES } from "./businesses.js";
import { BUYING_NEW } from "./buying-new.js";
import { FACILITIES } from "./facilities.js";
import { LEASES } from "./leases.js";
import { USED_TRUCKS } from "./used-trucks.js";
import { YARDS_AND_SCALE } from "./yards-and-scale.js";
import { YOUR_BROKERAGE } from "./your-brokerage.js";
import { YOUR_FIRST_TRUCK } from "./your-first-truck.js";

/** Course 7, Growing: the biggest presses in the game (buying, borrowing, leasing, building), taught to be earned into. */
export const GROWING = course({
  id: "growing",
  title: "Growing",
  blurb: "Trucks, yards, businesses and a brokerage: what each costs, what it ties you to, and when it's worth it.",
  lessons: [YOUR_FIRST_TRUCK, BUYING_NEW, USED_TRUCKS, LEASES, YARDS_AND_SCALE, BUSINESSES, FACILITIES, YOUR_BROKERAGE],
});
