import { cycleLimitMin, drivingLimitMin, dutyResetAt, legalDrivingMin, legKeyOf, legMile, legRoute, mphFor, planNight, siteInReach, type Truck, type World } from "@lanes/engine";
import { routeTerrain } from "@lanes/data";

/**
 * Where a truck on the road is drawn between the world's hours. The world moves its trucks an hour at a time; the map draws
 * every minute between. Everything here only reads the world.
 */

const HOUR = 60;

/** A truck's coming hour: how far it will have come (miles from where the world has it) by each minute it starts or stops. */
export interface HourAhead {
  /** Minutes into the hour, and the miles covered by then: straight lines between. */
  min: number[];
  mi: number[];
  /** Its pace while it rolls. */
  mph: number;
}

/**
 * The hour the world will run next for this truck, worked out as the engine's moveTrucks will (trips.ts), from the same
 * fields: a stop under way, the thirty-minute break, a fuel stop, the day's and the week's hours running out or coming back,
 * and the night's stop. What it can't know is what the engine draws by lot (a breakdown, a stop by an officer, a closed pass).
 */
export function hourAhead(w: World, t: Truck): HourAhead {
  const { hos, fuel, businesses: biz, roads } = w.cfg;
  const out: HourAhead = { min: [0], mi: [0], mph: 0 };
  let now = 0;
  let gone = 0;
  const on = (minutes: number, miles: number) => {
    now += minutes;
    gone += miles;
    out.min.push(now);
    out.mi.push(gone);
  };
  const c = w.companies[t.companyId - 1];
  if (!c) return out;
  const route = legRoute(w, t);
  // A leg not begun yet is read as beginLeg will set it, as the engine's own nightPlanOf reads it.
  const v: Truck = t.legKey === legKeyOf(w, t) ? t : { ...t, legMiles: t.remainingMi, legMountainMi: roads.terrain.enabled && route ? routeTerrain(w.net.roads, route, roads.terrain).mountainMi : 0 };
  const roadMph = route && route.hours > 0 ? route.miles / route.hours : hos.avgMph;
  const grades = roads.terrain.enabled && v.legMiles > 0 && v.legMountainMi > 0 ? v.legMiles / (v.legMiles + v.legMountainMi * (roadMph / roads.terrain.mountainMph - 1)) : 1;
  const mph = mphFor(w, t, c, roadMph) * grades;
  out.mph = mph;
  if (!(mph > 0)) return out;

  const limit = drivingLimitMin(w, t, c);
  const breakAfter = hos.breakAfterHours * HOUR;
  const weekly = hos.cycleHours > 0 && limit <= legalDrivingMin(w, t);
  let wait = t.breakdownMin + (t.pauseMin ?? 0);
  let reset = dutyResetAt(w, t);
  let driven = t.shiftDrivenMin;
  let broke = t.breakShiftT === t.shiftStartT;
  let turned = t.turnedToday === true;
  let week = t.cycleMin ?? 0;
  let fuelMi = t.fuelMi ?? 0;
  let left = t.remainingMi;
  const from = legMile(v);
  for (let pass = 0; pass < 12 && now < HOUR - 1e-9; pass++) {
    if (wait > 1e-9) {
      const d = Math.min(HOUR - now, wait);
      wait -= d;
      on(d, 0);
      continue;
    }
    if (left <= 1e-6) break;
    const t0 = w.t + now;
    if (t.cycleLastT !== undefined && gone === 0 && t0 - t.cycleLastT >= hos.restartHours * HOUR) week = 0;
    if (reset === null || t0 >= reset) {
      driven = 0;
      broke = turned = false;
      reset = hos.restHours > 0 ? t0 + hos.restHours * HOUR : Infinity;
    }
    const hours = Math.min(limit - driven, weekly ? cycleLimitMin(w, t) - week : Infinity);
    if (hours <= 1e-9) {
      if (reset - w.t >= HOUR) break;
      on(reset - w.t - now, 0);
      continue;
    }
    const mile = from + gone;
    // The night in the town it stands in, sooner than set out on a run with no site in reach (businesses.parking.stopInTown).
    if (biz.parking.stopInTown && biz.enabled && mile <= 1e-6 && c.nightStop === "town" && !turned && route && hours < limit - 1e-6) {
      const reach = (hours / HOUR) * roadMph;
      if (left > reach && !siteInReach(w, route, 0, reach)) break;
    }
    let minutes = Math.min(HOUR - now, hours, (left / mph) * HOUR);
    const due = hos.breakMinutes > 0 && !broke && driven < breakAfter;
    if (due) minutes = Math.min(minutes, breakAfter - driven);
    if (fuel.stopEveryMi > 0) minutes = Math.min(minutes, (Math.max(0, fuel.stopEveryMi - fuelMi) / mph) * HOUR);
    let miles = Math.min(left, (mph * minutes) / HOUR);
    const stop = route ? planNight(w, v, route, mile, (hours / HOUR) * mph, miles) : null;
    if (stop !== null) {
      miles = Math.max(0, Math.min(miles, stop - mile));
      minutes = Math.min(minutes, (miles / mph) * HOUR);
    }
    const spent = driven + hours;
    on(minutes, miles);
    left -= miles;
    driven += minutes;
    week += minutes;
    fuelMi += miles;
    if (hos.restHours > 0 && minutes > 0) reset = w.t + now + hos.restHours * HOUR;
    // Parked for the night: the hours it counted on are spent. Where those were the week's, the day may have some over, and
    // the engine drives on with them.
    if (stop !== null) driven = spent;
    if (hos.breakMinutes > 0 && stop === null && !broke && driven >= breakAfter - 1e-6 && left > 1e-6) {
      broke = true;
      wait += hos.breakMinutes;
    }
    if (fuel.stopEveryMi > 0 && fuelMi >= fuel.stopEveryMi - 1e-6) {
      fuelMi = 0;
      wait += fuel.stopMinutes;
    }
  }
  return out;
}

/** The miles covered `min` minutes into the hour, and the pace just then (0 while it stands). */
export function hourAt(h: HourAhead, min: number): { mi: number; mph: number } {
  const n = h.min.length;
  const m = Math.max(0, Math.min(HOUR, min));
  for (let i = 1; i < n; i++) {
    if (m >= h.min[i]!) continue;
    const span = h.min[i]! - h.min[i - 1]!;
    const run = h.mi[i]! - h.mi[i - 1]!;
    return { mi: h.mi[i - 1]! + (run * (m - h.min[i - 1]!)) / span, mph: run > 0 ? h.mph : 0 };
  }
  return { mi: h.mi[n - 1]!, mph: 0 };
}

/** A truck's place as drawn, kept from one look to the next. */
export interface Drawn {
  /** What makes it the same run: a truck with another is somewhere else, and is drawn there at once. */
  run: string;
  /** Miles along its leg, as drawn. */
  done: number;
  /** Miles along its leg as worked out from the world, and the minute they were worked out for. */
  real: number;
  min: number;
  /** Miles it is drawn short of its real place while it makes up ground the hour's result put it ahead by. */
  lag: number;
}

/** Game minutes over which a truck found further on than it was drawn makes up most of the difference. */
const CATCH_UP_MIN = 8;

/** Further than any truck rolls in an hour (miles): drawn this far past its real place, it isn't waiting for an hour's correction. */
const HOUR_MI = 90;

/** The run a truck is on: another road, another end, or another load on it is another run. */
export const runOf = (t: Truck): string => `${t.hub}>${t.targetHub}|${t.place}>${t.targetPlace}|${t.loadId}|${t.status}`;

/**
 * The next look at a truck. On the same run it's never drawn further back than it was: found behind its drawn place (a stop
 * nobody could know of), it stands where it's drawn until its real place comes up to it; found ahead, it makes up the ground
 * over a few minutes. Another run, or a place more than an hour's road behind the drawn one, is a real change of place (a new
 * leg, a turn, a tow, a run missed while the page slept) and shows at once.
 */
export function drawOn(had: Drawn | undefined, run: string, real: number, min: number, mph: number): Drawn {
  if (!had || had.run !== run || real < had.done - HOUR_MI) return { run, done: real, real, min, lag: 0 };
  const dt = Math.max(0, min - had.min);
  const came = real - had.real;
  let lag = had.lag * Math.exp(-dt / CATCH_UP_MIN);
  const could = (Math.max(45, mph) * 1.15 * dt) / HOUR + 0.05;
  // Further on than it could have rolled since the last look; on a page that slept it could have, and it's there at once.
  if (came > could) lag += came - could;
  else if (came < 0) lag = Math.max(0, lag + came);
  return { run, done: Math.max(had.done, real - lag), real, min, lag };
}
