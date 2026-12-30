import type { ItemKind, World } from "@lanes/engine";
import { PLACE } from "../copy-place.js";
import { FAC_NAME, fd, TIER_NAME, TRAILER_NAME, usd } from "../format.js";
import type { LiveAction } from "../live.js";
import { truckNumber } from "../trucknos.js";

/**
 * An order in a few words that stand inside a sentence, after "Sent: " and "This order didn't go through: " (state.ts):
 * "booking Dallas to Houston for truck 1", "your 5.67/mi bid on Dallas to Houston (truck 1)". A city or a town by its name, a
 * truck by the player's number, a load by where it goes. Never a number of the world's own.
 */
export function saying(w: World, a: LiveAction): string {
  const no = (id: number): string => {
    const t = w.trucks[id - 1];
    return t ? `truck ${truckNumber(w, t)}` : "a truck";
  };
  const city = (id: string): string => w.net.hubs.find((h) => h.id === id)?.name ?? "another city";
  const lane = (x: { originPlace: number; destPlace: number } | undefined): string | null => {
    const [from, to] = [x && w.net.places[x.originPlace]?.name, x && w.net.places[x.destPlace]?.name];
    return from && to ? `${from} to ${to}` : null;
  };
  const run = (loadId: number): string | null => lane(w.loads.get(loadId));
  /** "the Dallas to Houston load", or "a load" for one that is gone. */
  const load = (loadId: number): string => {
    const x = run(loadId);
    return x ? `the ${x} load` : "a load";
  };
  const offer = (id: number): string => {
    const x = lane(w.contracts.find((k) => k.id === id));
    return x ? `the ${x} contract` : "a contract";
  };
  const who = (id: number): string => w.staff[id - 1]?.name ?? "someone";
  const box = (x: keyof typeof TRAILER_NAME): string => TRAILER_NAME[x].toLowerCase();
  const loan = (id: number): string => {
    const x = w.purchaseLoans.find((l) => l.id === id);
    return x?.truckId ? `${no(x.truckId)}'s loan` : "a loan";
  };
  switch (a.type) {
    case "join":
      return `registering ${a.name}`;
    case "place_bid": {
      const on = run(a.loadId);
      return `your ${a.rate.toFixed(2)}/mi bid${on ? ` on ${on}` : ""} (${no(a.truckId)})`;
    }
    case "cancel_bid":
      return `withdrawing ${no(a.truckId)}'s bid`;
    case "book_load":
      return `booking ${run(a.loadId) ?? "a load"} for ${no(a.truckId)}`;
    case "release_load":
      return `dropping ${load(a.loadId)}`;
    case "keep_load":
      return `keeping ${load(a.loadId)}`;
    case "reposition_truck":
      return `sending ${no(a.truckId)} empty to ${city(a.hubId)}`;
    case "send_home":
      return a.work ? `sending ${no(a.truckId)} home to work` : `sending ${no(a.truckId)} home for days off`;
    case "call_off_home":
      return `calling off ${no(a.truckId)}'s days off`;
    case "set_standing_orders":
      return a.orders.some((o) => o.kind === "broker") ? "the changes to your brokerage's terms" : "the changes to your dispatcher";
    case "buy_asset":
      return a.tractorOnly ? `ordering a ${TIER_NAME[a.tier]} tractor` : `ordering a ${TIER_NAME[a.tier]} with a ${box(a.trailer)}`;
    case "expedite_order":
      return "getting a truck delivered sooner";
    case "buy_trailer":
      return `ordering a ${box(a.trailer)} trailer`;
    case "swap_trailer":
      return `swapping ${no(a.truckId)}'s trailer at the yard`;
    case "rent_trailer":
      return `renting a ${box(a.trailer)} for ${no(a.truckId)}`;
    case "refurbish_trailer":
      return "refurbishing a trailer";
    case "scrap_truck":
      return `scrapping ${no(a.truckId)}`;
    case "scrap_trailer":
      return "scrapping a trailer";
    case "list_trailer":
      return "listing a trailer for sale";
    case "trade_in":
      return `trading in ${no(a.truckId)}`;
    case "offer_lease":
      return `offering ${no(a.truckId)} for lease at ${fd(a.weeklyFd)} FD a week`;
    case "withdraw_lease_offer":
      return "taking a lease offer down";
    case "take_lease":
      return "leasing a tractor from another carrier";
    case "list_asset_sale":
      return `putting your ${a.kind} up for sale at ${fd(a.askFd)} FD`;
    case "withdraw_asset_sale":
      return "taking a sale down";
    case "buy_asset_sale":
      return "buying from another player";
    case "rebuild_truck":
      return `rebuilding ${no(a.truckId)}`;
    case "park_truck":
      return `parking ${no(a.truckId)}`;
    case "unpark_truck":
      return `putting ${no(a.truckId)} back on the road`;
    case "list_truck":
      return `listing ${no(a.truckId)} for sale`;
    case "withdraw_listing":
      return "taking a truck off the market";
    case "buy_listing":
      return "buying a used truck";
    case "lease_truck":
      return `leasing a truck with a ${box(a.trailer)}`;
    case "return_lease":
      return `returning ${no(a.truckId)} to its lessor`;
    case "fix_defects":
      return `fixing ${no(a.truckId)}'s defects`;
    case "fit_security":
      return `fitting ${a.item === "locks" ? "locks" : `a ${a.item}`} on ${no(a.truckId)}`;
    case "borrow":
      return `borrowing ${fd(a.amountFd)} FD against ${no(a.truckId)}`;
    case "repay_loan":
      return "repaying a loan";
    case "cure_loan":
      return `catching up on ${loan(a.loanId)}`;
    case "pay_off_loan":
      return `paying off ${loan(a.loanId)}`;
    case "deposit_finance":
      return `putting ${fd(a.amountFd)} FD into the finance pool`;
    case "withdraw_finance":
      return `taking ${fd(a.amountFd)} FD out of the finance pool`;
    case "deposit_pool":
      return `putting ${fd(a.amountFd)} FD into the ${a.line} pool`;
    case "withdraw_pool":
      return `taking ${fd(a.amountFd)} FD out of the ${a.line} pool`;
    case "reserve_deposit":
      return `moving ${fd(a.fd)} FD into the Reserve`;
    case "reserve_withdraw":
      return `taking ${fd(a.fd)} FD out of the Reserve`;
    case "cash_invoice":
      return "cashing an invoice";
    case "set_pay_terms":
      return a.terms === "net" ? "getting paid on net 30" : a.terms === "quick" ? "switching to quick pay" : "signing a factoring contract";
    case "buy_facility":
      return `opening a ${FAC_NAME[a.facility].toLowerCase()} in ${city(a.hubId)}`;
    case "buy_business":
      return a.kind === "truckStop" ? "building a truck stop" : `opening a ${PLACE.kind[a.kind].toLowerCase()} in ${city(a.hubId)}`;
    case "set_shop_markup":
      return "the new price for work at your shop";
    case "set_parking_price":
      return `charging ${fd(a.fd)} FD a night for parking`;
    case "add_parking":
      return "adding parking spaces";
    case "buy_item":
      return `buying ${ITEM[a.item]}${a.truckId ? ` for ${no(a.truckId)}` : ""}`;
    case "offer_staff":
      return `offering ${who(a.staffId)} a job`;
    case "release_staff":
      return `letting ${who(a.staffId)} go`;
    case "set_staff_pay":
      return `changing ${who(a.staffId)}'s pay`;
    case "assign_driver":
      return a.truckId ? `putting ${who(a.staffId)} in ${no(a.truckId)}` : `taking ${who(a.staffId)} off their truck`;
    case "send_driver":
      return `sending ${who(a.staffId)} to ${no(a.truckId)}`;
    case "set_auto_staff":
      return a.on ? "turning auto-staff on" : "turning auto-staff off";
    case "set_compliance":
      return "the changes to your safety policy";
    case "set_night_stop":
      return a.choice === "town" ? "having your drivers stop in town at night" : "having your drivers stop on the shoulder at night";
    case "set_vetting":
      return "the change to who can haul your freight";
    case "refile_authority":
      return "filing for new authority";
    case "accept_contract":
      return `taking ${offer(a.contractId)}`;
    case "decline_contract":
      return `turning down ${offer(a.contractId)}`;
    case "accept_tender":
      return `taking ${load(a.loadId)} for ${no(a.truckId)}`;
    case "decline_tender":
      return `passing on ${load(a.loadId)}`;
    case "form_brokerage":
      return `starting ${a.name}`;
    case "transfer_capital":
      return `moving ${fd(a.fd)} FD between your companies`;
    case "post_tender":
      return `posting ${load(a.loadId)} on the board`;
    case "pass_tender":
      return `passing ${load(a.loadId)} to your brokerage`;
    case "tender_own":
      return `offering ${load(a.loadId)} to your own trucks at ${a.rate.toFixed(2)}/mi`;
    case "rebroker_load":
      return `posting ${load(a.loadId)} again at ${a.rate.toFixed(2)}/mi`;
    case "steal_load":
      return `stealing ${no(a.truckId)}'s load`;
    case "hire_crew":
      return "hiring a crew";
    case "post_bounty":
      return `posting a bounty of ${fd(a.fd)} FD`;
    case "buy_logbook_boost":
      return "buying a logbook boost";
    case "buy_fd":
      return `buying FD with ${usd(a.usd)}`;
    case "sell_fd":
      return `selling ${fd(a.fd)} FD`;
    case "offer_fd":
      return a.amountFd > 0 ? `offering ${fd(a.amountFd)} FD in the weekly buyback` : "taking back your offer in the weekly buyback";
    case "bid_auction":
      return `your ${usd(a.usd)} bid in the opening auction`;
    case "cancel_withdrawal":
      return "taking back your withdrawals";
    case "claim_airdrop_now":
      return "claiming your airdrop at half";
    case "stake_fd":
      return `staking ${fd(a.fd)} FD`;
    case "unstake_fd":
      return `unstaking ${fd(a.fd)} FD${a.instant ? " right away" : ""}`;
    case "pay_fee": {
      const what = a.file ? "filing for your authority" : a.prepayWeeks ? `paying ${a.prepayWeeks === 1 ? "a week" : `${a.prepayWeeks} weeks`} of fees ahead` : "paying the fee that's due";
      return `${what} ${a.in === "usd" ? "in dollars" : "in FD"}${a.pro ? ", with Pro" : ""}`;
    }
    case "set_fee_from_cash":
      return a.on ? "paying your fees from the company's cash" : "no longer paying your fees from the company's cash";
    case "set_pro":
      return a.on ? "switching Pro on" : "switching Pro off";
    case "standing_seen":
      return "marking your new standing as seen";
    case "wait":
      return "waiting";
    default:
      return other(a);
  }
}

/** An order of a kind this list doesn't have. (The compiler says which one is missing.) */
const other = (_: never): string => "your last order";

const ITEM: Readonly<Record<ItemKind, string>> = {
  yardSmall: "a small yard",
  yardLarge: "a large yard",
  trailerSpace: "more trailer places",
  apu: "an APU",
  aero: "an aero kit",
  tires: "premium tires",
  sleeper: "a sleeper upgrade",
  yardGate: "a gate for the yard",
  yardCameras: "cameras for the yard",
  yardLighting: "lights for the yard",
  yardGuard: "a guard for the yard",
};
