/**
 * The fees, in Julia's words (feeview.ts, ui/FeeNotice.tsx, ui/FeeCard.tsx, ui/panels/Fees.tsx): the notice under the top
 * bar, the sheet that says a stop or a closing once, the feed's one line per change, the Fees page and the card on Money.
 * Where money is due, something can't be undone or has gone wrong she is plain and calm, with no aside; in the explaining
 * parts she is warm and quick. A fee is what running a company costs, at the same rates for everyone. Every figure comes in as an
 * argument, from the engine or the config.
 */
/**
 * Facts said in more than one place, each kept once here and read wherever it is said (the band, the feed, the card, the
 * Fees page and the help lines), so a change to the rule is one edit.
 * - PAID_CASH: how a bill is paid while its owner's switch takes it from cash (fees.ts dailyFees): credit first, then the
 *   company's cash, all of it or nothing. PAID_HOW: with the switch off, or where no bill is taken from cash: by credit paid
 *   ahead, or else unpaid at its midnight and the company stopped until a press (fees.ts dailyFees).
 * - AHEAD_ON_TODAY: a week paid ahead is priced on today's trucks (prepayFee) while the bill counts the week's most.
 * - CASH_OFF: what the owner's switch off means for a bill credit doesn't cover (fees.ts feesDay, payFee): unpaid at its
 *   midnight, the company stopped until the press, and nothing to pay before that midnight but weeks ahead.
 * - CLOSE_TAKES and CLOSE_FORFEIT: what a closure does (solvency.ts startLiquidation, fees.ts forfeit at the shut). An
 *   airdrop is no part of the forfeit's split (token.ts forfeitAirdrop): `spendOnly`, it was paid at once as FD that can be
 *   spent and not sold, and what is unspent of it burns; else the rest of it is never paid.
 */
export const PAID_HOW = "Only credit paid ahead pays a bill by itself. A bill it doesn't cover goes unpaid at its midnight, and your company stops until you press Pay.";
export const AHEAD_ON_TODAY = "The bill counts the week's most trucks; trucks added later leave some to pay.";
export const PAID_CASH = "Credit paid ahead pays a bill first, and the company's cash pays the rest by itself, all of it or nothing.";
const CASH_OFF =
  "a bill your credit doesn't cover goes unpaid at the midnight it falls due, and the company stops at once until you press Pay. Nothing can be paid on it before that midnight, so the only way to keep running is to pay ahead before then, enough to cover it.";
const CLOSE_TAKES =
  "At the close its authority is revoked, its own trucks and trailers are sold off on the used lot at falling prices (those still unsold go for scrap), leased trucks go back, its staff are let go, its contracts pass to other carriers, and its businesses, facilities and yard are lost.";
const CLOSE_FORFEIT = (burn: string, pot: string, spendOnly: boolean): string =>
  `Its Reserve, stake, lease and Equipment Finance deposits and bonds and what its trucks sell for go into its cash, the loans on them are paid from it, and when that wind-up ends everything over the invoices it still has to pay is forfeited, waiting cash-outs too: ${burn} burned for good, ${pot} to the haulers' pot that pays paid-up carriers. ${spendOnly ? "Any airdrop FD it may spend but not yet sell is no part of that: what's unspent of it is burned at the close, all of it." : "The rest of any airdrop is never paid."} Coming back returns none of it. Deposits in the lending pools and the dollars in your wallet stay yours.`;
/** What a wind-up still waits for before a closed company may come back: its trucks sold or scrapped, its brokerage's loads delivered, or both. */
const waitsFor = (trucks: boolean, loads: boolean): string => [...(trucks ? ["its trucks are sold or go for scrap"] : []), ...(loads ? ["its brokerage's loads are delivered"] : [])].join(" and ");
/**
 * What a booked load brings while a bill waits. With payment terms, only the free path's lease, the truck a company starts
 * with, is paid on delivery (trips.ts, lease "npc"); any other truck's load is an invoice, and so is one the person's own
 * brokerage booked (receivables.ts bill).
 */
const loadsPay = (terms: boolean, cashNow: boolean, broker: boolean): string =>
  terms
    ? `The leased truck a company starts with still pays on delivery. Your other trucks' loads become invoices, unless you chose to be paid at once${broker ? ", and so does any load your own brokerage booked" : ""}.${cashNow ? " An invoice can often be cashed the same day for a fee." : ""}`
    : "Loads already booked still pay when they're delivered.";
/**
 * What a comeback does to the company's records (solvency.ts refile and restart). `safetyDays`: reputation in three parts is
 * on: experience starts over, service failures stay, and for that many days the old safety record counts where it is worse
 * (reputation.ts repRestart, repRefile). Null: off, and both records are new.
 */
const recordsBack = (safetyDays: number | null): string =>
  safetyDays === null ? "Its safety and delivery records start fresh." : `Its experience starts over. The late loads and other failures on its record still count, and for ${safetyDays} game days its old safety record counts too, wherever it was worse than the new one.`;

/** An amount forfeited, as a range: with its trucks scrapped, to each sold at its first price; one figure where both are the same. */
const between = (low: string, high: string): string => (low === high ? `${high} FD` : `between ${low} and ${high} FD`);

export const FEES = {
  paidHow: PAID_HOW,
  aheadOnToday: AHEAD_ON_TODAY,
  closeTakes: CLOSE_TAKES,
  paidCash: PAID_CASH,
  closeForfeit: CLOSE_FORFEIT,
  /** An FD figure of a bill still to come, once the token trades and its price moves. */
  about: (fd: string) => `about ${fd}`,
  /** What a closure would forfeit if it began today (feeClosureForfeit), as a range over what its trucks bring. */
  closeWould: (low: string, high: string, fleet: boolean) =>
    high === "0" ? "As things stand nothing would be left over to forfeit." : `As things stand that would be ${between(low, high)} in all${fleet ? (low === high ? ", its trucks included" : ": the lower with its trucks scrapped, the higher with each sold at its first price") : ""}.`,
  closeKept: (fd: string) => `${fd} FD of what it holds would be kept back first, for the invoices it still has to pay.`,
  closeBroker: (name: string, fd: string) => `${fd} FD of it would be ${name}'s, which closes with it.`,
  closeAirdrop: (fd: string) => `The rest of its airdrop, ${fd} FD, would never be paid.`,
  /** Its airdrop's spend-only FD still unspent (feeClosureForfeit's airdropBurnFd): burned at the close, outside the forfeit. */
  closeAirdropBurn: (fd: string) => `Apart from that, the ${fd} FD of its airdrop that it may spend but not yet sell would be burned, all of it.`,
  // --- The notice under the top bar (ui/FeeNotice.tsx) --------------------------------------------------------------
  comingHead: "Weekly fee coming up",
  /** `held`: some credit is held already, and `usd` is what it leaves to pay. */
  coming: (usd: string, fd: string, when: string, left: string, held = false) => `${usd} (${fd} FD at today's price) falls due ${when}, in ${left}. ${creditPays(usd, held)} ${PAID_HOW}`,
  /** While the bill is taken from the company's cash: what it takes, from where, and whether that is covered as things stand. */
  comingCash: (usd: string, when: string, left: string) => `${usd} falls due ${when}, in ${left}.`,
  takesCash: (fd: string) => `It's taken from the company's cash by itself: ${fd} FD at today's price.`,
  takesBoth: (credit: string, usd: string, fd: string) => `Your credit pays ${credit} of it, and the rest is taken from the company's cash by itself: ${usd}, ${fd} FD at today's price.`,
  coveredNow: "As things stand the cash covers it, and nothing stops if it still does after that day's costs, which come out first. Leave a little room, or pay a week ahead now.",
  /** `haul`: with nothing to bring in, how a delivered load pays (haulPays); null while there is a place to bring money from. */
  shortNow: (fd: string, haul: string | null = null) => `As things stand the cash is ${fd} FD short of it. It's all or nothing: if the cash can't cover it at that midnight, after the day's costs, nothing is taken and your trucks take no new loads until it's paid. ${haul === null ? "There's still time to bring money in." : haul}`,
  /** The same where the token launches by the bill's day: a week ahead paid in FD would end before the bill. */
  coveredLaunch: "As things stand the cash covers it, and nothing stops if it still does after that day's costs, which come out first. Leave a little room.",
  /**
   * After dueCreditEnds, how a bill that falls due once the token has launched is paid (feeview.ts FeeView.launch): from the
   * company's cash with the owner's switch on; with it off, not at all until a press (`canSwitch`: this world has the switch).
   */
  launchPays: (cash: boolean, canSwitch: boolean) =>
    cash
      ? "What's to pay is then taken from the company's cash by itself, if the cash covers all of it after that day's costs."
      : `Paying ahead in FD can't cover it, so it goes unpaid at its midnight and your company stops until you press Pay${canSwitch ? ", unless you first switch on bills from the company's cash, on the Fees page, and that covers it" : ""}.`,
  launchStop: "If it isn't paid then, your trucks take no new loads until it is.",
  comingLaunch: (usd: string, fd: string, when: string, left: string, words: string) => `${usd} (${fd} FD at today's price) falls due ${when}, in ${left}. ${words}`,
  /** The same beside the next bill while it is still far off. */
  coveredFar: "As things stand the cash covers it.",
  shortFar: (fd: string) => `As things stand the cash is ${fd} FD short of it, with time yet to earn it.`,
  dueSoonHead: (left: string) => `Weekly fee due in ${left}`,
  dueSoon: (usd: string, fd: string, when: string) => `${usd}, ${fd} FD at today's price, falls due ${when}. ${PAID_HOW} Stopped, your trucks take no new loads.`,
  stoppedHead: "Fee unpaid: your company is stopped",
  stoppedWhat: (broker: boolean) =>
    `Your trucks book no new loads, your contracts send none (each tender they miss counts as turned down) and none is signed or renewed, you hire no one, buy no trucks or equipment and sell no FD${broker ? ", your brokerage takes no tenders" : ""}, and cash-outs wait. Lease offers you had out are withdrawn.`,
  stoppedPlaces: "What you own on the map serves only your own trucks while you're stopped: it earns nothing from anyone else, and its upkeep runs on. If the company closes, it is lost.",
  stoppedRuns: "Loads already booked are delivered and paid, and the bills keep coming: pay, insurance, loan payments, lease rent, idle fuel and upkeep. The weekly checks on a company in debt run on too. You can still bring your own money in, and change the settings that move none: compliance, standing orders, auto-staff, vetting, the night stop and whether bills come from cash.",
  stoppedCost: (usd: string, fd: string) => `To start again: ${usd}, which is ${fd} FD at today's price.`,
  stoppedCloses: (when: string, left: string) => `If this fee is still unpaid when next week's bill falls due, the company closes ${when}, in ${left}.`,
  /** Stopped, with bills taken from cash: paying it now, and what midnight takes if the cash covers it once the day's costs are paid (they come out first), or how much is missing. */
  tonightCovered: (fd: string) => `Paying it now ends the stop at once. Left alone, midnight takes it from the company's cash, ${fd} FD, only if the cash still covers it after today's costs.`,
  tonightShort: (fd: string, short: string) => `Paying it ends the stop at once, whenever the money is there. The company's cash is ${short} FD short of it now; at the first midnight it holds all ${fd} FD after the day's costs, it's taken by itself.`,
  /**
   * Being wound up, for its debts or a revoked authority, with a bill due (feeview.ts FeeView.funds): it can be paid now, from
   * the owner's brokerage's cash and the wallet's dollars, never from the company itself. `bro`: the brokerage that may pay.
   */
  windUpHead: "A fee is due while your company is wound up",
  windUpDue: (usd: string, bro: string | null) => `${usd} of weekly fee is still due. Nothing is taken from the company being wound up: ${bro ? `${bro}'s cash pays first, then your wallet's dollars` : "your wallet's dollars pay it"}.`,
  windUpStarts: (bro: string) => `Paying it ends the fee's stop on ${bro} at once.`,
  windUpLeft: "Left unpaid it stays due, and after the restart the company stays stopped until it's paid.",
  /** No week falls due in a wind-up but the one that ends at its first midnight (`tonight`). */
  windUpNext: (tonight: boolean) => (tonight ? "The week that ends tonight still falls due at midnight; after that no weekly fee does until the restart." : "No weekly fee falls due until the restart."),
  windUpNextBarred: (tonight: boolean) => (tonight ? "The week that ends tonight still falls due at midnight. There are no weeks to pay ahead." : "There are no weeks to pay ahead."),
  /** With its authority barred for good: it never restarts. */
  windUpHeadBarred: "Your company is being wound up for good",
  windUpBarred: "The company is being wound up and its authority is barred for good, so it won't restart.",
  /** Wound up with nothing due (the Fees page and the card). */
  windUpClear: "The company is being wound up, and no fee is due.",
  /** A filing in a wind-up: still for after the restart. */
  windUpFile: "The company is being wound up, so filing its authority waits for the restart.",
  windUpFileBarred: "The company won't restart, so there's no authority left to file.",
  /** What a pay takes in a wind-up: the brokerage's FD, the wallet's dollars, or both. */
  windFromBro: (fd: string, bro: string) => `It takes ${fd} FD from ${bro}'s cash, and nothing from the company being wound up.`,
  windFromBoth: (fd: string, bro: string, usd: string, price: string) => `It takes ${fd} FD from ${bro}'s cash and ${usd} from your wallet, at ${price} an FD, and nothing from the company being wound up.`,
  windFromWallet: (usd: string) => `It takes ${usd} from your wallet, and nothing from the company being wound up.`,
  windPayAsk: (usd: string, how: string, bro: string | null) => `Pay the fee that's due, ${usd}? ${how} ${bro ? `Paying it ends the fee's stop on ${bro} at once. ` : ""}It can't be undone.`,
  windPaid: (bro: string | null) => (bro ? `Fee paid. The fee's stop on ${bro} is over.` : "Fee paid. Nothing is due now."),
  /** Why a fee can't be paid in a wind-up, with what is missing and what would open it (feeview.ts windWords). `need`: what it takes; null where it isn't known. */
  windShortWallet: (need: string | null, have: string, bro: boolean) =>
    `Not enough dollars yet: ${need ? `it takes ${need} and ` : ""}your wallet has ${have}. ${bro ? "" : "Nothing is taken from a company being wound up, and you have no brokerage to pay from. "}It opens once your wallet holds it all.`,
  windShortHeld: (bro: string, why: BrokerHold, need: string | null, have: string) => `${bro} can't pay right now: ${BROKER_HOLD[why]}. Your wallet has ${have}${need ? ` of the ${need} it takes` : ""}. It can pay again ${HOLD_ENDS[why]}, if it holds enough. Your wallet can pay as soon as it holds it all.`,
  windShortBoth: (need: { usd: string; fd: string } | null, bro: string, fd: string, kept: string | null, have: string) =>
    `Not enough yet: ${need ? `it takes ${need.usd}, which is ${need.fd} FD. ` : ""}${bro} can pay ${fd} FD${overKept(kept)}, and your wallet has ${have}. It opens once the two together cover it.`,
  /** The same for weeks ahead in FD, which take no dollars. */
  windAheadNone: (usd: boolean) => `While the company is wound up, weeks ahead in FD come from your brokerage's cash, and you have no brokerage. ${usd ? "Pick dollars and they come from your wallet." : "They open again after the restart."}`,
  windAheadHeld: (bro: string, why: BrokerHold) => `${bro} can't pay right now: ${BROKER_HOLD[why]}. Weeks ahead in FD come whole from its cash. It can pay again ${HOLD_ENDS[why]}, if it holds enough.`,
  windAheadShort: (need: string | null, bro: string, fd: string, kept: string | null) => `Not enough FD: ${need ? `it takes ${need} FD and ` : ""}${bro} can pay ${fd} FD${overKept(kept)}. Weeks ahead in FD come whole from its cash, so they open once it holds enough.`,
  closedHead: (name: string) => `${name} closed for unpaid fees`,
  /** `trucks`, `loads`: what the wind-up still waits for (feeview.ts windingHolds). */
  closedWindingBack: (usd: string, fd: string, when: string, left: string, trucks: boolean, loads: boolean, leased = false) =>
    `${winding(trucks, leased)} It can come back ${when} at the soonest, in ${left}${trucks || loads ? `, once ${waitsFor(trucks, loads)}` : ""}. That costs ${usd} today (${fd} FD), growing a little each day with interest until it's paid.`,
  closedWindingTrucks: (usd: string, fd: string, trucks: boolean, loads: boolean, leased = false) =>
    `${winding(trucks, leased)} It can come back once ${waitsFor(trucks, loads)}. That costs ${usd} today (${fd} FD), growing a little each day with interest until it's paid.`,
  /** While it is wound up: what it holds is forfeited at the end (feeShut), and only the way back is left. */
  closedForfeit: (fd: string | null, selling: boolean, barred: boolean, burn: string, pot: string) =>
    `When the wind-up ends, everything the company holds over the invoices it still has to pay is forfeited${fd ? `, ${fd} FD in cash today${selling ? " and what its trucks still sell for" : ""}` : selling ? ", with what its trucks still sell for" : ""}: ${burn} burned for good, ${pot} to the haulers' pot. ${barred ? "Nothing more can be done with it then" : "After that only the way back is left"}, and what it owes stays owed.`,
  /** Once it is shut: what it held is gone already. */
  closedForfeited: (burn: string, pot: string) => `What it held over the invoices it still has to pay was forfeited when its wind-up ended, ${burn} burned and ${pot} to the haulers' pot. Coming back returns none of it.`,
  /** The opening auction's FD, kept from the forfeit for the way back (the fee account's hold). */
  closedHeld: (fd: string, until: string | null) => `The ${fd} FD it won in the opening auction is kept for its way back${until ? ` until ${until}` : ""}, and isn't forfeited before then.`,
  closedWhat: "While it's closed, nothing can be done but its way back: settings wait too, until it comes back.",
  closedBarred: "Its authority is barred for good, so this company can't come back.",
  closedBack: (usd: string, fd: string) => `You can bring it back for ${usd} (${fd} FD at today's price): the weeks left unpaid, with their interest.`,
  closedBackFee: (usd: string, fd: string, fee: string) => `You can bring it back for ${usd} (${fd} FD at today's price): the weeks left unpaid with their interest, and ${fee} to come back.`,
  /** With no FD in the company: the way back is paid from the wallet (feeview.ts backPay). */
  closedBackWallet: (usd: string) => `You can bring it back for ${usd}, from your wallet: the weeks left unpaid, with their interest.`,
  closedBackWalletFee: (usd: string, fee: string) => `You can bring it back for ${usd}, from your wallet: the weeks left unpaid with their interest, and ${fee} to come back.`,
  payNow: (usd: string, fd: string) => `Pay ${usd} now · ${fd} FD`,
  payNowUsd: (usd: string) => `Pay ${usd} now in dollars`,
  /** The FD the company holds, and the rest from the wallet's dollars. */
  payNowBoth: (usd: string, fd: string, wallet: string) => `Pay ${usd} now · ${fd} FD + ${wallet}`,
  payAsk: (usd: string, how: string) => `Pay the fee that's due, ${usd}? ${how} The company starts again at once. It can't be undone.`,
  payGo: "Pay the fee",
  payFromFd: (fd: string) => `It takes ${fd} FD from the company's cash.`,
  payFromBoth: (fd: string, usd: string, price: string) => `It takes the ${fd} FD the company holds, and the rest from your wallet: ${usd}, at ${price} an FD.`,
  payFromWallet: (usd: string) => `It takes ${usd} from your wallet, since the company holds no FD.`,
  payFromUsd: (usd: string) => `It takes ${usd} from your wallet.`,
  payShort: "That's all right for now: below is where money can come from, and even a company that closes has a way back.",
  payWeek: (usd: string, fd: string) => `Pay a week ahead · ${usd} · ${fd} FD`,
  comeBack: (usd: string, fd: string) => `Come back · ${usd} · ${fd} FD`,
  comeBackUsd: (usd: string) => `Come back · ${usd}`,
  /** What it takes, and what is held for it. */
  shortBoth: (needUsd: string, need: string, fd: string, usd: string) => `Not enough FD or dollars yet: it takes ${needUsd}, which is ${need} FD, and the company has ${fd} FD and your wallet ${usd}.`,
  payWeekUsd: (usd: string) => `Pay a week ahead · ${usd}`,
  seeFees: "See fees",
  /** The band's door to its sheet, and to the places money can come from. */
  more: "More",
  bringMoney: "Bring money in",
  /** `share`: of the company's loads, how many are paid on delivery (1 all, 0 none); `cashNow`: an invoice may be cashed for a fee. */
  haulPays: (share: number, cashNow: boolean) => {
    const less = "less the trip's costs and, on a leased truck, the lessor's part";
    if (share >= 1) return `A load delivered before then helps: it pays into the company's cash, ${less}.`;
    const how = share > 0 ? "at once or through its invoice" : "through its invoice";
    return cashNow
      ? `A load delivered before then helps: it pays into the company's cash ${how}, ${less}. An invoice can often be cashed the same day for a fee.`
      : `A load helps if its pay lands before then: it pays into the company's cash ${how}, ${less}.`;
  },
  findLoad: "Find a load",
  paid: "Fee paid. Your trucks are back on the board.",
  /** `cover`: how far the credit goes (cover, coverPart or coverNone). */
  paidAhead: (weeks: number, cover: string) => `Paid ${weeks === 1 ? "a week" : `${weeks} weeks`} ahead. ${cover}`,
  cover: (until: string) => `With your fleet as it is today, your credit then covers every bill before ${until}.`,
  /** The coming bill counts the week's most trucks, and the credit is less than it. */
  coverPart: (trucks: number, cash: boolean) => `This week's bill counts ${trucks} trucks, the most you ran, so your credit then pays only part of it. ${cash ? "The rest comes from the company's cash, if it covers it after that day's costs." : "The rest waits for your press, and left unpaid it stops the company."}`,
  /** The token launches before the coming bill is paid, and what was paid ahead in FD ends first. */
  coverNone: "But the token launches before your next bill is paid, and what's left of credit paid in FD ends then.",
  /** In a wind-up the bills to come are those after the restart. */
  coverWind: (until: string) => `The credit waits for the restart: if that comes as soon as it can, it covers every bill before ${until}, with your fleet as it is today.`,
  /** On a wind-up's first night the credit pays the week that ends then before it waits. */
  coverWindTonight: (until: string) => `The credit pays the week that ends tonight, then waits for the restart: if that comes as soon as it can, it covers every bill before ${until}, with your fleet as it is today.`,
  /** On that night, where what is left after that week is less than the first bill after the restart. */
  coverWindTonightOnly: "The credit pays the week that ends tonight. What's left doesn't cover the first bill after the restart.",
  /** Less credit than the first bill it pays: tonight's week, or the first after the restart. */
  coverWindPart: (tonight: boolean) => (tonight ? "The credit pays part of the week that ends tonight; the rest falls due at midnight." : "The credit waits for the restart, and then pays part of the first bill."),
  coverWindNone: "But the token launches before the first bill after the restart, and what's left of credit paid in FD ends then.",
  backNotYet: "Its wind-up isn't over yet, so it can't come back today.",
  cameBack: (n: number) => `You're back. The company starts again unfiled, up to ${n} trucks until you file its authority again, its weeks counted from today.`,
  shortFd: (need: string, have: string) => `Not enough FD: it takes ${need} FD and you have ${have} FD.`,
  shortUsd: (need: string, have: string) => `Not enough dollars: it takes ${need} and you have ${have}.`,
  noPrice: "FD has no dollar price right now, so a fee can't be paid in FD this minute.",

  // --- The sheet, once a stop or a closing (ui/FeeNotice.tsx FeeSheet) ----------------------------------------------
  sheetStopped: "Your company is stopped",
  sheetClosed: "Your company has closed",
  /** The sheet's parts that open and close, under the price, its button and the closing day. */
  foldStopped: "What is stopped",
  foldRuns: "What still runs",
  foldClose: "What a close would take",
  foldTakes: "What the wind-up takes",
  foldLost: "What it lost",
  foldBack: "What it comes back with",

  // --- The feed: one line per change (ui/FeeNotice.tsx watchFees) ---------------------------------------------------
  feedFirst: (usd: string, when: string, how: string) => `Your first weekly fee, ${usd}, comes ${when}. ${how} I'll remind you before it's due.`,
  feedComing: (usd: string, when: string, held = false) => `The weekly fee, ${usd}, comes ${when}. ${creditPays(usd, held)} ${PAID_HOW}`,
  feedDueSoon: (usd: string, left: string) => `The weekly fee, ${usd}, falls due in ${left}. ${PAID_HOW} Pay ahead on the band at the top, enough to cover it, and nothing stops.`,
  /** Where the token launches by the bill's day (`words`: dueCreditEnds and launchPays). */
  feedLaunch: (usd: string, when: string, words: string) => `The weekly fee, ${usd}, comes ${when}. ${words}`,
  /** The same two while the bill is taken from cash (`what`: takesCash or takesBoth). */
  feedComingCash: (usd: string, when: string, what: string, covered: boolean) => `The weekly fee, ${usd}, comes ${when}. ${what} ${covered ? "As things stand the cash covers it." : "As things stand the cash is short of it; the Fees page shows where money can come from."}`,
  feedDueSoonCash: (usd: string, left: string, what: string, short: string | null) =>
    `The weekly fee, ${usd}, falls due in ${left}. ${what} ${short ? `As things stand the cash is ${short} FD short, and your company stops if it still is then.` : "As things stand the cash covers it, and nothing stops if it still does after that day's costs."}`,
  feedShort: (short: string) => `The company's cash no longer covers the weekly fee that's coming: it's ${short} FD short as things stand. The Fees page shows where money can come from.`,
  feedWindUp: (usd: string, bro: string | null) => `The ${usd} fee is still due while the company is wound up. It can be paid meanwhile from ${bro ? `${bro}'s cash and your wallet's dollars` : "your wallet's dollars"}; nothing is taken from the company itself.`,
  /** A fee paid by order in a wind-up (the feePaidInWindUp event): bills due or weeks ahead, and what paid it. */
  feedPaidWind: (weeks: number, usd: string, how: string) => `${weeks === 1 ? "The weekly fee is" : `The ${weeks} weekly fees due are`} paid while the company is wound up: ${usd}, ${how}.`,
  feedAheadWind: (weeks: number, usd: string, how: string) => `${weeks === 1 ? "A week is" : `${weeks} weeks are`} paid ahead while the company is wound up: ${usd}, ${how}.`,
  windHow: (fd: string | null, bro: string, usd: string | null) => [...(fd ? [`${fd} FD from ${bro}'s cash`] : []), ...(usd ? [`${usd} from your wallet`] : [])].join(" and "),
  /** A bill taken from the company's cash at midnight (the feePaidFromCash event): on its day, or a later one that ends a stop. */
  feedFromCash: (usd: string, fd: string, credit: string | null) => (credit ? `The weekly fee is paid: ${credit} from your credit and ${usd} from the company's cash, ${fd} FD.` : `The weekly fee is paid from the company's cash: ${usd}, ${fd} FD.`),
  feedFromCashLate: (weeks: number, since: string, usd: string, fd: string) =>
    weeks > 1 ? `The ${weeks} weekly fees left unpaid, the first due ${since}, are paid from the company's cash: ${usd}, ${fd} FD.` : `The weekly fee that fell due ${since} is paid from the company's cash: ${usd}, ${fd} FD.`,
  feedStopped: (usd: string) => `The weekly fee went unpaid, so your company is stopped. Pay ${usd} and it starts again at once.`,
  feedClosed: (name: string) => `${name} closed for unpaid fees. The Fees page says what happens now.`,
  feedPaid: "Fee paid. Your company is running again.",
  feedBack: (n: number, live: boolean) => `The company is back and may haul from today. It's unfiled, so up to ${n} trucks${live ? " and no selling FD" : ""} until you file its authority again.`,

  // --- A refused press (feeview.ts feeRefusal) ----------------------------------------------------------------------
  refused: "A fee is due, so that has to wait. Pay it on the band at the top and everything starts again at once.",
  refusedWindUp: "The company is being wound up, so that has to wait for its restart. The fee that's due doesn't: it can be paid now, on the band at the top.",
  /** The same for an order only the fee holds: the wind-up itself doesn't refuse it. */
  refusedWindFee: "A fee is due, so that has to wait until it's paid, on the band at the top.",
  /** An order a wind-up refuses, with no fee due. */
  waitWindUp: "The company is being wound up, so that has to wait for its restart.",
  refusedBrokerWind: "Your carrier has a fee due, so that has to wait. Paying it, on the band at the top, ends the fee's stop on your brokerage at once.",
  refusedClosed: "This company closed for unpaid fees, so that can't be done. The Fees page says what happens now.",
  refusedBroker: "Your carrier has a fee due, so that has to wait. Pay it on the band at the top and both companies start again at once.",
  refusedLimit: (n: number) => `Up to ${n} trucks until you file your authority. Filing lifts the limit, on the Fees page.`,
  refusedFile: "Selling FD waits for your authority. You file it on the Fees page, with today's price on its button.",
  refusedBarred: "This company's authority is barred for good, so it can't come back.",

  // --- Time ---------------------------------------------------------------------------------------------------------
  at: (date: string) => `at the start of ${date}`,
  real: (game: string, real: string) => `${game} (${real} real time)`,
  now: "now",

  // --- The card on Money (ui/FeeCard.tsx) ---------------------------------------------------------------------------
  cardTitle: "Fees",
  cardFirst: (usd: string, fd: string, when: string, left: string, how: string) => `Your first weekly fee comes ${when}, in ${left}: ${usd}, about ${fd} FD at today's price. Nothing to do yet; I'll say when it's close. ${how}`,
  cardNext: (usd: string, fd: string, when: string, left: string, how: string) => `Next bill ${usd} (${fd} FD), ${when}, in ${left}. ${how}`,
  /** While the bill is taken from cash, once it is close: what it takes, and whether the cash covers it. */
  cardNextCash: (usd: string, when: string, left: string, what: string) => `Next bill ${usd}, ${when}, in ${left}. ${what}`,
  cardCovered: (until: string) => `Paid ahead: with your fleet as it is today, your credit covers every bill before ${until}.`,
  cardStopped: (usd: string) => `Stopped: ${usd} is due. Pay it and the trucks roll again.`,
  cardStoppedTonight: "Left alone, midnight takes it from the company's cash, if the cash still covers it after today's costs.",
  cardStoppedShort: (fd: string) => `The company's cash is ${fd} FD short of it now.`,
  cardClosed: "Closed for unpaid fees. The Fees page says what happens now.",
  cardState: { calm: "Paid up", coming: "Coming due", dueSoon: "Due soon", stopped: "Unpaid", closed: "Closed", windUp: "Winding up" } as Record<string, string>,

  // --- The Fees page (ui/panels/Fees.tsx) ---------------------------------------------------------------------------
  title: "Fees",
  lead: (base: string, included: number, extra: string, week: number) =>
    `Running a company costs the same for everyone: ${base} a real week covers your first ${included} trucks, and ${extra} for each truck after that. A real week is ${week} game days here.`,
  aside: "Think of it as the rent on your spot at the loading dock. The dock doesn't haggle.",
  billHead: "This week's bill",
  billBase: (included: number) => `Base, covers ${included} trucks`,
  billOver: (n: number, each: string) => `${n} ${n === 1 ? "truck" : "trucks"} over, ${each} each`,
  billCredit: "Paid from credit",
  billTotal: "To pay",
  billTotalFd: (fd: string, price: string) => `${fd} FD at today's price (${price} an FD)`,
  billPeak: (n: number, today: number) => `You ran ${n} trucks on one day this week and have ${today} today: the bill counts the most.`,
  billCounts: "The bill counts the most trucks you had in service at the end of any one day this week, parked or idle ones too.",
  dueHead: "When it's due",
  dueNext: (when: string, left: string) => `It falls due ${when}, in ${left}.`,
  dueOverdue: (when: string) => `It fell due ${when} and is unpaid.`,
  dueCredit: (when: string, left: string) => `It falls due ${when}, in ${left}. As things stand your credit pays all of it.`,
  dueCreditEnds: "The token launches before this bill is paid, and credit paid in FD ends then.",
  creditHead: "Credit held",
  creditNone: "None yet. Paying ahead puts some here, and each bill draws on it first.",
  creditHas: (usd: string, weeks: number, until: string) => `${usd}, enough for ${weeks === 1 ? "1 week" : `${weeks} weeks`} at today's bill. With your fleet as it is today, it covers every bill before ${until}.`,
  creditHeld: (usd: string) => `${usd}. Each bill draws on it first.`,
  creditWind: (usd: string, cover: string) => `${usd}. ${cover}`,
  creditBarred: (usd: string) => `${usd}. The company won't restart: there are no weeks to pay ahead, and credit isn't refunded.`,
  /** `week`: this week's bill, on its peak trucks. */
  creditShort: (usd: string, week: string, cash: boolean) => `${usd}, less than this week's bill, ${week}. That bill takes it first, and ${cash ? "the rest comes from the company's cash, if it covers it after that day's costs" : "the rest goes unpaid at the midnight it falls due, and the company stops until you press Pay"}.`,
  // The owner's switch (set_fee_from_cash): bills taken from the company's cash, or left for the button.
  cashHead: "Bills from the company's cash",
  cashSwitch: "Take bills from the company's cash",
  cashOn: "On: when a bill falls due your credit pays first and the company's cash the rest, all of it or nothing.",
  /** While nothing is wrong (never beside a stop). */
  cashOnAside: "One less date for either of us to remember.",
  cashWhyOff: `Switch it off when that cash is meant for something else first, a truck say. With it off, ${CASH_OFF} Either way, paid in FD, the press takes this same cash first.`,
  cashOff: `Off: ${CASH_OFF} Either way, paid in FD, the press takes the company's cash first.`,
  cashOffNext: "Switched on, what credit leaves of the next bill is taken from the company's cash as it falls due, if the cash covers all of it after that day's costs.",
  cashOffStopped: "Switched on now, it takes effect at the coming midnight: the fee that's due is taken then if the cash still holds all of it after today's costs.",
  cashFd: "It takes FD only. The dollars in your wallet are never touched by it.",
  cashNowOn: "Bills are taken from the company's cash again.",
  cashNowOff: "Off. A bill past your credit now stops the company at its midnight until you press Pay.",
  aheadHead: "Pay ahead",
  aheadLead: (max: number) => `Pay whole weeks ahead and the bills pay themselves from that credit, up to ${max} weeks of it. It isn't refunded, so pay ahead what you'll use.`,
  aheadFrom: (pct: string, from: number) => `${pct} comes off when you pay ${from} weeks or more at once; fewer weeks are at the full price.`,
  aheadOption: (n: number, pct: string, off: boolean) => (off ? `${n} · ${pct} off` : String(n)),
  aheadWeeks: "Weeks",
  aheadPrice: (face: string, price: string, fd: string, off: boolean) => (off ? `${face} of fees for ${price}, ${fd} FD at today's price.` : `${price}, ${fd} FD at today's price.`),
  aheadButton: (n: number, usd: string, fd: string) => `Pay ${n === 1 ? "1 week" : `${n} weeks`} ahead · ${usd} · ${fd} FD`,
  aheadButtonUsd: (n: number, usd: string) => `Pay ${n === 1 ? "1 week" : `${n} weeks`} ahead · ${usd}`,
  aheadAsk: (n: number, usd: string, fd: string, cover: string, ends: string) => `Pay ${usd} (${fd} FD) for ${n === 1 ? "1 week" : `${n} weeks`} ahead? ${cover} Credit isn't refunded${ends}.`,
  aheadAskOff: (n: number, usd: string, fd: string, face: string, pct: string, cover: string, ends: string) => `Pay ${usd} (${fd} FD) for ${n} weeks ahead, ${face} of fees at ${pct} off? ${cover} Credit isn't refunded${ends}.`,
  /** The same in dollars: no FD figure, and none of it ends at the launch. */
  aheadAskUsd: (n: number, usd: string, cover: string) => `Pay ${usd} from your wallet for ${n === 1 ? "1 week" : `${n} weeks`} ahead? ${cover} Credit isn't refunded.`,
  /** Before the token's launch, for weeks paid in FD (token.fees.launchEndsBetaPaid): the ask's last words, and the card's line. */
  aheadEnds: ", and what's left of it ends when the token launches",
  aheadLaunch: (years: number) => `The token launches at the end of year ${years}. Credit paid in FD and not used by then ends with the launch, so pay ahead only the weeks you'll use before it.`,
  creditLaunch: (years: number) => `What's left of credit paid in FD ends when the token launches, at the end of year ${years}.`,
  aheadGo: "Pay ahead",
  aheadFull: (max: number) => `You hold ${max} weeks of credit already, the most there is.`,
  /** While nothing on the page is wrong or shut. */
  aheadFullAside: "Nicely organised.",
  aheadDue: "Pay the fee that's due first; paying ahead opens again after that.",
  aheadOff: "Paying ahead isn't open in this world.",
  /** In a wind-up, in FD: where the weeks come from; and a refused order's words where the company is barred for good. */
  aheadFromBro: (bro: string) => `All of it comes from ${bro}'s cash.`,
  aheadBarred: "The company won't restart, so there are no weeks to pay ahead.",
  payInHead: "Pay with",
  payInFd: "FD",
  payInUsd: "Dollars",
  authFiled: "Filed. Nothing more to pay for it while the company runs; after a closure or a wind-up it has to be filed again.",
  authLaunch: (years: number) => `A filing paid in FD ends when the token launches, at the end of year ${years}, and is asked for again then.`,
  unpaidHead: "Weeks left unpaid",
  backWhen: (when: string, left: string, trucks: boolean, loads: boolean, leased = false) =>
    `The way back opens ${when} at the soonest, in ${left}${trucks || loads ? `, once ${waitsFor(trucks, loads)}` : ""}${trucks ? "" : leased ? "; its leased truck goes back when the wind-up ends, and its weekly lease minimum comes out of the cash until then" : "; its trucks are gone"}. Its price grows a little each day with interest until it's paid.`,
  backTrucks: (listed: number, trucks: boolean, loads: boolean) =>
    `The way back opens once ${waitsFor(trucks, loads)}${listed > 0 ? `; ${listed === 1 ? "1 is" : `${listed} are`} still on the used lot` : ""}. Its price grows a little each day with interest until it's paid.`,
  backNow: (n: number, live: boolean) => `The way back is open: paying it starts the company again today, unfiled: up to ${n} trucks${live ? " and no selling FD" : ""} until you file its authority again, with the authority fee owed from today.`,
  backFromFd: (fd: string) => `Paid from the company's cash: ${fd} FD.`,
  backFromBoth: (fd: string, usd: string, price: string) => `Paid from the company's FD first, ${fd} FD, and the rest from your wallet: ${usd}, at ${price} an FD.`,
  /** From the wallet alone no FD is taken, so no price is named. */
  backFromWallet: (usd: string) => `The company's cash was forfeited when its wind-up ended, so it's paid from your wallet: ${usd}.`,
  backFromWalletDebt: (usd: string) => `The company holds no FD, so it's paid from your wallet: ${usd}.`,
  backFromUsd: (usd: string) => `Paid from your wallet: ${usd}.`,
  backWith: (deposit: boolean, safetyDays: number | null) =>
    `It comes back on the free path with a leased truck, and nothing else it had: no trucks of its own, staff, contracts or places, and no cash but what was kept back for its invoices or from the opening auction. ${recordsBack(safetyDays)}${deposit ? " The lease's deposit toward a truck of its own starts over too." : ""} Deposits in the lending pools and the dollars in your wallet are still yours.`,
  backOwes: (fd: string) => `Coming back writes nothing off: its cash stands at −${fd} FD and stays owed, and the usual rules for a company in debt apply from its first day back.`,
  backOwesNone: "Coming back writes nothing off: whatever the company owes stays owed, and the usual rules for a company in debt apply.",
  backPaper: (fd: string) => `The invoices it still has to pay, ${fd} FD, stay owed too.`,
  backHeldBack: (fd: string) => `So does the ${fd} FD it holds back for other companies' bills.`,
  backJudgment: (fd: string) => `What it was ordered to pay for crashes or crimes, ${fd} FD, stays owed too.`,
  backAsk: (name: string, usd: string, how: string, owes: string) => `Bring ${name} back for ${usd}? ${how} ${owes} It can't be undone.`,
  /** The ask's word on what it still owes (backWith's figures). */
  backAskOwes: (parts: string[]) => (parts.length ? `What it owes stays owed: ${parts.join(", ")}.` : "It owes nothing else today."),
  backAskDebt: (fd: string) => `${fd} FD its cash is below zero`,
  backAskJudgment: (fd: string) => `${fd} FD it was ordered to pay for crashes or crimes`,
  backAskPaper: (fd: string) => `${fd} FD of invoices to pay`,
  backAskHeld: (fd: string) => `${fd} FD held back for others' bills`,
  backGo: "Come back",
  /** Under the way back's shut button: it has no last day (fees.ts feeComebackDay). */
  backStays: (held: { fd: string; until: string } | null) =>
    `The way back has no last day, but its price grows with interest, and FD that still comes in while the company is closed is forfeited, all but what the invoices it still has to pay need.${held ? ` The ${held.fd} FD kept from the opening auction is kept until ${held.until}.` : ""}`,
  /** `why`: what holds the brokerage's cash, null with nothing holding it; `cash`: it has some to move. */
  brokerStopped: (name: string, why: BrokerHold | null, cash: boolean) =>
    `${name} stops with it: it takes no tenders. ${why !== null ? `Its cash can't move over right now: ${BROKER_HOLD[why]}.` : cash ? "Its cash can move over to pay the fee." : "It has no cash to move over."}`,
  /** `bar`: its licence was revoked for reasons of its own before the close: the day that bar ends, or "good" for one with no end. */
  brokerClosed: (name: string, fd: string | null, loads: number, staked: boolean, bar: string | null = null) =>
    `${name} closes with it: its licence is revoked, ${loads === 0 ? "it has no loads on the road" : loads === 1 ? "its 1 load on the road runs to delivery" : `its ${loads} loads on the road run to delivery`}, and what it holds${fd ? `, ${fd} FD today,` : ""} is forfeited once the wind-up is over. ${brokerBack(staked, bar)}`,
  brokerShut: (name: string, staked: boolean, bar: string | null = null) => `${name} closed with it, and what it held was forfeited. ${brokerBack(staked, bar)}`,
  brokerBarred: (name: string) => `${name} stays closed with it.`,

  // --- Where the money can come from, while stopped or short of a bill close ahead (ui/FeeNotice.tsx MoneyFrom) ---------
  fromHead: "Where the money can come from",
  fromLead: "While the company is stopped it can still bring its own money to its cash. Each of these does; then pay the fee, and everything starts again at once.",
  fromLeadNext: "Each of these brings your own money to the company's cash, ready for the bill.",
  fromCovered: (rows: boolean) => `What you hold covers the fee already, so paying it now starts everything again.${rows ? " Anything below brings more in if you want it." : ""}`,
  /** `terms`: freight is paid on invoices (token.payment); `cashNow`: an invoice may be cashed for a fee; `broker`: the person has a brokerage. */
  fromNone: (terms: boolean, cashNow: boolean, broker: boolean) => `None of these places has money to bring in right now. ${loadsPay(terms, cashNow, broker)}`,
  from: {
    reserve: "Your Reserve",
    invoices: "Invoices you can cash now",
    cashouts: "Cash-outs waiting at the bridge",
    buy: "Dollars in your wallet",
    brokerage: "Your brokerage's cash",
    reserveComing: "Already on its way from the Reserve",
    stake: "Your stake",
    stakeComing: "Already on its way from your stake",
    finance: "Your Equipment Finance deposit",
    pool: "Your deposit in the lending pool",
    poolsComing: "Already on its way from the lending pools",
    airdrop: "The rest of your airdrop",
  } as Record<string, string>,
  pool: { insurance: "Your insurance pool deposit", factoring: "Your factoring pool deposit", surety: "Your surety pool deposit" } as Record<string, string>,
  fromDay: (date: string) => `as ${date} begins`,
  fromReserve: (fd: string, when: string) => `${fd} FD, in your cash ${when}`,
  /** Lands after the day it is needed by: the closing's while stopped, the bill's while it runs. */
  tooLate: { close: "too late to pay the fee before the company closes", bill: "too late for this bill" } as Record<string, string>,
  fromLate: (words: string, late: string) => `${words}: ${late}`,
  fromComing: (fd: string, when: string) => `${fd} FD, in your cash ${when}`,
  fromInvoices: (fd: string, n: number) => `${fd} FD today from ${n === 1 ? "1 invoice" : `${n} invoices`}, after the cash-now fee`,
  fromStake: (fd: string, when: string, late: string | null, now: string, burn: string) =>
    `${fd} FD staked. Taken back the usual way it arrives ${when} at the soonest${late ? `, ${late}` : ""}; taken back now, ${now} FD arrives at once, with ${burn} burned. A smaller stake can lower how many trucks you may run.`,
  fromSoonest: (fd: string, when: string) => `${fd} FD, in your cash ${when} at the soonest`,
  fromFinance: (fd: string) => `${fd} FD, in your cash at once when taken back. This page has no button for it yet`,
  fromPool: (fd: string, when: string) => `${fd} FD, in your cash ${when} at the soonest once taken back. This page has no button for it yet`,
  fromAirdrop: (fd: string, pct: string) => `${fd} FD claimed now, ${pct} of what's left, in your cash at once`,
  fromAirdropQueued: (fd: string, pct: string) => `${fd} FD claimed now, ${pct} of what's left, but it queues for its turn, so I can't name the day`,
  fromCashouts: (fd: string, burn: string) => `${fd} FD back, after the ${burn} that taking back burns`,
  fromBuy: (usd: string) => `${usd} to buy FD with`,
  fromBrokerage: (fd: string) => `up to ${fd} FD, after the moving fee`,
  fromGo: {
    reserve: "Withdraw",
    invoices: "Cash invoices",
    cashouts: "Take back",
    buy: "Buy FD",
    brokerage: "Move money",
    stake: "Take back",
    airdrop: "Claim",
  } as Record<string, string>,
  /** In a wind-up (the engine's feeWindUpFunds): the brokerage's cash and the wallet, and nothing of the company's own. */
  windFromLead: (bro: boolean) => `Nothing is taken from a company being wound up. ${bro ? "Your brokerage's cash pays a fee first, and your wallet's dollars the rest of a bill." : "With no brokerage, a fee is paid from your wallet's dollars."}`,
  windFromBroCash: (fd: string) => `${fd} FD may pay a fee now`,
  windFromKept: (fd: string) => `${fd} FD of its cash is kept back and pays no fee: it's money you moved over from the company, and the restart calls it back to pay what the company still owes.`,
  windFromHeld: (why: BrokerHold) => `Nothing right now: ${BROKER_HOLD[why]}. It can pay again ${HOLD_ENDS[why]}, if it holds enough.`,
  unpaidRow: (when: string, interest: string) => `Due ${when}, with ${interest} interest`,
  unpaidRate: (pct: string) => `Each week left unpaid grows ${pct} a real month, compounded from its due day, until the way back is paid.`,
  backFee: "To come back",
  backTotal: "In all",
  whereHead: "Where a fee goes",
  whereFd: (burn: string, held: string) => `Paid in FD: ${burn} is burned for good, and ${held} is held by the studio and never sold.`,
  /** `live`: the token trades. Before its launch that share waits for the pool the token opens with. */
  whereUsd: (burn: string, rest: string, live: boolean) => `Any part paid from your wallet's dollars: ${burn} ${live ? "buys FD back to burn" : "goes into the pool the token opens with"}, and ${rest} is the studio's revenue.`,
  stepsHead: "If a fee goes unpaid",
  stepDue: (week: number, cash: boolean) => `The bill falls due at the end of each week, every ${week} game days from your first day. Credit pays it first, and ${cash ? "the company's cash pays the rest by itself, all of it or nothing" : "what credit doesn't cover goes unpaid at that midnight: the company stops until you press Pay"}.`,
  stepStop: (cash: boolean) =>
    `Unpaid, the company stops: no new loads, contracts, hires or purchases, and cash-outs wait. Bringing your own money in stays open, booked loads still deliver, and the bills and the weekly debt checks run on. Pay it any time: your FD first, then your wallet's dollars${cash ? "; or the first midnight the cash holds all of it after the day's costs takes it" : ""}.`,
  stepClose: (week: number, weeks: number, burn: string, pot: string, spendOnly: boolean) =>
    `If the next week's bill falls due ${week} game days later with the first still unpaid, that's ${weeks} in a row, and the company closes. ${CLOSE_TAKES} ${CLOSE_FORFEIT(burn, pot, spendOnly)}`,
  /**
   * `vet`: how long the close counts where brokers vet (fraud.ts vettingBlock): a new authority's days under standard vetting,
   * counted from the comeback (solvency.ts refile), and the days a revocation counts under strict vetting, from the close.
   */
  stepBack: (days: number, n: number, safetyDays: number | null, vet: { newDays: number; revokedDays: number }) =>
    `A closed company can come back once its wind-up is over, ${days} game days after it closed at the soonest, by paying the weeks it left, with interest. The close stays on its record as a revoked authority, which brokers see when they vet: those who vet turn the company down for its first ${vet.newDays} game days back, since its authority's age starts over, and those who vet strictly for at least ${vet.revokedDays} game days after the close. It comes back unfiled (up to ${n} trucks until it files again), and it keeps what it owes. ${recordsBack(safetyDays)}`,
  stepNow: (when: string, left: string) => `For you now: your next bill falls due ${when}, in ${left}.`,
  stepNowStopped: (closes: string) => `For you now: the company closes ${closes} unless the fee is paid first.`,

  // --- What now? while a bill is unpaid, or the company is closed for fees (ui/WhatNow.tsx) ---------------------------
  nowPay: (usd: string) => `Pay the weekly fee, ${usd}.`,
  nowPayWhy: (how: string) => `It's unpaid, so your company is stopped. Paying it starts everything again at once. ${how}`,
  nowRaise: (usd: string) => `Bring in money for the weekly fee, ${usd}.`,
  nowRaiseWhy: (short: string) => `It's unpaid, so your company is stopped. ${short} The Fees page shows where money can come from.`,
  nowBack: (name: string) => `Bring ${name} back.`,

  // --- A screen while the fees stop it (ui/FeeNotice.tsx FeeShutLine) ------------------------------------------------
  shutStopped: "While the fee is unpaid, the presses here that start work or spend money are shut. Paying it opens them all again.",
  shutWindUp: "The company is being wound up, so the presses here that start work or buy anything wait for its restart. The fee that's due can be paid now.",
  /** The same with nothing due. */
  shutWindUpPaid: "The company is being wound up, so the presses here that start work or buy anything wait for its restart.",
  shutBroker: "While your carrier's fee is unpaid, the presses here that start work or spend money are shut. Paying it opens them all again.",
  shutClosed: "The company is closed for unpaid fees, so nothing here can be done until it comes back.",
};

/** What holds a stopped carrier's brokerage's cash (brokerage.ts capitalHeld). */
export type BrokerHold = "windUp" | "stake" | "bond" | "debt";
const BROKER_HOLD: Record<BrokerHold, string> = {
  windUp: "it is being wound up",
  stake: "it holds less stake than it needs",
  bond: "its stake is short while it still has loads or invoices open",
  debt: "it was too far in debt at its last weekly check",
};

/** When each of those is over. */
const HOLD_ENDS: Record<BrokerHold, string> = {
  windUp: "once its own wind-up is over",
  stake: "once it holds the stake it needs",
  bond: "once its stake is whole again, or its loads and invoices are settled",
  debt: "once a weekly check finds its debt back under the limit",
};
const overKept = (kept: string | null): string => (kept ? `, over the ${kept} FD kept back for what the company still owes` : "");

/** What credit pays the coming bill: at least all of it, or what the credit held already leaves. */
function creditPays(usd: string, held: boolean): string {
  return held ? `At least ${usd} more credit by then pays it.` : `Credit of at least ${usd} by then pays it.`;
}

/**
 * A closed company still being wound up: with trucks on their way to the lot, or gone. `leased`: the free path's leased
 * truck is still with it (feeview.ts windingHolds), which the engine hands back when the liquidation is over and charges
 * the week's minimum for until then.
 */
function winding(trucks: boolean, leased: boolean): string {
  const own = trucks ? "It is being wound up now: its own trucks are going to the used lot at falling prices." : leased ? "It is being wound up now." : "It is being wound up now, and its trucks are gone.";
  return leased ? `${own} Its leased truck goes back when the wind-up ends; until then its weekly lease minimum still comes out of the cash.` : own;
}

/** A brokerage wound up with its carrier comes back with it, empty: no cash, and with staking on no licence stake; under a bar of its own, once that ends. */
function brokerBack(staked: boolean, bar: string | null): string {
  if (bar === "good") return "Its licence was already barred for good, so it doesn't come back with the carrier.";
  if (bar !== null) return `Its licence was already revoked for reasons of its own, so it can't come back with the carrier before ${bar}.`;
  return staked ? "It comes back with the carrier, with no cash and no licence stake: it takes no loads until it stakes again." : "It comes back with the carrier, with no cash.";
}
