import { AtlasCell } from "../Window.js";
import type { JSX } from "preact";
import { bridgeDelayDays, ceilingFd, dayOf, EXCHANGE_ACCOUNT, fdPriceUsd, outstandingFd, queuedAirdropFd, tokenLive, valuation, vestAccount, type DayMetrics } from "@lanes/engine";
import { dateLabel, fd, hhmm, pct, usd, weekday } from "../../format.js";
import { S, useData } from "../../state.js";
import type { ComponentChildren } from "preact";
import { Bar, Kv, Num, Panel, Sparkline } from "../bits.js";
import { frontPage, type Story } from "../../news.js";
import { RADIO_WORDS, radioOn, saidLines } from "../../radio.js";
import { openSaid } from "../Radio.js";
import { ECONOMY } from "../../copy.js";
import { help } from "../../helplines.js";
import { balanceDialHeld } from "../../rateset.js";

const TAG_NAME: Record<string, string> = {
  npc_shipper: "Shippers' freight",
  npc_lessor: "The leasing company",
  npc_market: "Goods sold",
  npc_factor: "The factoring company",
  npc_advance: "Advances on brokers' paper",
  npc_finance: "Truck loans",
  lease_deposit: "Lease deposits",
  used_lot: "The used lot",
  trailer_rent: "Trailer rent",
  loan_interest: "Loan interest",
  loan_principal: "Loans paid down",
  dealer_buyback: "Trucks sold back to the dealer",
  scrap: "Scrap",
  starting_grant: "Starting money",
  signing_bonus: "Signing bonuses",
  severance: "Severance",
  factoring_fee: "Factoring fees",
  broker_entry: "Opening a brokerage",
  expedite: "Rush orders",
  insurance_pd: "Damage claims",
  cargo_insurance: "Cargo insurance",
  cargo_claims: "Cargo claims",
  service_failure: "Late and failed loads",
  contract_failure: "Contracts broken",
  yard: "Truck yards",
  trade_burn: "Burned in trades",
  asset_burn: "Burned on buildings and gear",
  capital_transfer_fee: "The Reserve's fee on transfers between one owner's companies",
  bankruptcy_writeoff: "Debts written off",
  driver_wages: "Driver wages",
  fuel: "Fuel",
  maintenance: "Maintenance",
  holding_cost: "Holding cost",
  npc_lease: "Lease payments",
  fuel_tax: "Fuel tax",
  parts: "Parts",
  road_service: "Road service",
  rebuild: "Rebuilds",
  idle_fuel: "Idling",
  equipment_dealer: "New trucks",
  business_upkeep: "Business upkeep",
  sales_tax: "Sales tax",
  new_equipment_tax: "New equipment tax",
  fines: "Fines and tickets",
  management: "Managers' pay",
  repairs: "Repairs",
  tolls: "Tolls",
  insurance: "Insurance",
  reefer_fuel: "Reefer units",
  cargo_claim: "Cargo claims",
  profit_tax: "Profit tax",
  asset_reserve: "Catalog (to the reserve)",
  broker_falloff: "Broker fall-offs",
  permits: "Permits",
  dispatch: "Dispatchers",
  fleet_overhead: "Fleet overhead",
  surety: "Surety",
  liability: "Liability claims",
  per_diem: "Per diem",
  board_fee: "Board fees",
  market_fee: "Used-truck market fees",
  facility_upkeep: "Facility upkeep",
  idle_fee: "Idle fees",
};
const name = (t: string) => TAG_NAME[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, " ");

function tally(days: DayMetrics[], pick: (d: DayMetrics) => Record<string, number> | undefined): [string, number][] {
  const m = new Map<string, number>();
  for (const d of days) for (const [k, v] of Object.entries(pick(d) ?? {})) m.set(k, (m.get(k) ?? 0) + v);
  return [...m].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]);
}

/** The economy, in the open (TODO.md: the Monthly Economic Report, live): the last 30 days' money in and out, the supply, the dial, the pool and the market. */
export function Economy(): JSX.Element {
  useData();
  const w = S.game!.w;
  const days = w.metrics.days.slice(-30);
  const sum = (f: (d: DayMetrics) => number) => days.reduce((s, d) => s + (f(d) || 0), 0);
  const faucets = sum((d) => d.faucetFd);
  const sinks = sum((d) => d.sinkFd);
  const burned = sum((d) => Object.values(d.burnByTag ?? {}).reduce((a, b) => a + b, 0));
  const topSinks = tally(days, (d) => d.sinkByTag).slice(0, 10);
  const topFaucets = tally(days, (d) => d.faucetByTag).slice(0, 5);
  const live = tokenLive(w);
  const last = days.at(-1);
  const circular = w.cfg.token.circular.enabled;
  const open = w.businesses.filter((b) => b.ownerId > 0);
  const count = (k: string) => open.filter((b) => b.kind === k).length;
  const served = sum((d) => d.roadServiceStop ?? 0) + sum((d) => d.roadServiceHub ?? 0) + sum((d) => d.roadServiceNpc ?? 0);
  const nights = sum((d) => d.siteNights ?? 0) + sum((d) => d.shoulderNights ?? 0);
  return (
    <Panel title="Economy" screen="economy">
      {/* The menu system §3: the public report is a trade paper, under its masthead. */}
      <AtlasCell family="screens" id="masthead" class="masthead" />
      <FrontPage />
      <h4 class="label newsfigs">The day's figures</h4>
      <Fold title="Money in and out, last 30 days">
        <p class="muted small">{ECONOMY.lead(30)}</p>
        <Kv
          rows={[
            ["Paid out by the game", <Num>{fd(faucets)} FD</Num>],
            ["Taken back", <Num>{fd(sinks)} FD · {faucets > 0 ? pct(sinks / faucets) : "–"} of what was paid out</Num>],
            ["Gone for good", <Num>{fd(burned)} FD</Num>],
          ]}
        />
        <h4>Where it came from</h4>
        {topFaucets.map(([t, v]) => (
          <div class="row" key={t}>
            <span class="grow">{name(t)}</span>
            <Num>{fd(v)}</Num>
            <Bar share={faucets > 0 ? v / faucets : 0} />
          </div>
        ))}
        <h4>Where it went</h4>
        {topSinks.map(([t, v]) => (
          <div class="row" key={t}>
            <span class="grow">{name(t)}</span>
            <Num>{fd(v)}</Num>
            <Bar share={sinks > 0 ? v / sinks : 0} />
          </div>
        ))}
      </Fold>
      <Fold title="Supply">
        <Kv
          rows={[
            ["In circulation", <Num>{fd(valuation(w).circulatingFd)} FD (what players hold and trade, including the exchange pool)</Num>],
            ...(circular ? ([["All FD there is", <Num>{fd(valuation(w).totalSupplyFd)} FD (the cap minus what's gone for good)</Num>]] as [string, JSX.Element][]) : []),
            ...(circular
              ? ([
                  ["The reserve", <Num>{fd(w.ledger.reserve())} FD</Num>],
                  ["Still in the genesis allocations", <Num>{fd(w.ledger.allocated())} FD</Num>],
                  ...(w.cfg.token.fees.enabled || w.cfg.token.exchange.allowance.enabled
                    ? ([["Held by the game", <Num>{fd(w.ledger.held())} FD (the haulers' pot, plus the studio's share of fees paid in FD, which is never sold)</Num>]] as [string, JSX.Element][])
                    : []),
                  ["Gone for good since genesis", <Num>{fd(w.ledger.burned())} FD</Num>],
                ] as [string, JSX.Element][])
              : []),
            ...(w.cfg.token.circular.rateStabilizer.enabled ? ([["The balance dial", <Num>NPC rates at {w.stab.rateMult.toFixed(3)}× {balanceDialHeld(w.cfg) ? "(held level: it doesn't move pay)" : "(it moves to bring what the game takes back in line with what it pays out)"}</Num>]] as [string, JSX.Element][]) : []),
            ...(live ? ([["Profit tax", <Num>{pct(w.token.profitTaxRate)}</Num>]] as [string, JSX.Element][]) : []),
          ]}
        />
      </Fold>
      {live ? (
        <Fold title="FD on the exchange">
          <Sparkline values={w.token.priceHistory.slice(-90)} color="var(--accent-warn)" />
          <Kv
            rows={[
              ["Price", <Num>${fdPriceUsd(w).toFixed(5)} · launched at ${w.token.launchPriceUsd.toFixed(5)}</Num>],
              ["Market cap", <Num>{usd(valuation(w).marketCapUsd)} (price × FD in circulation)</Num>],
              ["Fully diluted value", <Num>{usd(valuation(w).fdvUsd)} (price × all FD there is)</Num>],
              ["The pool", <Num>{usd(w.token.poolUsd)} and {fd(w.ledger.balance(EXCHANGE_ACCOUNT))} FD</Num>],
              ["Sold into it since launch, net of buys", <Num>{fd(w.token.exchange.soldFd - w.token.exchange.boughtFd)} FD</Num>],
            ]}
          />
        </Fold>
      ) : null}
      {live ? (
        <Fold title="Supply control">
          <p class="muted small">This is every way the game pays out FD and takes it back, and every schedule, out in the open. The published path never depends on the price.</p>
          <Kv
            rows={[
              ...(w.token.ceiling.baseFd !== null
                ? ([
                    ["FD outstanding vs the published path", <Num class={outstandingFd(w) > ceilingFd(w) ? "bad" : "good"}>{fd(outstandingFd(w))} of {fd(ceilingFd(w))} allowed{w.token.ceiling.holding ? " · payouts waiting" : ""}</Num>],
                    ["Airdrop owed under the path", <Num>{fd(queuedAirdropFd(w))} FD · {w.token.ceiling.weeksHolding} weeks held so far</Num>],
                    ["The balance dial", <Num>NPC rates at {w.stab.rateMult.toFixed(3)}× (launched at {w.token.ceiling.launchMult.toFixed(3)}×)</Num>],
                  ] as [string, JSX.Element][])
                : []),
              ["Spend-only FD", <Num>{fd(w.ledger.lockedSupply())} FD (airdrop FD until its milestones unlock it, carryover and grants)</Num>],
              ["Airdrop", <Num>{fd(w.token.airdrop.mintedFd)} minted · {fd(w.token.airdrop.forfeitedFd)} forfeited or gone for good</Num>],
              ...(w.cfg.token.bridge.enabled
                ? ([["The bridge", <Num>{fd(w.companies.reduce((s, c) => s + c.withdrawals.reduce((x, r) => x + r.fd, 0), 0))} FD waiting ({bridgeDelayDays(w, Math.floor(w.t / w.cfg.time.gameMinutesPerDay))} days today) · {fd(w.token.bridge.clearedFd)} cleared since launch · {w.token.bridge.cappedDays} days capped</Num>]] as [string, JSX.Element][])
                : []),
              ...(w.token.auction ? ([["The opening auction", <Num>{usd(w.token.auction.usd)} from {w.token.auction.bidders} bidders at ${w.token.auction.priceUsd.toFixed(5)} · the pool opened with {usd(w.token.auction.poolUsd)}</Num>]] as [string, JSX.Element][]) : []),
              ...(circular ? ([["The vest", <Num>{fd(w.token.treasury.vestedFd)} FD sold for {usd(w.token.treasury.devUsd)} · {fd(w.ledger.balance(vestAccount(w)))} FD left to vest</Num>]] as [string, JSX.Element][]) : []),
              ["Gone for good, last 30 days", <Num>{tally(days, (d) => d.burnByTag).map(([t, v]) => `${name(t)} ${fd(v)}`).join(" · ") || "none"}</Num>],
              ["Minted, last 30 days", <Num>{tally(days, (d) => d.mintByTag).map(([t, v]) => `${name(t)} ${fd(v)}`).join(" · ") || "none"}</Num>],
            ]}
          />
        </Fold>
      ) : null}
      <Fold title="The market">
        <Kv
          rows={[
            ["Loads delivered", <Num>{fd(sum((d) => d.delivered))} · {last ? `${last.avgClearedRate.toFixed(2)} FD/mi cleared yesterday` : ""}</Num>],
            ["Trucks", <Num>{last ? `${last.ownedTrucks} owned, ${last.idleTrucks} idle at day's end` : "–"}</Num>],
            ["Bankruptcies", <Num>{fd(sum((d) => d.bankruptcies))}</Num>],
            ["Player businesses", <Num>{count("shop")} shops · {count("fuelStation")} fuel stations · {count("truckStop")} truck stops</Num>],
            ["Breakdowns", <Num>{served ? `${pct(sum((d) => d.roadServiceStop ?? 0) / served)} by truck stops, ${pct(sum((d) => d.roadServiceHub ?? 0) / served)} by hub shops, the rest by NPC road service` : "none"}</Num>],
            ["Nights on the road", <Num>{nights ? `${pct(sum((d) => d.siteNights ?? 0) / nights)} at a site · ${fd(sum((d) => d.tickets ?? 0))} shoulder tickets` : "–"}</Num>],
            // R3: the crime counters leave the player's page for the studio's dashboard until the Back Lot opens.
          ]}
        />
      </Fold>
      <RadioLog />
    </Panel>
  );
}

/** One of the day's figures, behind its one-line title. */
function Fold({ title, children }: { title: string; children?: ComponentChildren }): JSX.Element {
  return (
    <details class="fold cockfold newsfold">
      <summary {...help("economy.fold")}>{title}</summary>
      {children}
    </details>
  );
}

/**
 * The front page (news.ts): the date, the headline from the biggest change of the last whole day, and three stories with
 * their last 30 days drawn small. Every sentence is one of the world's own figures.
 */
function FrontPage(): JSX.Element {
  const w = S.game!.w;
  const fp = frontPage(w);
  const today = dayOf(w.t, w.cfg);
  return (
    <section class="newsfront" aria-label="Front page">
      <p class="newsdate">
        <span>{dateLabel(today)}</span>
        <span>{fp ? `${weekday(fp.day)}'s figures` : "No full day yet"}</span>
      </p>
      {fp ? (
        <>
          <h3 class="newshead">{fp.headline}</h3>
          <p class="newsdeck">{fp.deck}</p>
          <div class="newsstories">
            {fp.stories.map((st, i) => (
              <StoryCard key={st.beat} st={st} i={i} lead={fp.lead === st.beat} />
            ))}
          </div>
        </>
      ) : (
        <p class="newsdeck">The first figures come out at midnight, when the day closes.</p>
      )}
    </section>
  );
}

/** A story: its kicker, its figure, its chart and a line or two. The lead story's figure and first line are the headline's. */
function StoryCard({ st, i, lead }: { st: Story; i: number; lead: boolean }): JSX.Element {
  return (
    <article class={lead ? "newsstory lead" : "newsstory"} style={{ "--i": i }}>
      <span class="label">{st.kicker}</span>
      {lead ? null : <h4 class="newstitle">{st.title}</h4>}
      <NewsChart values={st.values} unit={st.unit} />
      {(lead ? st.lines.slice(1) : st.lines).map((l) => (
        <p class="small" key={l}>
          {l}
        </p>
      ))}
    </article>
  );
}

/** A story's last days as a small line over its own range, the last day marked; under it how many days it spans. The picture is 46 px tall (page.html .newschart svg), so the mark's height is the line's own. */
function NewsChart({ values, unit }: { values: number[]; unit: string }): JSX.Element | null {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const xy = values.map((v, i) => [(i / (values.length - 1)) * 200, 40 - ((v - lo) / span) * 34] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy.at(-1)!;
  return (
    <figure class="newschart">
      <svg viewBox="0 0 200 46" preserveAspectRatio="none" role="img" aria-label={`The last ${values.length} days, in ${unit}`}>
        <polygon class="area" points={`0,46 ${line} 200,46`} />
        <polyline class="line" points={line} />
      </svg>
      <span class="dot" style={{ left: `${(lx / 200) * 100}%`, top: `${ly.toFixed(1)}px` }} aria-hidden="true" />
      <figcaption class="label">
        <span>{values.length} days ago</span>
        <span>Yesterday</span>
      </figcaption>
    </figure>
  );
}

/** The CB radio's last lines (radio.ts), newest first; a tap opens what a line is about. Here, and as More's Radio door. */
export function RadioLog({ open = false }: { open?: boolean }): JSX.Element {
  // The order they happened in, newest first.
  const lines = [...saidLines(S.game!.w)].sort((a, b) => b.t - a.t);
  return (
    <details class="fold cockfold newsfold cblog" open={open}>
      <summary {...help("economy.cb")}>{RADIO_WORDS.foldTitle(lines.length)}</summary>
      {radioOn() ? null : <p class="muted small">{RADIO_WORDS.off}</p>}
      {lines.length ? (
        <ul class="cblist">
          {lines.map((l) => (
            <li key={l.key}>
              <button type="button" class="linkrow" {...help("economy.cbLine")} onClick={() => openSaid(l)}>
                <span class="cblisttext">{l.text}</span>
                <span class="cblistsign">
                  {l.sign} · {l.city} · {weekday(Math.floor(l.t / 1440))} {hhmm(l.t)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="muted small">{RADIO_WORDS.foldEmpty}</p>
      )}
    </details>
  );
}
