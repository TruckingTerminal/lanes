import type { Company, GameEvent, World } from "@lanes/engine";
import { PENDING } from "./copy-pending.js";
import { fdFull, weekdayDate } from "./format.js";
import { truckNumber } from "./trucknos.js";

/**
 * Page batch P30, items 1 and 2: bills between companies paid in part from what the payer held (solvency.ts payCompany,
 * insolvency.paysFromHoldings), what is held back (Company.owedTo), and what a person's company's wind-up hands in and its
 * restart says (insolvency.windUpSettlesFully). The page reads the engine's events and lists; it works out nothing again.
 */

/** The events this module gives words. */
export type OwedEvent = Extract<GameEvent, { kind: "heldBack" | "owedPaid" | "owedLost" | "owedForfeited" | "windUpSettled" | "restarted" }>;

const nameOf = (w: World, id: number): string => w.companies[id - 1]?.name ?? "Another company";
const truckOf = (w: World, id: number): number => {
  const t = w.trucks[id - 1];
  return t && t.id === id ? truckNumber(w, t) || id : id;
};
/** Whole FD, never "0" for a sum under one: the cents shown as they are. */
const fdOf = (x: number): string => (Math.abs(x) >= 0.5 ? fdFull(x) : x.toFixed(2));

/** What a bill was, from its ledger ref (the refs payCompany's callers give it). */
export function owedBill(w: World, ref: string): string {
  const n = (re: RegExp): number | null => {
    const m = re.exec(ref);
    return m ? Number(m[1]) : null;
  };
  let x: number | null;
  if ((x = n(/^lease:week:(\d+)$/)) !== null) return PENDING.owedBillLeaseWeek(truckOf(w, x));
  if ((x = n(/^lease:term:(\d+)$/)) !== null) return PENDING.owedBillLeaseTerm(truckOf(w, x));
  if ((x = n(/^detention:(\d+)$/)) !== null) return PENDING.owedBillDetention(x);
  if ((x = n(/^rebroker:(\d+)$/)) !== null) return PENDING.owedBillLoadPay(x);
  if ((x = n(/^rest:(\d+)$/)) !== null) return PENDING.owedBillParking(truckOf(w, x));
  if (/^receivable:\d+$/.test(ref)) return PENDING.owedBillInvoice;
  if ((x = n(/^(?:fee:)?load:(\d+)$/)) !== null) return PENDING.owedBillLoad(x);
  if (/^(breakdown|fix|rebuild|refurb|crash|oos|repair|service):/.test(ref)) return PENDING.owedBillShop;
  return PENDING.owedBillOther;
}

const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const nth = (n: number): string => ORDINAL[n - 1] ?? `${n}th`;

/**
 * The feed's line for one of these events, for the company `youId` (the event's own companyId), with its tone; null when
 * there is nothing to say (a wind-up start that handed nothing in).
 */
export function owedEventLine(w: World, youId: number, e: OwedEvent): { text: string; cls: string } | null {
  switch (e.kind) {
    case "heldBack": {
      const bill = owedBill(w, e.ref);
      const paid = e.paidFd >= 0.005 ? fdOf(e.paidFd) : null;
      return youId === e.payerId
        ? { text: PENDING.heldBackYouPaid(nameOf(w, e.payeeId), bill, fdOf(e.billFd), paid, fdOf(e.heldFd)), cls: "bad" }
        : { text: PENDING.heldBackPaidYou(nameOf(w, e.payerId), bill, fdOf(e.billFd), paid, fdOf(e.heldFd)), cls: "warn" };
    }
    case "owedPaid":
      return { text: PENDING.owedPaid(nameOf(w, e.payerId), fdOf(e.paidFd), owedBill(w, e.ref)), cls: "good" };
    case "owedLost":
      return { text: PENDING.owedLost(nameOf(w, e.payerId), fdOf(e.lostFd), w.companies[e.payerId - 1]?.retiredDay !== undefined), cls: "bad" };
    case "owedForfeited":
      return { text: PENDING.owedForfeited(nameOf(w, e.payerId), fdOf(e.lostFd)), cls: "bad" };
    case "windUpSettled": {
      const deposit = e.depositFd >= 0.5 ? fdFull(e.depositFd) : null;
      const paper = e.paperFd >= 0.5 ? fdFull(e.paperFd) : null;
      return deposit || paper ? { text: PENDING.windUpSettled(deposit, paper), cls: "" } : null;
    }
    case "restarted":
      return { text: PENDING.restarted(e.waitedDays, nth(e.windUps), e.paperToFactorFd >= 0.5 ? fdFull(e.paperToFactorFd) : null), cls: "warn" };
  }
}

/** One company's bills held back, for one other company: their sum and the day of the oldest. */
export interface HeldRow {
  companyId: number;
  name: string;
  fd: number;
  sinceDay: number;
}

/** Rows by company, in order of their oldest bill. */
function byCompany(w: World, entries: { id: number; fd: number; day: number }[]): HeldRow[] {
  const m = new Map<number, HeldRow>();
  for (const e of entries) {
    const r = m.get(e.id);
    if (r) {
      r.fd += e.fd;
      r.sinceDay = Math.min(r.sinceDay, e.day);
    } else m.set(e.id, { companyId: e.id, name: nameOf(w, e.id), fd: e.fd, sinceDay: e.day });
  }
  return [...m.values()].filter((r) => r.fd >= 0.005).sort((a, b) => a.sinceDay - b.sinceDay || a.companyId - b.companyId);
}

/**
 * Money's card (item 2): what the company holds back for others (its own Company.owedTo: to whom, how much, since when) and
 * what others hold back for it (other companies' owedTo entries naming it), each with its total.
 */
export function heldBackFor(w: World, c: Company): { owe: HeldRow[]; oweFd: number; owed: HeldRow[]; owedFd: number } {
  const owe = byCompany(w, (c.owedTo ?? []).map((e) => ({ id: e.to, fd: e.fd, day: e.day })));
  const mine: { id: number; fd: number; day: number }[] = [];
  for (const o of w.companies) if (o !== c && o.owedTo) for (const e of o.owedTo) if (e.to === c.id) mine.push({ id: o.id, fd: e.fd, day: e.day });
  const owed = byCompany(w, mine);
  return { owe, oweFd: owe.reduce((s, r) => s + r.fd, 0), owed, owedFd: owed.reduce((s, r) => s + r.fd, 0) };
}

/** A held-back row in Money's words. */
export const heldRowLine = (r: HeldRow): string => PENDING.heldRow(r.name, fdOf(r.fd), weekdayDate(r.sinceDay));
