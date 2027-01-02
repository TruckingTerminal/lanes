import type { JSX } from "preact";
import { useEffect } from "preact/hooks";
import type { Action } from "@lanes/engine";
import { PRO, PRO_PARTS, type ProPart } from "../../copy-pro.js";
import { fdPay, leftWords, usdc } from "../../feeview.js";
import { help } from "../../helplines.js";
import { PRO_ORDER, proShut, proView, startOf, type ProView } from "../../pro/gate.js";
import { order, S, toast, useData } from "../../state.js";
import { tabLabel } from "../../tabs.js";
import { FEES } from "../../copy-fees.js";
import { BackRow } from "../Back.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { confirmAct } from "../Confirm.js";
import { Switch } from "../fields.js";
import { ProPlate } from "./ProPlate.js";
import { closePro, openPro, openReport, proCompany, proHere, proOpenedFrom, proPageLeft, reportHere, setSchoolShut } from "./route.js";
import { closeSchool, schoolOpen } from "../../school/run.js";

setSchoolShut(() => {
  if (schoolOpen()) closeSchool();
});

/**
 * The Pro page, an inner page of Money (Rack.tsx PANELS.money): what LANES Pro is, the parts of it that are on a screen
 * (copy-pro.ts PRO_PARTS), where the company stands with it, what a week costs, the one button that pays for the current fee
 * week in FD, and in a test world its switch. Opened from the ≡ menu, from More and from a screen's locked row (route.ts).
 * Every figure is the engine's, read through pro/gate.ts.
 */
export function ProPage({ parts = PRO_PARTS }: { parts?: readonly ProPart[] }): JSX.Element {
  useData();
  useEffect(() => () => proPageLeft(), []);
  const g = S.game!;
  const at = proOpenedFrom();
  const c = proCompany();
  const v = c ? proView(g.w, c) : null;
  const back = <BackRow key="pro" to={at.fees ? FEES.title : tabLabel(at.tab, g.w, g.player)} onBack={closePro} />;
  if (!v) return back;
  const ready = parts.filter((p) => p.ready);
  return (
    <>
      {back}
      <div class="pro-page">
        <Panel title={PRO.name} screen="pro" right={v.active && v.how ? <ProPlate how={v.how} /> : undefined}>
          <p class="pro-lead">
            {PRO.lead} {PRO.fair} {v.active ? <span class="muted">{PRO.aside}</span> : null}
          </p>
          <Stands v={v} />
          <Parts ready={ready} />
          <Cost v={v} />
          {v.hand ? <ByHand v={v} /> : null}
        </Panel>
      </div>
    </>
  );
}

/** What is in Pro: the parts that are on a screen. */
function Parts({ ready }: { ready: readonly ProPart[] }): JSX.Element {
  return (
    <Card title={PRO.partsHead}>
      <ul class="pro-parts">
        {ready.map((p) => (
          <li key={p.id}>
            <b>{p.name}</b>
            <span class="small">{p.what}</span>
            {p.id === "report" && reportHere() ? (
              <Btn sm class="tap40" help="pro.reportDoor" onClick={openReport}>
                {PRO.reportOpen}
              </Btn>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Where the company stands: what it has now and until when; or what it had, that its record goes on, and what is always free, in three paragraphs however many parts there are. */
function standLines(v: ProView): string[] {
  const left = leftWords(v.leftMin, null, S.game!.w.cfg.time.gameMinutesPerDay);
  if (v.active) return [v.how === "test" ? PRO.byHand : v.how === "trial" ? PRO.trial(startOf(v.endsDay!), left) : PRO.paid(startOf(v.endsDay!), left)];
  if (v.how === null) return [PRO.never, PRO.free];
  return [v.how === "test" ? PRO.offByHand : PRO.lapsed(startOf(v.endsDay!), v.shut?.say !== PRO.whyBarred), PRO.ended, `${PRO.free} ${PRO.freeRows}`];
}
function Stands({ v }: { v: ProView }): JSX.Element {
  return (
    <Card title={PRO.standHead}>
      {standLines(v).map((l) => (
        <p key={l} class="small">
          {l}
        </p>
      ))}
    </Card>
  );
}

/** A week's price in dollars and today's FD, the day a week paid for now runs to, and the button that pays for it. */
function Cost({ v }: { v: ProView }): JSX.Element {
  const priced = Number.isFinite(v.fd);
  const fd = fdPay(v.fd);
  return (
    <Card title={PRO.costHead}>
      <Kv
        rows={[
          [PRO.costWeek, <b>{usdc(v.usd)}</b>],
          ...(priced ? ([[PRO.costFd, PRO.fd(fd)]] as [string, string][]) : []),
        ]}
      />
      <p class="small">{PRO.week(v.weekDays)}</p>
      <p class="small">{PRO.late}</p>
      {v.shut ? null : <p class="small">{PRO.buysTo(startOf(v.buysToDay))}</p>}
      <div class="row pro-pay">
        <Btn primary help="pro.pay" helpArg={priced ? PRO.fd(fd) : null} disabled={v.shut !== null} shut={v.shut?.say} say onClick={(ev) => askWeek(ev)}>
          {priced ? PRO.pay(fd) : PRO.payNoPrice}
        </Btn>
      </div>
      {v.shut ? <p class="small pro-why">{v.shut.say}</p> : null}
    </Card>
  );
}

/** Asks before a week is paid for, on the page's own confirm sheet: what it costs and the day Pro ends. */
function askWeek(ev: MouseEvent): void {
  const g = S.game!;
  const v = proView(g.w, proCompany()!);
  if (!v || v.shut) return;
  const fd = fdPay(v.fd);
  const end = startOf(v.buysToDay);
  // The sheet counts a cost against the company in view: with the brokerage there, the carrier's cash is said in words.
  const own = g.player === v.carrier;
  confirmAct(
    {
      verb: PRO.askVerb,
      item: PRO.askItem,
      costFd: own ? v.fd : null,
      costLine: own ? PRO.askCost(usdc(v.usd), fd) : PRO.askCostCarrier(usdc(v.usd), fd, v.carrier.name, fdPay(v.cashFd - v.fd)),
      does: PRO.askDoes(end),
      risk: PRO.askRisk,
      go: PRO.askGo(fd),
      run: () => void payWeek(v.buysToDay, v.fd),
    },
    ev,
  );
}

/**
 * Pays for the current fee week, if it still can be, and still at the cost and to the day the question named: the clock may
 * have run while the sheet was open. Says how it went.
 */
async function payWeek(endDay: number, askedFd: number): Promise<void> {
  const g = S.game!;
  const c = proCompany();
  const v = c ? proView(g.w, c) : null;
  if (!c || !v) return;
  const shut = proShut(g.w, c);
  if (shut) return toast(shut.say, true);
  if (v.buysToDay !== endDay) return toast(PRO.weekTurned, true);
  if (Math.abs(v.fd - askedFd) > 0.005) return toast(PRO.priceMoved, true);
  await give(PRO_ORDER.week(), PRO.paidFor(startOf(endDay)));
}

async function give(a: Action, ok: string): Promise<void> {
  const r = await order(a, ok, "carrier");
  if (r.ok) toast(ok);
  else if (r.reason) toast(r.reason, true);
}

/** A test world's switch: Pro on or off by hand, for free. */
function ByHand({ v }: { v: ProView }): JSX.Element {
  const ends = v.active && v.how !== "test";
  return (
    <Card title={PRO.handHead}>
      <div class="row" {...help("pro.hand")}>
        <Switch on={v.active} name={PRO.handSwitch} describedBy="pro-hand-what" help="pro.hand" onFlip={(on) => void give(PRO_ORDER.hand(on), on ? PRO.handOn : PRO.handOff)} />
        <span class="grow">{PRO.handSwitch}</span>
      </div>
      <div id="pro-hand-what">
        <p class="small">{PRO.hand}</p>
        {ends ? <p class="small">{PRO.handEnds}</p> : null}
      </div>
    </Card>
  );
}

/** More's door to the page, under its other doors: its name and what Pro is in a few words. Nothing where Pro doesn't show. */
export function ProDoor(): JSX.Element | null {
  if (!proHere()) return null;
  return (
    <button type="button" class="finddoor pro-door" {...help("pro.door")} onClick={() => openPro()}>
      <span>{PRO.name}</span>
      <span class="pro-doorline">{PRO.doorLine}</span>
    </button>
  );
}
