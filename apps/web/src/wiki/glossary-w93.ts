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
      def: fees ? `What you pay to run a carrier. It's ${feeSaid(cfg, k.weekUsd)} every ${num(billDays(cfg))} game days for up to ${num(k.includedTrucks)} trucks, and more for each truck after that.` : `A small bill for running a carrier, once every real week. It's ${off}.`,
      article: "the-weekly-fee-and-authority-fee",
      ...(fees ? { heading: "the-weekly-fee" } : {}),
    },
    {
      id: "authority-fee",
      word: "Authority fee",
      def: fees ? `What it costs to file your authority on the Fees page. It's ${feeSaid(cfg, k.authorityUsd)} on your company's first day and a little more each day after that. You have to file before you can sell FD or run more than ${num(k.includedTrucks)} trucks.` : `A filing fee a carrier would pay before it could sell FD or run a bigger fleet. It's ${off}.`,
      article: "the-weekly-fee-and-authority-fee",
      ...(fees ? { heading: "the-authority-fee" } : {}),
    },
    {
      id: "fee-credit",
      word: "Fee credit",
      def: fees && k.prepay.enabled ? "Weeks of the company fee you've paid ahead, held in dollars. Each weekly bill comes out of it first. You can't get it refunded." : `Weeks of a company fee paid ahead. It's ${off}.`,
      article: "prepaying",
      ...(fees && k.prepay.enabled ? { heading: "what-youre-holding" } : {}),
    },
    {
      id: "wind-up",
      word: "Liquidation",
      def: `What happens to a company that went broke${fees ? ", closed for unpaid fees" : ""} or lost its authority. The company is shut down, and the trucks and trailers it owns are sold. The money goes to what it owes first. Its trucks go to the used lot at prices that keep dropping, and its staff is let go.`,
      article: "going-broke",
    },
    {
      id: "selling-allowance",
      word: "Selling allowance",
      def: sells ? `How much FD a company can sell at the exchange's normal fee. You earn it by delivering loaded miles. If you sell more than that, the extra is charged ${pct(Math.max(a.penaltyPct, cfg.token.exchange.sellFeePct))}.` : `A limit on how much FD a company can sell at the normal fee, earned by hauling loaded miles. It's ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "how-miles-earn-it" } : {}),
    },
    {
      id: "haul-odometer",
      word: "Haul odometer",
      def: sells ? "A running count of the loaded miles a company delivers. Each load's miles are divided by how many trucks the company has in service. The higher the count, the more each loaded mile adds to your allowance." : `A count of loaded miles per truck in service. It sets how much a mile adds to the selling allowance. It's ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "how-miles-earn-it" } : {}),
    },
    {
      id: "haulers-pot",
      word: "Haulers' pot",
      def: sells ? "A pot of FD that gets paid out by the loaded mile to carriers that are paid up on their fees. It comes from the charge on FD sold beyond an allowance, and from part of what was held by companies that closed for unpaid fees." : `A pot of FD paid out to carriers by the loaded mile. It's ${off}.`,
      article: "selling-fd-and-the-allowance",
      ...(sells ? { heading: "the-haulers-pot" } : {}),
    },
  ];
};
