import { Window } from "./Window.js";
import { moving } from "../motion.js";
import { Fragment, type JSX } from "preact";
import { PENDING } from "../copy-pending.js";
import { closedMonths, monthReport, moneyEvents, openMonth, shownReport, type MoneyEvent, type MonthReport } from "../books.js";
import { DELIVERED, MONTH, NEWS } from "../copy.js";
import { settlementShare } from "@lanes/engine";
import { cls, fdFull, monthName, pct, profitNotRed, profitSigned, shortDate } from "../format.js";
import { PAYDAY } from "../copy-payday.js";
import { loadsBetween } from "../payday.js";
import { CountUp } from "./CountUp.js";
import { isPhone, me, S, setTab, truckNo } from "../state.js";
import { Card } from "./bits.js";
import { help } from "../helplines.js";
import { GAME_CONFIG } from "../game.js";
import { Fig } from "./Explain.js";
import { STANDING } from "../copy-standing.js";
import { FIXES } from "../copy-fixes.js";
import { standingMoves } from "../standingui.js";
import { PostcardButton } from "./Postcard.js";
import { monthSpec } from "../postcard.js";
import { ReplayButton } from "./Replay.js";
import { filmOf, monthFilmSpec, notedFrom } from "../replay.js";
import { PRO } from "../copy-pro.js";
import { proNow, proShown } from "../pro/gate.js";
import { LockedRow } from "./pro/LockedRow.js";

/** The report's month (client batch 8b item 14): the calendar month of its middle day, where most of its 30 days fall. */
const midDay = (r: { fromDay: number; closedDay: number }): number => Math.floor((r.fromDay + r.closedDay - 1) / 2);

/**
 * R10 (player2-ux.md section 4): the month report on Money, and the money events of R9 (section 3) in the money style.
 * The figures are books.ts's, which add up from cash on the 1st to cash at the close.
 */

/** Each earned and spent row's explain key (copy.ts EXPLAIN, month.*). */
const LINE_KEY: Record<string, string> = {
  loads: "month.loads",
  detention: "month.detention",
  goods: "month.goods",
  fees: "month.fees",
  otherIn: "month.otherIn",
  fuel: "month.fuel",
  fuelTax: "month.fuelTax",
  wages: "month.wages",
  lessor: "month.lessor",
  maintenance: "month.maintenance",
  insurance: "month.insurance",
  tolls: "month.tolls",
  yard: "month.yard",
  fines: "month.fines",
  claims: "month.claims",
  interest: "month.interest",
  overhead: "month.overhead",
  idle: "month.idle",
  carrierPay: "month.carrierPay",
  taxes: "month.taxes",
  otherOut: "month.otherOut",
};
/** Each money event's explain key (copy.ts EXPLAIN, news.*). */
const NEWS_KEY: Record<MoneyEvent["kind"], string> = { breakdown: "news.breakdown", crash: "news.crash", fine: "news.fine", claim: "news.claim" };

/** The UX spec: the last month's card sits at the top of Money for this many game days after its close, then folds. */
export const MONTH_TOP_DAYS = 7;
/** The month's film button (ui/Replay.tsx). */
const MONTH_FILM = "Watch the month";

const amount = (x: number) => `${fdFull(x)} FD`;
const signed = (x: number) => `${x < 0 ? "−" : "+"}${fdFull(Math.abs(x))} FD`;
/** A figure in whole FD with its sign, no unit ("+1,240", "−80"). */
const signedFd = (x: number) => `${x < -0.5 ? "−" : "+"}${fdFull(Math.abs(Math.round(x)))}`;

function Row({ label, value, k, strong, bad }: { label: string; value: string; k?: string; strong?: boolean; bad?: boolean }): JSX.Element {
  return (
    <tr class={cls(strong && "strong")}>
      <td>{k ? <Fig k={k} label={label}>{label}</Fig> : label}</td>
      <td class={cls("num", bad && "bad")}>{value}</td>
    </tr>
  );
}

/** The Spent rows a kind no card carried sits in (books.ts OffCard), for the bridge to name only kinds a row shows above 0. */
const KIND_ROWS: Record<string, readonly string[]> = {
  minimum: ["lessor"],
  minimumShort: ["lessor"],
  lessor: ["lessor"],
  idleFuel: ["fuel"],
  runs: ["fuel", "maintenance", "tolls", "wages", "taxes"],
  perDiem: ["wages"],
  bus: ["wages"],
};

/**
 * Page batch P14, item 1: the month card from the pay cards to Kept, in the whole FD the card shows. `pay`, the month's
 * pay as the driver (labor.owner.drawStays), and `profit`, Kept less it, the month's profit on the pay cards' footing (null
 * both, a month with no owner's pay: Kept is that profit then). `line`, the sentence from the cards (null without the
 * month's split): their sum, the difference to the profit row (Kept with no pay) as the whole figures shown give it, the
 * kinds no card carried that make it (books.ts OffCard: each with 0.5 FD or more, in a row the card shows above 0), and
 * what it leaves. `fuelIdle`, under the Fuel row: of it, idle or resting (null under 0.5 FD). `heading`, the card's.
 */
export function monthBridge(r: MonthReport): { heading: string; pay: number | null; profit: number | null; line: string | null; fuelIdle: string | null; kinds: string[]; diff: number | null; figures: boolean; upkeepNote: string | null; taxNote: string | null; lessorNote?: string | null } {
  const month = monthName(midDay(r));
  const pay = r.drawFd >= 0.5 ? Math.round(r.drawFd) : null;
  const profit = pay === null ? null : r.keptFd - pay;
  const heading = profit === null ? MONTH.header(month, fdFull(r.keptFd)) : PENDING.monthHeaderProfit(month, signedFd(profit), fdFull(r.keptFd));
  const fuelRow = r.spent.find((x) => x.line === "fuel")?.fd ?? 0;
  const idle = Math.min(Math.round(r.idleFuelFd), fuelRow);
  const fuelIdle = idle >= 1 ? PENDING.monthFuelIdle(fdFull(idle)) : null;
  const d = r.delivered;
  // The producer's amendment: the sentence only when the cards counted are all of the month's deliveries (the engine's own
  // count, MonthReport.loads). A page that reloads a test world mid-month replays it before it listens for deliveries
  // (main.tsx), so its cards are then part of the month's and their sum is not the month's.
  // Page batch P15, item 3(b): the Taxes row by part, wherever the books kept the parts whole (taxNote).
  const taxNote = taxesNote(r);
  if (!d || d.dispatcher.loads + d.owner.loads !== r.loads) return { heading, pay, profit, line: null, fuelIdle, kinds: [], diff: null, figures: false, upkeepNote: null, taxNote };
  const sum = d.dispatcher.profitFd + d.owner.profitFd;
  const target = profit ?? r.keptFd;
  const diff = sum - target;
  // The rows above 0 a cost kind may sit in: the Spent rows, and a Fees row under 0 (the fees, an Earned row, no card counts).
  const shown = new Set<string>([...r.spent.filter((x) => x.fd > 0).map((x) => x.line), ...r.earned.filter((x) => x.line === "fees" && x.fd < 0).map((x) => x.line)]);
  // The producer's amendment: a month the books began counting part-way through (books.ts OffCard partial) names no kinds.
  const off = r.offCard && !r.offCard.partial ? r.offCard : undefined;
  // What the cards' rounding to whole FD and the month's can make between them (half an FD each).
  const noise = (d.dispatcher.loads + d.owner.loads + 1) / 2;
  const costs: [string, number][] = [];
  // An income's kind: an Earned row's, or a cost kind that came back into cash on net (`back`).
  const income: [string, number, boolean?][] = [];
  if (off) {
    const c = { ...off.costs };
    // The minimum: the cards' own part of the share and the unpaid part charged at the week's close are one kind, "the weekly
    // lease minimum", once any card paid part of it; the close's charge alone reads as such.
    if ((c.minimum ?? 0) >= 0.5 && c.minimumShort !== undefined) {
      c.minimum! += c.minimumShort;
      delete c.minimumShort;
    }
    // The owner's pay on miles no card counted: the month's draw less the cards' own rows, named only past what the cards'
    // rounding to whole FD and the month's can make (half an FD each).
    const payOff = pay === null ? 0 : pay - off.cardDrawFd;
    if ((c.runs ?? 0) >= 0.5 && payOff > noise) {
      // Page batch P15, item 3(a): the kind's figure is both parts, the runs and the pay for driving them.
      c.runsPay = c.runs! + payOff;
      delete c.runs;
    } else if (payOff > noise) c.pay = payOff;
    for (const [k, fd] of Object.entries(c)) {
      const rows = k === "runsPay" ? KIND_ROWS.runs! : (KIND_ROWS[k] ?? [k]);
      if (fd >= 0.5 && (k === "pay" || rows.some((x) => shown.has(x)))) costs.push([k, fd]);
      else if (fd <= -0.5) income.push([k, -fd, true]);
    }
    for (const [k, fd] of Object.entries(off.income)) if (fd >= 0.5) income.push([k, fd]);
  }
  // Page batch P15, item 3(a): each kind with its figure, in whole FD, only where those figures make the sentence's total as
  // shown (the costs less the income, or the other way round); else the kinds without figures, as before.
  const whole = (xs: [string, number, boolean?][]): number => xs.reduce((a, [, fd]) => a + Math.round(fd), 0);
  // The producer's amendment: also where they miss it by no more than rounding to whole FD can make (the cards' and the
  // month's, `noise`, and half an FD for each kind listed): the figures are given, then what they come to and how far that
  // is from the total (monthKindsRound), so the list can still be added up on the screen. A played month seldom adds to the FD.
  const listed = diff > 0 ? whole(costs) - whole(income) : whole(income) - whole(costs);
  const rest = Math.abs(diff) - listed;
  const figures = ((diff > 0 && costs.length > 0) || (diff < 0 && income.length > 0)) && Math.abs(rest) <= noise + (costs.length + income.length) / 2;
  const round = figures && rest !== 0 ? ` ${PENDING.monthKindsRound(fdFull(listed), fdFull(Math.abs(rest)))}` : "";
  const words = (xs: [string, number, boolean?][]): string | null =>
    xs.length ? andWords(xs.sort((a, b) => b[1] - a[1]).map(([k, fd, back]) => { const say = back ? PENDING.monthKindBack(kindWords(k)) : kindWords(k); return figures ? PENDING.monthKindFd(say, fdFull(Math.round(fd))) : say; })) : null;
  const kinds = costs.map(([k]) => k);
  const leaves = profit === null ? PENDING.monthLeavesKept(signedFd(r.keptFd)) : PENDING.monthLeaves(signedFd(profit));
  let middle = "";
  if (diff > 0 && costs.length) middle = PENDING.monthOffCosts(fdFull(diff), words(costs)!, words(income)) + round;
  else if (diff < 0 && income.length) middle = PENDING.monthOffIncome(fdFull(-diff), words(income)!, words(costs)) + round;
  // The producer's amendment: the rounding sentence only for a difference the rounding can make; a larger one with no kind
  // to name (a month kept before this batch) is said without kinds.
  else if (diff !== 0) middle = Math.abs(diff) <= noise ? PENDING.monthOffRounding(fdFull(Math.abs(diff))) : diff > 0 ? PENDING.monthOffCostsBare(fdFull(diff)) : PENDING.monthOffIncomeBare(fdFull(-diff));
  const cards = PENDING.monthCards(signedFd(sum), d.dispatcher.loads, signedFd(d.dispatcher.profitFd), d.owner.loads, signedFd(d.owner.profitFd));
  const middleFigures = figures && middle !== "";
  return { heading, pay, profit, line: [cards, middle, leaves].filter((x) => x).join(" "), fuelIdle, kinds, diff, figures: middleFigures, upkeepNote: off ? upkeepNoteOf(off, noise, r.spent) : null, taxNote, lessorNote: off ? lessorNoteOf(off, noise, r.spent) : null };
}

/**
 * Page batch P17, item 7: under the lessor's row, with every delivery's pay card counted and the month's books whole (as the
 * sentence above), how the row ties to the cards: the cards' lessor rows as the cards showed them (OffCard.cardRows.lessor,
 * each card's whole FD), and the week's lease minimum as the sentence gives it (the cards' own minimum parts, OffCard.costs
 * minimum, with any unpaid part charged at a week's close, minimumShort, which came from cash, not the share). Null where
 * the two do not come to the row within the cards' rounding (`noise`) and half an FD for each part, or with nothing kept.
 */
function lessorNoteOf(off: NonNullable<MonthReport["offCard"]>, noise: number, spent: MonthReport["spent"]): string | null {
  const cards = off.cardRows?.lessor;
  const row = spent.find((x) => x.line === "lessor")?.fd ?? 0;
  const part = off.costs.minimum ?? 0;
  const short = off.costs.minimumShort ?? 0;
  if (cards === undefined || !(row >= 0.5) || !(part + short >= 0.5)) return null;
  const other = Math.round(part + short);
  if (Math.abs(Math.round(cards) + other - Math.round(row)) > noise + 1) return null;
  const share = pct(GAME_CONFIG.costs.npcLeaseShareOfGross);
  // Page batch P18, item 6: each card shows its share in whole FD (rolling.ts wholeLine), the row the books' sum rounded once,
  // so the two figures can miss the row by that rounding: their sum and how far it is from the row, as the upkeep note says its own.
  const apart = Math.round(cards) + other - Math.round(row);
  return PENDING.monthLessorNote(fdFull(Math.round(cards)), fdFull(other), share, short >= 0.5 ? { share: fdFull(Math.round(part)), cash: fdFull(Math.round(short)) } : null, apart, fdFull(Math.round(cards) + other));
}

/**
 * Page batch P15, item 3(b): under the Maintenance row, with every delivery's pay card counted and the month's books whole,
 * how the pay cards' cost rows tie to the books. A card splits its trip's cost (the engine's fuel, upkeep with the sales tax
 * on it, tolls, a hired driver's pay and any late claim, all on the load's ref) into Fuel, Truck upkeep, Tolls and a hired
 * driver's rows in the proportions of the page's own estimate of them (rolling.ts payLine), so a row on the cards and its
 * row here differ: only the rows together tie. The cards' rows as the cards gave them (OffCard.cardRows), then the same costs
 * as the books posted them on the loads' refs (OffCard.onCard), each rounded, and their sum; the two sums apart only by
 * the cards' rounding (`noise`), said where it is not 0. Null where they are farther apart, or with nothing kept.
 */
function upkeepNoteOf(off: NonNullable<MonthReport["offCard"]>, noise: number, spent: MonthReport["spent"]): string | null {
  const rows = off.cardRows;
  const on = off.onCard;
  if (!rows || !on || !(rows.upkeep > 0)) return null;
  // The producer's amendment: a kind whose whole row was on the loads (the loads' amount within 1 FD of the row as the card
  // shows it, a whole figure by books.ts shownReport's largest remainder) takes the row's own figure, so the note never gives
  // "tolls 54" over a Tolls row of 53.
  const whole = (k: string, fd: number): number => {
    const row = spent.find((x) => x.line === k)?.fd;
    return row !== undefined && Math.abs(fd - row) < 1 ? row : Math.round(fd);
  };
  const cards = rows.fuel + rows.upkeep + rows.tolls + rows.driver;
  const parts: [string, number][] = (
    [
      ["fuel", on.fuel ?? 0],
      ["maintenance", on.maintenance ?? 0],
      ["tolls", on.tolls ?? 0],
      ["taxes", on.taxes ?? 0],
      ["wages", on.wages ?? 0],
      ["claims", on.claims ?? 0],
    ] as [string, number][]
  )
    .map(([k, fd]): [string, number] => [k, whole(k, fd)])
    .filter(([, fd]) => fd > 0);
  const books = parts.reduce((a, [, fd]) => a + fd, 0);
  const apart = cards - books;
  if (Math.abs(apart) > noise) return null;
  const named = [PENDING.monthCardRow.upkeep, PENDING.monthCardRow.fuel, ...(rows.tolls > 0 ? [PENDING.monthCardRow.tolls] : []), ...(rows.driver > 0 ? [PENDING.monthCardRow.driver] : [])];
  return PENDING.monthUpkeepNote(fdFull(rows.upkeep), named, fdFull(cards), parts.map(([k, fd]) => PENDING.monthOnCardPart(k, fdFull(fd))), fdFull(books), apart);
}

/**
 * Page batch P15, item 3(b): under the Taxes row, the month's taxes by part (OffCard.taxBy: the sales tax on the loads'
 * upkeep, inside the pay cards' costs; sales tax on other bills; the holding cost; profit tax), each in whole FD, written
 * only when the parts make the row's figure as shown. Null otherwise, or with no row.
 */
export function taxesNote(r: MonthReport): string | null {
  const row = r.spent.find((x) => x.line === "taxes")?.fd ?? 0;
  const by = r.offCard && !r.offCard.partial ? r.offCard.taxBy : undefined;
  if (!(row > 0) || !by) return null;
  const merged = new Map<string, number>();
  for (const [k, fd] of Object.entries(by)) {
    const key = k === "profit_tax_burn" ? "profit_tax" : k;
    merged.set(key, (merged.get(key) ?? 0) + fd);
  }
  const parts = [...merged].map(([k, fd]): [string, number] => [k, Math.round(fd)]).filter(([, fd]) => fd !== 0).sort((a, b) => b[1] - a[1]);
  if (!parts.length || parts.reduce((a, [, fd]) => a + fd, 0) !== row) return null;
  return PENDING.monthTaxParts(parts.map(([k, fd]) => PENDING.monthTaxPart(k, fdFull(fd))));
}

/**
 * Page batch P15, item 9(b): the days a month card covers, from the report's own start (the company's first day, or the day
 * after the last close) to the day before its close (closedDay is the first day of the next month: intel.ts monthlyIntel
 * runs as that day begins). A first month's fromDay is the day the company began; a later month's is the previous close's
 * closedDay, already its own first day.
 */
export function monthSpan(r: Pick<MonthReport, "fromDay" | "closedDay">): string {
  return PENDING.monthSpan(shortDate(r.fromDay), shortDate(Math.max(r.fromDay, r.closedDay - 1)));
}

/**
 * Page batch P15, item 3(c): in a company's first month, beside the Starting money row, what the books saw in the minute the
 * company began (books.ts Opening): the starting money, the costs charged that minute by kind and the cash after them, the
 * first figure the top bar gave. Written only when those whole figures add up on the screen and the starting money is the
 * row's own figure; null otherwise.
 */
export function openingLine(r: MonthReport): string | null {
  const o = r.opening;
  const row = r.moved.find((x) => x.line === "capital")?.fd;
  if (!o || row === undefined) return null;
  const grant = Math.round(o.grantFd);
  const costs = Object.entries(o.costs).map(([k, fd]): [string, number] => [k, Math.round(fd)]).filter(([, fd]) => fd > 0);
  const cost = costs.reduce((a, [, fd]) => a + fd, 0);
  if (grant !== row || cost <= 0 || grant - cost !== Math.round(o.cashFd)) return null;
  return PENDING.monthOpening(fdFull(grant), fdFull(cost), andWords(costs.map(([k]) => kindWords(k))), fdFull(grant - cost));
}
/**
 * Page batch P32, item D: the month's capital calls at a restart (books.ts Open.calls), each in its own words under Moved
 * between your companies: called back into this company from the other, or out of it to pay the other's debts.
 */
export function callLines(r: Pick<MonthReport, "calls">): string[] {
  const w = S.game?.w;
  const name = (id: number): string => w?.companies[id - 1]?.name ?? "your other company";
  return (r.calls ?? []).filter((x) => Math.abs(x.fd) >= 0.5).map((x) => (x.fd > 0 ? PENDING.monthCalledIn(fdFull(Math.round(x.fd)), name(x.withId)) : PENDING.monthCalledOut(fdFull(Math.round(-x.fd)), name(x.withId))));
}

/** A kind in words: a cost's own, or an income's (an Earned row, or a cost that came back, "paid back"). */
const kindWords = (k: string): string => PENDING.monthKind[k] ?? MONTH.row[k]?.toLowerCase() ?? k;
/** A list in words; with semicolons when a kind's own words carry a comma ("office, permits and bonds"). */
const andWords = (xs: string[]): string => {
  const sep = xs.some((x) => x.includes(",")) ? "; " : ", ";
  return xs.length > 1 ? `${xs.slice(0, -1).join(sep)}${sep === "; " ? "; and " : " and "}${xs[xs.length - 1]}` : xs[0] ?? "";
};

/** One month's books: earned, spent, kept, why cash moved differently, and the month's three lines. */
export function MonthCard({ r, title, first, prev }: { r: MonthReport; title?: string; first: boolean; prev?: MonthReport }): JSX.Element {
  const owedLabel = r.owedChange >= 0 ? MONTH.owedUp : MONTH.owedDown;
  const payLabel = r.payChange >= 0 ? MONTH.payUp : MONTH.payDown;
  const b = monthBridge(r);
  const opening = first ? openingLine(r) : null;
  return (
    <Card class="monthcard" title={title ?? monthName(midDay(r))} screen="month" screenAt={r.closedDay}>
      <MonthHero r={r} prev={prev} />
      {/* The books in full, behind one tap. */}
      <details class="fold cockfold monthfold">
        <summary class="tap40" {...help("month.books")}>{PAYDAY.monthBooks}</summary>
        {/* The menu system §3: the cover, your own ledger on the desk under the lamp; then the report on paper. */}
        <Window name="ledger-desk" fallback="office" />
        <p class="small"><b>{b.heading}</b></p>
        <table class="books" data-month={r.closedDay}>
          <tbody>
            <tr class="head">
              <td colSpan={2}>{MONTH.earned}</td>
            </tr>
            {r.earned.map((x) => (
              <Row key={x.line} label={rowName(x.line)} value={amount(x.fd)} k={LINE_KEY[x.line]} bad={x.fd < 0} />
            ))}
            <tr class="head">
              <td colSpan={2}>{MONTH.spent}</td>
            </tr>
            {r.spent.map((x) => (
              <Fragment key={x.line}>
                <Row label={spentName(r, x.line, x.fd)} value={amount(x.fd)} k={LINE_KEY[x.line]} />
                {/* Page batch P14, item 1: of the Fuel row, the diesel burned idle or resting (a figure beside the books, no row). */}
                {x.line === "fuel" && b.fuelIdle ? (
                  <tr class="fuelidle">
                    <td colSpan={2} class="small muted">
                      {b.fuelIdle}
                    </td>
                  </tr>
                ) : null}
                {/* Page batch P15, item 3(b): how the pay cards' cost rows tie to the books, and the Taxes row by part. */}
                {/* Page batch P17, item 7: how the lessor's row ties to the pay cards' lessor rows. */}
                {x.line === "lessor" && b.lessorNote ? (
                  <tr class="lessornote">
                    <td colSpan={2} class="small muted">
                      {b.lessorNote}
                    </td>
                  </tr>
                ) : null}
                {x.line === "maintenance" && b.upkeepNote ? (
                  <tr class="upkeepnote">
                    <td colSpan={2} class="small muted">
                      {b.upkeepNote}
                    </td>
                  </tr>
                ) : null}
                {x.line === "taxes" && b.taxNote ? (
                  <tr class="taxnote">
                    <td colSpan={2} class="small muted">
                      {b.taxNote}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
            <Row label={MONTH.kept} value={amount(r.keptFd)} strong bad={r.keptFd < 0} />
            {/* Page batch P14, item 1: the owner's pay as the driver, then Kept less it, the profit on the pay cards' footing; then
                the sentence from the pay cards to that profit (monthBridge), in place of the draw line and the delivered line. */}
            {b.pay !== null && b.profit !== null ? (
              <>
                <Row label={PENDING.monthPayRow} value={`−${amount(b.pay)}`} />
                <Row label={PENDING.monthProfitRow} value={signed(b.profit)} strong bad={b.profit < 0} />
              </>
            ) : null}
            {b.line ? (
              <tr class="monthbridge">
                <td colSpan={2} class="small muted">
                  {b.line}
                </td>
              </tr>
            ) : null}
            <tr class="head">
              <td colSpan={2}>{MONTH.why}</td>
            </tr>
            <Row label={first ? MONTH.cashStartFirst : MONTH.cashStart} value={amount(r.cashStart)} />
            <Row label={MONTH.kept} value={signed(r.keptFd)} />
            {/* Client batch 8b item 15: the two parts of what's owed, each on its own row, where the month kept them. */}
            {r.owedNew !== undefined && r.owedEarlierPaid !== undefined ? (
              <>
                {Math.abs(r.owedNew) >= 0.5 ? <Row label={MONTH.owedUp} value={signed(-r.owedNew)} /> : null}
                {Math.abs(r.owedEarlierPaid) >= 0.5 ? <Row label={MONTH.owedDown} value={signed(r.owedEarlierPaid)} /> : null}
              </>
            ) : Math.abs(r.owedChange) >= 0.5 ? (
              <Row label={owedLabel} value={signed(-r.owedChange)} />
            ) : null}
            {Math.abs(r.payChange) >= 0.5 ? <Row label={payLabel} value={signed(r.payChange)} /> : null}
            {r.moved.map((x) => (
              <Fragment key={x.line}>
                <Row label={(x.fd > 0 ? MONTH.rowBack[x.line] : undefined) ?? rowName(x.line)} value={signed(x.fd)} />
                {/* Page batch P15, item 3(c): in the first month, what went out the day the company began. */}
                {x.line === "capital" && first && opening ? (
                  <tr class="openingline">
                    <td colSpan={2} class="small muted">
                      {opening}
                    </td>
                  </tr>
                ) : null}
                {/* Page batch P32, item D: a capital call at a restart, within the money moved between the two companies. */}
                {x.line === "between"
                  ? callLines(r).map((text, i) => (
                      <tr key={`call-${i}`} class="callline">
                        <td colSpan={2} class="small muted">
                          {text}
                        </td>
                      </tr>
                    ))
                  : null}
              </Fragment>
            ))}
            <Row label={MONTH.cashEnd} value={amount(r.cashEnd)} strong bad={r.cashEnd < 0} />
          </tbody>
        </table>
        <p class="small muted">{r.loads > 0 ? MONTH.lines(r.loads, pct(r.onTimePct ?? 0), Math.round(r.loadedMi).toLocaleString("en-US"), Math.round(r.allMi).toLocaleString("en-US"), pct(r.allMi > 0 ? r.loadedMi / r.allMi : 0)) : MONTH.noLoads}</p>
        <StandingMoves r={r} />
        <MonthClaims r={r} />
      </details>
    </Card>
  );
}

/** A month's profit on the pay cards' footing (monthBridge), or what it kept where the owner drew no pay. */
const monthProfitOf = (r: MonthReport): { fd: number; kept: boolean } => {
  const p = monthBridge(r).profit;
  return p === null ? { fd: r.keptFd, kept: true } : { fd: p, kept: false };
};

/**
 * The one line on what to change, from the month's own figures, the first that applies: miles run empty past a quarter;
 * on time under 90%; diesel burned idle or resting past a sixth of the fuel; then the largest cost, against what came in.
 */
export function monthChange(r: MonthReport): string | null {
  if (r.loads > 0 && r.allMi > 0 && 1 - r.loadedMi / r.allMi >= 0.25) return PAYDAY.changeEmpty(pct(1 - r.loadedMi / r.allMi));
  if (r.loads > 0 && r.onTimePct !== null && r.onTimePct < 0.9) return PAYDAY.changeLate(pct(r.onTimePct));
  const fuel = r.spent.find((x) => x.line === "fuel")?.fd ?? 0;
  if (r.idleFuelFd >= 50 && r.idleFuelFd >= fuel / 6) return PAYDAY.changeIdle(fdFull(Math.round(r.idleFuelFd)));
  const top = [...r.spent].sort((a, b) => b.fd - a.fd)[0];
  if (!top || top.fd < 0.5) return null;
  const name = spentName(r, top.line, top.fd);
  if (r.keptFd < 0 || r.earnedFd < 0.5) return PAYDAY.changeLoss(name, fdFull(top.fd));
  return PAYDAY.changeBiggest(name, fdFull(top.fd), pct(top.fd / r.earnedFd));
}

/**
 * The month at a glance, above its books: the profit large (counting up under Full), up or down on the month before, what
 * came in against what went out as one bar, the best and the worst load (only when this page saw every delivery of the
 * month: payday.ts), and one line on what to change.
 */
function MonthHero({ r, prev }: { r: MonthReport; prev?: MonthReport }): JSX.Element {
  const g = S.game;
  const p = monthProfitOf(r);
  const before = prev ? monthProfitOf(prev) : null;
  const diff = before ? Math.round(p.fd) - Math.round(before.fd) : 0;
  const prevName = prev ? monthName(midDay(prev)) : "";
  // The company the card is for (me(): the brokerage's own months when it is in view).
  const loads = g?.player ? loadsBetween(g.w, me().id, r.fromDay, r.closedDay) : [];
  const ranked = loads.length >= 2 && loads.length === r.loads ? [...loads].sort((x, y) => y.profitFd - x.profitFd) : [];
  const change = monthChange(r);
  const all = r.earnedFd + r.spentFd;
  return (
    <div class="monthhero">
      {/* Page batch P15, item 9(b): the days the card covers, from its own start to the day before its close. */}
      <p class="small muted monthspan">{monthSpan(r)}</p>
      <p class={cls("payfig", p.fd < -0.5 && "bad")}>
        <CountUp value={p.fd} id={`month:${r.closedDay}`} format={signedFd} />
        <span class="payunit">{p.kept ? PAYDAY.monthKept : PAYDAY.monthProfit}</span>
      </p>
      <p class={cls("small monthvs", before && (diff > 0 ? "good" : diff < 0 ? "bad" : "muted"), !before && "muted")}>
        {!before ? PAYDAY.monthFirst : diff > 0 ? PAYDAY.monthUp(fdFull(diff), prevName) : diff < 0 ? PAYDAY.monthDown(fdFull(-diff), prevName) : PAYDAY.monthSame(prevName)}
      </p>
      {all >= 0.5 ? (
        <div class="wkbar monthbar">
          <div class="wktrack" role="img" aria-label={`${PAYDAY.monthIn(fdFull(r.earnedFd))}, ${PAYDAY.monthOut(fdFull(r.spentFd))}`}>
            <i class="wkin" style={{ flexGrow: Math.max(0, r.earnedFd) }} />
            <i class="wkout" style={{ flexGrow: Math.max(0, r.spentFd) }} />
          </div>
          <p class="small wklegend">
            <span class="good">{PAYDAY.monthIn(fdFull(r.earnedFd))}</span>
            <span class="warn">{PAYDAY.monthOut(fdFull(r.spentFd))}</span>
          </p>
        </div>
      ) : null}
      {ranked.length ? (
        <dl class="monthloads small">
          <dt>{PAYDAY.monthBest}</dt>
          <dd>{PAYDAY.monthLoad(`${ranked[0]!.from} → ${ranked[0]!.to}`, profitSigned(ranked[0]!.profitFd))}</dd>
          <dt>{PAYDAY.monthWorst}</dt>
          <dd class={cls(!profitNotRed(ranked[ranked.length - 1]!.profitFd) && "bad")}>{PAYDAY.monthLoad(`${ranked[ranked.length - 1]!.from} → ${ranked[ranked.length - 1]!.to}`, profitSigned(ranked[ranked.length - 1]!.profitFd))}</dd>
        </dl>
      ) : null}
      {r.taken > 0 ? <p class="small bad">{PENDING.monthTaken(r.taken, fdFull(r.takenLoansFd))}</p> : null}
      {change ? <p class="small monthchange">{change}</p> : null}
      {g?.player ? <PostcardButton make={() => monthSpec(g.w, me(), { month: monthName(midDay(r)), profitFd: p.fd, kept: p.kept, loads: r.loads, onTimePct: r.onTimePct, miles: r.loadedMi, closedDay: r.closedDay, lanes: loads })} name={`lanes-${monthName(midDay(r)).toLowerCase()}.png`} class="monthpc" /> : null}
      {/* The month as a film, while the page's notes of the trucks still reach into it (replay.ts keeps five weeks). */}
      {g?.player && (notedFrom(g.w, me()) ?? Infinity) < r.closedDay * 1440 ? <ReplayButton make={() => filmOf(g.w, me(), monthFilmSpec(r, monthName(midDay(r)), p))} name={`lanes-${monthName(midDay(r)).toLowerCase()}-film`} label={MONTH_FILM} class="monthpc" /> : null}
    </div>
  );
}

/**
 * The player's long runs, item 8 ("Claims … 405 FD" and nothing says which load or why): the month's claims one by one,
 * whatever their size, each by its load and kind.
 */
function MonthClaims({ r }: { r: MonthReport }): JSX.Element | null {
  const g = S.game;
  if (!g?.player) return null;
  const day = g.w.cfg.time.gameMinutesPerDay;
  const claims = moneyEvents(g.w, me(), r.fromDay * day, 0).filter((e) => e.kind === "claim" && e.t < r.closedDay * day);
  if (claims.length === 0) return null;
  return (
    <div class="monthlist small">
      <b>{FIXES.monthClaims}</b>
      {claims.reverse().map((e, i) => (
        <p key={i} class="small">
          {claimLine(e, fdFull(e.fd))}
        </p>
      ))}
    </div>
  );
}

/** Standing (standing.ts): every tier change in the month, with its cause (the director: the month report lists them). */
function StandingMoves({ r }: { r: MonthReport }): JSX.Element | null {
  const g = S.game;
  if (!g?.player) return null;
  const day = g.w.cfg.time.gameMinutesPerDay;
  const moves = standingMoves(g.w, me(), r.fromDay * day, r.closedDay * day);
  if (moves.length === 0) return null;
  return (
    <div class="standingmoves small">
      <b>{STANDING.reportTitle}</b>
      {moves.map((m, i) => (
        <p key={i} class="small">
          {m}
        </p>
      ))}
    </div>
  );
}

/**
 * The player's long runs, item 3 (a brokerage 16k down in a month with nothing on its Money page to say where): the month
 * so far by line, out and in, largest first.
 */
export function MonthSoFar(): JSX.Element | null {
  const g = S.game;
  if (!g?.player) return null;
  const open = openMonth(g.w, me());
  if (!open) return null;
  const lines = (Object.entries(open.flows) as [string, number][]).filter(([, fd]) => Math.abs(fd) >= 0.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (!lines.length) return null;
  return (
    <Card title={FIXES.monthSoFar}>
      <table class="books">
        <tbody>
          {lines.map(([line, fd]) => (
            <Row key={line} label={rowName(line) || line} value={signed(fd)} bad={fd < 0} />
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/**
 * Money's month cards: the last month on top for a week after its close (`top`), then every closed month in Past months.
 * Where LANES Pro shows, a company without it has its newest closed month, still against the month before, and one row
 * (ui/pro/LockedRow.tsx) in place of the older ones.
 */
export function MonthReports({ part }: { part: "top" | "past" }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const months = closedMonths(w, c).map((m) => shownReport(monthReport(m)));
  if (!months.length) return null;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const newest = months[0]!;
  // closedDay is the month's last day (intel.ts monthlyIntel, the day's last job); the card shows from the next morning
  // for MONTH_TOP_DAYS days (QA item 8: it folded after six).
  const top = today - newest.closedDay <= MONTH_TOP_DAYS;
  const open = proShown(w) && !proNow(w, c) ? months.slice(0, 1) : months;
  const past = top ? open.slice(1) : open;
  const first = (r: MonthReport) => r.fromDay === c.createdDay;
  // Money's fold around it already says "Last month": the card is headed by the month's own name.
  if (part === "top") return top ? <MonthCard r={newest} first={first(newest)} prev={months[1]} /> : null;
  return (
    <>
      {past.length ? (
        <details class="fold monthsfold">
          <summary {...help("month.past")}>{MONTH.pastMonths}</summary>
          {past.map((r) => (
            <MonthCard key={r.closedDay} r={r} first={first(r)} prev={months[months.indexOf(r) + 1]} />
          ))}
        </details>
      ) : null}
      {open.length < months.length ? <LockedRow k="months" line={PRO.lockedMonths} /> : null}
    </>
  );
}

/** Whether the company has a closed month to read (the month close's "Read the month" leads only to a report). */
export const hasMonthReport = (): boolean => !!S.game?.player && closedMonths(S.game.w, S.game.player).length > 0;

/** "Read the month": Money, at the newest month's card (its fold opened if it has folded). */
export function openMonthReport(): void {
  if (isPhone() && S.sheet === "strip") S.sheet = "half";
  setTab("money");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(".monthcard");
      if (!el) return;
      const fold = el.closest("details");
      if (fold) fold.open = true;
      el.scrollIntoView({ block: "start", behavior: !moving() ? "auto" : "smooth" });
    }),
  );
}

/**
 * A claim's line: a windows claim by its kind; a release's (QA's 0.25.2 replay) without "to the poster", since a
 * release's claim goes to no one (windows.ts claimOn: the load is back on the board).
 */
export function claimLine(e: Pick<MoneyEvent, "loadId" | "sub">, fd: string): string {
  if (e.loadId === undefined) return NEWS.claim(fd);
  return e.sub === "cancel" ? FIXES.newsReleaseClaim(String(e.loadId), fd) : PENDING.newsServiceClaim(e.sub ?? "", String(e.loadId), fd);
}

/** A money event's line, the writer's, with its amount bold and red (the money style). */
function newsLine(e: MoneyEvent): { before: string; amount: string; after: string } {
  const n = e.truckId !== null ? truckNo(e.truckId) || e.truckId : 0;
  const fd = fdFull(e.fd);
  const line = e.kind === "breakdown" ? NEWS.breakdown(n, fd) : e.kind === "crash" ? NEWS.crash(n, fd) : e.kind === "claim" ? claimLine(e, fd) : (FIXES.fine[e.sub ?? ""] ?? NEWS.fine[e.sub ?? ""] ?? NEWS.fine.other!)(n, fd);
  const amt = `−${fd} FD`;
  const i = line.indexOf(amt);
  return i < 0 ? { before: line, amount: "", after: "" } : { before: line.slice(0, i), amount: amt, after: line.slice(i + amt.length) };
}

/** R9: the money events over guard.newsFd since a game minute, newest first, each tappable for what made it likely. */
export function MoneyEventRows({ sinceT }: { sinceT: number }): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  const events = moneyEvents(g.w, c, sinceT);
  if (!events.length) return null;
  return (
    <ul class="moneyevents">
      {events.map((e) => {
        const l = newsLine(e);
        return (
          <li key={`${e.ref}@${e.t}`} class="small">
            <Fig k={NEWS_KEY[e.kind]} label={l.before.replace(/[:\s]+$/, "")} ctx={{ news: { ref: e.ref, t: e.t }, truckId: e.truckId ?? undefined }}>
              {l.before}
              <b class="bad num">{l.amount}</b>
              {l.after}
            </Fig>
          </li>
        );
      })}
    </ul>
  );
}

/** Money's This week: the week's money events, when there are any. */
export function ThisWeekCard(): JSX.Element | null {
  const w = S.game!.w;
  const rows = MoneyEventRows({ sinceT: w.t - 7 * w.cfg.time.gameMinutesPerDay });
  return rows ? <Card title={NEWS.thisWeek}>{rows}</Card> : null;
}

/**
 * Page batch P16, item 6: a Spent row the pay cards carry under a name of their own (the settlement fee: rolling.ts payLine's
 * row, DELIVERED.settlement) takes the cards' name where the row is the cards' rows to the
 * FD: the books kept the month whole (OffCard, not partial) and its postings on the loads' own refs (OffCard.onCard, the
 * cards' figures) come within half an FD of the row. A row with more in it (the lease minimum's unpaid part at a week's
 * close, a rented trailer, a settlement fee on a sale) keeps the month's name, which the cards' sum does not make.
 */
export function spentName(r: MonthReport, line: string, fd: number): string {
  // The producer's amendment: the settlement fee only. A pay card's lessor row counts the share past the part that paid the
  // week's lease minimum (Rolling.tsx lessorRows), so the cards' "The lessor's 25%" figures come to less than the month's row
  // by the minimums, and the month's row keeps its own name: one name over two sums read as an error.
  const card = line === "settlement" ? DELIVERED.settlement : null;
  const on = r.offCard && !r.offCard.partial ? r.offCard.onCard?.[line] : undefined;
  if (!card || on === undefined || Math.abs(on - fd) >= 0.5 || !S.game) return rowName(line);
  return card(pct(settlementShare(S.game.w.cfg)));
}

/** A row's name: the claims row carries the delivery windows' claims too (client batch 4, placeholder for the writer). */
const rowName = (line: string): string => (line === "claims" ? PENDING.claimsRow : MONTH.row[line]!);
