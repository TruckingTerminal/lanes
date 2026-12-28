import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { days, fd, hours, mph, pct } from "./kit.js";

/**
 * Pack W1B's glossary entries: the words its articles introduce (Z9 to Z15, R9, R10), in glossary.ts's shape. A figure
 * comes from the config, like an article's.
 */
export function glossaryW1b(cfg: EconomyConfig): Term[] {
  const a = cfg.docks.appointment;
  const crash = cfg.safety.crash;
  const rv = cfg.safety.review;
  const sf = cfg.safety;
  const r = cfg.roads;
  const terms: Term[] = [
    // Z9, docks
    {
      id: "appointment",
      word: "Appointment",
      def: cfg.docks.enabled
        ? `A set time to load or unload at a dock, booked ahead. In LANES, your slot is the first full hour that's at least ${hours(a.leadMinutes / 60)} after your truck is expected to get there.`
        : "A set time to load or unload at a dock, booked ahead.",
      article: "docks",
    },
    { id: "first-come-first-served", word: "First come, first served", def: "A dock that doesn't take appointments. While it's open, it loads trucks in the order they show up.", article: "docks" },
    { id: "dwell-time", word: "Dwell time", def: "How long a truck spends at a dock from the time it arrives until it leaves, including loading or unloading.", article: "docks" },
    // Z10, authority, insurance and tax
    { id: "registration-number", word: "Registration number", def: "The number a trucking company gets when it registers with the federal regulator to run trucks across state lines. Its inspections, crashes and audits are filed under it.", article: "authority-insurance-tax", heading: "the-numbers-that-let-you-haul" },
    {
      id: "authority",
      word: "Authority",
      def: `Permission to haul freight for hire. In LANES, it costs ${fd(cfg.permits.carrierAuthorityFd)} when you form your company and again at the end of every game year. A carrier that's rated unsatisfactory can lose it.`,
      article: "authority-insurance-tax",
    },
    { id: "cargo-insurance", word: "Cargo insurance", def: `Insurance on the freight a truck carries. In LANES, if a load is lost in a crash, you don't get paid for it, and you pay up to the ${fd(crash.cargoDeductibleFd)} deductible.`, article: "authority-insurance-tax" },
    ...(cfg.assets.enabled
      ? [{ id: "physical-damage-cover", word: "Physical damage coverage", def: `Insurance on the truck and trailer themselves. In LANES, it costs ${pct(cfg.assets.physicalDamage.annualShareOfValue, 1)} of the value of what you own each year.`, article: "authority-insurance-tax" }]
      : []),
    { id: "deductible", word: "Deductible", def: "The part of a loss you pay yourself before your insurance pays the rest.", article: "authority-insurance-tax" },
    { id: "surety-bond", word: "Surety bond", def: "A guarantee, bought from a surety company, that a business will pay what it owes. US freight brokers have to have one.", article: "authority-insurance-tax" },
    ...(cfg.costs.fuelTax.enabled
      ? [{ id: "fuel-tax-agreement", word: "Fuel-tax agreement", def: `An agreement that lets a carrier file one fuel tax return for the US states and Canadian provinces. The carrier files it every quarter with its home state, which splits the tax among the places its trucks drove. LANES keeps it simpler and bills you ${fd(cfg.costs.fuelTax.perGal, 2)} a gallon each month.`, article: "authority-insurance-tax" }]
      : []),
    { id: "excise-tax", word: "Excise tax", def: "A tax on one kind of purchase. The US charges one on new heavy trucks and trailers.", article: "authority-insurance-tax" },
    // Z11, safety and enforcement
    { id: "weigh-station", word: "Weigh station", def: "A roadside checkpoint where trucks are weighed and may be pulled in for an inspection.", article: "safety-enforcement" },
    { id: "inspection", word: "Inspection", def: "A roadside check of the driver, the logs, the truck or all three. Any problems turn into points on your safety record.", article: "safety-enforcement" },
    { id: "defect", word: "Defect", def: `Something wrong with a truck, such as a worn brake or a dead light. In LANES, you can fix defects for ${fd(sf.maintenance.fixFdPerDefect)} each before an inspector finds them.`, article: "safety-enforcement" },
    { id: "safety-scores", word: "Safety scores", def: "Scores the US regulator gives a carrier based on its inspections and crashes, one for each area of safety. LANES keeps four scores like that. They start at 0, and lower is better.", article: "safety-enforcement" },
    { id: "new-entrant-audit", word: "New entrant audit", def: `The first safety audit of a new carrier. In LANES, it comes when your authority is ${days(rv.newEntrantDay)} old.`, article: "safety-enforcement" },
    { id: "compliance-review", word: "Compliance review", def: "An auditor's check of a carrier's records. It ends with a safety rating, and sometimes with fines.", article: "safety-enforcement" },
    { id: "safety-rating", word: "Safety rating", def: "The grade an audit gives a carrier: satisfactory, conditional or unsatisfactory. A carrier doesn't have one until its first audit.", article: "safety-enforcement" },
    { id: "satisfactory", word: "Satisfactory", def: "The best safety rating. The auditor didn't find any problems worth acting on.", article: "safety-enforcement" },
    { id: "conditional-rating", word: "Conditional rating", def: "The middle safety rating. You have problems to fix, your insurance premium goes up, and some brokers won't work with you.", article: "safety-enforcement" },
    { id: "unsatisfactory", word: "Unsatisfactory", def: `The worst safety rating. In LANES, a carrier that's still unsatisfactory at the follow-up ${days(rv.rereviewDays.unsatisfactory)} later loses its authority.`, article: "safety-enforcement" },
    // Z12, seasons and cycles
    { id: "produce-season", word: "Produce season", def: "The months when fruits and vegetables are picked and shipped. It moves north from the far south through spring and summer, and refrigerated trailers get scarce wherever it is.", article: "seasons-and-cycles" },
    { id: "freight-cycle", word: "Freight cycle", def: "The way the whole freight market swings over the years between booms, when there aren't enough trucks, and slumps, when there are too many.", article: "seasons-and-cycles" },
    // Z13, drivers and dispatchers
    { id: "cdl", word: "CDL", def: "A commercial driver's license, which you need to drive a tractor-trailer in the US.", article: "drivers-and-dispatchers" },
    { id: "per-diem", word: "Per diem", def: `A daily allowance for a driver's meals and expenses on the road. In LANES, you pay ${fd(cfg.labor.driver.perDiemFd)} per driver for each day a truck sits idle away from home.`, article: "drivers-and-dispatchers" },
    { id: "layover", word: "Layover", def: "A day a truck and its driver spend waiting away from home for the next load.", article: "drivers-and-dispatchers" },
    // Z14, how carriers grow and fail
        { id: "fleet", word: "Fleet", def: "All the trucks a company runs.", article: "how-carriers-grow-and-fail" },
    { id: "repossession", word: "Repossession", def: "When a lender takes back the truck because the payments on its loan stopped.", article: "how-carriers-grow-and-fail" },
    // Z15, roads and weather
    { id: "interstate", word: "Interstate", def: `A highway in the US interstate system. It's divided, with ramps and no crossings, and interstates are the main roads for long-haul freight. In LANES, trucks average ${mph(r.routing.mph[0])} on them.`, article: "roads-and-weather" },
    { id: "two-lane-highway", word: "Two-lane highway", def: `A road with one lane each way. It's slower and more dangerous than an interstate. In LANES, trucks average ${mph(r.routing.mph[1])} on one, and the odds of a crash are higher.`, article: "roads-and-weather" },
    { id: "toll", word: "Toll", def: "A charge for using a road, by the trip or by the mile. Trucks pay more than cars.", article: "roads-and-weather" },
    { id: "turnpike", word: "Turnpike", def: "A toll highway, especially the long ones of the East and Midwest, such as the Pennsylvania Turnpike.", article: "roads-and-weather" },
    { id: "chain-law", word: "Chain law", def: "A rule in mountain states that trucks have to carry tire chains, or put them on, to cross a pass in the snow. A pass can close for hours.", article: "roads-and-weather" },
    { id: "grade", word: "Grade", def: "How steep a road is, measured by how much it climbs over a distance. A long grade slows a loaded truck down and heats up its brakes.", article: "roads-and-weather" },
    // R9 and R10
    { id: "ruleset", word: "Ruleset", def: "All the numbers and settings a world runs on. A world keeps the ruleset it started with.", article: "one-fair-world" },
  ];
  return terms;
}
