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
        ? `A set time to load or unload at a dock, booked ahead. In LANES the slot is the first whole hour at least ${hours(a.leadMinutes / 60)} past the truck's expected arrival.`
        : "A set time to load or unload at a dock, booked ahead.",
      article: "docks",
    },
    { id: "first-come-first-served", word: "First come, first served", def: "A dock with no appointments: trucks are loaded in the order they arrive, during its hours.", article: "docks" },
    { id: "dwell-time", word: "Dwell time", def: "How long a truck spends at a dock from arrival to leaving, loading or unloading included.", article: "docks" },
    // Z10, authority, insurance and tax
    { id: "registration-number", word: "Registration number", def: "The number a trucking company gets when it registers with the federal regulator to run trucks across state lines. Its inspections, crashes and audits are filed under it.", article: "authority-insurance-tax", heading: "the-numbers-that-let-you-haul" },
    {
      id: "authority",
      word: "Authority",
      def: `Permission to haul freight for hire. In LANES it costs ${fd(cfg.permits.carrierAuthorityFd)} when the company is formed and again every time the game's year closes, and a carrier rated unsatisfactory can lose it.`,
      article: "authority-insurance-tax",
    },
    { id: "cargo-insurance", word: "Cargo insurance", def: `Cover for the freight a truck carries. In LANES a load lost in a crash isn't paid for, and costs you up to its ${fd(crash.cargoDeductibleFd)} deductible.`, article: "authority-insurance-tax" },
    ...(cfg.assets.enabled
      ? [{ id: "physical-damage-cover", word: "Physical damage cover", def: `Insurance on the truck and trailer themselves. In LANES it costs ${pct(cfg.assets.physicalDamage.annualShareOfValue, 1)} of what you own a year.`, article: "authority-insurance-tax" }]
      : []),
    { id: "deductible", word: "Deductible", def: "The part of an insured loss the insured pays before the insurer pays the rest.", article: "authority-insurance-tax" },
    { id: "surety-bond", word: "Surety bond", def: "A guarantee bought from a surety company that a business will pay what it owes; US freight brokers must hold one.", article: "authority-insurance-tax" },
    ...(cfg.costs.fuelTax.enabled
      ? [{ id: "fuel-tax-agreement", word: "Fuel-tax agreement", def: `The pact under which the US states and Canadian provinces share one fuel-tax return: a carrier files it each quarter with its home state, which splits the tax among the places the trucks drove in. LANES bills ${fd(cfg.costs.fuelTax.perGal, 2)} a gallon each month instead.`, article: "authority-insurance-tax" }]
      : []),
    { id: "excise-tax", word: "Excise tax", def: "A tax on one kind of purchase. The US charges one on new heavy trucks and trailers.", article: "authority-insurance-tax" },
    // Z11, safety and enforcement
    { id: "weigh-station", word: "Weigh station", def: "A roadside checkpoint where trucks are weighed and may be pulled in for an inspection.", article: "safety-enforcement" },
    { id: "inspection", word: "Inspection", def: "A roadside check of the driver, the logs, the truck or all three. Problems found become points on the safety record.", article: "safety-enforcement" },
    { id: "defect", word: "Defect", def: `Something wrong with a truck, such as a worn brake or a dead light. In LANES you can fix them for ${fd(sf.maintenance.fixFdPerDefect)} each before an inspector finds them.`, article: "safety-enforcement" },
    { id: "safety-scores", word: "Safety scores", def: "The US regulator's measures that turn a carrier's inspections and crashes into scores, one per area. LANES keeps four measures like it, from 0 up, lower is better.", article: "safety-enforcement" },
    { id: "new-entrant-audit", word: "New entrant audit", def: `The first safety audit of a new carrier. In LANES it comes at ${days(rv.newEntrantDay)}.`, article: "safety-enforcement" },
    { id: "compliance-review", word: "Compliance review", def: "An auditor's visit to a carrier's records, which ends in a safety rating and sometimes fines.", article: "safety-enforcement" },
    { id: "safety-rating", word: "Safety rating", def: "The grade an audit gives a carrier: satisfactory, conditional or unsatisfactory. Until its first audit a carrier has none.", article: "safety-enforcement" },
    { id: "satisfactory", word: "Satisfactory", def: "The best safety rating: no problems worth acting on.", article: "safety-enforcement" },
    { id: "conditional-rating", word: "Conditional rating", def: "The middle safety rating: problems to fix, a higher premium and some brokers' doors shut.", article: "safety-enforcement" },
    { id: "unsatisfactory", word: "Unsatisfactory", def: `The worst safety rating. In LANES a carrier that is still unsatisfactory at the follow-up ${days(rv.rereviewDays.unsatisfactory)} later loses its authority.`, article: "safety-enforcement" },
    // Z12, seasons and cycles
    { id: "produce-season", word: "Produce season", def: "The months when fruit and vegetables are harvested and shipped, moving north from the far south through spring and summer; reefers run short where it is.", article: "seasons-and-cycles" },
    { id: "freight-cycle", word: "Freight cycle", def: "The years-long swing of the whole freight market between booms, when trucks are short, and slumps, when they're too many.", article: "seasons-and-cycles" },
    // Z13, drivers and dispatchers
    { id: "cdl", word: "CDL", def: "A commercial driver's licence: in the US, what it takes to drive a tractor-trailer.", article: "drivers-and-dispatchers" },
    { id: "per-diem", word: "Per diem", def: `A daily allowance for a driver's meals and costs on the road. In LANES, ${fd(cfg.labor.driver.perDiemFd)} a driver for each day a truck sits idle away from home.`, article: "drivers-and-dispatchers" },
    { id: "layover", word: "Layover", def: "A day a truck and its driver spend waiting away from home for the next load.", article: "drivers-and-dispatchers" },
    // Z14, how carriers grow and fail
        { id: "fleet", word: "Fleet", def: "All the trucks a company runs.", article: "how-carriers-grow-and-fail" },
    { id: "repossession", word: "Repossession", def: "A lender taking back the truck that secures a loan after payments stop.", article: "how-carriers-grow-and-fail" },
    // Z15, roads and weather
    { id: "interstate", word: "Interstate", def: `A US interstate highway: divided, with ramps and no crossings, the main road for long-haul freight. In LANES trucks average ${mph(r.routing.mph[0])} on them.`, article: "roads-and-weather" },
    { id: "two-lane-highway", word: "Two-lane highway", def: `A road with one lane each way: slower and more dangerous than an interstate. In LANES, ${mph(r.routing.mph[1])} and higher crash odds.`, article: "roads-and-weather" },
    { id: "toll", word: "Toll", def: "A charge for using a road, paid by the trip or the mile; trucks pay more than cars.", article: "roads-and-weather" },
    { id: "turnpike", word: "Turnpike", def: "A toll highway, especially the long ones of the East and Midwest, such as the Pennsylvania Turnpike.", article: "roads-and-weather" },
    { id: "chain-law", word: "Chain law", def: "A mountain state's rule that trucks must carry or fit tire chains on a pass in snow; a pass can close for hours.", article: "roads-and-weather" },
    { id: "grade", word: "Grade", def: "How steep a road is: the rise over the distance. A long one slows a loaded truck and heats its brakes.", article: "roads-and-weather" },
    // R9 and R10
    { id: "ruleset", word: "Ruleset", def: "Every figure and switch a world runs on. A world keeps the ruleset it was opened on.", article: "one-fair-world" },
  ];
  return terms;
}
