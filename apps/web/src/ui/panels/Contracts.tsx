import type { JSX } from "preact";
import { PassToBrokerage } from "./Brokerage.js";
import { loadFor } from "../../board.js";
import { offerTierLine } from "../../standingui.js";
import { OfferBadge } from "../Standing.js";
import { activeContracts, companyAccount, crewed, handReachMi, hubOpen, localShare, MANUAL_BID_MAX_DEADHEAD_MI, offeredContracts, emptyMiles, type Company, type Contract, type Load } from "@lanes/engine";
import { COMMODITIES } from "@lanes/data";
import { cls, dateLabel, fd, fdFull, grouped, hhmm, pct, TRAILER_NAME, weekdayDate } from "../../format.js";
import { act, clockMin, myTrucks, S, setTab, truckNo } from "../../state.js";
import { Btn, Card, Num } from "../bits.js";
import { help } from "../../helplines.js";
import { confirmAct } from "../Confirm.js";
import { contract as contractLines } from "../../confirmspecs.js";
import { CONFIRM } from "../../copy.js";
import { PENDING } from "../../copy-pending.js";
import { contractStanding } from "../../figures.js";
import { CONTRACT_UX } from "../../copy-standing.js";
import { boardToday, contractMiles, fleetFit, openTenders, slotsLeft, stakeFd, termDays, weekFd } from "../../contractsui.js";
import { tabOpen } from "../../tabs.js";

/** Contract tenders waiting for the player's company. */
/** Contract tenders held for this company; never a first call, which holds the load the same way (QA's 0.25.3 replay: listed twice). */
export const myTenders = (c: Company): Load[] => [...S.game!.w.loads.values()].filter((l) => l.status === "open" && l.tenderedTo === c.id && l.firstCall === undefined);

/** Pending contract tenders: the load, the contract rate against spot, the clock, and a truck to put on it. */
export function TendersCard({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const tenders = myTenders(c);
  if (!tenders.length) return null;
  return (
    <>
      {tenders.map((l) => {
        const k = w.contracts.find((x) => x.id === l.contractId);
        // A tender from the owner's own brokerage (Rule B) carries its pay, and says whose it is.
        const own = l.ownTenderRate !== undefined && l.brokerId !== null ? w.companies[l.brokerId - 1] : undefined;
        const rate = l.ownTenderRate ?? k?.ratePerMile ?? 0;
        const trucks = myTrucks().filter((t) => t.status === "idle" && crewed(t) && t.trailer === l.equipment && emptyMiles(w, w.companies[t.companyId - 1], t.place, l.originPlace) <= handReachMi(w, w.companies[t.companyId - 1]!, t));
        const spot = loadFor(w, c, l).bookNow;
        const id = `tender-${l.id}`;
        return (
          <Card key={l.id} alert need={`tender:${l.id}`} title={own ? `From ${own.name} · ${w.net.places[l.originPlace]!.name} to ${w.net.places[l.destPlace]!.name} · ${rate.toFixed(2)}/mi · accept by ${hhmm(l.tenderUntil)}` : `Contract tender: ${w.net.places[l.originPlace]!.name} → ${w.net.places[l.destPlace]!.name}, ${l.miles} mi`}>
            <p>
              {COMMODITIES[l.commodity]!.name} at your contract rate of <Num>{rate.toFixed(2)}</Num>/mi ({fd(rate * l.miles)} FD). The spot rate is {spot.toFixed(2)} (
              <span class={spot > rate ? "warn" : "good"}>
                {spot > rate ? "+" : ""}
                {Math.round((spot / Math.max(0.01, rate) - 1) * 100)}%
              </span>
              ). Accept by {hhmm(l.tenderUntil)}, or it goes to the board.{k ? ` Your acceptance on this contract is ${pct(k.acceptance)}.` : ""}
            </p>
            <div class="row">
              {trucks.length ? (
                <>
                  <select id={id} aria-label="Truck" {...help("tender.truck")}>
                    {trucks.map((t) => (
                      <option value={t.id} key={t.id}>
                        Truck {truckNo(t.id)} · {emptyMiles(w, w.companies[t.companyId - 1], t.place, l.originPlace)} mi away
                      </option>
                    ))}
                  </select>
                  <Btn act="accept_tender" primary help="tender.accept" onClick={() => act({ type: "accept_tender", loadId: l.id, truckId: Number((document.getElementById(id) as HTMLSelectElement).value) }, "Tender accepted at your contract rate")}>
                    Accept
                  </Btn>
                </>
              ) : (
                <span class="muted">
                  No {l.equipment} truck is idle within {MANUAL_BID_MAX_DEADHEAD_MI} mi.
                </span>
              )}
              {own ? (
                <Btn act="decline_tender" help="tender.decline" onClick={() => act({ type: "decline_tender", loadId: l.id }, `Declined. ${own.name} will post it to the board.`)}>Decline</Btn>
              ) : (
                <Btn act="decline_tender" help="tender.leave" onClick={() => act({ type: "decline_tender", loadId: l.id }, "Tender left for the board")}>Leave it for the board</Btn>
              )}
            </div>
            <PassToBrokerage load={l} />
          </Card>
        );
      })}
    </>
  );
}

/** The contract's lane drawn on the country: every market a faint dot, its two ends bright, an arc between them. */
function LaneMap({ k }: { k: Contract }): JSX.Element {
  const w = S.game!.w;
  const at = (hub: number): [number, number] => {
    const h = w.net.hubs[hub]!;
    return [((h.lon + 125) / 59) * 112 + 4, ((50 - h.lat) / 26) * 56 + 4];
  };
  const [ax, ay] = at(k.origin);
  const [bx, by] = at(k.dest);
  const mx = (ax + bx) / 2;
  const my = Math.min(ay, by) - Math.max(6, Math.hypot(bx - ax, by - ay) * 0.25);
  return (
    <svg class="klane" viewBox="0 0 120 64" aria-hidden="true">
      {/* Page batch P85a, item 13: the open markets only (freight.openMap); no contract runs to a city not open yet. */}
      {w.net.hubs.map((_, i) => {
        if (!hubOpen(w, i)) return null;
        const [x, y] = at(i);
        return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="1" class="kdot" />;
      })}
      <path d={`M${ax.toFixed(1)} ${ay.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`} class="karc" />
      <circle cx={ax.toFixed(1)} cy={ay.toFixed(1)} r="3" class="kend from" />
      <circle cx={bx.toFixed(1)} cy={by.toFixed(1)} r="3" class="kend to" />
    </svg>
  );
}

/** A contract's head: the lane drawn, its two places, and its miles, trailer, loads a week and term. */
function ContractHead({ k, line }: { k: Contract; line: string }): JSX.Element {
  const w = S.game!.w;
  return (
    <div class="kcardtop">
      <LaneMap k={k} />
      <div class="stack grow">
        <span class="l1">
          {w.net.places[k.originPlace]!.name} <span class="accent">→</span> {w.net.places[k.destPlace]!.name}
        </span>
        <span class="small muted">{CONTRACT_UX.lane(grouped(Math.round(contractMiles(w, k))), TRAILER_NAME[k.equipment].toLowerCase(), k.loadsPerWeek, Math.round(termDays(w, k) / 7))}</span>
        <span class="small muted">{line}</span>
      </div>
    </div>
  );
}

/** What a week of it pays, big, and its rate against the board's today. */
function ContractPay({ k }: { k: Contract }): JSX.Element {
  const w = S.game!.w;
  const b = boardToday(w, k);
  const diff = b ? Math.round((k.ratePerMile / Math.max(0.01, b.rate) - 1) * 100) : 0;
  return (
    <div class="kfig">
      <span class="lcbig num">{fdFull(weekFd(w, k))}</span>
      <span class="lcunit">{CONTRACT_UX.aWeek}</span>
      <span class={cls("small kvs", b && (diff >= 0 ? "good" : "warn"))}>{b ? CONTRACT_UX.vsBoard(k.ratePerMile.toFixed(2), `${diff >= 0 ? "+" : "−"}${Math.abs(diff)}%`, b.where) : CONTRACT_UX.noBoard(k.ratePerMile.toFixed(2))}</span>
    </div>
  );
}

/**
 * Page batch P85a, item 1: the words for a company with no sales rep to carry an offer. A rep is hired on Staff, which opens
 * at the second truck or a truck without a driver (tabs.ts, its teaser's `open`): while it is shut, they say when it opens.
 */
const needRepLine = (c: Company): string => {
  const w = S.game!.w;
  const m = w.cfg.labor.managers.sales;
  return CONTRACT_UX.needRep(m.contractsEach, fdFull(m.payPerWeek[0]), tabOpen("staff", w, c) ? null : PENDING.staffOpens);
};

/** An offer: the lane, what it pays against the board, what it asks of the fleet, and Sign (with its Confirm) or Decline. */
function OfferCard({ c, k, i }: { c: Company; k: Contract; i: number }): JSX.Element {
  const w = S.game!.w;
  const cc = w.cfg.contracts;
  const term = termDays(w, k);
  const fit = fleetFit(w, c, k);
  const trailer = TRAILER_NAME[k.equipment].toLowerCase();
  const plural = fit.trucks === 1 ? trailer : `${trailer}s`;
  const stake = stakeFd(w, k);
  const tier = offerTierLine(w, c, k);
  const slots = slotsLeft(w, c);
  const full = slots.held >= slots.slots;
  // Signing locks the stake from cash (contracts.ts acceptOffer): short of it, the button says only what is missing.
  const shortFd = stake > 0.5 ? stake - w.ledger.balance(companyAccount(c.id)) : 0;
  const days = String(fit.days).replace(/\.0$/, "");
  return (
    <div class="loadcard ticket kcard" data-need={`offer:${k.id}`} style={{ "--i": i } as JSX.CSSProperties}>
      <ContractHead k={k} line={CONTRACT_UX.ends(weekdayDate(k.offerExpiresDay))} />
      <ContractPay k={k} />
      <ul class="kasks small">
        <li>{CONTRACT_UX.asks(Math.round(cc.cutBelow * 100))}</li>
        <li class={fit.fit === "ok" ? undefined : fit.fit === "tight" ? "warn" : "bad"}>{fit.fit === "none" ? CONTRACT_UX.fit.none(trailer) : CONTRACT_UX.fit[fit.fit](days, fit.trucks, plural)}</li>
        {stake > 0.5 ? <li>{CONTRACT_UX.stake(fdFull(stake))}</li> : null}
      </ul>
      {tier ? (
        <span class="row small good kcardtier">
          <OfferBadge hub={k.origin} />
          {tier}
        </span>
      ) : null}
      <div class="row kcardgo">
        {full && slots.slots > 0 ? <span class="small muted grow">{CONTRACT_UX.full(slots.held)}</span> : full ? <span class="small muted grow">{needRepLine(c)}</span> : shortFd > 0.5 ? <span class="small warn grow">{CONTRACT_UX.short(fdFull(shortFd))}</span> : <span class="grow" />}
        <Btn act="decline_contract" help="contract.decline" onClick={() => act({ type: "decline_contract", contractId: k.id }, CONTRACT_UX.declined)}>{CONTRACT_UX.decline}</Btn>
        <Btn act="accept_contract"
          primary
          disabled={full || shortFd > 0.5}
          help="contract.sign"
          shut={full ? (slots.slots > 0 ? CONTRACT_UX.full(slots.held) : needRepLine(c)) : shortFd > 0.5 ? CONTRACT_UX.short(fdFull(shortFd)) : null}
          onClick={(ev) =>
            confirmAct(
              {
                verb: CONTRACT_UX.sign,
                item: CONTRACT_UX.confirmItem,
                costFd: null,
                costLine: CONFIRM.contractCost(k.loadsPerWeek, k.ratePerMile.toFixed(2), term) + (stake > 0.5 ? ` · ${CONTRACT_UX.stake(fdFull(stake))}` : ""),
                ...contractLines(w.net.places[k.originPlace]!.name, w.net.places[k.destPlace]!.name, k.loadsPerWeek, k.ratePerMile, Math.round(term / 7)),
                risk: CONTRACT_UX.risk(Math.round(cc.cutBelow * 100), cc.afterTenders, w.cfg.leverage.unreliableDays, stake > 0.5),
                go: CONTRACT_UX.goSign(term),
                run: () => act({ type: "accept_contract", contractId: k.id }, CONTRACT_UX.signed),
              },
              ev,
            )
          }
        >
          {CONTRACT_UX.sign}
        </Btn>
      </div>
    </div>
  );
}

/** A contract held: its trust as a gauge against the cut and the renewal, the next loads due, and what breaks it. */
function HeldCard({ c, k, i }: { c: Company; k: Contract; i: number }): JSX.Element {
  const w = S.game!.w;
  const cc = w.cfg.contracts;
  const tenders = openTenders(w, c, k);
  const tone = k.acceptance >= cc.renewAbove ? "good" : k.acceptance >= cc.cutBelow ? "warn" : "bad";
  return (
    <div class="loadcard ticket kcard held" data-contract={k.id} style={{ "--i": i } as JSX.CSSProperties}>
      <ContractHead k={k} line={CONTRACT_UX.heldEnds(weekdayDate(k.endDay))} />
      <ContractPay k={k} />
      <div class="kgauge" role="img" aria-label={CONTRACT_UX.trustA11y(pct(k.acceptance), pct(cc.cutBelow), pct(cc.renewAbove))}>
        <span class="label">{CONTRACT_UX.trust}</span>
        <span class="ktrack">
          <i class={tone} style={{ transform: `scaleX(${Math.max(0, Math.min(1, k.acceptance)).toFixed(3)})` }} />
          <b class="cut" style={{ left: `${cc.cutBelow * 100}%` }} />
          <b class="renew" style={{ left: `${cc.renewAbove * 100}%` }} />
        </span>
        <span class={cls("num", tone)}>{pct(k.acceptance)}</span>
      </div>
      <p class="small muted kline">
        {CONTRACT_UX.taken(k.accepted, k.tendered)} · {CONTRACT_UX.trustKey(Math.round(cc.cutBelow * 100), Math.round(cc.renewAbove * 100))}
      </p>
      {tenders.length ? <p class="small warn kline">{CONTRACT_UX.tenderWaits(hhmm(tenders[0]!.until))}</p> : <p class="small kline">{CONTRACT_UX.cadence(k.loadsPerWeek, cc.tenderHours)}</p>}
      <p class="small muted kline">{k.cut ? CONTRACT_UX.wasCut(w.cfg.leverage.unreliableDays) : CONTRACT_UX.breaks(Math.round(cc.cutBelow * 100), cc.afterTenders, w.cfg.leverage.unreliableDays)} {CONTRACT_UX.renew(Math.round(cc.renewAbove * 100))}</p>
    </div>
  );
}

/**
 * Contracts: tenders waiting first, then the offers as cards (the lane drawn, the pay against the board, what they ask) and
 * the contracts held (trust as a gauge, the next loads, what breaks it). With none, what opens one and how far off it is, in
 * one line. How contracts work, in a fold.
 */
export function ContractsCard({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const day = Math.floor(clockMin() / 1440);
  const offers = offeredContracts(w, c.id);
  const active = activeContracts(w, c.id);
  const share = localShare(w, c.homeHub, "van");
  const banned = c.localBanUntilDay > day;
  // Direct freight (contracts.direct): no offer comes without a sales rep on staff to carry it.
  const needRep = w.cfg.contracts.direct.enabled && slotsLeft(w, c).slots === 0;
  const staffOpen = tabOpen("staff", w, c);
  const st = !offers.length && !active.length && !banned && !needRep ? contractStanding(w, c) : null;
  return (
    <>
      <TendersCard c={c} />
      {offers.length || active.length ? (
        <div class="kcards">
          {offers.map((k, i) => (
            <OfferCard key={k.id} c={c} k={k} i={i} />
          ))}
          {active.map((k, i) => (
            <HeldCard key={k.id} c={c} k={k} i={offers.length + i} />
          ))}
        </div>
      ) : null}
      {banned ? <p class="small bad">{CONTRACT_UX.banned(dateLabel(c.localBanUntilDay))}</p> : null}
      {/* Client batch 8b item 41: where the carrier stands for an offer, as the engine picks. */}
      {!offers.length && !active.length && !banned ? (
        needRep ? (
          <p class="small shpnone row">
            <span class="grow">{needRepLine(c)}</span>
            {/* Page batch P85a, item 1: never a press into a shut Staff; shut, it says when Staff opens. */}
            <Btn sm help="contract.staff" disabled={!staffOpen} shut={staffOpen ? null : PENDING.staffShut} onClick={() => setTab("staff")}>
              {CONTRACT_UX.staff} ›
            </Btn>
          </p>
        ) : (
          <p class="small shpnone">{st ? PENDING.contractStanding(w.net.hubs[c.homeHub]!.name, st.expected.toFixed(1), st.fit, st.rank) : CONTRACT_UX.none}</p>
        )
      ) : null}
      <details class="fold cockfold khow">
        <summary {...help("contract.how")}>{CONTRACT_UX.how}</summary>
        <p class="muted small">
          Right now, local shippers in {w.net.hubs[c.homeHub]!.name} give carriers based nearby the first shot at {pct(share)} of their van loads. That share grows when trucks are plentiful and shrinks when they're scarce. Shippers also offer contract lanes to carriers based nearby that they can rely on. A contract lane is a set number of loads each week, at a fixed rate, for {w.cfg.contracts.termDays} days. {CONTRACT_UX.dispatcherTakes(c.orders.some((o) => o.kind === "contracts" && o.acceptOffers))} Your tender acceptance is {pct(c.tenderAcceptance)}.
        </p>
        {/* Page batch P32, item B: contracts.releaseCountsRefused, for a person's company. */}
        {w.cfg.contracts.releaseCountsRefused === true && c.human ? <p class="muted small">{PENDING.tenderReleaseRule}</p> : null}
      </details>
    </>
  );
}
