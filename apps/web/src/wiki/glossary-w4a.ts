import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";

/** Pack W4A's terms: the words its articles (O3–O9, P1–P3) introduce. */
export const terms = (cfg: EconomyConfig): Term[] => [
  { id: "co-driver", word: "Co-driver", def: "The second driver on a team truck. The two of them take turns at the wheel.", article: "hot-loads-and-teams" },
  { id: "condition", word: "Condition", def: "How worn a truck or trailer is, from 100% when it's new to 0% when it's worn out. It affects fuel, upkeep and breakdowns.", article: "wear-and-repair" },
  { id: "breakdown", word: "Breakdown", def: "When a truck stops on the road and needs repairs. You lose hours, and if you own the truck, you get the bill.", article: "wear-and-repair" },
  { id: "rebuild", word: "Rebuild", def: "A shop job that brings a worn truck you own back to full condition. You can only do it a limited number of times.", article: "wear-and-repair" },
  { id: "truck-level", word: "Truck level", def: "A milestone on a truck's odometer. Every few levels, the truck burns a little less fuel.", article: "wear-and-repair" },
  { id: "potential", word: "Potential", def: "The best a driver or dispatcher will ever be. Their skill grows toward it as they work.", article: "drivers" },
  { id: "fatigue", word: "Fatigue", def: "How worn down a driver is from long days and weeks on the road. Fatigue makes a crash more likely and slows the driver down.", article: "fatigue-and-home" },
  { id: "day-off", word: "Day off", def: `A day a driver spends at home without driving. ${cfg.fatigue.resetDays} in a row clear their fatigue.`, article: "fatigue-and-home" },
  { id: "theft-hotspot", word: "Theft hotspot", def: "An area around a freight city where cargo thieves are more active than they are in other places.", article: "cargo-theft-today" },
];
