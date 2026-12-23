import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Company } from "@lanes/engine";
import { fdCents, perFd, perMile, SALE, usdCents } from "../copy-sale.js";
import { cls, dateLabel, fd, fdFull, pct, plural } from "../format.js";
import { help } from "../helplines.js";
import { allowance, bridgeDays, cashOutsHeld, filing, mustFile, payWays, pot, quote, saleShut, sellable, today } from "../saleview.js";
import { act, S } from "../state.js";
import { Btn, Kv } from "./bits.js";
import { openFees } from "./FeeNotice.js";
import { TwoTapSlot } from "./SitsUI.js";

/**
 * Money's FD sale block (the FD exchange card) under the fees and the allowance (saleview.ts): a line and a door to filing
 * authority on the Fees page before the first sale, the allowance and what a sale of the typed amount would pay, cash-outs
 * held while a fee is unpaid; and the haulers' pot on the cash card. The filing box itself (FileAuthority) is drawn on the
 * Fees page only (ui/panels/Fees.tsx, `#fee-file`). With both switches off it draws the sale row and the bridge's lines as
 * before, and nothing more.
 */

/** The Fees page at the filing box, its button under the keyboard: for a control elsewhere the authority shuts. */
export function openFiling(): void {
  openFees("file", true);
}

/** Before filing, on Money: one line with what filing costs today, and the door to the Fees page where it is done. */
export function FeeFileLine({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const f = filing(w, c);
  if (!f) return null;
  if (f.carrierFiles) return <p class="small salefileline">{SALE.carrierFiles}</p>;
  const ways = payWays(w);
  return (
    <div class="row salefileline">
      <span class="small grow">{ways.includes("fd") ? SALE.fileLine(usdCents(f.usd), fdCents(f.fd), f.truckLimit) : SALE.fileLineUsd(usdCents(f.usd), f.truckLimit)}</span>
      <Btn sm help="sale.fileDoor" onClick={openFiling}>
        {SALE.fileDoor}
      </Btn>
    </div>
  );
}

/** Filing authority: what it costs today, what it changes, and the button (pay_fee with `file`). Nothing once filed. */
export function FileAuthority({ c }: { c: Company }): JSX.Element | null {
  const [ask, setAsk] = useState<"fd" | "usd" | null>(null);
  const w = S.game!.w;
  const f = filing(w, c);
  if (!f) return null;
  if (f.carrierFiles)
    return (
      <div class="salefile">
        <p class="small">{SALE.carrierFiles}</p>
      </div>
    );
  const ways = payWays(w);
  const usd = usdCents(f.usd);
  const fdNeed = fdCents(f.fd);
  const priced = Number.isFinite(f.fd);
  const shutFd = !priced ? SALE.fileNoPrice : f.cashFd + 1e-9 < f.fd ? SALE.fileShortFd(fdNeed, fdCents(Math.max(0, f.cashFd))) : null;
  const shutUsd = f.walletUsd + 1e-9 < f.usd ? SALE.fileShortUsd(usd, usdCents(f.walletUsd)) : null;
  const today0 = ways.length === 2 ? SALE.fileTodayEither(usd, fdNeed, perFd(f.priceUsd)) : ways[0] === "usd" ? SALE.fileTodayUsd(usd) : SALE.fileToday(usd, fdNeed, perFd(f.priceUsd));
  const go = (pay: "fd" | "usd") => {
    setAsk(null);
    act({ type: "pay_fee", in: pay, file: true }, SALE.fileDone, undefined, "carrier");
  };
  return (
    <div class="salefile">
      <p class="small">{SALE.fileWhat}</p>
      <p class="salefileprice">
        <b>{today0}</b>
      </p>
      <Kv
        rows={[
          [SALE.rowFee, usdCents(f.principalUsd)],
          ...(f.interestUsd >= 0.005 ? ([[SALE.rowInterest(dateLabel(f.sinceDay)), usdCents(f.interestUsd)]] as [string, string][]) : []),
          ...(f.dueUsd >= 0.005 ? ([[SALE.rowDue, usdCents(f.dueUsd)]] as [string, string][]) : []),
          [<b>{SALE.rowAll}</b>, <b>{ways.includes("fd") && priced ? `${usd} · ${fdNeed} FD` : usd}</b>],
        ]}
      />
      <ul class="small salefilechanges">
        <li>{SALE.changeTrucks(f.truckLimit)}</li>
        <li>{f.heldFd >= 0.5 ? SALE.changeHeld(fdFull(f.heldFd)) : SALE.changeAllowance}</li>
      </ul>
      <p class="muted small">
        {SALE.interestNote(f.interestPctMonth, f.monthDays)} {f.dueUsd >= 0.005 ? SALE.fileWithDue : SALE.untilThen(f.truckLimit)}
      </p>
      <div class="row salefilego">
        {ways.map((pay) => (
          <TwoTapSlot
            key={pay}
            k={`file-${pay}`}
            live={ask === pay ? { ask: pay === "fd" ? SALE.fileAsk(usd, fdNeed) : SALE.fileAskUsd(usd), go: pay === "fd" ? SALE.fileConfirm(fdNeed) : SALE.fileConfirmUsd(usd) } : null}
            onGo={() => go(pay)}
            onCancel={() => setAsk(null)}
          >
            <Btn primary={pay === ways[0]} disabled={!!(pay === "fd" ? shutFd : shutUsd)} shut={pay === "fd" ? shutFd : shutUsd} help={pay === "fd" ? "sale.file" : "sale.fileUsd"} onClick={() => setAsk(pay)}>
              {pay === "fd" ? SALE.fileGo(priced ? fdNeed : "—") : SALE.fileGoUsd(usd)}
            </Btn>
          </TwoTapSlot>
        ))}
      </div>
      {shutFd && ways.includes("fd") ? <p class="small muted">{shutFd}</p> : null}
    </div>
  );
}

/** The allowance: what sells at the normal fee today, what waits for the authority, and how loaded miles earn it. */
function AllowanceBox({ c, filed }: { c: Company; filed: boolean }): JSX.Element | null {
  const w = S.game!.w;
  const a = allowance(w, c);
  if (!a) return null;
  const share = a.rampMiles > 0 ? Math.min(1, a.odometer / a.rampMiles) : 1;
  return (
    <div class="saleallow">
      <Kv
        rows={[
          [SALE.allowRow, <b>{SALE.allowValue(fdFull(a.fd))}</b>],
          ...(!filed && a.heldFd >= 0.5 ? ([[SALE.heldRow, SALE.heldValue(fdFull(a.heldFd))]] as [string, string][]) : []),
        ]}
      />
      <p class="small">
        {SALE.allowWhat(pct(a.highRate))} {a.fd < 0.5 && a.heldFd < 0.5 ? SALE.allowNone : !filed && a.heldFd >= 0.5 ? SALE.allowHeld : ""}
      </p>
      <details class="fold saleallowhow">
        <summary {...help("sale.howFold")}>{SALE.howFold}</summary>
        <p class="small">{share >= 1 ? SALE.howFull(perMile(a.perMileFull)) : SALE.howNow(perMile(a.perMileNow), perMile(a.perMileFull), fdFull(a.rampMiles), pct(share))}</p>
        {share < 1 ? (
          <div class="saleramp" role="img" aria-label={pct(share)}>
            <i style={{ width: `${Math.max(2, share * 100)}%` }} />
          </div>
        ) : null}
        <p class="muted small">
          {SALE.howOdo} {SALE.howSpend}
        </p>
      </details>
    </div>
  );
}

/** What a sale of the typed amount pays and what lands, as the player types. */
function QuoteLines({ c, amount, onFit }: { c: Company; amount: number; onFit: (fd: number) => void }): JSX.Element | null {
  const w = S.game!.w;
  const q = quote(w, c, amount);
  if (!q) return null;
  const a = allowance(w, c)!;
  const parts =
    q.beyondFd <= 0 ? SALE.quoteInside(fdFull(q.fd), pct(q.normalRate)) : q.insideFd <= 0 ? SALE.quoteBeyond(fdFull(q.fd), pct(q.highRate)) : SALE.quoteSplit(fdFull(q.insideFd), pct(q.normalRate), fdFull(q.beyondFd), pct(q.highRate));
  const fit = Math.floor(Math.min(a.fd, sellable(w, c)));
  return (
    <div class={cls("salequote", q.beyondFd > 0 && "over")} aria-live="polite">
      <p class="small">{parts}</p>
      <p class="small">
        <b>{SALE.quoteFee(fdFull(q.feeFd), pct(q.rate))}</b> {q.usd < 0.01 ? SALE.quoteNoBid : q.cashOutPct > 0 ? SALE.quoteLandsCut(fdFull(q.netFd), usdCents(q.landsUsd), `${Math.round(q.cashOutPct * 100) / 100}%`) : SALE.quoteLands(fdFull(q.netFd), usdCents(q.landsUsd))}
      </p>
      <p class="muted small">
        {w.cfg.token.bridge.enabled ? SALE.quoteBridge : ""} {q.beyondFd > 0 ? SALE.quotePot : ""}
      </p>
      {q.beyondFd > 0 && fit >= 1 ? (
        <div class="row">
          <Btn sm ghost help="sale.fit" onClick={() => onFit(fit)}>
            {SALE.fit(fdFull(fit))}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

/** The FD sale block: the filing box, the allowance, the sale row and its quote, the bridge's lines and the waiting requests. */
export function FdSale({ c }: { c: Company }): JSX.Element {
  const [typed, setTyped] = useState<string | null>(null);
  const w = S.game!.w;
  const day = today(w);
  const bridge = w.cfg.token.bridge;
  const have = sellable(w, c);
  const a = allowance(w, c);
  const file = mustFile(w, c);
  const shut = saleShut(w, c);
  const held = cashOutsHeld(w, c);
  const dflt = a && a.fd >= 100 && have >= 100 ? Math.max(100, Math.floor(Math.min(have, a.fd))) : Math.max(100, Math.floor(have / 2));
  const amount = typed === null ? dflt : Number(typed);
  const sell = () => {
    if (file) return openFiling();
    act({ type: "sell_fd", fd: amount }, bridge.enabled ? "Withdrawal requested" : "FD sold");
  };
  return (
    <>
      <FeeFileLine c={c} />
      <AllowanceBox c={c} filed={!file} />
      <div class="row">
        <input type="number" id="sell-fd" min="100" step="100" value={typed ?? String(dflt)} aria-label="FD to withdraw" onInput={(ev) => setTyped((ev.currentTarget as HTMLInputElement).value)} {...help(a ? "sale.field" : "money.sellField")} />
        <Btn disabled={have < 100 || shut !== null} shut={shut === "stopped" ? SALE.shutStopped : shut === "closed" ? SALE.shutClosed : null} help={file ? "sale.sellUnfiled" : "money.sellFd"} onClick={sell}>
          {bridge.enabled ? "Withdraw FD (a sale)" : "Sell FD for $"}
        </Btn>
      </div>
      {shut ? <p class="small warn">{shut === "stopped" ? SALE.shutStopped : SALE.shutClosed}</p> : null}
      {!file && !shut ? <QuoteLines c={c} amount={amount} onFit={(x) => setTyped(String(x))} /> : null}
      {bridge.enabled ? (
        <>
          <p class="muted small">
            Every withdrawal is a sale: it waits {bridgeDays(w, day)} days ({Math.round(bridgeDays(w, day) / 4)} real days), frozen, then leaves through {a ? "the fee above" : "the early-sale tax"} and the daily limits, at most {Math.round(bridge.dailyOutflowShareOfPool * 100)}% of the pool a day for everyone. Taking it back burns {Math.round(bridge.cancelBurn * 100)}%.
          </p>
          {c.withdrawals.length ? (
            <div class="row withdrawrow">
              <span class="small">Waiting: {c.withdrawals.map((r) => `${fd(r.fd)} FD, ${plural(Math.max(0, r.day + bridgeDays(w, r.day) - day), "day")}`).join(" · ")}</span>
              <Btn act="cancel_withdrawal" sm help="money.cancelWithdraw" onClick={() => act({ type: "cancel_withdrawal" }, "Withdrawals taken back")}>
                Take back ({Math.round(bridge.cancelBurn * 100)}% burned)
              </Btn>
            </div>
          ) : null}
          {held ? <p class={cls("small", held === "file" ? "muted" : "warn", "saleheld")}>{held === "file" ? SALE.heldFile : held === "stopped" ? SALE.heldStopped : SALE.heldClosed}</p> : null}
        </>
      ) : null}
    </>
  );
}

/** The haulers' pot, on the cash card where the week's money in is shown: its rate, and what the company drew from it. */
export function PotLine({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const p = pot(w, c);
  if (!p) return null;
  const rated = p.ratePerMile > 0;
  return (
    <details class="fold potfold">
      <summary {...help("sale.potFold")}>
        <span class="label">{SALE.potTitle}</span>
        <span class="muted small">
          {rated ? SALE.potRate(perMile(p.ratePerMile)) : SALE.potNoRate}
          {p.drewPeriodFd >= 0.5 ? ` · ${SALE.potDrewShort(fdFull(p.drewPeriodFd))}` : ""}
        </span>
      </summary>
      <p class="small">{SALE.potWhat}</p>
      <Kv
        rows={[
          [SALE.potRowIn, `${fdFull(p.fd)} FD`],
          [SALE.potRowRate, rated ? SALE.potRate(perMile(p.ratePerMile)) : SALE.potNoRate],
          [SALE.potRowPeriod, `${fdFull(p.drewPeriodFd)} FD`],
          [SALE.potRowAll, `${fdFull(p.drewAllFd)} FD`],
        ]}
      />
      <p class="muted small">{rated ? SALE.potHow(p.periodDays, dateLabel(p.nextRateDay)) : SALE.potFirst(dateLabel(p.nextRateDay))}</p>
      {!p.paidUp ? <p class="small warn">{SALE.potOff}</p> : null}
    </details>
  );
}
