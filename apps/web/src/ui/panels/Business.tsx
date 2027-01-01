import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { assetPriceUsd, businessesOf, companyAccount, dayOf, hubOpen, hubTheftRisk, inCloseWindow, itemPriceFd, lotOf, openAssetSales, priceIndex, siteBusiness, siteHub, sitePriceFd, tokenLive, trailersOf, yardTrucks, type Business as Biz, type BusinessKind, type Company, type HubBusinessKind, type Truck, type TruckStopSite, type World } from "@lanes/engine";
import { cls, fd, fdFull, pct, TIER_NAME, usd } from "../../format.js";
import { act, bumpData, me, myTrucks, S, truckNo, useData } from "../../state.js";
import { Btn, Card, Kv, Num, Panel } from "../bits.js";
import { CLOSED, CONFIRM, SECURITY } from "../../copy.js";
import { confirmAct } from "../Confirm.js";
import { item as itemLines } from "../../confirmspecs.js";
import { inFirstMonth } from "../../figures.js";
import { isHuman } from "../../game.js";
import { PENDING } from "../../copy-pending.js";
import { PLACE } from "../../copy-place.js";
import { businessCost, businessCount, modRows, yardOptions, yardStep, type ModRow, type YardStep } from "../../yardstep.js";
import { atHome, PlaceStage } from "../PlaceStage.js";
import { Window } from "../Window.js";
import { ProgressBar } from "./Rolling.js";
import { help } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { assetUsdShut } from "../../usdroom.js";

const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);

const KIND_NAME: Record<BusinessKind, string> = PLACE.kind;
/** The painting each kind of place is shown by. */
const KIND_WINDOW: Record<BusinessKind, string> = { shop: "plan-repair", fuelStation: "plan-restarea", truckStop: "truckstop", dealership: "dealer", fence: "blt-fence", chopShop: "blt-chop-in" };

/** The market a site is nearest (the engine's siteHub): its label's city, and the city whose rules it keeps. */
const nearestHub = siteHub;

/** A site's road and the market it is nearest, for a label. */
export function siteLabel(s: TruckStopSite): string {
  const w = S.game!.w;
  const road = w.net.roads.edges[s.edge]?.label ?? "Interstate";
  return `${road} near ${w.net.hubs[nearestHub(w, s)]!.name}`;
}

const where = (b: Biz): string => {
  const w = S.game!.w;
  if (b.site) {
    const s = w.sites[b.site - 1];
    return s ? siteLabel(s) : "an interstate";
  }
  return w.net.hubs[b.hub]?.name ?? "?";
};

const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
/** The farming season's dollar window, outside the first month (R4). */
const usdOpen = (w: World, c: Company): boolean => !tokenLive(w) && w.cfg.token.catalogue.usdWindow.enabled && !inFirstMonth(w, c);

/** The company's place: its picture, the yard's next step, the upgrades by truck, what it owns and the places to own. */
export function Business(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const cat = w.cfg.token.catalogue;
  const mine = businessesOf(w, c.id);
  return (
    <Panel title="Business" screen="business">
      <PlaceStage c={c} />
      <PlaceKey c={c} />
      {cat.enabled ? <NextStepCard c={c} /> : null}
      {cat.enabled ? <UpgradesCard c={c} /> : null}
      {mine.map((b) => (
        <YourBusiness key={b.id} b={b} />
      ))}
      {w.cfg.businesses.enabled ? <PlacesCard c={c} /> : null}
      {w.cfg.assets.enabled ? <SalesCard /> : null}
      <SmallPrint c={c} />
    </Panel>
  );
}

/** The picture's key in one line: who is home, who is out, the places free and the spare trailers. */
function PlaceKey({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const all = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const home = all.filter((t) => atHome(c, t)).length;
  const spares = trailersOf(w, c.id).filter((tr) => tr.lease === "owned" && tr.status !== "hooked" && tr.status !== "gone").length;
  const bits = [PLACE.home(home), PLACE.out(all.length - home)];
  if (c.yard !== "none") bits.push(PLACE.free(Math.max(0, yardTrucks(w, c) - all.length)));
  if (c.yard !== "none" && w.cfg.assets.enabled) bits.push(PLACE.spares(spares));
  return (
    <p class="placekey small">
      {bits.map((b, i) => (
        <span key={i}>{b}</span>
      ))}
      {c.yard === "none" ? <span class="muted">{PLACE.noYardKey}</span> : null}
    </p>
  );
}

const buyYard = (s: YardStep, ev: MouseEvent): void => {
  const w = S.game!.w;
  const n = w.cfg.assets.yard.spacePerPurchase;
  const what = s.item === "yardSmall" ? "a small yard" : s.item === "yardLarge" ? "a large yard" : `${n} more trailer places`;
  const done = s.item === "yardSmall" ? "Yard bought" : s.item === "yardLarge" ? "Large yard bought" : `Room for ${n} more trailers`;
  confirmAct(
    {
      verb: s.item === "trailerSpace" ? "Add" : "Buy",
      item: what,
      costFd: s.totalFd,
      does: s.item === "trailerSpace" ? CONFIRM.space(n) : CONFIRM.yard(s.trucks![1], fd(s.bondHeldFd)),
      risk: null,
      run: () => act({ type: "buy_item", item: s.item, pay: "fd" }, done),
    },
    ev,
  );
};

/** The yard's next step: what it brings this company, what it costs in all, how far the cash is from it, one button. */
function NextStepCard({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const a = w.cfg.assets;
  const step = yardStep(w, c);
  const others = yardOptions(w, c).filter((x) => x.item !== step?.item);
  const n = a.yard.spacePerPurchase;
  const name = (x: YardStep) => (x.item === "trailerSpace" ? PLACE.name.trailerSpace(n) : PLACE.name[x.item]);
  const go = (x: YardStep) => (x.item === "trailerSpace" ? PLACE.buy.trailerSpace(n) : PLACE.buy[x.item]);
  const selling = openAssetSales(w).find((x) => x.kind === "yard" && x.sellerId === c.id);
  const sell =
    a.enabled && c.yard !== "none" ? (
      selling ? (
        <p class="small muted">{PLACE.sellUp(fd(selling.askFd))}</p>
      ) : (
        <div class="row">
          <label class="small" for="yard-ask">
            {PLACE.sellYard(w.net.hubs[c.homeHub]!.name)}
          </label>
          <input type="number" id="yard-ask" step="1000" min="1" defaultValue={String(Math.round(itemPriceFd(w, c.yard === "large" ? "yardLarge" : "yardSmall") * 0.8))} aria-label="Asking price for the yard" {...help("business.yardAsk")} />
          <Btn act="list_asset_sale" sm help="business.sellYard" onClick={() => act({ type: "list_asset_sale", kind: "yard", refId: c.id, askFd: num("yard-ask") }, "Your yard is for sale to carriers at your home hub")}>
            {PLACE.sellGo}
          </Btn>
        </div>
      )
    ) : null;
  const fold =
    others.length || sell ? (
      <details class="fold cockfold">
        <summary class="tap40" {...help("business.otherYard")}>{PLACE.otherYard}</summary>
        {others.map((x) => (
          <div class="row nyother" key={x.item}>
            <span>
              {name(x)} · <Num>{fdFull(x.totalFd)} FD</Num>
            </span>
            <Btn sm disabled={x.shortFd > 0} help="business.yardOther" act="buy_item" shut={x.shortFd > 0 ? `${SHUT.cash} ${PLACE.short(fdFull(x.shortFd))}.` : null} onClick={(ev) => buyYard(x, ev)}>
              {x.shortFd > 0 ? PLACE.short(fdFull(x.shortFd)) : go(x)}
            </Btn>
          </div>
        ))}
        {sell}
      </details>
    ) : null;
  if (!step)
    return (
      <Card class="nextyard" title={PLACE.next}>
        <p>{PLACE.done(yardTrucks(w, c), a.enabled ? a.yard.large.trailers + c.trailerSpaces * n : 0)}</p>
        {fold}
      </Card>
    );
  const share = step.totalFd > 0 ? Math.max(0, step.cashFd) / step.totalFd : 1;
  return (
    <Card class="nextyard" title={PLACE.next}>
      <div class="nyhead">
        <b class="nyname">{name(step)}</b>
        <span class="nyfig">{fdFull(step.totalFd)} FD</span>
      </div>
      <div class="nybrings">
        {step.trucks ? (
          <div class="nytile">
            <b>{step.trucks[1]}</b>
            <span>{PLACE.runTrucks}</span>
            <i>{PLACE.now(step.trucks[0])}</i>
          </div>
        ) : null}
        {step.trailers ? (
          <div class="nytile">
            <b>{step.trailers[1]}</b>
            <span>{PLACE.keepTrailers}</span>
            <i>{PLACE.now(step.trailers[0])}</i>
          </div>
        ) : null}
        {step.item === "yardSmall" && a.enabled ? (
          <div class="nytile">
            <b class="nyword">{PLACE.dropSwap}</b>
            <span>{PLACE.dropSwapSub}</span>
          </div>
        ) : null}
      </div>
      <ul class="nyparts small">
        <li>
          <span>
            {PLACE.price} <i>{PLACE.priceSub}</i>
          </span>
          <Num>{fdFull(step.priceFd)}</Num>
        </li>
        {step.taxFd > 0.5 ? (
          <li>
            <span>{PLACE.tax(pct(w.cfg.costs.salesTax.pct))}</span>
            <Num>{fdFull(step.taxFd)}</Num>
          </li>
        ) : null}
        {step.bondFd > 0.5 ? (
          <li>
            <span>
              {PLACE.bond} <i>{step.item === "yardLarge" && c.yardBondFd > 0 ? PLACE.bondSubLarge(fdFull(c.yardBondFd)) : PLACE.bondSub}</i>
            </span>
            <Num>{fdFull(step.bondFd)}</Num>
          </li>
        ) : null}
      </ul>
      <div class="nyreach">
        <ProgressBar share={share} label={PLACE.have(fdFull(step.cashFd))} />
        <p class="small">
          <span>{PLACE.have(fdFull(step.cashFd))}</span>
          {step.shortFd > 0 ? <span>{pct(share)}</span> : <b class="good">{PLACE.ready}</b>}
        </p>
      </div>
      <Btn primary disabled={step.shortFd > 0} help="business.yardNext" act="buy_item" shut={step.shortFd > 0 ? `${SHUT.cash} ${PLACE.short(fdFull(step.shortFd))}.` : null} onClick={(ev) => buyYard(step, ev)}>
        {step.shortFd > 0 ? PLACE.short(fdFull(step.shortFd)) : go(step)}
      </Btn>
      {fold}
    </Card>
  );
}

/** The four upgrades for one truck at a time: what each saves a week at that truck's miles and when it has paid for itself. */
function UpgradesCard({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const [pick, setPick] = useState<number | null>(null);
  const owned = myTrucks().filter((t) => t.lease === "owned" && t.status !== "retired" && !(t.lessorId !== 0 && t.lessorId !== c.id));
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const rows = useMemo(() => new Map(owned.map((t) => [t.id, modRows(w, c, t)])), [owned.map((t) => `${t.id}:${Object.keys(t.mods).join()}`).join(), day]);
  // The truck shown first: the one whose next upgrade pays back soonest.
  const soonest = (t: Truck): number => rows.get(t.id)?.find((r) => !r.fitted)?.weeks ?? 1e9;
  const best = owned.slice().sort((a, b) => soonest(a) - soonest(b))[0];
  const t = owned.find((x) => x.id === pick) ?? best;
  if (!t)
    return myTrucks().length ? (
      <Card title={PLACE.upgrades}>
        <p class="small muted">{PLACE.upgradesNone}</p>
      </Card>
    ) : null;
  const list = rows.get(t.id) ?? modRows(w, c, t);
  const own = list[0]?.ownRecord ?? false;
  const mi = fdFull(list[0]?.perWeekMi ?? 0);
  const cash = cashOf(w, c);
  return (
    <Card class="upgrades" title={PLACE.upgrades}>
      {owned.length > 1 ? (
        <div class="row upchips" role="group" aria-label="Truck">
          {owned.map((x) => (
            <Btn key={x.id} sm on={x.id === t.id} help="business.upTruck" helpArg={`Truck ${truckNo(x.id)}`} onClick={() => setPick(x.id)}>
              Truck {truckNo(x.id)}
            </Btn>
          ))}
        </div>
      ) : null}
      <p class="small muted">
        Truck {truckNo(t.id)} · {TIER_NAME[t.tier]}. {own ? PLACE.basisOwn(mi) : PLACE.basisUsual(mi)}
      </p>
      {list.every((r) => r.fitted || r.weeks === null || r.weeks > 52) && list.some((r) => !r.fitted) ? <p class="small warn">{PLACE.noneInYear}</p> : null}
      <ul class="modlist">
        {list.map((r) => (
          <ModLine key={r.mod} r={r} t={t} c={c} cash={cash} />
        ))}
      </ul>
    </Card>
  );
}

function ModLine({ r, t, c, cash }: { r: ModRow; t: Truck; c: Company; cash: number }): JSX.Element {
  const w = S.game!.w;
  const name = PLACE.mod[r.mod];
  const pay = r.weeks === null ? PLACE.paybackNone : r.weeks > 52 ? PLACE.paybackLong(r.weeks) : PLACE.payback(r.weeks);
  return (
    <li class={cls("modline", r.fitted && "fitted", r.weeks !== null && r.weeks > 52 && "slow")}>
      <span class="modname">
        <b>{name}</b>
        <i>{PLACE.modDoes[r.mod]}</i>
      </span>
      <span class="modfig">
        <b>{r.weeks === null ? "—" : PLACE.saves(fdFull(r.perWeekFd))}</b>
        <i>{pay}</i>
      </span>
      {r.fitted ? (
        <span class="modok">{PLACE.fitted}</span>
      ) : (
        <Btn act="buy_item" sm disabled={cash < r.priceFd} help="business.fit" shut={`${SHUT.cash} ${PLACE.short(fd(r.priceFd - cash))}.`} onClick={(ev) => confirmAct({ verb: "Fit", item: `${name.toLowerCase()} to truck ${truckNo(t.id)}`, costFd: r.priceFd, ...itemLines(w, c, r.mod, t, truckNo(t.id), r.priceFd), run: () => act({ type: "buy_item", item: r.mod, pay: "fd", truckId: t.id }, `${name} fitted to truck ${truckNo(t.id)}`) }, ev)}>
          {cash < r.priceFd ? PLACE.short(fd(r.priceFd - cash)) : PLACE.fit(fd(r.priceFd))}
        </Btn>
      )}
    </li>
  );
}

/**
 * The businesses as places: what each costs, what it earns from, how many stand in the city picked and how many are people's.
 * A city the map hasn't opened yet (freight.openMap) stays in the picker, marked, so its sites can still be looked at;
 * nothing opens there, in town or on the interstates near it, so its Open and Build buttons are shut and say why, with
 * what opens a city.
 */
function PlacesCard({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const biz = w.cfg.businesses;
  const mine = businessesOf(w, c.id);
  const atCap = mine.length >= biz.maxPerCompany;
  // What shuts every Open and Build: the season close (businesses.ts), then the company's cap.
  const lock = inCloseWindow(w) ? PLACE.seasonClose : atCap ? PLACE.atCap(biz.maxPerCompany) : null;
  const cash = cashOf(w, c);
  const sel = S.selSite !== null ? (w.sites[S.selSite - 1] ?? null) : null;
  const [city, setCity] = useState<number>(sel ? nearestHub(w, sel) : c.homeHub);
  // A site tapped on the map: its city, and the card scrolled to it.
  useEffect(() => {
    if (!sel) return;
    setCity(nearestHub(w, sel));
    const id = setTimeout(() => document.getElementById("site-sel")?.scrollIntoView({ block: "center" }), 60);
    return () => clearTimeout(id);
  }, [S.selSite]);
  const hub = w.net.hubs[city]!;
  const closed = !hubOpen(w, city);
  const hubs = useMemo(() => w.net.hubs.map((h, i) => ({ h, i })).sort((a, b) => a.h.name.localeCompare(b.h.name)), [w.net.hubs.length]);
  const near = useMemo(() => w.sites.map((s) => nearestHub(w, s)), [w.sites.length]);
  const assetDollars = usdOpen(w, c) && w.cfg.token.catalogue.usdWindow.assets.enabled;
  const kinds: HubBusinessKind[] = [...(["shop", "fuelStation"] as const), ...(w.cfg.assets.enabled ? (["dealership"] as const) : []), ...(w.cfg.robbery.enabled && w.cfg.robbery.backLot.enabled ? (["fence", "chopShop"] as const) : [])];
  const K = biz.kinds;
  const bl = w.cfg.robbery.backLot;
  const earns: Record<HubBusinessKind, () => string> = {
    shop: () => PLACE.earns.shop(pct(K.shop.partsShare)),
    fuelStation: () => PLACE.earns.fuelStation(pct(K.fuelStation.marginPct)),
    dealership: () => PLACE.earns.dealership(pct(K.dealership.wholesaleShare), K.dealership.deliveryDays),
    fence: () => PLACE.earns.fence(pct(bl.fenceMarkup)),
    chopShop: () => PLACE.earns.chopShop(pct(bl.chopPartsYield)),
  };
  const sites = w.sites.filter((_, i) => near[i] === city);
  const built = sites.filter((s) => siteBusiness(w, s));
  const yours = built.filter((s) => siteBusiness(w, s)!.ownerId === c.id).length;
  const people = built.filter((s) => {
    const o = w.companies[siteBusiness(w, s)!.ownerId - 1];
    return o && o.id !== c.id ? isHuman(o) : false;
  }).length;
  const forSale = sites.filter((s) => s.open && s.businessId === 0).sort((a, b) => b.traffic - a.traffic || a.id - b.id);
  const listed = [...(sel && near[sel.id - 1] === city ? [sel] : []), ...sites.filter((s) => s.id !== sel?.id).sort((a, b) => Number(!!siteBusiness(w, a)) - Number(!!siteBusiness(w, b)) || b.traffic - a.traffic)].slice(0, 6);
  const tsFrom = forSale.length ? Math.min(...forSale.map((s) => businessCost(w, "truckStop", sitePriceFd(w, s)).totalFd)) : null;
  return (
    <Card class="places" title={PLACE.places} right={<span class="small muted">{PLACE.owned(mine.length, biz.maxPerCompany)}</span>}>
      <label class="placecity">
        <span>{PLACE.inCity}</span>
        <select value={String(city)} {...help("business.city")} onChange={(ev) => setCity(Number((ev.currentTarget as HTMLSelectElement).value))}>
          {hubs.map(({ h, i }) => (
            <option key={h.id} value={String(i)}>
              {hubOpen(w, i) ? h.name : CLOSED.option(h.name)}
            </option>
          ))}
        </select>
      </label>
      {closed ? (
        <p class="small muted placeclosed">
          {CLOSED.noBusiness(hub.name)} {CLOSED.opens}
        </p>
      ) : null}
      <div class="biztiles">
        {kinds.map((k) => {
          const spec = K[k];
          const cost = businessCost(w, k);
          const n = businessCount(w, city, k, isHuman, c.id);
          const short = cost.totalFd - cash;
          const why = lock ?? (closed ? CLOSED.shut : n.room === 0 ? PLACE.full(hub.name) : short > 0 ? PLACE.short(fdFull(short)) : null);
          return (
            <div class="biztile" key={k}>
              <Window name={KIND_WINDOW[k]} fallback="yard" still class="bizwin" />
              <div class="bizbody">
                <div class="bizhead">
                  <b>{KIND_NAME[k]}</b>
                  <Num class="bizfig">{fd(cost.totalFd)}</Num>
                </div>
                <p class="small">{earns[k]()}</p>
                <p class="small bizcount">
                  <b>{PLACE.here(n.n, spec.perHub)}</b>
                  {n.people || n.yours ? ` · ${PLACE.people(n.people, n.yours)}` : null}
                </p>
                <details class="fold bizcost">
                  <summary class="small" {...help("business.costs")}>{PLACE.upkeep(fdFull(spec.upkeepPerWeekFd))}</summary>
                  <p class="small muted">{PLACE.costParts(fdFull(cost.priceFd), fdFull(cost.taxFd), fdFull(cost.bondFd))}</p>
                </details>
                <div class="row">
                  <Btn act="buy_business"
                    disabled={why !== null}
                    help={k === "fence" || k === "chopShop" ? "business.openNow" : "business.open"}
                    helpArg={hub.name}
                    shut={closed && lock === null ? CLOSED.shutWhy(hub.name) : why}
                    onClick={(ev) =>
                      k === "fence" || k === "chopShop"
                        ? act({ type: "buy_business", kind: k, hubId: hub.id }, `${KIND_NAME[k]} open at ${hub.name}`)
                        : confirmAct({ verb: "Open", item: `a ${KIND_NAME[k].toLowerCase()} at ${hub.name}`, costFd: cost.totalFd, does: CONFIRM.business(KIND_NAME[k].toLowerCase(), hub.name, fd(spec.bondFd)), risk: CONFIRM.upkeepRisk(fd(spec.upkeepPerWeekFd)), run: () => act({ type: "buy_business", kind: k, hubId: hub.id }, `${KIND_NAME[k]} open at ${hub.name}`) }, ev)
                    }
                  >
                    {why ?? PLACE.openAt(hub.name)}
                  </Btn>
                  {assetDollars && n.room > 0 && !closed ? (
                    <Btn act="buy_business" sm disabled={lock !== null || cash < spec.bondFd || c.usd.wallet < assetPriceUsd(w, cost.priceFd) || assetUsdShut(w, c, cost.priceFd) !== null} help="business.openUsd" helpArg={hub.name} shut={lock ?? assetUsdShut(w, c, cost.priceFd) ?? SHUT.cash} onClick={() => act({ type: "buy_business", kind: k, hubId: hub.id, pay: "usd" }, `${KIND_NAME[k]} open at ${hub.name}, paid in dollars`)}>
                      {PENDING.orUsd(usd(assetPriceUsd(w, cost.priceFd)))} (the bond in FD)
                    </Btn>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
        <div class="biztile">
          <Window name={KIND_WINDOW.truckStop} fallback="yard" still class="bizwin" />
          <div class="bizbody">
            <div class="bizhead">
              <b>{KIND_NAME.truckStop}</b>
              {tsFrom !== null ? <Num class="bizfig">{PLACE.from(fd(tsFrom))}</Num> : null}
            </div>
            <p class="small">{PLACE.earns.truckStop(pct(K.truckStop.fuelMarginPct))}</p>
            <p class="small bizcount">
              <b>{sites.length ? PLACE.sitesNear(sites.length, built.length, people, yours) : PLACE.sitesNone(hub.name)}</b>
            </p>
            <p class="small muted">{PLACE.mapTip}</p>
          </div>
        </div>
      </div>
      {listed.length ? (
        <details class="fold cockfold sitesfold" open={!!sel} key={`${city}:${sel?.id ?? 0}`}>
          <summary class="tap40" {...help("business.sites")}>{PLACE.pickSite}</summary>
          {listed.map((s) => (
            <SiteRow key={s.id} s={s} focus={s.id === sel?.id} lock={lock} cash={cash} dollars={assetDollars} />
          ))}
        </details>
      ) : null}
    </Card>
  );
}

/** A site and what it takes to build there; near a city the map hasn't opened (freight.openMap) its Build is shut and says why. */
function SiteRow({ s, focus, lock, cash, dollars }: { s: TruckStopSite; focus: boolean; lock: string | null; cash: number; dollars: boolean }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const k = w.cfg.businesses.kinds.truckStop;
  const stop = siteBusiness(w, s);
  const cost = businessCost(w, "truckStop", sitePriceFd(w, s));
  const owner = stop ? w.companies[stop.ownerId - 1] : null;
  const short = cost.totalFd - cash;
  const city = siteHub(w, s);
  const closed = !hubOpen(w, city);
  const why = lock ?? (closed ? CLOSED.shut : short > 0 ? PLACE.short(fdFull(short)) : null);
  return (
    <div class={cls("siterow", focus && "sel")} id={focus ? "site-sel" : undefined}>
      <div class="sitehead">
        <b>{siteLabel(s)}</b>
        {!stop && s.open ? <Num>{fd(cost.totalFd)}</Num> : null}
      </div>
      <p class="small muted">
        {PLACE.siteTraffic(Math.round(s.traffic * 100))} · {PLACE.siteSpaces(s.spaces, s.parked)} · {SECURITY.label} {SECURITY.name[SECURITY.band(s.theftRisk)].toLowerCase()}
        {stop ? ` · ${PLACE.siteOwned(owner?.name ?? "?", fd(stop.parkingFd))}` : !s.open ? ` · ${PLACE.siteClosed}` : ""}
      </p>
      {!stop && s.open ? (
        <div class="row">
          <Btn act="buy_business" sm primary={focus} disabled={why !== null} help="business.build" shut={lock ?? (closed ? CLOSED.shutWhy(w.net.hubs[city]!.name) : `${SHUT.cash} ${PLACE.short(fdFull(short))}.`)} onClick={(ev) => confirmAct({ verb: "Build", item: "a truck stop", costFd: cost.totalFd, does: CONFIRM.business("truck stop", siteLabel(s), fd(k.bondFd)), risk: CONFIRM.upkeepRisk(fd(k.upkeepPerWeekFd)), run: () => act({ type: "buy_business", kind: "truckStop", siteId: s.id }, "Your truck stop is open: fuel, shop and parking") }, ev)}>
            {why ?? PLACE.build(fd(cost.totalFd))}
          </Btn>
          {dollars && !closed ? (
            <Btn act="buy_business" sm disabled={lock !== null || cash < k.bondFd || c.usd.wallet < assetPriceUsd(w, cost.priceFd) || assetUsdShut(w, c, cost.priceFd) !== null} help="business.buildUsd" shut={lock ?? assetUsdShut(w, c, cost.priceFd) ?? SHUT.cash} onClick={() => act({ type: "buy_business", kind: "truckStop", siteId: s.id, pay: "usd" }, "Your truck stop is open, paid in dollars: fuel, shop and parking")}>
              {PENDING.orUsd(usd(assetPriceUsd(w, cost.priceFd)))} (the bond in FD)
            </Btn>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** One of the company's businesses: its takings against what it cost as a picture, and its one or two controls, large. */
function YourBusiness({ b }: { b: Biz }): JSX.Element {
  const w = S.game!.w;
  const cat = w.cfg.token.catalogue;
  const biz = w.cfg.businesses;
  const spec = biz.kinds[b.kind];
  const site = b.site ? w.sites[b.site - 1] : undefined;
  const p = biz.parking;
  const addPrice = p.spacesPerPurchase * p.spacePriceFd * (cat.enabled ? priceIndex(w) : 1);
  const cash = cashOf(w, me());
  // What it has taken in after its upkeep: its running result with the purchase put back (businesses.ts netFd).
  const taken = b.netFd + b.purchaseFd;
  const weeks = (dayOf(w.t, w.cfg) - b.boughtDay) / 7;
  const range = "markupRange" in spec ? (spec.markupRange as readonly [number, number]) : null;
  const [mk, setMk] = useState(b.markup);
  const [park, setPark] = useState(b.parkingFd);
  const label = PLACE.takings(fdFull(Math.max(0, taken)), fdFull(b.purchaseFd));
  return (
    <Card class="mybiz" title={`${KIND_NAME[b.kind]} · ${where(b)}`}>
      <div class="mybizpic">
        <Window name={KIND_WINDOW[b.kind]} fallback="yard" still class="bizwin" />
        <div class="mybizfig">
          <b class={b.netFd >= 0 ? "good" : ""}>{b.netFd >= 0 ? PLACE.paidFor(fdFull(b.netFd)) : label}</b>
          <ProgressBar share={b.purchaseFd > 0 ? taken / b.purchaseFd : 1} tone={b.netFd >= 0 ? "var(--good)" : undefined} label={label} />
          <i class="small muted">{weeks >= 1 ? PLACE.perWeek(fdFull(taken / weeks)) : PLACE.firstWeek}</i>
        </div>
      </div>
      {range && b.kind !== "truckStop" ? (
        <div class="bigctl">
          <label for={`mk-${b.id}`}>
            <span>{b.kind === "dealership" ? PLACE.sellNew : PLACE.workPrice}</span> <b>{PLACE.xList(mk.toFixed(2))}</b>
          </label>
          <div class="row">
            <input type="range" id={`mk-${b.id}`} min={String(range[0])} max={String(range[1])} step="0.01" value={String(mk)} {...help("business.markup")} onInput={(ev) => setMk(Number((ev.currentTarget as HTMLInputElement).value))} />
            <Btn act="set_shop_markup" disabled={Math.abs(mk - b.markup) < 0.005} help="business.markupSet" shut={SHUT.unchanged} onClick={() => act({ type: "set_shop_markup", businessId: b.id, markup: mk }, "Prices set")}>
              {PLACE.setIt}
            </Btn>
          </div>
        </div>
      ) : null}
      {b.kind === "truckStop" ? (
        <div class="bigctl">
          <label for={`pk-${b.id}`}>
            <span>{PLACE.parkingPrice}</span> <b>{fdFull(park)} FD</b>
          </label>
          <div class="row">
            <input type="range" id={`pk-${b.id}`} min={String(p.priceRange[0])} max={String(p.priceRange[1])} step="1" value={String(park)} {...help("business.parking")} onInput={(ev) => setPark(Number((ev.currentTarget as HTMLInputElement).value))} />
            <Btn act="set_parking_price" disabled={Math.abs(park - b.parkingFd) < 0.5} help="business.parkingSet" shut={SHUT.unchanged} onClick={() => act({ type: "set_parking_price", businessId: b.id, fd: park }, "Parking price set")}>
              {PLACE.setIt}
            </Btn>
          </div>
        </div>
      ) : null}
      <details class="fold cockfold">
        <summary class="tap40" {...help("business.more")}>{PLACE.more}</summary>
        <Kv
          rows={[
            ["Bond", <Num>{fd(b.bondFd)} FD</Num>],
            ...(site ? ([["Parking", <Num>{site.parked}/{site.spaces} tonight · {fd(b.parkingFd)} per night</Num>], [SECURITY.here, <Num>{SECURITY.name[SECURITY.band(site.theftRisk)]}</Num>]] as [string, JSX.Element][]) : []),
            ...(b.hub >= 0 ? ([[SECURITY.atHub, <Num>{SECURITY.name[SECURITY.band(hubTheftRisk(w, b.hub))]}</Num>]] as [string, JSX.Element][]) : []),
            ...(b.kind === "dealership"
              ? ([
                  ["Tractors in stock", <Num>{b.stock.tractor.workhorse} Workhorse · {b.stock.tractor.highwayPro} HighwayPro · {b.stock.tractor.flagship} Flagship</Num>],
                  ["Trailers in stock", <Num>{b.stock.trailer.van} van · {b.stock.trailer.reefer} reefer · {b.stock.trailer.flatbed} flatbed</Num>],
                  ["Sold last month", <Num>{b.soldLastMonth} · this month {b.soldMonth}</Num>],
                  ["Used lot", <Num>{lotOf(w, b).length} of {biz.kinds.dealership.lotMax}</Num>],
                ] as [string, JSX.Element][])
              : []),
          ]}
        />
        {b.kind === "truckStop" ? (
          <div class="row">
            <Btn act="add_parking" sm disabled={cash < addPrice} help="business.addSpaces" shut={SHUT.cash} onClick={() => act({ type: "add_parking", businessId: b.id }, `${p.spacesPerPurchase} spaces added`)}>
              {PLACE.addSpaces(p.spacesPerPurchase, fd(addPrice))}
            </Btn>
            {site ? (
              <Btn
                sm
                ghost
                help="business.showMap"
                onClick={() => {
                  S.selSite = site.id;
                  bumpData();
                }}
              >
                {PLACE.showMap}
              </Btn>
            ) : null}
          </div>
        ) : null}
        {w.cfg.assets.enabled ? <SellRow b={b} /> : null}
      </details>
    </Card>
  );
}

/** Assets, resale: put one of your businesses up for sale to another player, or take it down. */
function SellRow({ b }: { b: Biz }): JSX.Element {
  const w = S.game!.w;
  const sale = openAssetSales(w).find((x) => x.kind === "business" && x.refId === b.id);
  if (sale)
    return (
      <div class="row">
        <span class="muted small">For sale at {fd(sale.askFd)} FD</span>
        <Btn act="withdraw_asset_sale" sm ghost help="business.takeDown" onClick={() => act({ type: "withdraw_asset_sale", saleId: sale.id }, "Taken off the market")}>
          Take it down
        </Btn>
      </div>
    );
  return (
    <div class="row">
      <input type="number" id={`sell-${b.id}`} step="1000" min="1" defaultValue={String(Math.round(b.purchaseFd * 0.9))} aria-label="Asking price" {...help("business.sellAsk")} />
      <Btn act="list_asset_sale" sm help="business.sell" onClick={() => act({ type: "list_asset_sale", kind: "business", refId: b.id, askFd: num(`sell-${b.id}`) }, "It's for sale. You get your bond back when it sells.")}>
        Sell to a player
      </Btn>
    </div>
  );
}

/** Assets, resale: businesses, facilities and yards other players are selling, in a fold. */
function SalesCard(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const sales = openAssetSales(w).filter((x) => x.sellerId !== c.id).slice(0, 10);
  const label = (x: (typeof sales)[number]): string => {
    if (x.kind === "business") {
      const b = w.businesses[x.refId - 1]!;
      return `${KIND_NAME[b.kind]} · ${where(b)} · bond ${fd(b.bondFd)} · result so far ${fd(b.netFd)}`;
    }
    if (x.kind === "facility") {
      const f = w.facilities[x.refId - 1]!;
      return `${f.type} · ${w.net.hubs[f.hub]?.name ?? "?"}`;
    }
    const s = w.companies[x.sellerId - 1]!;
    return `${s.yard} yard · ${w.net.hubs[s.homeHub]?.name ?? "?"} (for a carrier at that hub)`;
  };
  return (
    <details class="fold cockfold salesfold">
      <summary class="tap40" {...help("business.sales")}>
        {PLACE.forSale} · {sales.length}
      </summary>
      <p class="muted small">Every business comes with a bond. The seller gets theirs back, and you put in your own. A yard stays at its hub.</p>
      {sales.length ? (
        sales.map((x) => (
          <div class="row" key={x.id}>
            <span>
              {label(x)} · asking <Num>{fd(x.askFd)}</Num>
            </span>
            <Btn act="buy_asset_sale" sm help="business.buySale" onClick={() => act({ type: "buy_asset_sale", saleId: x.id }, "Bought from another player")}>
              Buy
            </Btn>
          </div>
        ))
      ) : (
        <p class="muted">Nothing is for sale right now.</p>
      )}
    </details>
  );
}

/** The rules behind every price on the screen, in the small print. */
function SmallPrint({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const cat = w.cfg.token.catalogue;
  const sp = cat.split;
  const tax = w.cfg.costs.salesTax;
  return (
    <details class="fold cockfold smallprint">
      <summary class="tap40" {...help("business.smallPrint")}>{PLACE.smallPrint}</summary>
      <p class="small muted">
        {cat.enabled ? `${PLACE.printIndex(priceIndex(w).toFixed(2))} ${PLACE.printSplit(pct(sp.burn), pct(sp.treasury), pct(sp.reserve))} ` : ""}
        {tax.enabled ? `${PLACE.printTax(pct(tax.pct))} ` : ""}
        {PLACE.printBond} {cat.enabled ? `${PLACE.printYard(cat.trucksWithoutYard)} ` : ""}
        {w.cfg.businesses.enabled ? PLACE.printCap(w.cfg.businesses.maxPerCompany) : ""}
        {usdOpen(w, c) ? ` ${PLACE.printUsd(cat.usdWindow.premium, usd(cat.usdWindow.capUsdPerMc))}` : ""}
      </p>
    </details>
  );
}
