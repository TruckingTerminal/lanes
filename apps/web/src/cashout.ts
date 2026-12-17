import { cashNowRate, windUpFd, type Company, type World } from "@lanes/engine";
import { invoices, weekBills } from "./ledger.js";

/** The open invoices a company cashes to come back over the wind-up line today: their ids, what lands, the fees. */
export interface CashPlan {
  kind: "cash";
  invoiceIds: number[];
  landsFd: number;
  feeFd: number;
  /** The last of their due days. */
  byDay: number;
  /** Under a factoring contract (its rate), or at the spot rate. */
  contract: boolean;
}

/**
 * The way out for a company under the wind-up line (the sum the weekly check reads, solvency.ts windUpFd) that is owed
 * enough: the invoices to cash now (cash_invoice), so it stands over zero with the next check's bills paid, or, when its
 * open invoices don't reach that, over the line. Under a factoring contract the freshest first, the cheapest to cash; at
 * the spot rate the largest first, the fewest. Null when it is over the line, when they don't reach it, or with cash now off.
 */
export function cashPlan(w: World, c: Company): CashPlan | null {
  const pay = w.cfg.token.payment;
  if (!pay.enabled || !pay.cashNow.enabled) return null;
  const line = -w.cfg.insolvency.debtLimitFd;
  let sum = windUpFd(w, c);
  if (sum >= line) return null;
  const open = invoices(w, c)
    .map((i) => ({ i, rate: cashNowRate(w, c, w.receivables.find((r) => r.id === i.id)!) }))
    .filter((x): x is { i: (typeof x)["i"]; rate: number } => typeof x.rate === "number");
  open.sort((a, b) => (c.factoring ? b.i.dueDay - a.i.dueDay : b.i.amountFd - a.i.amountFd) || a.i.id - b.i.id);
  const goal = weekBills(w, c).fd;
  const picked: typeof open = [];
  for (const x of open) {
    if (sum >= goal) break;
    picked.push(x);
    sum += x.i.amountFd * (1 - x.rate);
  }
  if (!picked.length || sum < line) return null;
  const face = picked.reduce((s, x) => s + x.i.amountFd, 0);
  const fee = picked.reduce((s, x) => s + x.i.amountFd * x.rate, 0);
  return { kind: "cash", invoiceIds: picked.map((x) => x.i.id), landsFd: face - fee, feeFd: fee, byDay: Math.max(...picked.map((x) => x.i.dueDay)), contract: !!c.factoring };
}

/** Everything the company is owed and not yet paid, in FD. */
export const owedInAll = (w: World, c: Company): number => invoices(w, c).reduce((s, i) => s + i.amountFd, 0);
