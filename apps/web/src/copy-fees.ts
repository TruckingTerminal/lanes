/**
 * The fees, in Julia's words (feeview.ts, ui/FeeNotice.tsx, ui/FeeCard.tsx, ui/panels/Fees.tsx): the notice under the top
 * bar, the sheet that says a stop or a closing once, the feed's one line per change, the Fees page and the card on Money.
 * Where money is due, something can't be undone or has gone wrong she is plain and calm, with no aside; in the explaining
 * parts she is warm and quick. A fee is what the authority costs, the same for everyone. Every figure comes in as an
 * argument, from the engine or the config.
 */
/**
 * Facts said in more than one place, each kept once here and read wherever it is said (the band, the feed, the card, the
 * Fees page and the help lines), so a change to the rule is one edit.
 * - PAID_HOW: how a bill is paid today (fees.ts dailyFees): by credit paid ahead, or by a press; never from cash by itself.
 * - AHEAD_ON_TODAY: a week paid ahead is priced on today's trucks (prepayFee) while the bill counts the week's most.
 * - CLOSE_TAKES and CLOSE_FORFEIT: what a closure does (solvency.ts startLiquidation, fees.ts forfeit at the shut).
 */
export const PAID_HOW = "Only credit paid ahead pays a bill by itself; the company's cash pays it only when you press Pay.";
export const AHEAD_ON_TODAY = "The bill counts the week's most trucks; trucks added later leave some due.";
const CLOSE_TAKES =
  "At the close its authority is revoked, its own trucks and trailers are sold off on the used lot at falling prices (those still unsold leave it), leased trucks go back, its staff are let go, its contracts pass to other carriers, and its businesses, facilities and yard are lost.";
const CLOSE_FORFEIT =
  "Its Reserve, stake, deposits and bonds and what its trucks sell for go into its cash, and when that wind-up ends everything the company holds is forfeited, waiting cash-outs and the rest of any airdrop too: half burned for good, half to the haulers' pot that pays paid-up carriers. Coming back returns none of it.";

export const FEES = {
  paidHow: PAID_HOW,
  aheadOnToday: AHEAD_ON_TODAY,
  closeTakes: CLOSE_TAKES,
  closeForfeit: CLOSE_FORFEIT,
  /** The company's cash today, the part of what it holds the page can name (its ledger balance). */
  holdsToday: (fd: string) => `It holds ${fd} FD in cash today.`,
  // --- The notice under the top bar (ui/FeeNotice.tsx) --------------------------------------------------------------
  comingHead: "Weekly fee coming up",
  coming: (usd: string, fd: string, when: string, left: string) => `${usd} (${fd} FD at today's price) falls due ${when}, in ${left}. Credit of at least ${usd} by then pays it. ${PAID_HOW}`,
  dueSoonHead: (left: string) => `Weekly fee due in ${left}`,
  dueSoon: (usd: string, fd: string, when: string) => `${usd}, ${fd} FD at today's price, falls due ${when}. ${PAID_HOW} Unless credit covers it by then, your trucks stop taking new loads until you pay it.`,
  stoppedHead: "Fee unpaid: your company is stopped",
  stoppedWhat: (broker: boolean) =>
    `Stopped: your trucks book no new loads, your contracts send none (each tender they miss counts as turned down), you hire no one, buy no trucks or equipment and sell no FD${broker ? ", your brokerage takes no tenders" : ""}, and cash-outs wait. Lease offers you had out are withdrawn.`,
  stoppedPlaces: "What you own on the map serves only your own trucks while you're stopped: it earns nothing from anyone else, and its upkeep runs on. If the company closes, it is lost.",
  stoppedRuns: "Still running: loads already booked are delivered and paid, and the bills keep coming: pay, insurance, loan payments, lease rent, idle fuel and upkeep. You can still bring your own money in, and change the settings that move none: compliance, standing orders, auto-staff, vetting and the night stop.",
  stoppedCost: (usd: string, fd: string) => `To start again: ${usd}, which is ${fd} FD at today's price.`,
  stoppedCloses: (when: string, left: string) => `If this fee is still unpaid when next week's bill falls due, the company closes ${when}, in ${left}.`,
  /** The band's one line on what a close takes (the sheet and the Fees page say all of it: closeTakes, closeForfeit). */
  stoppedForfeit: (fd: string | null) =>
    `If it closes, its trucks are sold off, leased ones go back, and once that is over everything the company holds is forfeited${fd ? `, ${fd} FD in cash today among it` : ""}: half burned, half to the haulers' pot.`,
  closedHead: (name: string) => `${name} closed for unpaid fees`,
  closedWindingBack: (usd: string, fd: string, when: string, left: string, sold: boolean) =>
    sold
      ? `It is being wound up now, and its trucks are gone. Coming back would cost ${usd} today (${fd} FD), growing a little each day with interest until it's paid, from ${when} at the soonest, in ${left}.`
      : `It is being wound up now: its own trucks are going to the used lot at falling prices. Coming back would cost ${usd} today (${fd} FD), growing a little each day with interest until it's paid, from ${when} at the soonest, in ${left}, once they are sold or leave the lot unsold.`,
  closedWindingTrucks: (usd: string, fd: string) =>
    `It is being wound up now: its own trucks are going to the used lot at falling prices. Coming back would cost ${usd} today (${fd} FD), growing a little each day with interest until it's paid, once the last of them is sold or leaves the lot unsold.`,
  /** While it is wound up: what it holds is forfeited at the end (feeShut), and only the way back is left. */
  closedForfeit: (fd: string | null, selling: boolean, barred: boolean) =>
    `When the wind-up ends, everything the company holds is forfeited${fd ? `, ${fd} FD in cash today${selling ? " and what its trucks still sell for" : ""}` : selling ? ", with what its trucks still sell for" : ""}: half burned for good, half to the haulers' pot. ${barred ? "Nothing more can be done with it then" : "After that only the way back is left"}, and what it owes stays owed.`,
  /** Once it is shut: what it held is gone already. */
  closedForfeited: "What it held was forfeited when its wind-up ended, half burned and half to the haulers' pot. Coming back returns none of it.",
  closedWhat: "While it's closed, nothing can be done but its way back: settings wait too, until it comes back.",
  closedBarred: "Its authority is barred for good, so this company can't come back.",
  closedBack: (usd: string, fd: string) => `You can bring it back for ${usd} (${fd} FD at today's price): the weeks left unpaid, with their interest.`,
  closedBackFee: (usd: string, fd: string, fee: string) => `You can bring it back for ${usd} (${fd} FD at today's price): the weeks left unpaid with their interest, and ${fee} to come back.`,
  /** Before the token's launch, with no FD in the company: the way back is paid from the wallet (feeview.ts backPay). */
  closedBackWallet: (usd: string) => `You can bring it back for ${usd}, from your wallet: the weeks left unpaid, with their interest.`,
  closedBackWalletFee: (usd: string, fee: string) => `You can bring it back for ${usd}, from your wallet: the weeks left unpaid with their interest, and ${fee} to come back.`,
  payNow: (usd: string, fd: string) => `Pay ${usd} now · ${fd} FD`,
  payNowUsd: (usd: string) => `Pay ${usd} now in dollars`,
  payWeek: (usd: string, fd: string) => `Pay a week ahead · ${usd} · ${fd} FD`,
  comeBack: (usd: string, fd: string) => `Come back · ${usd} · ${fd} FD`,
  comeBackUsd: (usd: string) => `Come back · ${usd}`,
  shortBoth: (fd: string, usd: string) => `Not enough FD or dollars: you have ${fd} FD and ${usd} in your wallet.`,
  payWeekUsd: (usd: string) => `Pay a week ahead · ${usd}`,
  seeFees: "See fees",
  paid: "Fee paid. Your trucks are back on the board.",
  paidAhead: (weeks: number, until: string) => `Paid ${weeks === 1 ? "a week" : `${weeks} weeks`} ahead. With your fleet as it is today, the next bill you pay yourself comes ${until}.`,
  cameBack: (n: number) => `You're back. The company starts again unfiled, up to ${n} trucks until you file its authority again, its weeks counted from today.`,
  shortFd: (have: string) => `Not enough FD: you have ${have} FD.`,
  shortUsd: (have: string) => `Not enough dollars: you have ${have}.`,
  noPrice: "FD has no dollar price right now, so a fee can't be paid in FD this minute.",

  // --- The sheet, once a stop or a closing (ui/FeeNotice.tsx FeeSheet) ----------------------------------------------
  sheetStopped: "Your company is stopped",
  sheetClosed: "Your company has closed",

  // --- The feed: one line per change (ui/FeeNotice.tsx watchFees) ---------------------------------------------------
  feedFirst: (usd: string, when: string) => `Your first weekly fee, ${usd}, comes ${when}. ${PAID_HOW} I'll remind you before it's due.`,
  feedComing: (usd: string, when: string) => `The weekly fee, ${usd}, comes ${when}. Credit of at least ${usd} by then pays it. ${PAID_HOW}`,
  feedDueSoon: (usd: string, left: string) => `The weekly fee, ${usd}, falls due in ${left}. ${PAID_HOW} Pay ahead on the band at the top, enough to cover it, and nothing stops.`,
  feedStopped: (usd: string) => `The weekly fee went unpaid, so your company is stopped. Pay ${usd} and it starts again at once.`,
  feedClosed: (name: string) => `${name} closed for unpaid fees. The Fees page says what happens now.`,
  feedPaid: "Fee paid. Your company is running again.",
  feedBack: "The company is back. It starts again without authority, from today.",

  // --- A refused press (feeview.ts feeRefusal) ----------------------------------------------------------------------
  refused: "A fee is due, so that has to wait. Pay it on the band at the top and everything starts again at once.",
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
  cardFirst: (usd: string, fd: string, when: string, left: string) => `Your first weekly fee comes ${when}, in ${left}: ${usd}, about ${fd} FD at today's price. Nothing to do yet; I'll say when it's close. ${PAID_HOW}`,
  cardNext: (usd: string, fd: string, when: string, left: string) => `Next bill ${usd} (${fd} FD), ${when}, in ${left}. ${PAID_HOW}`,
  cardCovered: (until: string) => `Paid ahead: with your fleet as it is today, the next bill you pay yourself comes ${until}.`,
  cardStopped: (usd: string) => `Stopped: ${usd} is due. Pay it and the trucks roll again.`,
  cardClosed: "Closed for unpaid fees. The Fees page says what happens now.",
  cardState: { calm: "Paid up", coming: "Coming due", dueSoon: "Due soon", stopped: "Unpaid", closed: "Closed" } as Record<string, string>,

  // --- The Fees page (ui/panels/Fees.tsx) ---------------------------------------------------------------------------
  title: "Fees",
  lead: (base: string, included: number, extra: string, week: number) =>
    `Your authority to haul costs the same for everyone: ${base} a real week covers your first ${included} trucks, and ${extra} for each truck after that. A real week is ${week} game days here.`,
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
  dueNext: (when: string, left: string) => `${when}, in ${left}.`,
  dueOverdue: (when: string) => `It fell due ${when} and is unpaid.`,
  dueCredit: (when: string, left: string) => `${when}, in ${left}. Your credit pays it, so there's nothing to do.`,
  creditHead: "Credit held",
  creditNone: "None yet. Paying ahead puts some here, and each bill draws on it first.",
  creditHas: (usd: string, weeks: number, until: string) => `${usd}, enough for ${weeks === 1 ? "1 week" : `${weeks} weeks`} at today's bill. It runs out ${until} if your fleet stays as it is today.`,
  creditShort: (usd: string) => `${usd}, less than one week's bill. The next bill takes it first, and you pay the rest.`,
  aheadHead: "Pay ahead",
  aheadLead: (max: number) => `Pay whole weeks ahead and the bills pay themselves from that credit, up to ${max} weeks of it. It isn't refunded, so pay ahead what you'll use.`,
  aheadFrom: (pct: string, from: number) => `${pct} comes off when you pay ${from} weeks or more at once; fewer weeks are at the full price.`,
  aheadOption: (n: number, pct: string, off: boolean) => (off ? `${n} · ${pct} off` : String(n)),
  aheadWeeks: "Weeks",
  aheadPrice: (face: string, price: string, fd: string, off: boolean) => (off ? `${face} of fees for ${price}, ${fd} FD at today's price.` : `${price}, ${fd} FD at today's price.`),
  aheadButton: (n: number, usd: string, fd: string) => `Pay ${n === 1 ? "1 week" : `${n} weeks`} ahead · ${usd} · ${fd} FD`,
  aheadButtonUsd: (n: number, usd: string) => `Pay ${n === 1 ? "1 week" : `${n} weeks`} ahead · ${usd}`,
  aheadAsk: (n: number, usd: string, fd: string, until: string) => `Pay ${usd} (${fd} FD) for ${n === 1 ? "1 week" : `${n} weeks`} ahead? With your fleet as it is today, the next bill you pay yourself comes ${until}. Credit isn't refunded.`,
  aheadAskOff: (n: number, usd: string, fd: string, face: string, pct: string, until: string) => `Pay ${usd} (${fd} FD) for ${n} weeks ahead, ${face} of fees at ${pct} off? With your fleet as it is today, the next bill you pay yourself comes ${until}. Credit isn't refunded.`,
  aheadGo: "Pay ahead",
  aheadFull: (max: number) => `You hold ${max} weeks of credit already, the most there is. Nicely organised.`,
  aheadDue: "Pay the fee that's due first; paying ahead opens again after that.",
  aheadOff: "Paying ahead isn't open in this world.",
  payInHead: "Pay with",
  payInFd: "FD",
  payInUsd: "Dollars",
  authFiled: "Filed. Nothing more to pay for it while the company runs; after a closure or a wind-up it has to be filed again.",
  unpaidHead: "Weeks left unpaid",
  backWhen: (when: string, left: string, sold: boolean) =>
    sold
      ? `The way back opens ${when} at the soonest, in ${left}; its trucks are gone. Its price grows a little each day with interest until it's paid.`
      : `The way back opens ${when} at the soonest, in ${left}, once its trucks are sold or leave the lot unsold. Its price grows a little each day with interest until it's paid.`,
  backTrucks: (listed: number) =>
    `The way back opens once the last of its trucks is sold or leaves the lot unsold${listed > 0 ? `; ${listed === 1 ? "1 is" : `${listed} are`} still on the used lot` : ""}. Its price grows a little each day with interest until it's paid.`,
  backNow: (n: number) => `The way back is open: paying it starts the company again today, unfiled: up to ${n} trucks and no cash-outs until you file its authority again, with the authority fee owed from today.`,
  backFromFd: (fd: string) => `Paid from the company's cash: ${fd} FD.`,
  backFromBoth: (fd: string, usd: string, price: string) => `Paid from the company's FD first, ${fd} FD, and the rest from your wallet: ${usd}, at ${price} an FD.`,
  backFromWallet: (usd: string, price: string) => `The company's cash was forfeited when its wind-up ended, so it's paid from your wallet: ${usd}, at ${price} an FD.`,
  backFromWalletDebt: (usd: string, price: string) => `The company holds no FD, so it's paid from your wallet: ${usd}, at ${price} an FD.`,
  backFromUsd: (usd: string) => `Paid from your wallet: ${usd}.`,
  backBuy: (have: string, debt: boolean) =>
    `Coming back is paid in FD from the company's cash, which stands at ${have} FD${debt ? ", below zero: FD you buy pays that off first" : ""}. Buy what the price needs on Money, then come back the same day.`,
  backBuyLost: "FD bought for the way back and not used by the end of that day is lost.",
  backBuyGo: "Buy FD",
  backWith: (deposit: boolean) =>
    `It comes back on the free path with a leased truck, and nothing else it had: no trucks of its own, staff, contracts, places or cash, and its record starts again${deposit ? ", the lease's deposit toward a truck of its own too" : ""}.`,
  backOwes: (fd: string) => `Coming back writes nothing off: its cash stands at −${fd} FD and stays owed, and the usual rules for a company in debt apply from its first day back.`,
  backOwesNone: "Coming back writes nothing off: whatever the company owes stays owed, and the usual rules for a company in debt apply.",
  backJudgment: (fd: string) => `Its judgments, ${fd} FD, stay owed too.`,
  backAsk: (name: string, usd: string, how: string) => `Bring ${name} back for ${usd}? ${how} It can't be undone.`,
  backGo: "Come back",
  brokerStopped: (name: string, canMove: boolean) =>
    `${name} stops with it: it takes no tenders. ${canMove ? "Its cash can move over to pay the fee." : "Its cash can't move over right now: its stake or overdue paper holds it."}`,
  brokerClosed: (name: string, fd: string | null, loads: number, staked: boolean) =>
    `${name} closes with it: its licence is revoked, ${loads === 0 ? "it has no loads on the road" : loads === 1 ? "its 1 load on the road runs to delivery" : `its ${loads} loads on the road run to delivery`}, and what it holds${fd ? `, ${fd} FD today,` : ""} is forfeited once the wind-up is over. ${brokerBack(staked)}`,
  brokerShut: (name: string, staked: boolean) => `${name} closed with it, and what it held was forfeited. ${brokerBack(staked)}`,
  brokerBarred: (name: string) => `${name} stays closed with it.`,

  // --- Where the money can come from, while stopped (ui/FeeNotice.tsx MoneyFrom) -------------------------------------
  fromHead: "Where the money can come from",
  fromLead: "While the company is stopped it can still bring its own money to its cash. Each of these does; then pay the fee.",
  fromCovered: "Your cash covers the fee already, so Pay now starts everything again. Anything below brings more in if you want it.",
  fromNone: "None of these places has money to bring in right now. Loads already booked still pay when they're delivered.",
  from: {
    reserve: "Your Reserve",
    invoices: "Invoices you can cash now",
    cashouts: "Cash-outs waiting at the bridge",
    buy: "Dollars in your wallet",
    brokerage: "Your brokerage's cash",
    reserveComing: "Already on its way from the Reserve",
    stake: "Your stake",
    airdrop: "The rest of your airdrop",
  } as Record<string, string>,
  fromReserve: (fd: string, when: string) => `${fd} FD, in your cash at the end of ${when}`,
  fromReserveLate: (fd: string, when: string) => `${fd} FD, in your cash at the end of ${when}: too late to pay the fee before the company closes`,
  fromComing: (fd: string, when: string) => `${fd} FD, in your cash by the end of ${when}`,
  fromInvoices: (fd: string, n: number) => `${fd} FD today from ${n === 1 ? "1 invoice" : `${n} invoices`}, after the cash-now fee`,
  fromStake: (fd: string, when: string, late: boolean, burn: string) =>
    `${fd} FD staked. Taken back the usual way it arrives ${when}${late ? ", after the company would close" : ""}; taken back now it arrives at once, with ${burn} burned. A smaller stake can lower how many trucks you may run.`,
  fromAirdrop: (pct: string) => `claimed now for ${pct} of it, in your cash at once`,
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
  unpaidRow: (when: string, interest: string) => `Due ${when}, with ${interest} interest`,
  unpaidRate: (pct: string) => `Each week left unpaid grows ${pct} a real month, compounded from its due day, until the way back is paid.`,
  backFee: "To come back",
  backTotal: "In all",
  whereHead: "Where a fee goes",
  whereFd: (burn: string, held: string) => `Paid in FD: ${burn} is burned for good, and ${held} is held by the studio and never sold.`,
  whereUsd: (burn: string, rest: string) => `Paid in dollars: ${burn} buys FD back to burn, and ${rest} is the studio's revenue.`,
  stepsHead: "If a fee goes unpaid",
  stepDue: (week: number) => `The bill falls due at the end of each week, every ${week} game days from your first day. Credit pays it first.`,
  stepStop: "Unpaid, the company stops: no new loads, contracts, hires or purchases (buying FD stays open), and cash-outs wait. Booked loads still deliver, and the bills run on.",
  stepClose: (week: number, weeks: number) =>
    `If the next week's bill falls due ${week} game days later with the first still unpaid, that's ${weeks} in a row, and the company closes. ${CLOSE_TAKES} ${CLOSE_FORFEIT}`,
  stepBack: (days: number, n: number) =>
    `A closed company can come back once its wind-up is over, ${days} game days after it closed at the soonest, by paying the weeks it left, with interest. The close stays on its record as a revoked authority, which brokers see when they vet. It comes back unfiled (up to ${n} trucks until it files again), its record starts again, and it keeps what it owes.`,
  stepNow: (when: string, left: string) => `For you now: your next bill falls due ${when}, in ${left}.`,
  stepNowStopped: (closes: string) => `For you now: the company closes ${closes} unless the fee is paid first.`,

  // --- A screen while the fees stop it (ui/FeeNotice.tsx FeeShutLine) ------------------------------------------------
  shutStopped: "While the fee is unpaid, the presses here that start work or spend money are shut. Paying it opens them all again.",
  shutBroker: "While your carrier's fee is unpaid, the presses here that start work or spend money are shut. Paying it opens them all again.",
  shutClosed: "The company is closed for unpaid fees, so nothing here can be done until it comes back.",
};

/** A brokerage wound up with its carrier comes back with it, empty: no cash, and with staking on no licence stake. */
function brokerBack(staked: boolean): string {
  return staked ? "It comes back with the carrier, with no cash and no licence stake: it takes no loads until it stakes again." : "It comes back with the carrier, with no cash.";
}
