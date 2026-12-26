import type { EconomyConfig } from "@lanes/config";
import { feeSaid, billDays } from "./feefacts.js";
import type { Term } from "./glossary.js";
import { num, pct } from "./kit.js";

/**
 * Pack W93's terms (docs batch W93): the company fees (engine fees.ts, token.fees) and the allowance on FD sold with the
 * haulers' pot (engine allowance.ts, token.exchange.allowance), each said with its switch, and the wind-up (engine
 * solvency.ts), which runs in every world.
 */
export const terms = (cfg: EconomyConfig): Term[] => {
  const k = cfg.token.fees;
  const a = cfg.token.exchange.allowance;
  const fees = k.enabled;
  const sells = k.enabled && a.enabled;
  const off = "switched off in this world";
  return [
    {
      id: "weekly-fee",
      word: "Weekly fee",
      def: fees ? `What a person's carrier pays to run: ${feeSaid(cfg, k.weekUsd)} every ${num(billDays(cfg))} game days for up to ${num(k.includedTrucks)} trucks, more for each truck beyond.` : `A small bill for running a carrier, once a real week; ${off}.`,
      article: "the-weekly-fee-and-authority-fee",
      ...(fees ? { heading: "the-weekly-fee" } : {}),
    },
    {
      id: "authority-fee",
      word: "Authority fee",
      def: fees ? `What filing your authority on the Fees page costs: ${feeSaid(cfg, k.authorityUsd)} on a company's first day, a little more each day after. Filing opens selling FD and more than ${num(k.includedTrucks)} trucks.` : `A filing fee a carrier would pay before it sold FD or ran a bigger fleet; ${off}.`,
      article: "the-weekly-fee-and-authority-fee",
      ...(fees ? { heading: "the-authority-fee" } : {}),
    },
    {
      id: "fee-credit",
      word: "Fee credit",
      def: fees && k.prepay.enabled ? "Weeks of the company fee paid ahead, held in dollars. Each weekly bill draws on it first; it isn't refunded." : `Weeks of a company fee paid ahead; ${off}.`,
      article: "prepaying",
      ...(fees && k.prepay.enabled ? { heading: "what-youre-holding" } : {}),
    },
    {
      id: "wind-up",
      word: "Wind-up",
      def: `The selling-off of a company that went broke${fees ? ", closed for unpaid fees" : ""} or lost its authority: its own trucks go to the used lot at falling prices and its staff are let go.`,
      article: "going-broke",
    },
    {
      id: "selling-allowance",
      word: "Selling allowance",
      def: sells ? `The FD a company may sell at the exchange's normal fee. The loaded miles it delivers earn it; FD sold beyond it is charged ${pct(Math.max(a.penaltyPct, cfg.token.exchange.sellFeePct))}.` : `A limit on the FD a company may sell at the normal fee, earned by loaded miles; ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "how-miles-earn-it" } : {}),
    },
    {
      id: "haul-odometer",
      word: "Haul odometer",
      def: sells ? "A company's loaded miles delivered, each load's divided by its trucks in service. The higher it stands, the more allowance a loaded mile adds." : `A count of loaded miles a truck in service, which sets what a mile adds to the selling allowance; ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "how-miles-earn-it" } : {}),
    },
    {
      id: "haulers-pot",
      word: "Haulers' pot",
      def: sells ? "FD charged on sales beyond an allowance, and part of what companies closed for unpaid fees held, paid out to paid-up carriers by the loaded mile." : `A pot of FD paid out to carriers by the loaded mile; ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "the-haulers-pot" } : {}),
    },
  ];
};
