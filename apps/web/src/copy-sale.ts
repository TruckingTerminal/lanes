import { grouped } from "./format.js";

/**
 * Julia's words for selling FD under the fees (ui/FdSale.tsx): filing authority, the allowance and a sale's quote, cash-outs
 * held, and the haulers' pot. Where money is at stake or a press can't be undone she is plain and calm; in the explaining
 * parts she is quick, with a light aside now and then. Every figure comes in from the engine or the config.
 */

const CENTS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const UP_TO_CENTS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
/** Dollars to the cent: a fee is billed to the cent. */
export const usdCents = (x: number): string => `$${CENTS.format(Math.max(0, x))}`;
/** FD to the cent where it has cents (the FD that pays a fee), whole otherwise. */
export const fdCents = (x: number): string => UP_TO_CENTS.format(x);
/** A dollar price for one FD: three figures that matter. */
export const perFd = (x: number): string => (x >= 1 ? usdCents(x) : `$${x > 0 ? Number(x.toPrecision(3)).toString() : "0"}`);
/** FD a loaded mile: up to three figures that matter, never an exponent. */
export const perMile = (x: number): string => (x >= 100 ? grouped(Math.round(x)) : x > 0 ? Number(x.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0");

export const SALE = {
  // --- Filing authority ---------------------------------------------------------------------------------------------
  fileTitle: "Your authority",
  fileWhat:
    "Authority is a carrier's licence to haul for pay in its own name. You file it before your first cash-out, and again after a closure or a wind-up. The fee starts the same for everyone and grows each real month until you file.",
  fileToday: (usd: string, fd: string, price: string) => `Filing today: ${usd}, paid as ${fd} FD at ${price} an FD.`,
  fileTodayUsd: (usd: string) => `Filing today: ${usd}, paid from your dollars.`,
  fileTodayEither: (usd: string, fd: string, price: string) => `Filing today: ${usd}, from your dollars or as ${fd} FD at ${price} an FD.`,
  rowFee: "Authority fee",
  rowInterest: (date: string) => `Interest since ${date}`,
  rowDue: "This week's fee, due now",
  rowAll: "In all",
  interestNote: (pct: number, days: number) => `The fee grows ${pct}% a real month (${days} game days) until you file, so sooner costs a little less.`,
  untilThen: (n: number) => `Until then your trucks haul as usual. Only selling FD, and running more than ${n} trucks, wait for it.`,
  fileWithDue: "Filing pays the week that's due as well, so the company is running again the moment it's filed.",
  changeTrucks: (n: number) => `Filing lifts the ${n}-truck limit.`,
  changeHeld: (fd: string) => `The ${fd} FD of allowance your miles have earned so far counts from that day.`,
  changeAllowance: "From then on, every loaded mile adds to what you may sell at the normal fee.",
  fileGo: (fd: string) => `File authority · ${fd} FD`,
  fileGoUsd: (usd: string) => `File authority · ${usd}`,
  fileAsk: (usd: string, fd: string) => `File your authority for ${usd}, paid as ${fd} FD now? It can't be undone.`,
  fileAskUsd: (usd: string) => `File your authority for ${usd} from your dollars now? It can't be undone.`,
  fileConfirm: (fd: string) => `File · ${fd} FD`,
  fileConfirmUsd: (usd: string) => `File · ${usd}`,
  fileDone: "Authority filed. Selling is open, and the truck limit is gone.",
  fileShortFd: (need: string, have: string) => `Filing takes ${need} FD and the company holds ${have} FD in cash, spend-only FD included.`,
  fileShortUsd: (need: string, have: string) => `Filing takes ${need} and your wallet holds ${have}.`,
  fileNoPrice: "FD has no dollar price at this moment, so filing in FD waits until it has one.",
  carrierFiles: "Your carrier files the authority for both companies. Selling from here opens once it has.",

  // --- Selling ------------------------------------------------------------------------------------------------------
  fileLine: (usd: string, fd: string, n: number) => `Your authority isn't filed yet: ${usd} today, ${fd} FD. Filing opens selling and lifts the ${n}-truck limit.`,
  fileLineUsd: (usd: string, n: number) => `Your authority isn't filed yet: ${usd} today. Filing opens selling and lifts the ${n}-truck limit.`,
  fileDoor: "File on the Fees page",
  shutStopped: "A fee is due: pay it first, and selling opens again.",
  shutClosed: "The company is closed for unpaid fees, so selling waits for its comeback.",

  // --- The allowance ------------------------------------------------------------------------------------------------
  allowRow: "Your allowance",
  allowValue: (fd: string) => `${fd} FD at the normal fee`,
  heldRow: "Waiting for your authority",
  heldValue: (fd: string) => `${fd} FD`,
  allowWhat: (high: string) =>
    `Your allowance is the FD you may sell at the exchange's normal fee. Loaded miles, the ones with freight aboard, earn it; FD sold beyond it pays ${high}.`,
  allowNone: "It's empty right now: your next delivered load adds to it.",
  allowHeld: "It counts the day you file, all of it.",
  howFold: "How it's earned",
  howNow: (now: string, full: string, miles: string, share: string) => `A loaded mile adds ${now} FD now. That climbs to ${full} FD as your haul odometer reaches ${miles} miles; yours is ${share} of the way.`,
  howFull: (full: string) => `A loaded mile adds ${full} FD, the full rate. Your trucks have earned their stripes.`,
  howOdo: "The haul odometer counts loaded miles over your trucks in service, so a fleet climbs at its average truck's pace.",
  howSpend: "A sale inside the allowance takes it down by what you sold; each delivery tops it up again.",

  // --- A sale's quote, as the player types ----------------------------------------------------------------------------
  quoteInside: (fd: string, normal: string) => `All ${fd} FD sits inside your allowance: the normal ${normal} fee.`,
  quoteSplit: (inside: string, normal: string, beyond: string, high: string) => `${inside} FD inside your allowance pays the normal ${normal} fee; the ${beyond} FD beyond it pays ${high}.`,
  quoteBeyond: (fd: string, high: string) => `Your allowance is empty today, so all ${fd} FD pays ${high}.`,
  quoteFee: (fee: string, rate: string) => `Fee: ${fee} FD, ${rate} of the sale.`,
  quoteLands: (net: string, usd: string) => `What lands: ${net} FD into the market, about ${usd} at today's price.`,
  quoteLandsCut: (net: string, usd: string, cut: string) => `What lands: ${net} FD into the market, about ${usd} at today's price after the ${cut} cash-out fee.`,
  quoteNoBid: "No dollars are waiting on the market's buying side yet, so a sale would find no buyer today.",
  quoteBridge: "The price on the day it clears decides the dollars.",
  quotePot: "The high fee's part over the normal one goes to the haulers' pot, which pays carriers by the loaded mile.",
  fit: (fd: string) => `Sell ${fd} FD instead`,

  // --- Cash-outs held -----------------------------------------------------------------------------------------------
  heldFile: "These wait until you file your authority. They keep their place and carry on once you have.",
  heldStopped: "These are held while this week's fee is unpaid. Pay it and they carry on where they were; if the company closes instead, they are forfeited with the rest.",
  heldClosed: "These were waiting when the company closed. When its wind-up ends they are forfeited with everything else it holds; coming back doesn't return them.",

  // --- The haulers' pot ---------------------------------------------------------------------------------------------
  potTitle: "Haulers' pot",
  potRate: (r: string) => `${r} FD a loaded mile`,
  potNoRate: "first rate coming",
  potDrewShort: (fd: string) => `you drew ${fd} FD`,
  potWhat:
    "The haulers' pot pays paid-up carriers for every loaded mile they deliver, a loaded mile being one with freight aboard. It fills from FD sold beyond an allowance and from companies closed for unpaid fees.",
  potRowIn: "In the pot",
  potRowRate: "The rate now",
  potRowPeriod: "You drew this pay period",
  potRowAll: "You drew in all",
  potHow: (days: number, date: string) => `Every ${days} days the pot is shared over the loaded miles carriers drove, and that sets the next rate: ${date}. Driving, it turns out, is the whole trick.`,
  potFirst: (date: string) => `No rate yet: the first is set ${date}, from what the pot holds over the miles driven till then.`,
  potOff: "While a fee is unpaid your miles don't draw from the pot. Paid up, they do again.",
};
