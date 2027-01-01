import { countWord } from "./brokerrules.js";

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
export const PAID_HOW = "Only credit you've paid ahead pays a bill automatically. If it doesn't cover the bill, the bill goes unpaid at midnight when it's due, and your company stops until you press Pay.";
export const AHEAD_ON_TODAY = "A week ahead may not be enough. Bills count the most trucks you have that week.";
export const PAID_CASH = "Credit you've paid ahead pays a bill first, and the company's cash pays the rest automatically, all of it or nothing.";
const CASH_OFF =
  "a bill your credit doesn't cover goes unpaid at midnight when it's due, and the company stops right away until you press Pay. You can't pay anything on the bill before that midnight, so the only way to keep running is to pay enough ahead before then to cover it.";
const CLOSE_TAKES =
  "When it closes, its authority is revoked. Its own trucks and trailers are sold on the used lot at falling prices, and any that don't sell go for scrap. Its leased trucks go back, its staff are let go, its contracts pass to other carriers, and it loses its businesses, facilities and yard.";
const CLOSE_FORFEIT = (burn: string, pot: string, spendOnly: boolean): string =>
  `Its Reserve, its stake, its lease and Equipment Finance deposits, its bonds and what its trucks sell for all go into its cash, and the loans on them are paid from that. When the liquidation ends, everything beyond the invoices it still has to pay is forfeited, including cash-outs that are still waiting: ${burn} is burned for good, and ${pot} goes to the haulers' pot, which pays carriers whose fees are paid up. ${spendOnly ? "Any airdrop FD it can spend but not sell yet isn't part of that. Whatever is unspent is burned when the company closes, all of it." : "The rest of any airdrop is never paid."} Coming back doesn't return any of it. Deposits in the lending pools and the dollars in your wallet stay yours.`;
/** What a wind-up still waits for before a closed company may come back: its trucks sold or scrapped, its brokerage's loads delivered, or both. */
const waitsFor = (trucks: boolean, loads: boolean): string => [...(trucks ? ["its trucks are sold or scrapped"] : []), ...(loads ? ["its brokerage's loads are delivered"] : [])].join(" and ");
/**
 * What a booked load brings while a bill waits. With payment terms, only the free path's lease, the truck a company starts
 * with, is paid on delivery (trips.ts, lease "npc"); any other truck's load is an invoice, and so is one the person's own
 * brokerage booked (receivables.ts bill).
 */
const loadsPay = (terms: boolean, cashNow: boolean, broker: boolean): string =>
  terms
    ? `The leased truck a company starts with still pays on delivery. Loads on your other trucks become invoices, unless you chose to be paid right away.${broker ? " Any load your own brokerage booked becomes an invoice too." : ""}${cashNow ? " You can often cash an invoice the same day for a fee." : ""}`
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
    high === "0" ? "Right now, nothing would be left over to forfeit." : `Right now, that would be ${between(low, high)} in all${fleet ? (low === high ? ", including its trucks" : ": the lower figure if its trucks are scrapped, the higher one if each sells at its first price") : ""}.`,
  closeKept: (fd: string) => `${fd} FD of what it holds would be set aside first, for the invoices it still has to pay.`,
  closeBroker: (name: string, fd: string) => `${fd} FD of that would come from ${name}, which closes with it.`,
  closeAirdrop: (fd: string) => `The rest of its airdrop, ${fd} FD, would never be paid.`,
  /** Its airdrop's spend-only FD still unspent (feeClosureForfeit's airdropBurnFd): burned at the close, outside the forfeit. */
  closeAirdropBurn: (fd: string) => `Apart from that, the ${fd} FD of its airdrop that it can spend but not sell yet would be burned, all of it.`,
  // --- The notice under the top bar (ui/FeeNotice.tsx) --------------------------------------------------------------
  comingHead: "Weekly fee coming up",
  /** `held`: some credit is held already, and `usd` is what it leaves to pay. */
  coming: (usd: string, fd: string, when: string, left: string, held = false) => `${usd} (${fd} FD at today's price) is due ${when}, in ${left}. ${creditPays(usd, held)} ${PAID_HOW}`,
  /** While the bill is taken from the company's cash: what it takes, from where, and whether that is covered as things stand. */
  comingCash: (usd: string, when: string, left: string) => `${usd} is due ${when}, in ${left}.`,
  takesCash: (fd: string) => `It comes out of the company's cash automatically: ${fd} FD at today's price.`,
  takesBoth: (credit: string, usd: string, fd: string) => `Your credit pays ${credit} of it, and the rest comes out of the company's cash automatically: ${usd}, which is ${fd} FD at today's price.`,
  coveredNow: "Right now, the cash covers it, and nothing stops as long as it still does after that day's costs, which come out first. Leave a little room, or pay a week ahead now.",
  /** `haul`: with nothing to bring in, how a delivered load pays (haulPays); null while there is a place to bring money from. */
  shortNow: (fd: string, haul: string | null = null) => `Right now, the cash is ${fd} FD short. It's all or nothing: if the cash can't cover the bill at that midnight, after the day's costs, nothing is taken and your trucks can't take new loads until it's paid. ${haul === null ? "There's still time to bring money in." : haul}`,
  /** The same where the token launches by the bill's day: a week ahead paid in FD would end before the bill. */
  coveredLaunch: "Right now, the cash covers it, and nothing stops as long as it still does after that day's costs, which come out first. Leave a little room.",
  /**
   * After dueCreditEnds, how a bill that falls due once the token has launched is paid (feeview.ts FeeView.launch): from the
   * company's cash with the owner's switch on; with it off, not at all until a press (`canSwitch`: this world has the switch).
   */
  launchPays: (cash: boolean, canSwitch: boolean) =>
    cash
      ? "What's left to pay then comes out of the company's cash automatically, if the cash covers all of it after that day's costs."
      : `Paying ahead in FD can't cover it, so it goes unpaid at midnight when it's due and your company stops until you press Pay${canSwitch ? ", unless you first switch on bills from the company's cash on the Fees page and the cash covers it" : ""}.`,
  launchStop: "If it isn't paid then, your trucks can't take new loads until it is.",
  comingLaunch: (usd: string, fd: string, when: string, left: string, words: string) => `${usd} (${fd} FD at today's price) is due ${when}, in ${left}. ${words}`,
  /** The same beside the next bill while it is still far off. */
  coveredFar: "Right now, the cash covers it.",
  shortFar: (fd: string) => `Right now, the cash is ${fd} FD short, but there's still time to earn it.`,
  dueSoonHead: (left: string) => `Weekly fee due in ${left}`,
  dueSoon: (usd: string, fd: string, when: string) => `${usd} (${fd} FD at today's price) is due ${when}. ${PAID_HOW} While it's stopped, your trucks can't take new loads.`,
  stoppedHead: "Fee unpaid: your company is stopped",
  stoppedWhat: (broker: boolean) =>
    `Your trucks can't book new loads. Your contracts don't send you any (each tender they miss counts as turned down), and you can't sign or renew one. You can't hire anyone, buy trucks or equipment, or sell FD.${broker ? " Your brokerage can't take tenders." : ""} Cash-outs have to wait, and any lease offers you had out are withdrawn.`,
  stoppedPlaces: "While you're stopped, what you own on the map serves only your own trucks. It earns nothing from anyone else, and you still pay its upkeep. If the company closes, you lose it.",
  stoppedRuns: "Loads you've already booked still get delivered and paid. The bills keep coming too: pay, insurance, loan payments, lease rent, idle fuel and upkeep. The weekly checks on a company in debt keep going as well. You can still bring your own money in, and you can change the settings that don't move money: compliance, standing orders, auto-staff, vetting, the night stop, and whether bills come out of cash.",
  stoppedCost: (usd: string, fd: string) => `To start again: ${usd}, which is ${fd} FD at today's price.`,
  stoppedCloses: (when: string, left: string) => `If this fee is still unpaid when next week's bill is due, the company closes ${when}, in ${left}.`,
  /** Stopped, with bills taken from cash: paying it now, and what midnight takes if the cash covers it once the day's costs are paid (they come out first), or how much is missing. */
  tonightCovered: (fd: string) => `If you pay it now, the stop ends right away. If you don't, ${fd} FD comes out of the company's cash at midnight, but only if the cash still covers it after today's costs.`,
  tonightShort: (fd: string, short: string) => `You can pay it as soon as you have the money, and the stop ends right away. The company's cash is ${short} FD short right now. At the first midnight when it holds all ${fd} FD after the day's costs, the fee comes out automatically.`,
  /**
   * Being wound up, for its debts or a revoked authority, with a bill due (feeview.ts FeeView.funds): it can be paid now, from
   * the owner's brokerage's cash and the wallet's dollars, never from the company itself. `bro`: the brokerage that may pay.
   */
  windUpHead: "A fee is due during your company's liquidation",
  windUpDue: (usd: string, bro: string | null) => `You still owe ${usd} in weekly fees. Nothing is taken from the company being liquidated. ${bro ? `${bro}'s cash pays first, then the dollars in your wallet` : "The dollars in your wallet pay it"}.`,
  windUpStarts: (bro: string) => `Once you pay it, the fee no longer stops ${bro}.`,
  windUpLeft: "If you don't pay it, you still owe it, and after the restart the company stays stopped until it's paid.",
  /** No week falls due in a wind-up but the one that ends at its first midnight (`tonight`). */
  windUpNext: (tonight: boolean) => (tonight ? "The week that ends tonight is still due at midnight. After that, no new weekly fee comes due until the restart." : "No new weekly fee comes due until the restart."),
  windUpNextBarred: (tonight: boolean) => (tonight ? "The week that ends tonight is still due at midnight. There are no weeks to pay ahead." : "There are no weeks to pay ahead."),
  /** With its authority barred for good: it never restarts. */
  windUpHeadBarred: "Your company is being liquidated for good",
  windUpBarred: "The company is being liquidated and its authority is barred for good, so it won't restart.",
  /** Wound up with nothing due (the Fees page and the card). */
  windUpClear: "The company is being liquidated, and no fee is due.",
  /** A filing in a wind-up: still for after the restart. */
  windUpFile: "The company is being liquidated, so you can't file its authority until the restart.",
  windUpFileBarred: "The company won't restart, so there's no authority left to file.",
  /** What a pay takes in a wind-up: the brokerage's FD, the wallet's dollars, or both. */
  windFromBro: (fd: string, bro: string) => `It takes ${fd} FD from ${bro}'s cash and nothing from the company being liquidated.`,
  windFromBoth: (fd: string, bro: string, usd: string, price: string) => `It takes ${fd} FD from ${bro}'s cash and ${usd} from your wallet, at ${price} an FD, and nothing from the company being liquidated.`,
  windFromWallet: (usd: string) => `It takes ${usd} from your wallet and nothing from the company being liquidated.`,
  windPayAsk: (usd: string, how: string, bro: string | null) => `Pay the fee that's due, ${usd}? ${how} ${bro ? `Once you pay it, the fee no longer stops ${bro}. ` : ""}You can't undo this.`,
  windPaid: (bro: string | null) => (bro ? `Fee paid. It no longer stops ${bro}.` : "Fee paid. Nothing is due now."),
  /** Why a fee can't be paid in a wind-up, with what is missing and what would open it (feeview.ts windWords). `need`: what it takes; null where it isn't known. */
  windShortWallet: (need: string | null, have: string, bro: boolean) =>
    `Not enough dollars yet. ${need ? `It takes ${need}, and your` : "Your"} wallet has ${have}. ${bro ? "" : "Nothing is taken from a company being liquidated, and you don't have a brokerage to pay from. "}You can pay once your wallet holds the full amount.`,
  windShortHeld: (bro: string, why: BrokerHold, need: string | null, have: string) => `${bro} can't pay right now: ${BROKER_HOLD[why]}. It can pay again ${HOLD_ENDS[why]}, if it holds enough. Your wallet has ${have}${need ? ` of the ${need} it takes` : ""}, and it can pay as soon as it holds the full amount.`,
  windShortBoth: (need: { usd: string; fd: string } | null, bro: string, fd: string, kept: string | null, have: string) =>
    `You don't have enough yet. ${need ? `It takes ${need.usd}, which is ${need.fd} FD. ` : ""}${bro} can pay ${fd} FD${overKept(kept)}, and your wallet has ${have}. You can pay once the two together cover it.`,
  /** The same for weeks ahead in FD, which take no dollars. */
  windAheadNone: (usd: boolean) => `While the company is being liquidated, weeks ahead in FD come from a brokerage's cash, and you don't have one. ${usd ? "Pick dollars to pay from your wallet." : "You can pay ahead after the restart."}`,
  windAheadHeld: (bro: string, why: BrokerHold) => `${bro} can't pay right now: ${BROKER_HOLD[why]}. Weeks you pay ahead in FD come entirely from its cash. It can pay again ${HOLD_ENDS[why]}, if it holds enough.`,
  windAheadShort: (need: string | null, bro: string, fd: string, kept: string | null) => `Not enough FD. ${need ? `It takes ${need} FD, and ` : ""}${bro} can pay ${fd} FD${overKept(kept)}. Weeks ahead in FD come only from its cash, so wait until it holds enough.`,
  closedHead: (name: string) => `${name} closed for unpaid fees`,
  /** `trucks`, `loads`: what the wind-up still waits for (feeview.ts windingHolds). */
  closedWindingBack: (usd: string, fd: string, when: string, left: string, trucks: boolean, loads: boolean, leased = false) =>
    `${winding(trucks, leased)} It can come back ${when} at the earliest, in ${left}${trucks || loads ? `, once ${waitsFor(trucks, loads)}` : ""}. That costs ${usd} today (${fd} FD), and interest adds a little each day until it's paid.`,
  closedWindingTrucks: (usd: string, fd: string, trucks: boolean, loads: boolean, leased = false) =>
    `${winding(trucks, leased)} It can come back once ${waitsFor(trucks, loads)}. That costs ${usd} today (${fd} FD), and interest adds a little each day until it's paid.`,
  /** While it is wound up: what it holds is forfeited at the end (feeShut), and only the way back is left. */
  closedForfeit: (fd: string | null, selling: boolean, barred: boolean, burn: string, pot: string) =>
    `When the liquidation ends, everything the company holds beyond the invoices it still has to pay is forfeited${fd ? `. It holds ${fd} FD in cash today${selling ? ", plus what its trucks still sell for" : ""}` : selling ? ", including what its trucks still sell for" : ""}. ${burn} is burned for good, and ${pot} goes to the haulers' pot. ${barred ? "After that, nothing more can be done with it" : "After that, all you can do is bring it back"}, and its debts don't go away.`,
  /** Once it is shut: what it held is gone already. */
  closedForfeited: (burn: string, pot: string) => `What it held beyond the invoices it still has to pay was forfeited when its liquidation ended. ${burn} was burned, and ${pot} went to the haulers' pot. Coming back doesn't return any of it.`,
  /** The opening auction's FD, kept from the forfeit for the way back (the fee account's hold). */
  closedHeld: (fd: string, until: string | null) => `The ${fd} FD it won in the opening auction is set aside for its way back${until ? ` until ${until}` : ""}, and isn't forfeited before then.`,
  closedWhat: "While it's closed, the only thing you can do is bring it back. Its settings have to wait until then too.",
  closedBarred: "Its authority is barred for good, so this company can't come back.",
  closedBack: (usd: string, fd: string) => `You can bring it back for ${usd} (${fd} FD at today's price). That covers the unpaid weeks, with interest.`,
  closedBackFee: (usd: string, fd: string, fee: string) => `You can bring it back for ${usd} (${fd} FD at today's price). That covers the unpaid weeks, with interest, plus ${fee} to come back.`,
  /** With no FD in the company: the way back is paid from the wallet (feeview.ts backPay). */
  closedBackWallet: (usd: string) => `You can bring it back for ${usd} from your wallet. That covers the unpaid weeks, with interest.`,
  closedBackWalletFee: (usd: string, fee: string) => `You can bring it back for ${usd} from your wallet. That covers the unpaid weeks, with interest, plus ${fee} to come back.`,
  payNow: (usd: string, fd: string) => `Pay ${usd} now · ${fd} FD`,
  payNowUsd: (usd: string) => `Pay ${usd} now in dollars`,
  /** The FD the company holds, and the rest from the wallet's dollars. */
  payNowBoth: (usd: string, fd: string, wallet: string) => `Pay ${usd} now · ${fd} FD + ${wallet}`,
  payAsk: (usd: string, how: string) => `Pay the fee that's due, ${usd}? ${how} The company starts again right away. You can't undo this.`,
  payGo: "Pay the fee",
  payFromFd: (fd: string) => `It takes ${fd} FD from the company's cash.`,
  payFromBoth: (fd: string, usd: string, price: string) => `It takes the ${fd} FD the company holds and the rest from your wallet: ${usd}, at ${price} an FD.`,
  payFromWallet: (usd: string) => `It takes ${usd} from your wallet, since the company holds no FD.`,
  payFromUsd: (usd: string) => `It takes ${usd} from your wallet.`,
  payShort: "That's all right for now. Below, you'll see where money can come from, and even a company that closes has a way back.",
  payWeek: (usd: string, fd: string) => `Pay a week ahead · ${usd} · ${fd} FD`,
  comeBack: (usd: string, fd: string) => `Come back · ${usd} · ${fd} FD`,
  comeBackUsd: (usd: string) => `Come back · ${usd}`,
  /** What it takes, and what is held for it. */
  shortBoth: (needUsd: string, need: string, fd: string, usd: string) => `You don't have enough FD or dollars yet. It takes ${needUsd}, which is ${need} FD. The company has ${fd} FD, and your wallet has ${usd}.`,
  payWeekUsd: (usd: string) => `Pay a week ahead · ${usd}`,
  seeFees: "See fees",
  /** The band's door to its sheet, and to the places money can come from. */
  more: "More",
  bringMoney: "Bring money in",
  /** `share`: of the company's loads, how many are paid on delivery (1 all, 0 none); `cashNow`: an invoice may be cashed for a fee. */
  haulPays: (share: number, cashNow: boolean) => {
    const less = "minus the trip's costs and, on a leased truck, the lessor's share";
    if (share >= 1) return `A load delivered before then helps. It pays into the company's cash, ${less}.`;
    const how = share > 0 ? "right away or through its invoice" : "through its invoice";
    return cashNow
      ? `A load delivered before then helps. It pays into the company's cash ${how}, ${less}. You can often cash an invoice the same day for a fee.`
      : `A load helps if its pay comes in before then. It pays into the company's cash ${how}, ${less}.`;
  },
  findLoad: "Find a load",
  paid: "Fee paid. Your trucks are back on the board.",
  /** `cover`: how far the credit goes (cover, coverPart or coverNone). */
  paidAhead: (weeks: number, cover: string) => `Paid ${weeks === 1 ? "a week" : `${weeks} weeks`} ahead. ${cover}`,
  cover: (until: string) => `With today's fleet, your credit will cover every bill before ${until}.`,
  /** The coming bill counts the week's most trucks, and the credit is less than it. */
  coverPart: (trucks: number, cash: boolean) => `This week's bill counts ${trucks} trucks, the most you had, so your credit will pay only part of it. ${cash ? "The rest comes from the company's cash, if it covers it after that day's costs." : "The rest goes unpaid, and the company stops until you press Pay."}`,
  /** The token launches before the coming bill is paid, and what was paid ahead in FD ends first. */
  coverNone: "Unused credit paid in FD ends at the token launch, before your next bill is paid.",
  /** In a wind-up the bills to come are those after the restart. */
  coverWind: (until: string) => `The credit waits for the restart. If that comes as soon as it can, the credit covers every bill before ${until}, with today's fleet.`,
  /** On a wind-up's first night the credit pays the week that ends then before it waits. */
  coverWindTonight: (until: string) => `The credit pays the week that ends tonight, then waits for the restart. If that comes as soon as it can, the credit covers every bill before ${until}, with today's fleet.`,
  /** On that night, where what is left after that week is less than the first bill after the restart. */
  coverWindTonightOnly: "The credit pays the week that ends tonight. What's left doesn't cover the first bill after the restart.",
  /** Less credit than the first bill it pays: tonight's week, or the first after the restart. */
  coverWindPart: (tonight: boolean) => (tonight ? "The credit pays part of the week that ends tonight. The rest is due at midnight." : "The credit waits for the restart, and then pays part of the first bill."),
  coverWindNone: "Unused credit paid in FD ends at the token launch, before the restart's first bill.",
  backNotYet: "Its liquidation isn't over yet, so it can't come back today.",
  cameBack: (n: number) => `You're back. You can run up to ${n} trucks until you file your authority again. Your weeks count from today.`,
  shortFd: (need: string, have: string) => `Not enough FD. It takes ${need} FD and you have ${have} FD.`,
  shortUsd: (need: string, have: string) => `Not enough dollars. It takes ${need} and you have ${have}.`,
  noPrice: "FD doesn't have a dollar price right now, so you can't pay a fee in FD this minute.",

  // --- The sheet, once a stop or a closing (ui/FeeNotice.tsx FeeSheet) ----------------------------------------------
  sheetStopped: "Your company is stopped",
  sheetClosed: "Your company has closed",
  /** The sheet's parts that open and close, under the price, its button and the closing day. */
  foldStopped: "What is stopped",
  foldRuns: "What still runs",
  foldClose: "What a close would take",
  foldTakes: "What the liquidation takes",
  foldLost: "What it lost",
  foldBack: "What it comes back with",

  // --- The feed: one line per change (ui/FeeNotice.tsx watchFees) ---------------------------------------------------
  feedFirst: (usd: string, when: string, how: string) => `Your first weekly fee, ${usd}, is due ${when}. ${how} I'll remind you before then.`,
  feedComing: (usd: string, when: string, held = false) => `The weekly fee, ${usd}, is due ${when}. ${creditPays(usd, held)} ${PAID_HOW}`,
  feedDueSoon: (usd: string, left: string) => `The weekly fee, ${usd}, is due in ${left}. ${PAID_HOW} Pay enough ahead on the banner at the top to cover it, and nothing stops.`,
  /** Where the token launches by the bill's day (`words`: dueCreditEnds and launchPays). */
  feedLaunch: (usd: string, when: string, words: string) => `The weekly fee, ${usd}, is due ${when}. ${words}`,
  /** The same two while the bill is taken from cash (`what`: takesCash or takesBoth). */
  feedComingCash: (usd: string, when: string, what: string, covered: boolean) => `The weekly fee, ${usd}, is due ${when}. ${what} ${covered ? "Right now, the cash covers it." : "Right now, there isn't enough cash. The Fees page shows where money can come from."}`,
  feedDueSoonCash: (usd: string, left: string, what: string, short: string | null) =>
    `The weekly fee, ${usd}, is due in ${left}. ${what} ${short ? `Right now, the cash is ${short} FD short, and your company stops if it still is then.` : "Right now, the cash covers it, and nothing stops as long as it still does after that day's costs."}`,
  feedShort: (short: string) => `The company's cash no longer covers the next weekly fee. Right now, it's ${short} FD short. The Fees page shows where money can come from.`,
  feedWindUp: (usd: string, bro: string | null) => `The ${usd} fee is still due while the company is being liquidated. You can pay it from ${bro ? `${bro}'s cash and the dollars in your wallet` : "the dollars in your wallet"}. Nothing is taken from the company itself.`,
  /** A fee paid by order in a wind-up (the feePaidInWindUp event): bills due or weeks ahead, and what paid it. */
  feedPaidWind: (weeks: number, usd: string, how: string) => `${weeks === 1 ? "The weekly fee is" : `The ${weeks} weekly fees due are`} paid while the company is being liquidated: ${usd}, ${how}.`,
  feedAheadWind: (weeks: number, usd: string, how: string) => `${weeks === 1 ? "A week is" : `${weeks} weeks are`} paid ahead while the company is being liquidated: ${usd}, ${how}.`,
  windHow: (fd: string | null, bro: string, usd: string | null) => [...(fd ? [`${fd} FD from ${bro}'s cash`] : []), ...(usd ? [`${usd} from your wallet`] : [])].join(" and "),
  /** A bill taken from the company's cash at midnight (the feePaidFromCash event): on its day, or a later one that ends a stop. */
  feedFromCash: (usd: string, fd: string, credit: string | null) => (credit ? `The weekly fee is paid: ${credit} from your credit and ${usd} (${fd} FD) from the company's cash.` : `The weekly fee is paid from the company's cash: ${usd} (${fd} FD).`),
  feedFromCashLate: (weeks: number, since: string, usd: string, fd: string) =>
    weeks > 1 ? `The ${weeks} weekly fees left unpaid, the first one due ${since}, are paid from the company's cash: ${usd} (${fd} FD).` : `The weekly fee that was due ${since} is paid from the company's cash: ${usd} (${fd} FD).`,
  feedStopped: (usd: string) => `The weekly fee went unpaid, so your company is stopped. Pay ${usd} and it starts again right away.`,
  feedClosed: (name: string) => `${name} closed for unpaid fees. The Fees page says what happens now.`,
  feedPaid: "Fee paid. Your company is running again.",
  feedBack: (n: number, live: boolean) => `The company is back and can haul starting today. Until you file its authority again, it can run up to ${n} trucks${live ? " and can't sell FD" : ""}.`,

  // --- A refused press (feeview.ts feeRefusal) ----------------------------------------------------------------------
  refused: "A fee is due, so that has to wait. Pay it on the banner at the top, and everything starts again right away.",
  refusedWindUp: "The company is being liquidated, so this waits for its restart. You can pay the fee due now, on the banner.",
  /** The same for an order only the fee holds: the wind-up itself doesn't refuse it. */
  refusedWindFee: "A fee is due, so that has to wait until you pay it on the banner at the top.",
  /** An order a wind-up refuses, with no fee due. */
  waitWindUp: "The company is being liquidated, so that has to wait for its restart.",
  refusedBrokerWind: "Your carrier owes a fee, so that has to wait. Once you pay on the banner, it no longer stops your brokerage.",
  refusedClosed: "This company closed for unpaid fees, so you can't do that. The Fees page says what happens now.",
  refusedBroker: "Your carrier owes a fee, so that has to wait. Pay on the banner and both companies start again at once.",
  refusedLimit: (n: number) => `You can run up to ${n} trucks until you file your authority on the Fees page.`,
  refusedFile: "You can't sell FD until you file your authority. File it on the Fees page, where the button shows today's price.",
  refusedBarred: "This company's authority is barred for good, so it can't come back.",

  // --- Time ---------------------------------------------------------------------------------------------------------
  at: (date: string) => `at the start of ${date}`,
  real: (game: string, real: string) => `${game} (${real} real time)`,
  now: "now",

  // --- The card on Money (ui/FeeCard.tsx) ---------------------------------------------------------------------------
  cardTitle: "Fees",
  cardFirst: (usd: string, fd: string, when: string, left: string, how: string) => `Your first weekly fee is due ${when}, in ${left}: ${usd}, about ${fd} FD at today's price. You don't have to do anything yet. I'll tell you when it's close. ${how}`,
  cardNext: (usd: string, fd: string, when: string, left: string, how: string) => `Your next bill is ${usd} (${fd} FD), due ${when}, in ${left}. ${how}`,
  /** While the bill is taken from cash, once it is close: what it takes, and whether the cash covers it. */
  cardNextCash: (usd: string, when: string, left: string, what: string) => `Your next bill is ${usd}, due ${when}, in ${left}. ${what}`,
  cardCovered: (until: string) => `You're paid ahead. With the fleet you have today, your credit covers every bill before ${until}.`,
  cardStopped: (usd: string) => `You're stopped: ${usd} is due. Pay it and your trucks roll again.`,
  cardStoppedTonight: "If you don't, it comes out of the company's cash at midnight, if the cash still covers it after today's costs.",
  cardStoppedShort: (fd: string) => `The company's cash is ${fd} FD short right now.`,
  cardClosed: "This company is closed for unpaid fees. The Fees page says what happens now.",
  cardState: { calm: "Paid up", coming: "Coming due", dueSoon: "Due soon", stopped: "Unpaid", closed: "Closed", windUp: "Liquidating" } as Record<string, string>,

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
  billPeak: (n: number, today: number) => `You had ${n} trucks on one day this week and have ${today} today. The bill counts the most you had.`,
  billCounts: "The bill counts the most trucks you had in service at the end of any one day this week, including parked and idle ones.",
  dueHead: "When it's due",
  dueNext: (when: string, left: string) => `It's due ${when}, in ${left}.`,
  dueOverdue: (when: string) => `It was due ${when} and isn't paid.`,
  dueCredit: (when: string, left: string) => `It's due ${when}, in ${left}. Right now, your credit covers all of it.`,
  dueCreditEnds: "The token launches before this bill is paid, and credit paid in FD ends then.",
  creditHead: "Credit held",
  creditNone: "You don't have any yet. When you pay ahead, the credit goes here, and each bill uses it first.",
  creditHas: (usd: string, weeks: number, until: string) => `${usd}, enough for ${weeks === 1 ? "1 week" : `${weeks} weeks`} at today's bill. With the fleet you have today, it covers every bill before ${until}.`,
  creditHeld: (usd: string) => `${usd}. Each bill uses it first.`,
  creditWind: (usd: string, cover: string) => `${usd}. ${cover}`,
  creditBarred: (usd: string) => `${usd}. The company won't restart, so there are no weeks to pay ahead, and credit isn't refunded.`,
  /** `week`: this week's bill, on its peak trucks. */
  creditShort: (usd: string, week: string, cash: boolean) => `${usd}, which is less than this week's bill of ${week}. That bill uses it first, and ${cash ? "the rest comes out of the company's cash, if the cash covers it after that day's costs" : "the rest goes unpaid at midnight when it's due, and the company stops until you press Pay"}.`,
  // The owner's switch (set_fee_from_cash): bills taken from the company's cash, or left for the button.
  cashHead: "Bills from the company's cash",
  cashSwitch: "Take bills from the company's cash",
  cashOn: "On: when a bill is due, your credit pays first and the company's cash pays the rest, all of it or nothing.",
  /** While nothing is wrong (never beside a stop). */
  cashOnAside: "One less date for either of us to remember.",
  cashWhyOff: `Switch it off when you want that cash for something else first, like a truck. With it off, ${CASH_OFF} Either way, if you pay in FD, pressing Pay uses this same cash first.`,
  cashOff: `Off: ${CASH_OFF} Either way, if you pay in FD, pressing Pay uses the company's cash first.`,
  cashOffNext: "If you switch it on, whatever your credit doesn't cover of the next bill comes out of the company's cash when it's due, if the cash covers all of it after that day's costs.",
  cashOffStopped: "If you switch it on now, it takes effect at the next midnight. The fee that's due comes out then, if the cash still holds all of it after today's costs.",
  cashFd: "It only takes FD. It never touches the dollars in your wallet.",
  cashNowOn: "Bills come out of the company's cash again.",
  cashNowOff: "Off. If your credit doesn't cover a bill when it's due, you stop until you press Pay.",
  aheadHead: "Pay ahead",
  aheadLead: (max: number) => `Pay for whole weeks ahead, and that credit pays your bills automatically. You can hold up to ${max} weeks of it. It isn't refunded, so only pay ahead for what you'll use.`,
  aheadFrom: (pct: string, from: number) => `You get ${pct} off when you pay for ${from} weeks or more at once. Fewer weeks cost the full price.`,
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
  aheadEnds: ", and any that's left ends when the token launches",
  aheadLaunch: (years: number) => `The token launches at the end of year ${years}. Credit you paid in FD and haven't used by then ends when it launches, so only pay ahead for weeks you'll use before it.`,
  creditLaunch: (years: number) => `Any credit left that you paid in FD ends when the token launches, at the end of year ${years}.`,
  aheadGo: "Pay ahead",
  aheadFull: (max: number) => `You already hold ${max} weeks of credit, which is the most you can have.`,
  /** While nothing on the page is wrong or shut. */
  aheadFullAside: "Nicely organized.",
  aheadDue: "Pay the fee that's due first. After that, you can pay ahead again.",
  aheadOff: "You can't pay ahead in this world.",
  /** In a wind-up, in FD: where the weeks come from; and a refused order's words where the company is barred for good. */
  aheadFromBro: (bro: string) => `All of it comes from ${bro}'s cash.`,
  aheadBarred: "The company won't restart, so there are no weeks to pay ahead.",
  payInHead: "Pay with",
  payInFd: "FD",
  payInUsd: "Dollars",
  authFiled: "It's filed. You don't pay anything more for it while the company runs. A closure or a liquidation ends it, and you'd have to file again to sell FD or run a bigger fleet.",
  authLaunch: (years: number) => `A filing paid in FD ends when the token launches, at the end of year ${years}. After that, you can file again to sell FD or run a bigger fleet.`,
  unpaidHead: "Weeks left unpaid",
  backWhen: (when: string, left: string, trucks: boolean, loads: boolean, leased = false) =>
    `The way back opens ${when} at the earliest, in ${left}${trucks || loads ? `, once ${waitsFor(trucks, loads)}` : ""}.${trucks ? "" : leased ? " Its leased truck goes back when the liquidation ends, and its weekly lease minimum comes out of the cash until then." : " Its trucks are gone."} The price goes up a little each day with interest until it's paid.`,
  backTrucks: (listed: number, trucks: boolean, loads: boolean) =>
    `The way back opens once ${waitsFor(trucks, loads)}.${listed > 0 ? ` ${listed === 1 ? "1 is" : `${listed} are`} still on the used lot.` : ""} The price goes up a little each day with interest until it's paid.`,
  backNow: (n: number, live: boolean) => `The way back is open. If you pay it, the company starts again today. Until you file its authority again, it can run up to ${n} trucks${live ? " and can't sell FD" : ""}. If you file again, the authority fee counts from today.`,
  backFromFd: (fd: string) => `It comes out of the company's cash: ${fd} FD.`,
  backFromBoth: (fd: string, usd: string, price: string) => `It comes out of the company's FD first, ${fd} FD, and the rest comes from your wallet: ${usd}, at ${price} an FD.`,
  /** From the wallet alone no FD is taken, so no price is named. */
  backFromWallet: (usd: string) => `The company's cash was forfeited when its liquidation ended, so this comes from your wallet: ${usd}.`,
  backFromWalletDebt: (usd: string) => `The company doesn't have any FD, so this comes from your wallet: ${usd}.`,
  backFromUsd: (usd: string) => `It comes from your wallet: ${usd}.`,
  backWith: (deposit: boolean, safetyDays: number | null) =>
    `It comes back on the free path with a leased truck and nothing else it had. It has no trucks of its own, staff, contracts or places, and no cash except what was set aside for its invoices or from the opening auction. ${recordsBack(safetyDays)}${deposit ? " The lease's deposit toward a truck of its own starts over too." : ""} Deposits in the lending pools and the dollars in your wallet are still yours.`,
  backOwes: (fd: string) => `Coming back doesn't write anything off. Its cash is at −${fd} FD, and it still owes that. The usual rules for a company in debt apply from its first day back.`,
  backOwesNone: "Coming back doesn't write anything off. The company still owes whatever it owes, and the usual rules for a company in debt apply.",
  backPaper: (fd: string) => `It also still owes ${fd} FD on the invoices it has to pay.`,
  backHeldBack: (fd: string) => `It also still owes the ${fd} FD it's holding for other companies' bills.`,
  backJudgment: (fd: string) => `It also still owes the ${fd} FD it was ordered to pay for crashes or crimes.`,
  backAsk: (name: string, usd: string, how: string, owes: string) => `Bring ${name} back for ${usd}? ${how} ${owes} You can't undo this.`,
  /** The ask's word on what it still owes (backWith's figures). */
  backAskOwes: (parts: string[]) => (parts.length ? `It will still owe ${parts.join(", ")}.` : "It owes nothing else today."),
  backAskDebt: (fd: string) => `the ${fd} FD its cash is below zero`,
  backAskJudgment: (fd: string) => `${fd} FD it was ordered to pay for crashes or crimes`,
  backAskPaper: (fd: string) => `${fd} FD of invoices to pay`,
  backAskHeld: (fd: string) => `${fd} FD held for others' bills`,
  backGo: "Come back",
  /** Under the way back's shut button: it has no last day (fees.ts feeComebackDay). */
  backStays: (held: { fd: string; until: string } | null) =>
    `There's no deadline for the way back, but its price goes up with interest. Any FD that still comes in while the company is closed is forfeited, except what it needs for the invoices it still has to pay.${held ? ` The ${held.fd} FD from the opening auction is set aside until ${held.until}.` : ""}`,
  /** `why`: what holds the brokerage's cash, null with nothing holding it; `cash`: it has some to move. */
  brokerStopped: (name: string, why: BrokerHold | null, cash: boolean) =>
    `${name} stops with it and can't take tenders. ${why !== null ? `You can't move its cash over right now: ${BROKER_HOLD[why]}.` : cash ? "You can move its cash over to pay the fee." : "It has no cash to move over."}`,
  /** `bar`: its licence was revoked for reasons of its own before the close: the day that bar ends, or "good" for one with no end. */
  brokerClosed: (name: string, fd: string | null, loads: number, staked: boolean, bar: string | null = null) =>
    `${name} closes with it. Its license is revoked, ${loads === 0 ? "it has no loads on the road" : loads === 1 ? "its 1 load on the road still gets delivered" : `its ${loads} loads on the road still get delivered`}, and what it holds${fd ? ` (${fd} FD today)` : ""} is forfeited once the liquidation is over. ${brokerBack(staked, bar)}`,
  brokerShut: (name: string, staked: boolean, bar: string | null = null) => `${name} closed with it, and what it held was forfeited. ${brokerBack(staked, bar)}`,
  brokerBarred: (name: string) => `${name} stays closed with it.`,

  // --- Where the money can come from, while stopped or short of a bill close ahead (ui/FeeNotice.tsx MoneyFrom) ---------
  fromHead: "Where the money can come from",
  fromLead: "While the company is stopped, you can still bring your own money into its cash. Each of these does that. Then pay the fee, and everything starts again right away.",
  fromLeadNext: "Each of these brings your own money into the company's cash, ready for the bill.",
  fromCovered: (rows: boolean) => `You already have enough to cover the fee, so paying it now starts everything again.${rows ? " Anything below brings in more if you want it." : ""}`,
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
    `${fd} FD staked. If you take it back the usual way, it arrives ${when} at the earliest${late ? `, ${late}` : ""}. If you take it back now, ${now} FD arrives right away, with ${burn} burned. A smaller stake can lower how many trucks you can run.`,
  fromSoonest: (fd: string, when: string) => `${fd} FD, in your cash ${when} at the earliest`,
  fromFinance: (fd: string) => `${fd} FD, in your cash as soon as you take it back. This page has no button for it yet`,
  fromPool: (fd: string, when: string) => `${fd} FD, in your cash ${when} at the earliest once you take it back. This page has no button for it yet`,
  fromAirdrop: (fd: string, pct: string) => `${fd} FD if you claim now, ${pct} of what's left, paid right away`,
  fromAirdropQueued: (fd: string, pct: string) => `${fd} FD if you claim now, ${pct} of what's left, but it has to wait in line, so I can't name the day`,
  fromCashouts: (fd: string, burn: string) => `${fd} FD back, after taking it back burns ${burn}`,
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
  windFromLead: (bro: boolean) => `Nothing is taken from a company being liquidated. ${bro ? "Your brokerage's cash pays a fee first, and the dollars in your wallet pay the rest of a bill." : "You don't have a brokerage, so the dollars in your wallet pay a fee."}`,
  windFromBroCash: (fd: string) => `${fd} FD can pay a fee now`,
  windFromKept: (fd: string) => `${fd} FD of its cash is held back and can't pay a fee. It's money you moved over from the company, and the restart takes it back to pay what the company still owes.`,
  windFromHeld: (why: BrokerHold) => `Nothing right now: ${BROKER_HOLD[why]}. It can pay again ${HOLD_ENDS[why]}, if it holds enough.`,
  unpaidRow: (when: string, interest: string) => `Due ${when}, with ${interest} interest`,
  unpaidRate: (pct: string) => `Each unpaid week grows by ${pct} a real month, compounded from the day it was due, until you pay to come back.`,
  backFee: "To come back",
  backTotal: "Total",
  whereHead: "Where a fee goes",
  whereFd: (burn: string, held: string) => `When you pay in FD, ${burn} is burned for good, and ${held} is held by the studio and never sold.`,
  /** `live`: the token trades. Before its launch that share waits for the pool the token opens with. */
  whereUsd: (burn: string, rest: string, live: boolean) => `Of any part you pay in dollars from your wallet, ${burn} ${live ? "buys FD back to burn" : "goes into the pool the token opens with"}, and ${rest} is the studio's revenue.`,
  stepsHead: "If a fee goes unpaid",
  stepDue: (week: number, cash: boolean) => `A bill is due at the end of each week, every ${week} game days from your first day. Credit pays it first, and ${cash ? "the company's cash pays the rest automatically, all of it or nothing" : "what credit doesn't cover goes unpaid at that midnight, and the company stops until you press Pay"}.`,
  stepStop: (cash: boolean) =>
    `If it isn't paid, the company stops: no new loads, contracts, hires or purchases, and cash-outs wait. You can still bring your own money in, booked loads still get delivered, and the bills and the weekly debt checks keep going. You can pay any time, with your FD first, then the dollars in your wallet.${cash ? " Otherwise, it comes out at the first midnight when the cash holds all of it after the day's costs." : ""}`,
  stepClose: (week: number, weeks: number, burn: string, pot: string, spendOnly: boolean) =>
    `The next week's bill comes due ${week} game days later. If the first is still unpaid then, that's ${weeks} in a row, and the company closes. ${CLOSE_TAKES} ${CLOSE_FORFEIT(burn, pot, spendOnly)}`,
  /**
   * `vet`: how long the close counts where brokers vet (fraud.ts vettingBlock): a new authority's days under standard vetting,
   * counted from the comeback (solvency.ts refile), or the loads that pass it sooner (`loads`; brokerrules.ts cleanLoads), and the days a revocation counts under strict vetting, from the close.
   */
  stepBack: (days: number, n: number, safetyDays: number | null, vet: { newDays: number; revokedDays: number; loads?: number }) =>
    `A closed company can come back once its liquidation is over, ${days} game days after it closed at the earliest, if you pay for its unpaid weeks, with interest. The close stays on its record as a revoked authority, and brokers see that when they vet. Its authority's age starts over, so brokers who vet turn the company down for its first ${vet.newDays} game days back${vet.loads ? `, or until it has delivered ${countWord(vet.loads)} loads and hasn't released or missed one` : ""}. Brokers who vet strictly turn it down for at least ${vet.revokedDays} game days after the close. It comes back without its authority filed (up to ${n} trucks until you file it again), and its debts don't go away. ${recordsBack(safetyDays)}`,
  stepNow: (when: string, left: string) => `For you right now: your next bill is due ${when}, in ${left}.`,
  stepNowStopped: (closes: string) => `For you right now: the company closes ${closes} unless the fee is paid first.`,

  // --- What now? while a bill is unpaid, or the company is closed for fees (ui/WhatNow.tsx) ---------------------------
  nowPay: (usd: string) => `Pay the weekly fee, ${usd}.`,
  nowPayWhy: (how: string) => `It's unpaid, so your company is stopped. Paying it starts everything again right away. ${how}`,
  nowRaise: (usd: string) => `Bring in money for the weekly fee, ${usd}.`,
  nowRaiseWhy: (short: string) => `It's unpaid, so your company is stopped. ${short} The Fees page shows where money can come from.`,
  nowBack: (name: string) => `Bring ${name} back.`,

  // --- A screen while the fees stop it (ui/FeeNotice.tsx FeeShutLine) ------------------------------------------------
  shutStopped: "While the fee is unpaid, the buttons here that start work or spend money are off. Paying it turns them all back on.",
  shutWindUp: "The company is being liquidated, so the buttons here that start work or buy anything have to wait for its restart. The fee that's due can be paid now.",
  /** The same with nothing due. */
  shutWindUpPaid: "The company is being liquidated, so the buttons here that start work or buy anything have to wait for its restart.",
  shutBroker: "While your carrier's fee is unpaid, the buttons here that start work or spend money are off. Paying it turns them all back on.",
  shutClosed: "The company is closed for unpaid fees, so you can't do anything here until it comes back.",
};

/** What holds a stopped carrier's brokerage's cash (brokerage.ts capitalHeld). */
export type BrokerHold = "windUp" | "stake" | "bond" | "debt";
const BROKER_HOLD: Record<BrokerHold, string> = {
  windUp: "it's being liquidated",
  stake: "it holds less stake than it needs",
  bond: "its stake is short while it still has loads or invoices open",
  debt: "it was too far in debt at its last weekly check",
};

/** When each of those is over. */
const HOLD_ENDS: Record<BrokerHold, string> = {
  windUp: "once its own liquidation is over",
  stake: "once it holds the stake it needs",
  bond: "once it holds its full stake again, or its loads and invoices are settled",
  debt: "once a weekly check finds it back within the debt limit",
};
const overKept = (kept: string | null): string => (kept ? `, not counting the ${kept} FD held back for what the company still owes` : "");

/** What credit pays the coming bill: at least all of it, or what the credit held already leaves. */
function creditPays(usd: string, held: boolean): string {
  return held ? `You need at least ${usd} more in credit by then to pay it.` : `You need at least ${usd} in credit by then to pay it.`;
}

/**
 * A closed company still being wound up: with trucks on their way to the lot, or gone. `leased`: the free path's leased
 * truck is still with it (feeview.ts windingHolds), which the engine hands back when the liquidation is over and charges
 * the week's minimum for until then.
 */
function winding(trucks: boolean, leased: boolean): string {
  const own = trucks ? "It's being liquidated now, and its own trucks are going to the used lot at falling prices." : leased ? "It's being liquidated now." : "It's being liquidated now, and its trucks are gone.";
  return leased ? `${own} Its leased truck goes back when the liquidation ends. Until then, its weekly lease minimum still comes out of the cash.` : own;
}

/** A brokerage wound up with its carrier comes back with it, empty: no cash, and with staking on no licence stake; under a bar of its own, once that ends. */
function brokerBack(staked: boolean, bar: string | null): string {
  if (bar === "good") return "Its license was already barred for good, so it doesn't come back with the carrier.";
  if (bar !== null) return `Its license was already revoked for other reasons, so it can't come back with the carrier before ${bar}.`;
  return staked ? "It comes back with the carrier, but with no cash and no license stake, so it takes no loads until it stakes again." : "It comes back with the carrier, but with no cash.";
}
