import { grouped } from "./format.js";

/**
 * Julia's words for selling FD under the fees (ui/FdSale.tsx): filing authority, the allowance and a sale's quote, cash-outs
 * held, and the haulers' pot. Where money is at stake or a press can't be undone she is plain and calm; in the explaining
 * parts she is quick, with a light aside now and then. Every figure comes in from the engine or the config.
 */

const CENTS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Dollars to the cent: a fee is billed to the cent. */
export const usdCents = (x: number): string => `$${CENTS.format(Math.max(0, x))}`;
/** FD to the cent where it has cents (the FD that pays a fee: "590.90"), whole otherwise. */
export const fdCents = (x: number): string => {
  const cents = Math.round(x * 100);
  return cents % 100 === 0 ? grouped(cents / 100) : CENTS.format(cents / 100);
};
/** A dollar price for one FD: three figures that matter. */
export const perFd = (x: number): string => (x >= 1 ? usdCents(x) : `$${x > 0 ? Number(x.toPrecision(3)).toString() : "0"}`);
/** FD a loaded mile: up to three figures that matter, never an exponent. */
export const perMile = (x: number): string => (x >= 100 ? grouped(Math.round(x)) : x > 0 ? Number(x.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "0");

export const SALE = {
  // --- Filing authority ---------------------------------------------------------------------------------------------
  fileTitle: "Your authority",
  fileWhat:
    "Your trucks haul for pay without it. You file it to run more trucks and before your first sale of FD, and again after a closure or a wind-up. The fee starts the same for everyone and grows each real month until you file.",
  /** After the token's launch, for a company whose filing paid in FD it ended; and before it, for one about to file in FD. */
  fileAgain: (date: string) => `The token launched on ${date}, and that ended every filing paid in FD before it, yours too. So it's asked for once more, with the fee counted afresh from that day.`,
  fileEnds: (years: number) => `A filing paid in FD now ends when the token launches, at the end of year ${years}, and is asked for again then.`,
  fileToday: (usd: string, fd: string, price: string) => `Filing today: ${usd}, paid as ${fd} FD at ${price} an FD.`,
  fileTodayUsd: (usd: string) => `Filing today: ${usd}, paid from your dollars.`,
  fileTodayEither: (usd: string, fd: string, price: string) => `Filing today: ${usd}, from your dollars or as ${fd} FD at ${price} an FD.`,
  rowFee: "Authority fee",
  rowInterest: (date: string) => `Interest since ${date}`,
  rowDue: "This week's fee, due now",
  rowAll: "In all",
  interestNote: (pct: number, days: number) => `The fee grows ${pct}% a real month (${days} game days) until you file, so sooner costs a little less.`,
  /** `live`: the token trades, so selling waits for the filing alone. */
  untilThen: (n: number, live: boolean) => `Until then your trucks haul as usual. ${live ? `Only selling FD, and running more than ${n} trucks, wait for it.` : `Only running more than ${n} trucks waits for it now; selling FD opens with the token, and needs it then.`}`,
  fileWithDue: "Filing pays the week that's due as well, so the company is running again the moment it's filed.",
  /** `cap`: the trucks the company may run once the limit is lifted, the truck limit's own line's figure (saleview.ts filing). */
  changeTrucks: (n: number, cap: number) => `Filing lifts the ${n}-truck limit. As the company stands, it may then run up to ${cap}.`,
  changeHeld: (fd: string) => `The ${fd} FD of allowance your miles have earned so far counts from that day.`,
  changeAllowance: "From then on, the loads you deliver add to what you may sell at the normal fee.",
  fileGo: (fd: string) => `File authority · ${fd} FD`,
  fileGoUsd: (usd: string) => `File authority · ${usd}`,
  /** `ends`: the token has yet to launch, and a filing paid in FD ends when it does. */
  fileAsk: (usd: string, fd: string, ends: boolean) => `File your authority for ${usd}, paid as ${fd} FD now? ${ends ? "It lasts until the token launches, and is asked for again then. " : ""}It can't be undone.`,
  fileAskUsd: (usd: string) => `File your authority for ${usd} from your dollars now? It can't be undone.`,
  fileConfirm: (fd: string) => `File · ${fd} FD`,
  fileConfirmUsd: (usd: string) => `File · ${usd}`,
  fileDone: (n: number, live: boolean) => (live ? `Authority filed. Selling is open, and the ${n}-truck limit is lifted.` : `Authority filed. The ${n}-truck limit is lifted.`),
  fileShortFd: (need: string, have: string) => `Filing takes ${need} FD and the company holds ${have} FD in cash, spend-only FD included.`,
  fileShortUsd: (need: string, have: string) => `Filing takes ${need} and your wallet holds ${have}.`,
  fileNoPrice: "FD has no dollar price at this moment, so filing in FD waits until it has one.",
  carrierFiles: (live: boolean) => (live ? "Your carrier files the authority for both companies. Selling from here opens once it has." : "Your carrier files the authority for both companies. Selling from here opens with the token, once it has filed."),

  // --- Selling ------------------------------------------------------------------------------------------------------
  fileLine: (usd: string, fd: string, n: number) => `Your authority isn't filed yet: ${usd} today, ${fd} FD. Filing opens selling and lifts the ${n}-truck limit.`,
  fileLineUsd: (usd: string, n: number) => `Your authority isn't filed yet: ${usd} today. Filing opens selling and lifts the ${n}-truck limit.`,
  /** Before the token's launch: nothing sells yet; `ends`: a filing paid in FD ends then. */
  fileLineEarly: (usd: string, fd: string, n: number, ends: boolean) => `Your authority isn't filed yet: ${usd} today, ${fd} FD. Filing now lifts the ${n}-truck limit; selling opens with the token${ends ? ", and a filing paid in FD is asked for again then" : ""}.`,
  fileLineEarlyUsd: (usd: string, n: number) => `Your authority isn't filed yet: ${usd} today. Filing now lifts the ${n}-truck limit; selling opens with the token.`,
  fileLineAgain: (usd: string, fd: string, n: number) => `The token's launch ended the filing you paid in FD before it, so it's asked for again: ${usd} today, ${fd} FD. Filing opens selling and lifts the ${n}-truck limit.`,
  fileDoor: "File on the Fees page",
  shutStopped: "A fee is due: pay it first, and selling opens again.",
  shutStoppedUnfiled: "A fee is due: pay it first. Selling then opens once your authority is filed.",
  shutWindUp: "The company is being wound up, so selling waits for its restart. The fee that's due can be paid now, on the Fees page.",
  /** The same with the authority filed: only the fee holds selling. */
  shutWindUpFiled: "The company is being wound up and a fee is due. Pay it on the Fees page and selling opens again.",
  shutClosed: "The company is closed for unpaid fees, so selling waits for its comeback.",

  // --- The allowance ------------------------------------------------------------------------------------------------
  allowRow: "Your allowance",
  allowValue: (fd: string) => `${fd} FD at the normal fee`,
  heldRow: "Waiting for your authority",
  heldValue: (fd: string) => `${fd} FD`,
  allowWhat: (high: string) =>
    `Your allowance is the FD you may sell at the exchange's normal fee. Loaded miles, the ones with freight aboard, earn it; FD sold beyond it pays ${high}.`,
  /** `ramp`: a loaded mile doesn't add the full rate yet. */
  allowNone: (ramp: boolean) => `It's empty right now. The loads you deliver fill it${ramp ? ", slowly at first" : ""}.`,
  allowHeld: "It counts the day you file, all of it.",
  howFold: "How it's earned",
  howNow: (now: string, full: string, miles: string, share: string) => `A loaded mile adds ${now} FD now. That climbs to ${full} FD as your haul odometer reaches ${miles} miles; yours is ${share} of the way.`,
  howFull: (full: string) => `A loaded mile adds ${full} FD, the full rate.`,
  /** While nothing is wrong (never beside a stop). */
  howFullAside: "Your trucks have earned their stripes.",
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

  // --- What the exchange takes, at the foot of its card (ui/FdSale.tsx exchangeWords) --------------------------------
  exBuy: (rate: string) => `Buying pays ${rate} of your dollars to the treasury.`,
  /** While the exchange's launch fee runs: today's rate, the normal one, and the days it takes to get there. */
  exBuyLaunch: (rate: string, normal: string, days: number) => `Buying pays ${rate} of your dollars to the treasury today, a launch fee that falls each day, to ${normal} at ${days} game days after the launch.`,
  /** `inside`: this world has the allowance, and the fee is what a sale inside it pays; `often`: selling often adds to it. */
  exSell: (from: string, to: string, inside: boolean, often: boolean) => `${inside ? "Inside your allowance, the" : "The"} exchange's fee on a sale starts at ${from} and rises with its size${often ? " and with how often you sell" : ""}, to ${to} at most; it's burned.`,
  exTax: (rate: string, from: string, days: number, bought: boolean) => `An early-sale tax stands in its place while it's higher: ${rate} today, falling to ${from} at ${days} game days after the launch, and burned too.${bought ? " FD you bought here pays only the exchange's fee." : ""}`,
  exBack: (share: string) => `${share} of the treasury's revenue buys FD back and burns it.`,

  // --- Cash-outs held -----------------------------------------------------------------------------------------------
  heldFile: "These wait until you file your authority. They keep their place and carry on once you have.",
  heldStopped: "These are held while a weekly fee is unpaid. Once it's paid they carry on where they were; if the company closes instead, they are forfeited with the rest.",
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
  potHow: (days: number, date: string) => `Every ${days} days the pot is shared over the loaded miles carriers drove, and that sets the next rate: ${date}.`,
  potHowAside: "Driving, it turns out, is the whole trick.",
  potFirst: (date: string) => `No rate yet: the first is set ${date}, from what the pot holds over the miles driven till then.`,
  potOff: "While a fee is unpaid, or the company is being wound up or its authority is revoked, your miles don't draw from the pot. Running and paid up, they do again.",
};
