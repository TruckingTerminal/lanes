import { Window } from "./Window.js";
import { moving } from "../motion.js";
import { Fragment, type JSX } from "preact";
import { PENDING } from "../copy-pending.js";
import { closedMonths, monthReport, moneyEvents, openMonth, shownReport, type MoneyEvent, type MonthReport } from "../books.js";
import { MONTH, NEWS } from "../copy.js";
import { cls, fdFull, monthName, pct } from "../format.js";
import { isPhone, me, S, setTab, truckNo } from "../state.js";
import { Card } from "./bits.js";
import { Fig } from "./Explain.js";
import { STANDING } from "../copy-standing.js";
import { FIXES } from "../copy-fixes.js";
import { standingMoves } from "../standingui.js";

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
export function monthBridge(r: MonthReport): { heading: string; pay: number | null; profit: number | null; line: string | null; fuelIdle: string | null; kinds: string[]; diff: number | null } {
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
  if (!d || d.dispatcher.loads + d.owner.loads !== r.loads) return { heading, pay, profit, line: null, fuelIdle, kinds: [], diff: null };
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
      c.runsPay = c.runs!;
      delete c.runs;
    } else if (payOff > noise) c.pay = payOff;
    for (const [k, fd] of Object.entries(c)) {
      const rows = k === "runsPay" ? KIND_ROWS.runs! : (KIND_ROWS[k] ?? [k]);
      if (fd >= 0.5 && (k === "pay" || rows.some((x) => shown.has(x)))) costs.push([k, fd]);
      else if (fd <= -0.5) income.push([k, -fd, true]);
    }
    for (const [k, fd] of Object.entries(off.income)) if (fd >= 0.5) income.push([k, fd]);
  }
  const words = (xs: [string, number, boolean?][]): string | null => (xs.length ? andWords(xs.sort((a, b) => b[1] - a[1]).map(([k, , back]) => (back ? PENDING.monthKindBack(kindWords(k)) : kindWords(k)))) : null);
  const kinds = costs.map(([k]) => k);
  const leaves = profit === null ? PENDING.monthLeavesKept(signedFd(r.keptFd)) : PENDING.monthLeaves(signedFd(profit));
  let middle = "";
  if (diff > 0 && costs.length) middle = PENDING.monthOffCosts(fdFull(diff), words(costs)!, words(income));
  else if (diff < 0 && income.length) middle = PENDING.monthOffIncome(fdFull(-diff), words(income)!, words(costs));
  // The producer's amendment: the rounding sentence only for a difference the rounding can make; a larger one with no kind
  // to name (a month kept before this batch) is said without kinds.
  else if (diff !== 0) middle = Math.abs(diff) <= noise ? PENDING.monthOffRounding(fdFull(Math.abs(diff))) : diff > 0 ? PENDING.monthOffCostsBare(fdFull(diff)) : PENDING.monthOffIncomeBare(fdFull(-diff));
  const cards = PENDING.monthCards(signedFd(sum), d.dispatcher.loads, signedFd(d.dispatcher.profitFd), d.owner.loads, signedFd(d.owner.profitFd));
  return { heading, pay, profit, line: [cards, middle, leaves].filter((x) => x).join(" "), fuelIdle, kinds, diff };
}
/** A kind in words: a cost's own, or an income's (an Earned row, or a cost that came back, "paid back"). */
const kindWords = (k: string): string => PENDING.monthKind[k] ?? MONTH.row[k]?.toLowerCase() ?? k;
/** A list in words; with semicolons when a kind's own words carry a comma ("office, permits and bonds"). */
const andWords = (xs: string[]): string => {
  const sep = xs.some((x) => x.includes(",")) ? "; " : ", ";
  return xs.length > 1 ? `${xs.slice(0, -1).join(sep)}${sep === "; " ? "; and " : " and "}${xs[xs.length - 1]}` : xs[0] ?? "";
};

/** One month's books: earned, spent, kept, why cash moved differently, and the month's three lines. */
export function MonthCard({ r, title, first }: { r: MonthReport; title?: string; first: boolean }): JSX.Element {
  const owedLabel = r.owedChange >= 0 ? MONTH.owedUp : MONTH.owedDown;
  const payLabel = r.payChange >= 0 ? MONTH.payUp : MONTH.payDown;
  const b = monthBridge(r);
  return (
    <Card class="monthcard" title={title ?? b.heading}>
      {/* The menu system §3: the cover, your own ledger on the desk under the lamp; then the report on paper. */}
      <Window name="ledger-desk" fallback="office" />
      {title ? <p class="small"><b>{b.heading}</b></p> : null}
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
              <Row label={rowName(x.line)} value={amount(x.fd)} k={LINE_KEY[x.line]} />
              {/* Page batch P14, item 1: of the Fuel row, the diesel burned idle or resting (a figure beside the books, no row). */}
              {x.line === "fuel" && b.fuelIdle ? (
                <tr class="fuelidle">
                  <td colSpan={2} class="small muted">
                    {b.fuelIdle}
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
            <Row key={x.line} label={(x.fd > 0 ? MONTH.rowBack[x.line] : undefined) ?? rowName(x.line)} value={signed(x.fd)} />
          ))}
          <Row label={MONTH.cashEnd} value={amount(r.cashEnd)} strong bad={r.cashEnd < 0} />
        </tbody>
      </table>
      {r.taken > 0 ? <p class="small bad">{PENDING.monthTaken(r.taken, fdFull(r.takenLoansFd))}</p> : null}
      <p class="small muted">{r.loads > 0 ? MONTH.lines(r.loads, pct(r.onTimePct ?? 0), Math.round(r.loadedMi).toLocaleString("en-US"), Math.round(r.allMi).toLocaleString("en-US"), pct(r.allMi > 0 ? r.loadedMi / r.allMi : 0)) : MONTH.noLoads}</p>
      <StandingMoves r={r} />
      <MonthClaims r={r} />
    </Card>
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

/** Money's month cards: the last month on top for a week after its close (`top`), then every closed month in Past months. */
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
  const past = top ? months.slice(1) : months;
  const first = (r: MonthReport) => r.fromDay === c.createdDay;
  if (part === "top") return top ? <MonthCard r={newest} title={MONTH.lastMonth} first={first(newest)} /> : null;
  return past.length ? (
    <details class="fold monthsfold">
      <summary>{MONTH.pastMonths}</summary>
      {past.map((r) => (
        <MonthCard key={r.closedDay} r={r} first={first(r)} />
      ))}
    </details>
  ) : null;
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

/** A row's name: the claims row carries the delivery windows' claims too (client batch 4, placeholder for the writer). */
const rowName = (line: string): string => (line === "claims" ? PENDING.claimsRow : MONTH.row[line]!);
