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
    "Your trucks can haul for pay without it. You need to file it to run more trucks and before your first sale of FD, and you file again after a closure or a liquidation. The fee starts out the same for everyone and grows each real month until you file.",
  /** After the token's launch, for a company whose filing paid in FD it ended; and before it, for one about to file in FD. */
  fileAgain: (date: string) => `The token launched on ${date}, and that ended every filing paid in FD before then, including yours. So you need to file once more, and the fee starts over from that day.`,
  fileEnds: (years: number) => `If you pay for your filing in FD now, it ends when the token launches, at the end of year ${years}, and you'll need to file again then.`,
  fileToday: (usd: string, fd: string, price: string) => `Filing today costs ${usd}, paid as ${fd} FD at ${price} per FD.`,
  fileTodayUsd: (usd: string) => `Filing today costs ${usd}, paid from your dollars.`,
  fileTodayEither: (usd: string, fd: string, price: string) => `Filing today costs ${usd}, paid from your dollars or as ${fd} FD at ${price} per FD.`,
  rowFee: "Authority fee",
  rowInterest: (date: string) => `Interest since ${date}`,
  rowDue: "This week's fee, due now",
  rowAll: "Total",
  interestNote: (pct: number, days: number) => `The fee grows ${pct}% a real month (${days} game days) until you file, so filing sooner costs a little less.`,
  /** `live`: the token trades, so selling waits for the filing alone. */
  untilThen: (n: number, live: boolean) => `Until then your trucks haul as usual. ${live ? `You just can't sell FD or run more than ${n} trucks.` : `You just can't run more than ${n} trucks. Selling FD opens when the token launches, and you'll need your authority for that.`}`,
  fileWithDue: "Filing also pays the week that's due, so your company is running again as soon as you file.",
  /** `cap`: the trucks the company may run once the limit is lifted, the truck limit's own line's figure (saleview.ts filing). */
  changeTrucks: (n: number, cap: number) => `Filing lifts the ${n}-truck limit. The way your company is set up now, it could then run up to ${cap}.`,
  changeHeld: (fd: string) => `The ${fd} FD of allowance your miles have earned so far starts counting that day.`,
  changeAllowance: "From then on, the loads you deliver add to how much FD you can sell at the normal fee.",
  fileGo: (fd: string) => `File authority · ${fd} FD`,
  fileGoUsd: (usd: string) => `File authority · ${usd}`,
  /** `ends`: the token has yet to launch, and a filing paid in FD ends when it does. */
  fileAsk: (usd: string, fd: string, ends: boolean) => `File your authority for ${usd}, paid as ${fd} FD now? ${ends ? "It lasts until the token launches, and then you'll need to file again. " : ""}You can't undo this.`,
  fileAskUsd: (usd: string) => `File your authority for ${usd} from your dollars now? You can't undo this.`,
  fileConfirm: (fd: string) => `File · ${fd} FD`,
  fileConfirmUsd: (usd: string) => `File · ${usd}`,
  fileDone: (n: number, live: boolean) => (live ? `Authority filed. Selling is open, and the ${n}-truck limit is lifted.` : `Authority filed. The ${n}-truck limit is lifted.`),
  fileShortFd: (need: string, have: string) => `Filing costs ${need} FD, and your company has ${have} FD in cash, including spend-only FD.`,
  fileShortUsd: (need: string, have: string) => `Filing costs ${need}, and your wallet has ${have}.`,
  fileNoPrice: "FD doesn't have a dollar price right now, so you can't file in FD until it does.",
  /** `ends`: a filing paid in FD can be made now, and the launch still to come ends it. */
  carrierFiles: (live: boolean, ends: boolean) => (live ? "Your carrier files the authority for both companies. Selling from here opens once it has." : `Your carrier files the authority for both companies. Once the token has launched, you can sell from here if that filing is in place.${ends ? " If your carrier pays for it in FD before the launch, it has to file again afterward." : ""}`),

  // --- Selling ------------------------------------------------------------------------------------------------------
  fileLine: (usd: string, fd: string, n: number) => `Your authority isn't filed yet. Filing costs ${usd} today, or ${fd} FD. It lets you sell FD and lifts the ${n}-truck limit.`,
  fileLineUsd: (usd: string, n: number) => `Your authority isn't filed yet. Filing costs ${usd} today. It lets you sell FD and lifts the ${n}-truck limit.`,
  /** Before the token's launch: nothing sells yet; `ends`: a filing paid in FD ends then. */
  fileLineEarly: (usd: string, fd: string, n: number, ends: boolean) => `Your authority isn't filed yet. Filing costs ${usd} today, or ${fd} FD, and lifts the ${n}-truck limit. Selling opens when the token launches${ends ? ", and if you pay in FD, you'll need to file again then" : ""}.`,
  fileLineEarlyUsd: (usd: string, n: number) => `Your authority isn't filed yet. Filing costs ${usd} today and lifts the ${n}-truck limit. Selling opens when the token launches.`,
  fileLineAgain: (usd: string, fd: string, n: number) => `The token's launch ended the filing you paid for in FD, so you need to file again. Filing costs ${usd} today, or ${fd} FD. It lets you sell FD and lifts the ${n}-truck limit.`,
  fileDoor: "File on the Fees page",
  shutStopped: "You have a fee due. Pay it first, and you can sell again.",
  shutStoppedUnfiled: "You have a fee due. Pay it first. After that, you can sell once your authority is filed.",
  shutWindUp: "The company is being liquidated, so you can't sell until it restarts. You can pay the fee that's due now, on the Fees page.",
  /** The same with the authority filed: only the fee holds selling. */
  shutWindUpFiled: "The company is being liquidated and a fee is due. Pay it on the Fees page and you can sell again.",
  shutClosed: "The company is closed for unpaid fees, so you can't sell until it comes back.",

  // --- The allowance ------------------------------------------------------------------------------------------------
  allowRow: "Your allowance",
  allowValue: (fd: string) => `${fd} FD at the normal fee`,
  heldRow: "Waiting for your authority",
  heldValue: (fd: string) => `${fd} FD`,
  allowWhat: (high: string) =>
    `Your allowance is how much FD you can sell at the exchange's normal fee. You earn it with loaded miles, the ones you drive with freight on board. Any FD you sell beyond it pays ${high}.`,
  /** `ramp`: a loaded mile doesn't add the full rate yet. */
  allowNone: (ramp: boolean) => `It's empty right now. The loads you deliver fill it${ramp ? ", slowly at first" : ""}.`,
  allowHeld: "All of it starts counting the day you file.",
  howFold: "How it's earned",
  howNow: (now: string, full: string, miles: string, share: string) => `A loaded mile adds ${now} FD now. That climbs to ${full} FD by the time your haul odometer reaches ${miles} miles, and you're ${share} of the way there.`,
  howFull: (full: string) => `A loaded mile adds ${full} FD, the full rate.`,
  /** While nothing is wrong (never beside a stop). */
  howFullAside: "Your trucks have earned their stripes.",
  howOdo: "The haul odometer averages your loaded miles across your trucks in service, so a fleet climbs at the pace of its average truck.",
  howSpend: "When you sell inside your allowance, it goes down by what you sold. Each delivery tops it up again.",

  // --- A sale's quote, as the player types ----------------------------------------------------------------------------
  quoteInside: (fd: string, normal: string) => `All ${fd} FD is inside your allowance, so it pays the normal ${normal} fee.`,
  quoteSplit: (inside: string, normal: string, beyond: string, high: string) => `The ${inside} FD inside your allowance pays the normal ${normal} fee. The ${beyond} FD beyond it pays ${high}.`,
  quoteBeyond: (fd: string, high: string) => `Your allowance is empty today, so all ${fd} FD pays ${high}.`,
  quoteFee: (fee: string, rate: string) => `Fee: ${fee} FD, ${rate} of the sale.`,
  quoteLands: (net: string, usd: string) => `After the fee, ${net} FD goes to the market, about ${usd} at today's price.`,
  quoteLandsCut: (net: string, usd: string, cut: string) => `After the fee, ${net} FD goes to the market. That's about ${usd} at today's price, after the ${cut} cash-out fee.`,
  quoteNoBid: "There aren't any dollars on the market's buying side yet, so you wouldn't find a buyer today.",
  quoteBridge: "How many dollars you get depends on the price the day it clears.",
  quotePot: "The part of the high fee above the normal one goes to the haulers' pot, which pays carriers by the loaded mile.",
  fit: (fd: string) => `Sell ${fd} FD instead`,

  // --- What the exchange takes, at the foot of its card (ui/FdSale.tsx exchangeWords) --------------------------------
  exBuy: (rate: string) => `When you buy, ${rate} of your dollars goes to the treasury.`,
  /** While the exchange's launch fee runs: today's rate, the normal one, and the days it takes to get there. */
  exBuyLaunch: (rate: string, normal: string, days: number) => `If you buy today, ${rate} of your dollars goes to the treasury. It's a launch fee that drops each day, down to ${normal} at ${days} game days after the launch.`,
  /** `inside`: this world has the allowance, and the fee is what a sale inside it pays; `often`: selling often adds to it. */
  exSell: (from: string, to: string, inside: boolean, often: boolean) => `${inside ? "Inside your allowance, the" : "The"} exchange's fee on a sale starts at ${from} and goes up with the size of the sale${often ? " and how often you sell" : ""}, to ${to} at most. The fee is burned.`,
  exTax: (rate: string, from: string, days: number, bought: boolean) => `An early-sale tax replaces that fee for as long as the tax is higher. It's ${rate} today and falls to ${from} at ${days} game days after the launch, and it's burned too.${bought ? " FD you bought here pays only the exchange's fee." : ""}`,
  exBack: (share: string) => `${share} of the treasury's revenue buys FD back and burns it.`,

  // --- Cash-outs held -----------------------------------------------------------------------------------------------
  heldFile: "These wait until you file your authority. They keep their place and pick back up once you do.",
  heldStopped: "These are on hold while a weekly fee is unpaid. Once it's paid, they pick up where they left off. If the company closes instead, they're forfeited with everything else.",
  heldClosed: "These were waiting when the company closed. When its liquidation ends, they're forfeited with everything else it has. You don't get them back when you come back.",

  // --- The haulers' pot ---------------------------------------------------------------------------------------------
  potTitle: "Haulers' pot",
  potRate: (r: string) => `${r} FD per loaded mile`,
  potNoRate: "first rate coming",
  potDrewShort: (fd: string) => `you drew ${fd} FD`,
  potWhat:
    "The haulers' pot pays carriers for every loaded mile they deliver, as long as their fees are paid up. A loaded mile is one driven with freight on board. The pot fills up from FD sold beyond an allowance and from companies closed for unpaid fees.",
  potRowIn: "In the pot",
  potRowRate: "The rate now",
  potRowPeriod: "You drew this pay period",
  potRowAll: "Total drawn",
  potHow: (days: number, date: string) => `Every ${days} days, the pot is divided by the loaded miles carriers drove, and that sets a new rate. The next one comes ${date}.`,
  potHowAside: "Driving, it turns out, is the whole trick.",
  potFirst: (date: string) => `There's no rate yet. The first one is set ${date}, by dividing what's in the pot by the miles driven until then.`,
  potOff: "Your miles don't draw from the pot while a fee is unpaid, while the company is being liquidated or while its authority is revoked. Once you're running and paid up, they do again.",
};
