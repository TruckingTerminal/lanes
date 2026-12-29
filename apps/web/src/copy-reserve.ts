/**
 * The Reserve on Money (UX next-screens §3.8): engineering's placeholder keys, in the writer's drafts
 * (writer-sprint-2026-11-15.md §11) and the director's words for §15 (director-sprint-2026-11-15.md), for the writer's
 * pass. The card reads the config's phase, never the date alone: the live world has no year-end close, so it keeps FD
 * from the weekly holding cost; a world with seasons, before launch, from the close.
 */
export const RESERVE = {
  title: "The Reserve",
  fold: "The Reserve",
  balance: (fd: string) => `${fd} FD`,
  // The shelter.
  sheltered: (sheltered: string, cap: string) => `Sheltered ${sheltered} of ${cap} FD`,
  shelterIs: (weeks: number) => `The shelter is ${weeks} weeks of your spending.`,
  shelterNone: (weeks: number) => `Nothing is sheltered yet: the shelter is ${weeks} weeks of your spending.`,
  overShelter: (over: string) => `The ${over} FD over the shelter's cap gets charged just like cash.`,
  // UX §3.8's first-week line: FD put in this week, not yet in a week's lowest balance. By the phase, not by launch: the live
  // world charges the weekly holding cost before launch too, so this week's check still charges it once.
  firstWeekHolding: (fd: string, day: string) => `The ${fd} FD you put in this week still pays ${day}'s holding cost once. After that, it's sheltered.`,
  firstWeekClose: (fd: string, day: string) => `The ${fd} FD you put in this week starts counting toward the shelter ${day}.`,
  // The phase line: what it keeps FD from.
  phaseHolding: (rate: string) => `It protects FD from the weekly holding cost, which is ${rate} of the cash over your working capital.`,
  phaseClose: (date: string) => `It protects FD from the year-end close, ${date}.`,
  // The room line, only when today's cash is over the free line and the Reserve has room.
  roomHolding: (fd: string, room: string) => `With the cash you have today, this week's holding cost would take ${fd} FD. The Reserve has room for ${room}.`,
  roomClose: (fd: string, room: string) => `With the cash you have today, the close would take ${fd} FD for good. The Reserve has room for ${room}.`,
  settling: (fd: string, day: string) => `Settling ${fd} FD · in cash ${day}`,
  // The foot, every time; the director's §15 line with the winding-up check counting the Reserve; the launch line before launch.
  foot: "Bills are paid from cash only. A withdrawal reaches cash the next day.",
  footCounts: "If you run short on cash, the Reserve still counts. The liquidation check adds cash and the Reserve together.",
  footLaunch: "When FD launches, it all goes back into cash, so it can't protect anything from the launch's reset.",
  // The cash card's line.
  cashLine: (fd: string) => `+ ${fd} FD in the Reserve`,
  deposit: "Deposit",
  withdraw: "Withdraw",
  close: "Close",
  amount: "FD",
  // Deposit (a half sheet).
  depositTitle: "Put FD in the Reserve",
  chipRoom: (fd: string) => `Room in the shelter · ${fd}`,
  chipOver: (fd: string) => `Cash over your working capital · ${fd}`,
  depositAfter: (cash: string, reserve: string) => `Cash after: ${cash} FD · Reserve after: ${reserve} FD`,
  depositFrom: "Sheltered starting with the next full week.",
  warnWeek: (cash: string, costs: string) => `This would leave you with ${cash} FD in cash, less than this week's ${costs} FD of costs.`,
  warnDip: (day: string, fd: string) => `This would drop your cash below zero on ${day}, before ${fd} FD of invoices come in.`,
  warnOver: (over: string) => `${over} FD of this would be over the shelter, so it gets charged just like cash.`,
  noCash: "You have no cash to put in.",
  revoked: "Your authority is revoked, so the Reserve won't take deposits.",
  windingUp: "The company is being liquidated, so the Reserve won't take deposits.",
  // Withdraw.
  withdrawTitle: "Take FD out of the Reserve",
  chipAll: (fd: string) => `All · ${fd}`,
  chipShort: (fd: string) => `What cash is short · ${fd}`,
  withdrawWhen: (day: string) => `It reaches cash ${day}, one day from now. Until then, it can't pay a bill.`,
  withdrawAfter: (sheltered: string, cap: string) => `Sheltered after: ${sheltered} of ${cap} FD`,
  // The toasts and chips.
  depositDone: (fd: string) => `${fd} FD → the Reserve`,
  withdrawDone: (fd: string, day: string) => `${fd} FD reaches cash ${day}.`,
  landed: (fd: string) => `${fd} FD from the Reserve is now in cash.`,
  // Needs you: cash under zero while the Reserve holds FD. With the countdown running (§15 off, or the sum under the line),
  // ranked with it; with the Reserve covering it (§15 on), the director's tier-2 line.
  needCount: (cash: string, reserve: string) => `Cash is ${cash} FD and the weeks-in-debt count is running. You have ${reserve} FD in the Reserve.`,
  needCovers: (cash: string) => `Cash is ${cash} FD. Your Reserve covers it, but bills and purchases are paid from cash.`,
  needWithdraw: (fd: string) => `Withdraw ${fd} FD`,
  needAfter: (fd: string, day: string) => `${fd} FD reaches cash ${day}.`,
  // Needs you: the close window (a world with seasons, before launch, once per close).
  needClose: (date: string, fd: string, room: string) => `The year-end close on ${date} would take ${fd} FD of today's cash for good. The Reserve can protect ${room} FD of it.`,
  // The director's §15: the weeks-in-debt warning reads cash and the Reserve together. `under` is how far under the line
  // the two are, null when they're back over it with the count still standing; `next` the next weekly check, `day` the
  // check that would wind the company up (QA's 0.25.5 replay: "week 0 of 4" read like a counter that hadn't started).
  // Page batch P30, item 3: `parts`, what the check counts (reserveui.ts windUpParts: cash and the Reserve, and with the
  // wind-up settling in full the lessor's deposit too), `count` how many.
  debtTogether: (under: string | null, limit: string, n: number, of: number, next: string, day: string, parts = "Cash and the Reserve", count = 2) => {
    const line = `the −${limit} FD debt limit`;
    const all = count === 3 ? "the three together" : "the two together";
    if (under === null) return `${parts} together are back within ${line}. ${n} of ${of} weekly checks found them past it. If they stay within it, the next check, ${next}, clears the count.`;
    const head = `${parts} together are ${under} FD past ${line}.`;
    if (n === 0) return `${head} No weekly check has counted it yet. The first is ${next}, and ${of === 4 ? "four" : of} in a row past the limit would put the company into liquidation on ${day}.`;
    if (n >= of - 1) return `${head} ${n} of ${of} weekly checks ${n === 1 ? "has" : "have"} counted it. Unless ${all} are back within the limit by the next check, ${next}, that check puts the company into liquidation.`;
    return `${head} ${n} of ${of} weekly checks ${n === 1 ? "has" : "have"} counted it, and the next one is ${next}. Unless ${all} get back within the limit, the company is liquidated on ${day}.`;
  },
  // Its move, on the Needs you card (What now?'s badge row gives it as a button): moving FD between cash and the Reserve
  // changes nothing, since the check counts both.
  debtMoves: "Get loads moving, sell or park a truck, or put money in. Moving FD between cash and the Reserve doesn't change the total.",
};

/** The card's explain sheets (ui/Explain.tsx): what the figure is, how it's built, what moves it; the phase from the world. */
export const RESERVE_EXPLAIN = (o: { close: boolean; launched: boolean; weeks: number }): Record<string, { what: string; how: string; moves: string }> => ({
  "money.reserve": {
    what: `An account separate from cash that protects FD from ${o.close ? "the year-end close" : "the weekly holding cost"}, up to its shelter. It doesn't earn you anything.`,
    how: `Money in it counts toward your credit score as capital. It can't pay a bill, a stake or a bond, because those come out of cash.${o.launched ? "" : ` ${RESERVE.footLaunch}`}`,
    moves: "Your deposits and withdrawals.",
  },
  "money.reserveShelter": {
    what: "How much of the Reserve is protected from the charge.",
    how: `Up to ${o.weeks} weeks of your spending, going by the average of your recent weeks. It's based on each week's lowest balance, so FD you put in starts counting the next full week. Anything over the shelter gets charged just like cash.`,
    moves: "Your spending sets the shelter; your lowest balance in the week sets what counts.",
  },
  "money.reserveSettling": {
    what: "A withdrawal on its way to cash.",
    how: "It leaves the Reserve right away and reaches cash the next day. Until then it's in neither one, and it can't pay a bill.",
    moves: "Nothing. It always gets there the next day.",
  },
});
