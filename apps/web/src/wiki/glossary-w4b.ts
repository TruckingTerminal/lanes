import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { pct } from "./kit.js";

/** Pack W4B's glossary: people (P4 to P6), safety and the law (L1 to L7). Figures come from the config. */
export const terms = (cfg: EconomyConfig): Term[] => {
  const m = cfg.labor.managers;
  const pull = cfg.safety.enforcement.pullIn;
  return [
    { id: "ops-manager", word: "Operations manager", def: `The manager who keeps dispatch and paperwork in order. If you have more than ${m.ops.requiredAbove} trucks, you need one.`, article: "managers", ...(m.enabled ? { heading: "operations-manager" } : {}) },
    { id: "maintenance-manager", word: "Maintenance manager", def: `The manager who runs the shop schedule, so you get fewer breakdowns and cheaper upkeep. If you have more than ${m.maint.requiredAbove} trucks, you need one.`, article: "managers", ...(m.enabled ? { heading: "maintenance-manager" } : {}) },
    { id: "security-manager", word: "Security manager", def: "An optional manager who cuts cargo theft and trims the insurance premium.", article: "managers" },
    { id: "sales-rep", word: "Sales rep", def: cfg.contracts.direct.enabled ? `An optional hire who brings in contract offers from shippers. Without a sales rep, you don't get any. Each rep makes room for ${m.sales.contractsEach} contracts, at up to ${pct(m.sales.ratePremium)} over the rate.` : "An optional hire who brings in more contract offers from shippers, at a slightly better rate.", article: "managers" },
    { id: "ceo", word: "CEO", def: "An optional hire for a big company who makes every manager and the dispatch team work a little better.", article: "managers" },
    { id: "auto-staff", word: "Auto-staff", def: "A switch on the Staff page. Every day, it hires drivers and puts them in trucks for you, and it hires dispatchers and managers and lets them go.", article: "auto-staff" },
    { id: "pay-floor", word: "Pay floor", def: `The lowest pay someone will stay for. It's ${pct(cfg.labor.payFloorShareOfMarket)} of what the market pays a person with their skill.`, article: "hiring-and-keeping", ...(cfg.labor.payFloorShareOfMarket > 0 ? { heading: "pay-floor" } : {}) },
    { id: "poaching", word: "Poaching", def: "Hiring someone away from another company by offering enough extra pay to make them move.", article: "hiring-and-keeping", heading: "poaching" },
    { id: "sign-on-bonus", word: "Sign-on bonus", def: `What a company pays someone it hires away from another company. It's ${cfg.labor.hiring.signOnWeeks} weeks of their new pay.`, article: "hiring-and-keeping", heading: "poaching" },
    { id: "reputation", word: "Reputation", def: "How much shippers and brokers trust your company, as a percentage. It counts in every bid you make.", article: "reputation" },
    { id: "safety-alert", word: "Safety alert", def: `A warning that one area of your safety record has reached its limit. While it's on, open weigh stations pull your trucks in ${pct(pull.alert)} of the time.`, article: "safety-record", heading: "alerts" },
    { id: "out-of-service", word: "Out of service", def: "Ordered off the road at an inspection until the problem is fixed. A driver has to rest, and a truck gets repaired right where it is.", article: "inspections", heading: "out-of-service" },
  ];
};
