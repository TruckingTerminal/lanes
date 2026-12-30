import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Equipment } from "@lanes/config";
import { activeContracts, creditBand, creditScore, fuelPrice, homeCrowding, homeEdge, lossRatio, offeredContracts, operatingTrucks, PERMANENT_BAR, ratingLabel, resting, seasonality, windowsOn, yardPerTruck, type Basic, type Company as CompanyT, type CompliancePolicy, type Truck, type World } from "@lanes/engine";
import { cls, dateLabel, fd, fdFull, monthName, pct, shortDate, signedPct, TRAILER_NAME } from "../../format.js";
import { DEVICE } from "../../copy-server.js";
import { cityName } from "../../placewords.js";
import { olderThanNotes, partlyCounted } from "../../server/notes.js";
import { H } from "../../handlers.js";
import { act, clockMin, openIntel, S, selectTruck, setTab, truckNo, truckWords, useData } from "../../state.js";
import { BROKERAGE, INTEL, POLICY, policyOthers } from "../../copy.js";
import { confirmAct } from "../Confirm.js";
import { insuranceAtCheck } from "../../ledger.js";
import { PENDING } from "../../copy-pending.js";
import { feesWayBack } from "../../feeview.js";
import { netWorthFd } from "../../finance.js";
import { brokeredLoads, closedMonths, monthReport, shownReport } from "../../books.js";
import { deskToday } from "../../brokerdesk.js";
import { companyLog } from "../../records.js";
import { trophiesOf, withinReach, type Trophy } from "../../trophies.js";
import { markTrophiesSeen, trophyScope, trophySeen } from "../../trophymoment.js";
import { Fig } from "../Explain.js";
import { Btn, Card, Kv, Label, Num, Panel } from "../bits.js";
import { NoteHead } from "../HelpDoor.js";
import { CountUp } from "../CountUp.js";
import { bandOf } from "../CityPicture.js";
import { Rig } from "../Loop.js";
import { markPath } from "../PixelMark.js";
import { Window } from "../Window.js";
import { PostcardButton } from "../Postcard.js";
import { ReplayTile } from "../Replay.js";
import { filmOf, weekSpec } from "../../replay.js";
import { recordSpec, trophySpec, type Lane } from "../../postcard.js";
import { ContractsCard, myTenders } from "./Contracts.js";
import { CompanyStandingCard } from "../Standing.js";
import { WINDOWS } from "../../copy-windows.js";
import { reputationLine } from "../../reputationui.js";
import { deferredConfirmLine, deferredWeekLine } from "../../ruleslines.js";
import { WeeksAllThree } from "../NearGoals.js";
import { help } from "../../helplines.js";
import { DEMAND_BOOM_AT, DEMAND_SLUMP_AT } from "../../demandwords.js";
// Page batch P84, part 2 (d): the produce months from the data's calendar.
import { produceCalendar } from "../../produceseasons.js";

const crowdWord = (r: number): string => (r >= 1.5 ? "crowded" : r >= 1.1 ? "busy" : r >= 0.75 ? "fair share" : "wide open");

/** The screen's own short words. */
const HQ = {
  title: "Company",
  /** Closed for unpaid fees with a way back (feeview.ts feesWayBack); the brokerage closed along with its carrier. */
  closedForFees: "Your company closed because its fees weren't paid. You can pay to bring it back. The Fees page shows what that costs and when you can do it.",
  closedWithCarrier: "Your brokerage closed because your carrier's fees weren't paid. It can't come back until the carrier does. The Fees page shows what that costs and when you can do it.",
  closedShort: "closed for unpaid fees",
  since: (home: string, days: number) => `${home} · day ${days}`,
  bays: "Your trucks",
  more: (n: number) => `and ${n} more`,
  inYard: "in the yard",
  open: (n: number, where: string) => `Truck ${n}, ${where}. Open it on the Truck screen.`,
  loads: "Delivered",
  onTime: "On time",
  miles: "Miles",
  milesRank: (n: number, of: number) => `#${n} of ${of}`,
  records: "Records",
  recordsSince: (d: string) => `since ${d}`,
  recordsNone: "Your records start with your first delivery.",
  bestLoad: "Best load",
  longest: "Longest haul",
  bestDay: "Best day",
  bestMonth: "Best month",
  streak: "On time in a row",
  dearest: "Best-paying mile",
  streakNow: "still going",
  streakBest: (n: number) => `${n} now`,
  loadsDay: (n: number) => (n === 1 ? "1 load" : `${n} loads`),
  kept: "kept",
  newMark: "New",
  nextMark: "Next",
  trophies: "Trophies",
  trophiesCount: (n: number) => `${n} of 16`,
  won: (d: string) => `Won ${d}`,
  wall: "Trophy wall",
  reputation: "Reputation",
  safety: "Safety and authority",
  contracts: "Contracts",
  contractsShort: (active: number, offers: number) => (offers ? `${offers} offer${offers > 1 ? "s" : ""} waiting` : active ? `${active} running` : "None running"),
  home: "Home market",
  insurance: "Insurance",
  lessorCovers: "On the lessor's policy",
  worth: "Net worth",
  market: "The market",
  marketShort: (word: string, diesel: string) => `${word} · diesel ${diesel}`,
  trucksRunning: "Trucks running",
  // The brokerage's own.
  brokered: "Brokered",
  covered: "Covered",
  margin: "Margin, FD",
  thirtyDays: "The last 30 days",
  credit: "Credit",
  authority: "Authority",
  homeHub: "Home hub",
  creditWhy: "Shippers weigh your credit and your margin when they pick a broker.",
  creditGo: "What moves your credit",
  week: (days: number) => (days >= 7 ? "Your last 7 days" : days === 1 ? "Your first day" : `Your first ${days} days`),
};

/** The week's film: its last picture small, what the seven days kept, and the button. */
function WeekFilm({ c }: { c: CompanyT }): JSX.Element | null {
  const w = S.game!.w;
  const hour = Math.floor(w.t / 60);
  const spec = weekSpec(w, c);
  if (spec.toT - spec.fromT < 360) return null;
  const from = partlyCounted(w, c, Math.floor(w.t / 1440) - 7);
  return <ReplayTile key={hour} make={() => filmOf(w, c, weekSpec(w, c))} name={`lanes-week-${Math.floor(w.t / 1440)}`} head={from !== null ? DEVICE.since(shortDate(from)) : HQ.week(Math.max(1, Math.round((spec.toT - spec.fromT) / 1440)))} figure={`${spec.totalFd < -0.5 ? "−" : "+"}${fdFull(Math.abs(spec.totalFd))} FD`} bad={spec.totalFd < -0.5} />;
}

/** The miles a company has earned (the seasons closed and this one): the Miles figure every screen shows. */
const milesOf = (x: CompanyT): number => x.milesHistory.reduce((a, b) => a + b, 0) + x.milesTotal;

export function Company(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const c = g.player;
  const day = Math.floor(clockMin() / 1440);
  if (!c) {
    return (
      <Panel title="The live world" screen="watch">
        <MarketFold day={day} />
        <TestWorldRow />
      </Panel>
    );
  }
  if (c.role === "broker") return <BrokerCompany c={c} day={day} />;
  const carriers = w.companies.filter((x) => x.role === "carrier");
  const rankMiles = [...carriers].sort((a, b) => milesOf(b) - milesOf(a)).indexOf(c) + 1;
  const level = Math.min(w.cfg.reputation.maxLevel, Math.floor(Math.sqrt(c.delivered / w.cfg.reputation.loadsPerLevelSq)));
  const ins = insuranceAtCheck(w, c);
  const crowd = homeCrowding(w)[c.homeHub]!;
  const offers = offeredContracts(w, c.id).length;
  const tenders = myTenders(c).length;
  const a = c.authority;
  return (
    <Panel title={HQ.title} screen="company">
      <Trouble c={c} day={day} />
      {c.role === "carrier" ? <YardStage c={c} day={day} /> : null}
      <div class="hqfigs">
        <div class="hqfig">
          <span class="label">{HQ.loads}</span>
          <b class="num">
            <CountUp id={`hq-loads-${c.id}`} value={companyLog(w, c)?.total ?? Math.round(c.delivered)} format={(x) => fd(Math.round(x))} />
          </b>
        </div>
        <div class="hqfig">
          <span class="label">{HQ.onTime}</span>
          <b class="num">
            <Fig k="standing.onTime" label={HQ.onTime}>{c.delivered ? pct(c.onTime / c.delivered) : "–"}</Fig>
          </b>
        </div>
        <div class="hqfig">
          <span class="label">{HQ.miles}</span>
          <b class="num">
            <Fig k="standing.miles" label={HQ.miles}>{fd(milesOf(c))}</Fig>
          </b>
          <span class="small muted">{HQ.milesRank(rankMiles, carriers.length)}</span>
        </div>
      </div>
      {/* The last seven days as a film (replay.ts), with what they kept by the return card's arithmetic. */}
      {c.role === "carrier" ? <WeekFilm c={c} /> : null}
      {c.role === "carrier" ? <RecordsCard c={c} day={day} /> : null}
      {c.role === "carrier" ? <TrophyWall c={c} day={day} /> : null}
      <details class="fold mfold">
        <summary {...help("company.fold.reputation")}>
          <b>{HQ.reputation}</b>
          <span class="muted">
            {pct(c.reputation)} · level {level}
          </span>
        </summary>
        <Kv
          rows={[
            [HQ.reputation, <Fig k="standing.reputation" label={HQ.reputation}><Num>{pct(c.reputation)} · level {level}</Num></Fig>],
            // reputation.threeParts: its three parts in the writer's one-line form.
            ...(reputationLine(w, c) ? ([["", <span class="muted small">{reputationLine(w, c)}</span>]] as [string, JSX.Element][]) : []),
            // Client batch X (QA's 0.25.0 replay, fail 6): what counts against it, by kind (Company.failed: a release or a no-show).
            ...(windowsOn(w) || c.delivered > c.onTime ? ([[WINDOWS.recordLabel, <Num>{WINDOWS.recordMarks(Math.round(c.delivered - c.onTime), c.failed ?? 0)}</Num>]] as [string, JSX.Element][]) : []),
          ]}
        />
        <CompanyStandingCard c={c} />
      </details>
      {/* Open by itself while anything there is wrong: a Needs row points into it. */}
      <details class="fold mfold" open={a.status !== "active" || c.safety.alerts.length > 0 || c.safety.rating === "conditional" || c.safety.rating === "unsatisfactory"}>
        <summary {...help("company.fold.safety")}>
          <b>{HQ.safety}</b>
          <span class={a.status === "active" && !c.safety.alerts.length ? "muted" : "bad"}>
            {a.status === "active" ? "Active" : a.status === "suspended" ? "Suspended" : "Revoked"} · {ratingLabel(c)}
          </span>
        </summary>
        <RecordCard c={c} />
      </details>
      <details class="fold mfold" open={offers + tenders > 0}>
        <summary {...help("company.fold.contracts")}>
          <b>{HQ.contracts}</b>
          <span class={offers + tenders ? "warn" : "muted"}>{tenders ? `${tenders} tender${tenders > 1 ? "s" : ""} waiting` : HQ.contractsShort(activeContracts(w, c.id).length, offers)}</span>
        </summary>
        <ContractsCard c={c} />
      </details>
      <details class="fold mfold">
        <summary {...help("company.fold.insurance")}>
          <b>{HQ.insurance}</b>
          <span class="muted">
            {ins.total < 0.5 && (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc") ? HQ.lessorCovers : `${fd(ins.total)} FD per week · renews ${shortDate(c.insurance.renewDay)}`}
          </span>
        </summary>
        <InsuranceCard c={c} />
      </details>
      <details class="fold mfold">
        <summary {...help("company.fold.home")}>
          <b>{HQ.home}</b>
          <span class="muted">
            {w.net.hubs[c.homeHub]!.name} · {crowdWord(crowd)}
          </span>
        </summary>
        <HomeCard c={c} />
      </details>
      <details class="fold mfold">
        <summary {...help("company.fold.worth")}>
          <b>{INTEL.netWorth}</b>
          <span class="muted">{fd(netWorthFd(w, c))} FD</span>
        </summary>
        {/* Your own worth is yours to see, on your own screen; nobody else's is on any screen (the director's Intel page, row 1). */}
        <Kv
          rows={[
            [INTEL.netWorth, <Num>{fd(netWorthFd(w, c))} FD<br /><span class="muted small">{INTEL.privateWorth}</span></Num>],
            [HQ.trucksRunning, <Num>{operatingTrucks(w, c.id)}</Num>],
          ]}
        />
      </details>
      {/* Every company lives on Intel now (specs/intel-ux.md): by Miles, in counts and bands, never worth. */}
      <nav class="morelist" aria-label={INTEL.title}>
        <button type="button" class="morerow" {...help("company.intel")} onClick={() => openIntel({ sort: "miles" })}>
          <span>{INTEL.everyCompany}</span>
        </button>
      </nav>
      <MarketFold day={day} c={c} />
      <TestWorldRow />
    </Panel>
  );
}

/**
 * The brokerage's own Company: what it brokered, how much of it found a truck and what it kept over thirty days, its
 * credit (shippers weigh it when they pick a broker), its authority, home and worth. A carrier's record isn't its own.
 */
function BrokerCompany({ c, day }: { c: CompanyT; day: number }): JSX.Element {
  const w = S.game!.w;
  const month = deskToday(w, c, 30);
  const from = partlyCounted(w, c, day - 29);
  const asked = month.covered + month.lost;
  const score = Math.round(creditScore(w, c));
  return (
    <Panel title={HQ.title} screen="broker.company">
      <Trouble c={c} day={day} />
      <div class="hqfigs">
        <div class="hqfig">
          <span class="label">{HQ.brokered}</span>
          <b class="num">
            <CountUp id={`hq-loads-${c.id}`} value={brokeredLoads(w, c)} format={(x) => fd(Math.round(x))} />
          </b>
        </div>
        <div class="hqfig">
          <span class="label">{HQ.covered}</span>
          <b class="num">{asked ? pct(month.covered / asked) : "–"}</b>
        </div>
        <div class="hqfig">
          <span class="label">{HQ.margin}</span>
          <b class={cls("num", month.fd < -0.5 && "bad")}>{`${month.fd < -0.5 ? "−" : ""}${fd(Math.abs(Math.round(month.fd)))}`}</b>
        </div>
      </div>
      <p class="muted small">{from !== null ? DEVICE.since(shortDate(from)) : HQ.thirtyDays}</p>
      <Card>
        <Kv
          rows={[
            [HQ.credit, <Num>{creditBand(score)} · {score}</Num>],
            [HQ.authority, c.authority.status === "active" ? <><span class="good">Active</span> since {dateLabel(c.authority.since)}</> : <span class="bad">{c.authority.status === "suspended" ? "Suspended" : "Revoked"}</span>],
            [HQ.homeHub, w.net.hubs[c.homeHub]!.name],
            [INTEL.netWorth, <Num>{fd(netWorthFd(w, c))} FD</Num>],
          ]}
        />
        <p class="muted small">{HQ.creditWhy}</p>
        <Btn sm help="company.creditGo" onClick={() => setTab("finance")}>{HQ.creditGo}</Btn>
      </Card>
      <nav class="morelist" aria-label={INTEL.title}>
        <button type="button" class="morerow" {...help("company.brokersEarned")} onClick={() => openIntel({ brokers: true, sort: "month" })}>
          <span>{BROKERAGE.earnedLink}</span>
        </button>
      </nav>
      <MarketFold day={day} c={c} />
      <TestWorldRow />
    </Panel>
  );
}

/** What has gone wrong with the company itself, in view at the top: authority, safety alerts, claims, a local ban. */
function Trouble({ c, day }: { c: CompanyT; day: number }): JSX.Element | null {
  const w = S.game!.w;
  const a = c.authority;
  const lines: string[] = [];
  const back = a.status === "revoked" ? feesWayBack(w, c) : null;
  if (back) lines.push(back === "own" ? HQ.closedForFees : HQ.closedWithCarrier);
  else if (a.status === "suspended") lines.push(`Authority suspended until ${dateLabel(a.suspendedUntil ?? day)}.`);
  else if (a.status !== "active") lines.push(a.barredUntil === null || a.barredUntil >= PERMANENT_BAR ? "Authority revoked and barred for good." : `Authority revoked. You'll get new authority automatically, on ${dateLabel(a.barredUntil)} at the earliest.`);
  const names: Record<Basic, string> = { hos: "hours of service", unsafe: "unsafe driving", maintenance: "vehicle maintenance", crash: "crashes" };
  if (c.safety.alerts.length) lines.push(`Safety alert: ${c.safety.alerts.map((k) => names[k] ?? k).join(", ")}.`);
  const claims = c.claims.filter((k) => k.until > day).length;
  const cases = w.cases.filter((k) => k.companyId === c.id && k.resolveDay > day).length;
  if (claims) lines.push(`${claims} claim${claims > 1 ? "s" : ""} on your record${cases ? `, ${cases} under investigation` : ""}.`);
  else if (cases) lines.push(`${cases} case${cases > 1 ? "s" : ""} under investigation.`);
  if (c.localBanUntilDay > day) lines.push(`Local shippers will pass you over until ${dateLabel(c.localBanUntilDay)}.`);
  if (!lines.length) return null;
  return (
    <Card alert class="hqtrouble">
      {lines.map((x) => (
        <p key={x} class="bad small">
          {x}
        </p>
      ))}
    </Card>
  );
}

/** Where a truck out of the yard is, in a few words: "rolling to Tucson". */
function whereWords(w: World, c: CompanyT, t: Truck): string {
  const name = (i: number) => w.net.places[i]?.name ?? "";
  if ((t.breakdownMin ?? 0) > 0) return `broken down near ${name(t.place)}`;
  switch (t.status) {
    case "loaded":
      return `rolling to ${name(t.targetPlace)}`;
    case "toPickup":
      return `to a pickup in ${name(t.targetPlace)}`;
    case "repositioning":
      return `running empty to ${name(t.targetPlace)}`;
    case "loading":
      return `loading in ${name(t.place)}`;
    case "unloading":
      return `unloading in ${name(t.targetPlace)}`;
    case "repair":
      return t.hub === c.homeHub ? "in the shop" : `in the shop in ${name(t.place)}`;
    case "parked":
      return t.hub === c.homeHub ? "parked" : `parked in ${name(t.place)}`;
    case "listed":
      return "for sale";
    default:
      return resting(w, t) ? (t.hub === c.homeHub ? "home time" : `home time near ${name(t.place)}`) : t.hub === c.homeHub ? HQ.inYard : `waiting in ${name(t.place)}`;
  }
}
/** The same in a word or two, for the bay's plate: an arrow and the town it runs to, or the town it stands in. */
function whereShort(w: World, c: CompanyT, t: Truck): string {
  const name = (i: number) => (w.net.places[i] ? cityName(w.net, i) : ""); // one line, cut at its end; the bay's title says all of whereWords
  if ((t.breakdownMin ?? 0) > 0) return "broken down";
  if (t.status === "loaded" || t.status === "toPickup" || t.status === "repositioning") return `→ ${name(t.targetPlace)}`;
  if (t.status === "unloading") return name(t.targetPlace);
  if (t.status === "listed") return "for sale";
  if (t.status === "repair") return "in the shop";
  if (t.status === "parked") return "parked";
  if (t.hub === c.homeHub) return resting(w, t) ? "home time" : HQ.inYard;
  return name(t.place);
}
/** A truck stands in the yard when it waits at home: idle, parked, resting or in the shop at the home hub. */
const inYard = (c: CompanyT, t: Truck): boolean => t.hub === c.homeHub && (t.status === "idle" || t.status === "parked" || t.status === "repair") && !((t.breakdownMin ?? 0) > 0);

/** The rig's size for a bay this wide: the largest of the painted sizes that fits. */
const SCALES = [1, 0.75, 0.5, 0.375, 0.25];
const fitScale = (bayPx: number): number => SCALES.find((s) => 256 * s <= bayPx - 8) ?? 0.25;

/**
 * The company's yard: the painted yard by the hour, the name, the home city and how long it has run over it, and a bay for
 * each truck (six at most in view): a truck at home stands in its own colours with its number; one that is out leaves its
 * bay empty, its outline, its number and where it is. A tap opens the truck on the Truck screen.
 */
function YardStage({ c, day }: { c: CompanyT; day: number }): JSX.Element {
  const w = S.game!.w;
  const all = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").sort((a, b) => truckNo(a.id) - truckNo(b.id));
  const shown = all.slice(0, 6);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(343);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Three across in a phone's width, up to six in a wider one; one or two trucks take the row between them.
  const cols = Math.max(1, Math.min(shown.length, width >= 560 ? 6 : 3));
  const scale = fitScale((width - 16) / cols - 6);
  const night = bandOf(Math.floor(clockMin() / 60) % 24) === "night";
  const open = (t: Truck) => {
    selectTruck(t.id);
    setTab("fleet");
  };
  return (
    <div ref={box} class={cls("hqyard", night && "night")}>
      <Window name="yard" fallback="dealer" />
      <div class="hqname">
        <h3>{c.name}</h3>
        <p>{HQ.since(w.net.hubs[c.homeHub]!.name, Math.max(1, day - c.createdDay + 1))}</p>
      </div>
      <div class="hqbays" style={{ "--cols": String(cols) } as JSX.CSSProperties} role="group" aria-label={HQ.bays}>
        {shown.map((t) => {
          const home = inYard(c, t);
          const where = whereWords(w, c, t);
          const n = truckNo(t.id);
          return (
            <button type="button" key={t.id} class={cls("hqbay", !home && "out")} aria-label={HQ.open(n, where)} {...help("company.bay", { arg: `Truck ${n}` })} onClick={() => open(t)}>
              {home ? (
                <span class="hqrig">
                  <Rig eq={t.trailer} scale={scale} alt="" />
                  <i class="hqno">{n}</i>
                </span>
              ) : (
                // Out on the road: the bay stands empty, its number painted on the ground.
                <span class="hqempty" style={{ width: `${256 * scale}px`, height: `${96 * scale}px` }}>
                  <b>{n}</b>
                </span>
              )}
              <span class="hqwhere" title={where}>
                <b>Truck {n}</b>
                <span>{whereShort(w, c, t)}</span>
              </span>
            </button>
          );
        })}
      </div>
      {all.length > shown.length ? <p class="hqmore">{HQ.more(all.length - shown.length)}</p> : null}
    </div>
  );
}

const lane = (w: World, r: { from: number; to: number }): string => `${w.net.places[r.from]?.name ?? "?"} → ${w.net.places[r.to]?.name ?? "?"}`;

/**
 * The company's records, from its own history (records.ts) and its closed months (books.ts): each with its date, the one
 * set in the last day marked New. Where the page's history of the company began after the company did, the card says
 * since when.
 */
function RecordsCard({ c, day }: { c: CompanyT; day: number }): JSX.Element {
  const w = S.game!.w;
  const L = companyLog(w, c);
  const isNew = (d: number | undefined | null, many: boolean) => many && d !== null && d !== undefined && day - d <= 1;
  const months = closedMonths(w, c)
    .filter((m) => m.closedDay > c.createdDay)
    .map((m) => ({ m, kept: shownReport(monthReport(m)).keptFd }));
  const bestMonth = months.length ? months.reduce((a, b) => (b.kept > a.kept ? b : a)) : null;
  const rows: { k: string; v: string; sub: string; day: number | null; fresh: boolean; lane?: Lane }[] = [];
  if (L && L.n > 0) {
    const many = L.n > 1;
    const p = L.best.pay!;
    const lg = L.best.long!;
    const r = L.best.rate!;
    rows.push({ k: HQ.bestLoad, v: `${fdFull(p.payFd)} FD`, sub: lane(w, p), day: p.day, fresh: isNew(p.day, many), lane: p });
    // One load is every record at once: it stands alone until there is a second.
    if (many) rows.push({ k: HQ.longest, v: `${fd(lg.mi)} mi`, sub: lane(w, lg), day: lg.day, fresh: isNew(lg.day, many), lane: lg });
    if (many && L.bestDay) rows.push({ k: HQ.bestDay, v: `${fdFull(L.bestDay.payFd)} FD`, sub: HQ.loadsDay(L.bestDay.loads), day: L.bestDay.day, fresh: isNew(L.bestDay.day, many) });
    if (many && L.bestStreak) rows.push({ k: HQ.streak, v: `${L.bestStreak.n}`, sub: L.streak === L.bestStreak.n ? HQ.streakNow : HQ.streakBest(L.streak), day: L.bestStreak.day, fresh: isNew(L.bestStreak.day, many && L.bestStreak.n > 1) });
    if (many) rows.push({ k: HQ.dearest, v: `${r.rate.toFixed(2)} FD/mi`, sub: lane(w, r), day: r.day, fresh: isNew(r.day, many), lane: r });
  }
  if (bestMonth && bestMonth.kept > 0) rows.push({ k: HQ.bestMonth, v: `${fdFull(bestMonth.kept)} FD`, sub: `${HQ.kept} · ${monthName(Math.floor((bestMonth.m.fromDay + bestMonth.m.closedDay) / 2))}`, day: bestMonth.m.closedDay, fresh: isNew(bestMonth.m.closedDay, months.length > 1) });
  const from = olderThanNotes(w, c);
  const partial = L !== null && (L.since > c.createdDay + 1 || from !== null);
  return (
    <Card class="hqrecords" title={HQ.records} right={partial ? <span class="small muted">{HQ.recordsSince(shortDate(L!.since))}</span> : undefined}>
      {rows.length ? (
        <ul class="hqreclist">
          {rows.map((x) => (
            <li key={x.k} class={cls(x.fresh && "fresh")}>
              <span class="hqreck">
                {x.k}
                {x.fresh ? <i class="trtag new">{HQ.newMark}</i> : null}
              </span>
              <span class="hqrecv">
                <b class="num">{x.v}</b>
                <span class="small muted">
                  {x.sub}
                  {x.day !== null ? ` · ${shortDate(x.day)}` : ""}
                </span>
              </span>
              <PostcardButton make={() => recordSpec(w, c, { name: x.k, value: x.v, sub: x.sub, day: x.day, lane: x.lane })} name={`lanes-record-${x.k.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`} class="hqrecpc" />
            </li>
          ))}
        </ul>
      ) : (
        <p class="muted small">{partial ? DEVICE.recordsNone(shortDate(L!.since)) : HQ.recordsNone}</p>
      )}
      <WeeksAllThree c={c} />
    </Card>
  );
}

/** One trophy's plate: its drawn mark, its name, the day it was won or a thin bar of how far along it is. */
function Plate({ t, fresh, next, on, pick }: { t: Trophy; fresh: boolean; next: boolean; on: boolean; pick: () => void }): JSX.Element {
  const won = t.day !== null;
  return (
    <button type="button" class={cls("trplate", won ? "won" : "dim", on && "on")} aria-pressed={on} aria-label={`${t.name}: ${won ? (t.undated ? DEVICE.won : HQ.won(shortDate(t.day!))) : t.left}`} {...help("company.trophy", { arg: t.name })} onClick={pick}>
      {fresh ? <i class="trtag new">{HQ.newMark}</i> : next ? <i class="trtag next">{HQ.nextMark}</i> : null}
      <svg class="trmark" width="33" height="33" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path d={markPath(t.mark)} fill="currentColor" />
      </svg>
      <span class="trname">{t.name}</span>
      {won ? (
        <span class="trdate">{t.undated ? DEVICE.won : shortDate(t.day!)}</span>
      ) : (
        <span class="trbar" aria-hidden="true">
          <i style={{ width: `${Math.round(t.share * 100)}%` }} />
        </span>
      )}
    </button>
  );
}

/**
 * The trophy wall: sixteen plates, four across, from the first week to the first year (trophies.ts). Won ones are lit with
 * their date; the rest dim with a bar, the three furthest along marked Next. One just won that this device hasn't seen yet
 * is marked New (its moment, trophymoment.ts, is then not played: the wall has shown it). A tap shows a plate's line.
 */
function TrophyWall({ c, day }: { c: CompanyT; day: number }): JSX.Element {
  const w = S.game!.w;
  const list = trophiesOf(w, c);
  const scope = trophyScope(w, c);
  // New on this visit: won in the last day, or won and not yet seen on this device; kept for the visit once drawn.
  const [fresh] = useState(() => new Set(list.filter((t) => t.day !== null && !t.before && (day - t.day <= 1 || !trophySeen(scope, t.key))).map((t) => t.key)));
  useEffect(() => markTrophiesSeen(scope, list.filter((t) => t.day !== null).map((t) => t.key)));
  // One won while the screen is open is new too, for its day.
  const isFresh = (t: Trophy): boolean => fresh.has(t.key) || (t.day !== null && !t.before && day - t.day <= 1);
  const next = new Set(withinReach(list).map((t) => t.key));
  const [pick, setPick] = useState<string | null>(null);
  const shown = list.find((t) => t.key === pick) ?? list.find(isFresh) ?? list.find((t) => next.has(t.key)) ?? list[0]!;
  const won = list.filter((t) => t.day !== null).length;
  const from = olderThanNotes(w, c);
  return (
    <Card class="hqwall" title={HQ.trophies} right={<span class="small muted">{HQ.trophiesCount(won)}</span>}>
      <div class="trwall" role="group" aria-label={HQ.wall}>
        {list.map((t) => (
          <Plate key={t.key} t={t} fresh={isFresh(t)} next={next.has(t.key)} on={t === shown} pick={() => setPick(t.key)} />
        ))}
      </div>
      <p class="trline small" aria-live="polite">
        <b>{shown.name}</b> · {shown.line} <span class={shown.day !== null ? "good" : "muted"}>{shown.day !== null ? (shown.undated ? DEVICE.wonEarlier : HQ.won(shortDate(shown.day))) : shown.left}</span>
      </p>
      {from !== null ? <p class="small muted">{DEVICE.trophies(shortDate(from))}</p> : null}
      {shown.day !== null && !shown.undated ? <PostcardButton make={() => trophySpec(w, c, { ...shown, day: shown.day! })} name={`lanes-trophy-${shown.key}.png`} class="trpc" /> : null}
    </Card>
  );
}

/** The seasons and the market report: the market's, not the company's, so one fold at the foot. */
function MarketFold({ day, c }: { day: number; c?: CompanyT }): JSX.Element {
  const w = S.game!.w;
  const lastDay = w.metrics.days.at(-1);
  const cyc = w.feeds.cycle(day);
  const word = cyc > DEMAND_BOOM_AT ? "boom" : cyc < DEMAND_SLUMP_AT ? "slump" : "normal";
  return (
    <details class="fold mfold">
      <summary {...help("company.fold.market")}>
        <b>{HQ.market}</b>
        <span class="muted">{HQ.marketShort(`demand ${word}`, fuelPrice(w).toFixed(2))}</span>
      </summary>
      <Card title="Market report">
        <Kv
          rows={[
            ["Freight demand, nationwide", <Num class={cyc > 1.1 ? "good" : cyc < 0.9 ? "bad" : ""}>{cyc.toFixed(2)} · {word}</Num>],
            ["Average rate yesterday", <Num>{lastDay ? lastDay.avgClearedRate.toFixed(2) : "–"} FD/mi</Num>],
            ["Diesel", <Num>{fuelPrice(w).toFixed(2)} FD/gal</Num>],
            ...(c ? ([["Your hub's load-to-truck", <Num>{w.lastRatio[c.homeHub]!.toFixed(2)}</Num>]] as [string, JSX.Element][]) : []),
            ["Loads cleared yesterday", <Num>{lastDay ? `${lastDay.cleared} of ${lastDay.posted}` : "–"}</Num>],
            ["Companies in liquidation", <Num>{lastDay?.liquidating ?? 0}</Num>],
          ]}
        />
      </Card>
      <SeasonCard day={day} />
    </details>
  );
}

/** The test world's way back to the live one, and the owner's way into a test world. */
function TestWorldRow(): JSX.Element | null {
  const g = S.game!;
  return g.kind === "test" ? (
    <div class="row">
      {/* New test world lives on the title screen, not under the record (sprint 3's cheap list). */}
      {S.live ? <Btn help="company.backToLive" onClick={H.backToLive}>Back to the live world</Btn> : null}
    </div>
  ) : S.platform.owner ? (
    <>
      <div class="row">
        <Btn help="company.openTest" onClick={H.showTestMenu}>Open a test world</Btn>
      </div>
      <p class="muted small">Only you can see this. A test world is a private copy that you can pause and speed up. The live world keeps running in the meantime.</p>
    </>
  ) : null;
}

/** Where the season has rates running hottest and coldest right now. */
function SeasonCard({ day }: { day: number }): JSX.Element {
  const w = S.game!.w;
  const row = (eq: Equipment) => {
    const all = w.net.hubs.map((h, i) => ({ id: h.id, r: seasonality(w, i, eq, day).rate - 1 })).sort((a, b) => b.r - a.r);
    const fmt = (x: { id: string; r: number }) => (
      <span key={x.id}>
        {x.id} <span class={x.r >= 0 ? "good" : "bad"}>{signedPct(x.r)}</span>
      </span>
    );
    return (
      <>
        hot: {all.slice(0, 3).map((x, i) => (
          <>
            {i ? ", " : ""}
            {fmt(x)}
          </>
        ))}{" "}
        · cold: {all.slice(-2).map((x, i) => (
          <>
            {i ? ", " : ""}
            {fmt(x)}
          </>
        ))}
      </>
    );
  };
  return (
    <Card title="Seasons now">
      <p class="muted small">This shows how much the season raises or lowers rates on loads leaving each market, compared with the yearly average. Here's when produce runs in each region: {produceCalendar()}.</p>
      <Kv
        rows={[
          [TRAILER_NAME.reefer, row("reefer")],
          [TRAILER_NAME.van, row("van")],
          [TRAILER_NAME.flatbed, row("flatbed")],
        ]}
      />
    </Card>
  );
}

/** The company's authority, its safety record by area, and the policy its trucks run on. */
function RecordCard({ c }: { c: CompanyT }): JSX.Element {
  const w = S.game!.w;
  const cfg = w.cfg;
  const day = Math.floor(clockMin() / 1440);
  const th = cfg.safety.score.thresholds;
  const m = c.safety.measures;
  const area = (k: Basic, name: string): [string, JSX.Element] => {
    const alert = c.safety.alerts.includes(k);
    return [
      name,
      <Num class={alert ? "bad" : ""}>
        {m[k].toFixed(1)} of {th[k]}
        {alert ? " · alert" : ""}
      </Num>,
    ];
  };
  const a = c.authority;
  const authority =
    a.status === "active" ? (
      <>
        <span class="good">Active</span> since {dateLabel(a.since)}
      </>
    ) : a.status === "suspended" ? (
      <>
        <span class="bad">Suspended</span> until {dateLabel(a.suspendedUntil ?? day)}
      </>
    ) : feesWayBack(w, c) ? (
      <>
        <span class="bad">Revoked</span> · {HQ.closedShort}
      </>
    ) : a.barredUntil === null || a.barredUntil >= PERMANENT_BAR ? (
      <>
        <span class="bad">Revoked</span> · barred for good
      </>
    ) : (
      <>
        <span class="bad">Revoked</span> · new authority from {dateLabel(a.barredUntil)}
      </>
    );
  const claims = c.claims.filter((k) => k.until > day).length;
  const cases = w.cases.filter((k) => k.companyId === c.id && k.resolveDay > day).length;
  const history = a.record.slice(-4).reverse();
  const p = c.policy;
  const legalH = cfg.hos.drivingHoursPerDay;
  const overH = legalH + cfg.safety.hos.overHours;
  const fast = cfg.safety.speed.fastMph;
  // R18 (the director's ruling 3): an option switched on gets R6's confirm card with its season cost in the writer's
  // words; going back to Legal sets at once.
  const setPolicy = (ev?: MouseEvent) => {
    const v = (id: string) => (document.getElementById(id) as HTMLSelectElement).value;
    const next: CompliancePolicy = { hos: v("pol-hos") as CompliancePolicy["hos"], speed: v("pol-speed") as CompliancePolicy["speed"], maintenance: v("pol-maint") as CompliancePolicy["maintenance"] };
    const run = () => act({ type: "set_compliance", policy: next }, "Policy set");
    const on: { name: string; risk: string }[] = [];
    if (next.hos !== "legal" && next.hos !== p.hos) on.push(next.hos === "always" ? { name: `${overH} h every day`, risk: POLICY.confirm.hosAlways } : { name: `${overH} h on hot loads`, risk: POLICY.confirm.hosHot });
    if (next.speed !== "legal" && next.speed !== p.speed) on.push(next.speed === "always" ? { name: `${fast} mph always`, risk: POLICY.confirm.speedAlways } : { name: `${fast} mph on hot loads`, risk: POLICY.confirm.speedHot });
    // Page batch P32, item C: and, where safety.maintenance.deferredAnyDay binds, that the switch puts the week on the record.
    const weekLine = deferredConfirmLine(w, c);
    if (next.maintenance === "deferred" && p.maintenance !== "deferred") on.push({ name: "deferred maintenance", risk: weekLine ? `${POLICY.confirm.maintDeferred} ${weekLine}` : POLICY.confirm.maintDeferred });
    if (!on.length) return run();
    confirmAct({ verb: "Set", item: "this policy", costFd: null, costLine: "", does: POLICY.does(on.map((o) => o.name)), risk: on.map((o) => o.risk).join(" "), go: "Set policy", destructive: true, run }, ev);
  };
  const lineUnder = (k: "hos" | "speed" | "maintenance") =>
    k === "hos" ? POLICY.hos[p.hos] : k === "speed" ? (p.speed === "legal" ? POLICY.speed.legal(cfg.hos.avgMph) : p.speed === "hot" ? POLICY.speed.hot : POLICY.speed.always(cfg.hos.avgMph, fast)) : p.maintenance === "deferred" ? POLICY.maintDeferred : deferredWeekLine(w, c);
  return (
    <Card title="Safety and authority" need="safety" screen="company.safety">
      <Kv
        rows={[
          ["Authority", authority],
          ["Rating", <>{ratingLabel(c)}{c.safety.reviewDay !== null ? ` · review ${dateLabel(c.safety.reviewDay)}` : ""}</>],
          area("hos", "Hours of service"),
          area("unsafe", "Unsafe driving"),
          area("maintenance", "Vehicle maintenance"),
          area("crash", "Crashes per truck"),
          ["Fines and tickets paid", <Num>{fd(c.safety.finesFd)} FD{c.safety.outOfService ? ` · ${c.safety.outOfService} out-of-service order${c.safety.outOfService > 1 ? "s" : ""}` : ""}</Num>],
          ...(claims || cases ? ([["Claims", <span class="bad">{claims} on your record{cases ? ` · ${cases} under investigation` : ""}</span>]] as [string, JSX.Element][]) : []),
        ]}
      />
      {history.length ? (
        <ul class="muted small">
          {history.map((r, i) => (
            <li key={i}>
              {dateLabel(r.day)}: {truckWords(r.text)}
            </li>
          ))}
        </ul>
      ) : null}
      <NoteHead id="company.policy" title="Policy" />
      <p class="muted small">{POLICY.lead}</p>
      <div class="row">
        <Label for="pol-hos">Driving hours</Label>
        <select id="pol-hos" defaultValue={p.hos} {...help("company.policy.hours")}>
          <option value="legal">Legal: {legalH} h per day</option>
          <option value="hot">{overH} h on hot loads</option>
          <option value="always">{overH} h every day</option>
        </select>
      </div>
      <p class="muted small">{lineUnder("hos")}</p>
      <div class="row">
        <Label for="pol-speed">Speed</Label>
        <select id="pol-speed" defaultValue={p.speed} {...help("company.policy.speed")}>
          <option value="legal">Legal pace</option>
          <option value="hot">{fast} mph on hot loads</option>
          <option value="always">{fast} mph always</option>
        </select>
      </div>
      <p class="muted small">{lineUnder("speed")}</p>
      <div class="row">
        <Label for="pol-maint">Maintenance</Label>
        <select id="pol-maint" defaultValue={p.maintenance} {...help("company.policy.maint")}>
          <option value="full">Full</option>
          <option value="deferred">Deferred: {pct(1 - cfg.safety.maintenance.deferredCostMult)} cheaper, but defects build up</option>
        </select>
      </div>
      {lineUnder("maintenance") ? <p class="muted small">{lineUnder("maintenance")}</p> : null}
      <div class="row">
        <Btn primary help="company.policy.set" act="set_compliance" onClick={(ev) => setPolicy(ev)}>
          Set policy
        </Btn>
      </div>
      <p class="muted small">
        {POLICY.record} {policyOthers(w)}
      </p>
    </Card>
  );
}

function HomeCard({ c }: { c: CompanyT }): JSX.Element {
  const w = S.game!.w;
  const r = homeCrowding(w)[c.homeHub]!;
  return (
    <Kv
      rows={[
        ["Carriers based here", `${r.toFixed(2)}× its fair share by freight · ${crowdWord(r)}`],
        ["Local edge", <Num>+{(homeEdge(w, c, c.homeHub) * 100).toFixed(1)} bid-score points on loads within {w.cfg.map.nearbyRadiusMi} mi of home</Num>],
        ["Yard rent", <Num>{fd(yardPerTruck(w, c))} FD per week for each truck past your first</Num>],
      ]}
    />
  );
}

function InsuranceCard({ c }: { c: CompanyT }): JSX.Element {
  const w = S.game!.w;
  const hub = w.net.hubs[c.homeHub]!;
  const p = c.insurance;
  // One insurance figure everywhere (the director's row 4): the week's bill, as Money shows it, ahead of the policy's price.
  // Page batch P31, item C: the week's bill and its two parts as the weekly check charges them (ledger.ts insuranceAtCheck).
  const ins = insuranceAtCheck(w, c);
  const week = ins.total;
  const lessorCovers = week < 0.5 && (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  return (
    <>
      <Kv
        rows={[
          // QA item 8: the week's figure is the policy and, on what you own, physical-damage cover; say both, so it adds up.
          ["Policy", <Fig k="pay.insurance" label="Insurance"><Num>{ins.damage >= 0.5 ? `${fd(week)} FD per week: ${fd(ins.liability)} liability (${fd(p.annualPerTruck)} FD a year per insured truck) + ${fd(ins.damage)} physical damage on what you own` : `${fd(week)} FD per week of liability (${fd(p.annualPerTruck)} FD a year per insured truck)`} · renews {dateLabel(p.renewDay)}</Num></Fig>],
          ["Priced from", `your record ×${p.risk.toFixed(2)} · ${hub.id} garaging ×${p.garaging.toFixed(2)} · market ×${p.market.toFixed(2)}`],
          // Page batch P85a, item 8: lossRatio's window, as the engine keeps it (insurance.ts monthlyInsurance): a month's
          // claims and premiums each, the month running included, the oldest dropped past 12; a younger world, all of it.
          ["Insurance market", `index ×${w.insuranceMarket.index.toFixed(2)} · ${PENDING.lossRatioLine(pct(lossRatio(w)), w.insuranceMarket.premiums.length)}`],
        ]}
      />
      {lessorCovers ? <p class="muted small">Your leased truck is on the lessor's policy, so you don't pay for insurance until you own a truck.</p> : null}
      <p class="muted small">Your price is good for the year. But if you have a serious at-fault crash, or a review changes your rating, your insurer rewrites the policy right away.</p>
    </>
  );
}
