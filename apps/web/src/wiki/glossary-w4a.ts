import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";

/** Pack W4A's terms: the words its articles (O3–O9, P1–P3) introduce. */
export const terms = (cfg: EconomyConfig): Term[] => [
  { id: "co-driver", word: "Co-driver", def: "The second driver on a team truck; the two take turns at the wheel.", article: "hot-loads-and-teams" },
  { id: "condition", word: "Condition", def: "How worn a truck or trailer is, from 100% new to 0% worn out; it moves fuel, upkeep and breakdowns.", article: "wear-and-repair" },
  { id: "breakdown", word: "Breakdown", def: "A truck stopped on the road for repairs: hours lost, and a bill on a truck you own.", article: "wear-and-repair" },
  { id: "rebuild", word: "Rebuild", def: "A shop job that takes a worn truck you own back to full condition, a limited number of times.", article: "wear-and-repair" },
  { id: "truck-level", word: "Truck level", def: "A truck's milestone on its odometer; every few levels it burns a little less fuel.", article: "wear-and-repair" },
  { id: "potential", word: "Potential", def: "The best a driver or dispatcher will ever be; their skill grows toward it with the work.", article: "drivers" },
  { id: "fatigue", word: "Fatigue", def: "How worn down a driver is, from weeks on the road and long days; it raises crash odds and slows them.", article: "fatigue-and-home" },
  { id: "day-off", word: "Day off", def: `A day a driver spends at home without driving; ${cfg.fatigue.resetDays} in a row clear their fatigue.`, article: "fatigue-and-home" },
  { id: "theft-hotspot", word: "Theft hotspot", def: "An area around a freight city where cargo thieves are more active than elsewhere.", article: "cargo-theft-today" },
];
