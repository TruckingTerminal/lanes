import type { ArticleSource } from "../kit.js";
import authorityInsuranceTax from "./from-zero/authority-insurance-tax.js";
import docks from "./from-zero/docks.js";
import driversAndDispatchers from "./from-zero/drivers-and-dispatchers.js";
import howCarriersGrowAndFail from "./from-zero/how-carriers-grow-and-fail.js";
import roadsAndWeather from "./from-zero/roads-and-weather.js";
import safetyEnforcement from "./from-zero/safety-enforcement.js";
import seasonsAndCycles from "./from-zero/seasons-and-cycles.js";
import gameTime from "./reference/game-time.js";
import oneFairWorld from "./reference/one-fair-world.js";

/** Pack W1B: Z9 to Z15 of "Trucking from zero", R9 and R10. */
const packW1b: ArticleSource[] = [
  docks,
  authorityInsuranceTax,
  safetyEnforcement,
  seasonsAndCycles,
  driversAndDispatchers,
  howCarriersGrowAndFail,
  roadsAndWeather,
  gameTime,
  oneFairWorld,
];

export default packW1b;
