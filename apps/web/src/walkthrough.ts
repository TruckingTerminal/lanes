/**
 * The walkthrough (Jeff, 2026-11-01): Julia, the dispatcher-trainer, walks a new player from one leased truck to a
 * fleet. A checklist that reads the world: each step is done when the company's own state says so, nothing is saved,
 * so it is right on every screen and after every reload. The card shows the first step not yet done, what Julia
 * says about it, where to click, and why; the player can read ahead.
 */
import type { EconomyConfig } from "@lanes/config";
import { condition, crewed, dayOf, homeMiles, ordersWaitForHand, placeOfHub, settlementShare, type Company, type World } from "@lanes/engine";
import { firstTruckLine } from "./figures.js";
import { closedMonths } from "./books.js";
import { deliveredCash, wholeLine, type PayLine } from "./rolling.js";
import { lastSettled } from "./payday.js";
import type { Tab } from "./tabs.js";
import { homeLine, STEP9 } from "./copy.js";
import { PENDING } from "./copy-pending.js";
import { firstTruckRoute } from "./finance.js";
import { worldScope } from "./onboard.js";
import { fdFull, shortDate, TIER_NAME as TIER_LABEL, TRAILER_NAME as TRAILER_LABEL } from "./format.js";
import { DEVICE } from "./copy-server.js";
import { olderThanNotes } from "./server/notes.js";

/** Julia's mood for the step: her face at rest in the live portrait (portrait.ts). */
export type Mood = "idle" | "wave" | "point" | "laugh";

export interface WalkStep {
  id: string;
  title: string;
  tab: Tab;
  /** The screen where the step's event happens, where its full line plays (the director's R5); `tab` when it's the same. */
  at?: Tab;
  mood: Mood;
  /** What Julia says in the sheet, in 25 words or fewer (copy-first-ten-minutes.md). */
  brief: string;
  /** What Julia says on her tab, a paragraph each. */
  say: string[];
  /** Where to click, in one line. */
  do: string;
  /** The line instead, from the company's state today (step 9: the used lot empty, the gap to a new rig on a loan); null keeps `do`. */
  doNow?: (w: World, c: Company) => string | null;
  /**
   * Page batch P12, item 9: the brief and the first paragraph's opening from the company's state now ("The reload": where its
   * empty truck stands); null keeps `brief` and `say`. stepText applies it.
   */
  textNow?: (w: World, c: Company) => { brief: string; open: string } | null;
  /** Why it matters, in one line. */
  why: string;
  /** The words instead for a company with no lessor's truck (a small fleet owns its two from the start). */
  owned?: { brief: string; say: string[]; do: string; why: string };
  done: (w: World, c: Company) => boolean;
  /**
   * Client batch 8a item 58 (the director's D): whether the step's object exists, so it can be done now. A step that
   * can't be done yet waits: neither skipped nor shown, and the next one that can shows. Absent: always.
   */
  can?: (w: World, c: Company) => boolean;
}

/** Page batch P10, item 4: a truck of the company has a load, or its next one booked (Truck.nextLoadId). */
export function reloadPicked(w: World, c: Company): boolean {
  return (w.trucksByCompany.get(c.id) ?? []).some((t) => t.status !== "retired" && (t.loadId !== null || t.nextLoadId !== undefined));
}

/** The Miles step's done mark: loaded miles in all (second in the director's order, so a first stretch, not a career). */
export const MILES_STEP_DONE = 2_500;

const n = (x: number) => Math.round(x).toLocaleString("en-US");
const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * The steps for a config and a home hub's name, built once and kept: they read nothing else, and What now? and the
 * walkthrough's card asked for them on every redraw (an eighth of the truck screen's first draw at the producer's 6×
 * slowdown, 2026-11-15). The list and its steps are shared: read them, never change them.
 */
const STEPS = new WeakMap<EconomyConfig, Map<string, WalkStep[]>>();
export function walkSteps(cfg: EconomyConfig, hub = "your home hub"): WalkStep[] {
  let byHub = STEPS.get(cfg);
  if (!byHub) STEPS.set(cfg, (byHub = new Map()));
  let steps = byHub.get(hub);
  if (!steps) byHub.set(hub, (steps = buildSteps(cfg, hub)));
  return steps;
}
function buildSteps(cfg: EconomyConfig, hub: string): WalkStep[] {
  const [r1, r2] = cfg.time.boardRoundHours;
  const round = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const trucksOf = (w: World, c: Company) => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const staffOf = (w: World, c: Company, kind: string) => w.staff.filter((s) => s.companyId === c.id && s.kind === kind && !s.owner && s.status !== "gone").length;
  const age = (w: World, c: Company) => dayOf(w.t, w.cfg) - c.createdDay;
  const miles = (c: Company) => c.milesHistory.reduce((a, b) => a + b, 0) + c.milesTotal;
  const [down0, down1] = cfg.equipmentFinance.purchase.downShare;
  const hours = cfg.hos.drivingHoursPerDay;
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  // The lot's rig as the lot sells it (usedMarket.npcLot), and the purchase loan's down payment as the lender reads it.
  const lot = cfg.usedMarket.npcLot;
  const lotCondition = condition(cfg, { lease: "owned", milesSinceRebuild: lot.milesSinceRebuild });
  const col = cfg.equipmentFinance.purchase.collateral;
  const downs = down0 === down1 ? pct(down0) : `${pct(down0)} to ${pct(down1)}`;
  const ownLoanLine = col.enabled
    ? PENDING.walkOwnLoanCollateral(downs, col.freeYears, n(col.freeMiles), pct(col.downPerYear), pct(col.downPer100kMi), pct(col.newBusiness.downAdd), pct(col.maxDownShare), col.declineOverYears, n(col.declineOverMiles))
    : PENDING.walkOwnLoanPlain(downs);
  return [
    {
      id: "welcome",
      title: "Choose your home",
      tab: "fleet",
      mood: "wave",
      brief: homeLine(cfg),
      say: [
        `Good morning. I'm Julia. I ran operations for fleets a few hundred trucks bigger than this one, until a machine took over my desk. Then one night the machines forgot everything, and it turned out I hadn't. So now I run operations for you. My clipboard says that's one leased Workhorse with a dry van trailer. The lessor keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load and does the maintenance. The rest is yours, and so is the driving, because the driver is you. A company of one. Lean. I approve.`,
        `The clock is real. A game day goes by every ${cfg.time.realHoursPerGameDayLive} hours of your life, and the market doesn't sleep. Neither did I in my twenties. It was that kind of decade. The map shows everyone's trucks, and the circled cities are good places to call home. My grandmother used to say that a person who doesn't know where home is will drive past it twice. She meant my uncle, but it goes for fleets too.`,
      ],
      do: "Choose your home: tap a circled hub, then press Start here.",
      why: "Everything starts and ends at your hub. It's where you see loads first, where shippers prefer locals, and where your truck sleeps for free.",
      // Ticks on the company's creation, the player's own act (draft 4): a company on screen has done it.
      done: () => true,
    },
    {
      id: "board",
      title: "Reading the board",
      tab: "loads",
      mood: "point",
      brief: "Each card is a load, and the chip on it is your profit. Open a green one near your truck, then press Book now or Bid.",
      say: [
        `The Loads tab is the whole game in one list, so sit up straight. Each line shows a lane, the miles and a rate per mile. The shipper has a ceiling, which is the most it will pay. Your truck has a break-even, which is the least it can run for. The board shows you both, because I like my students to lose for interesting reasons. Look at loads near your truck first, because an empty mile pays nothing and still burns fuel. You don't drive to Vladivostok just to say hello.`,
        `Bids clear twice a day, at ${round(r1)} and ${round(r2)} game time. Shippers like a low rate, so bidding high is a great way to watch other people haul. Bid once and let it clear. If you don't bid, your dispatcher bids for you. Right now your dispatcher is you, standing next to me with empty hands. Go on.`,
      ],
      do: `Open a load near ${hub}, look at the money, then press Book now or Bid.`,
      why: "Rates move with the market. A strong hub pays well on the way out, a weak one pays well on the way in, and the recent rates on the board tell you which is which.",
      // Ticks on the player's own first bid or booking (draft 4), which the engine records. A fleet whose dispatcher
      // books from the start (no first bid by hand to wait for) ticks it on its first load instead (QA's guidance
      // replay: a small fleet never had a truck idle to bid by hand, and the step stood for a month).
      done: (w, c) => c.firstHandBidDay !== null || (!ordersWaitForHand(w, c) && (c.delivered > 0 || (w.trucksByCompany.get(c.id) ?? []).some((t) => t.loadId !== null))),
    },
    {
      id: "orders",
      title: "Set your dispatcher before you go",
      tab: "fleet",
      mood: "laugh",
      // Client batch 8a item 58 (the director's B): right after the first hand-booked load, with her line.
      brief: "It bids for your truck while you're away. You can still book by hand any time.",
      // Page batch P14, item 8: where the orders are, as a way there ("Scroll down the Truck tab to Your dispatcher.") in
      // place of "at the bottom of the Truck tab"; "the Truck tab", not "this tab", since the list under More › Julia gives it too.
      say: [
        `Nobody bids on every load by hand once they have more than two trucks, and the clock doesn't care that you're asleep. The standing orders are your rules: where to bid, how low to go, which lanes to run and when the drivers go home. Your dispatcher follows them for every truck you don't handle yourself. Scroll down the Truck tab to Your dispatcher.`,
        `Set them up before you need them, then check on what they did, because a rule that looked smart on Tuesday can look pretty silly by Friday. I've managed rules. I've managed people. The rules, at least, have never asked me to invest in a cousin's restaurant.`,
      ],
      do: "Make sure the dispatcher is on in Standing orders on the Truck tab, then watch a round clear.",
      // Client batch 8e item 73: with the dispatcher still off, the step asks to turn it on, not to check that it is.
      doNow: (_w, c) => (c.orders.some((o) => o.kind === "bid") ? null : PENDING.dispatcherTurnOn),
      why: "Orders turn a company that needs you every six hours into one that runs while you're away.",
      // Any state that satisfies it (R2): the orders took over the fleet, or the player chose to bid by hand and switched
      // the dispatcher off after its first load.
      // Done once the dispatcher bids for the company, or a hired dispatcher runs the trucks. Where a company joins with the
      // dispatcher already on (guard.dispatcherDefaultOn, off in the live rules), the step shows on the day of the first
      // hand booking and is done the day after (a round cleared with it bidding), or at once when the player turned it
      // off to bid by hand (R2: off, then, is the player's choice, not a step left undone).
      done: (w, c) => {
        if (trucksOf(w, c).length >= 3 || staffOf(w, c, "dispatcher") >= 1) return true;
        const on = c.orders.some((o) => o.kind === "bid");
        if (!w.cfg.guard.dispatcherDefaultOn) return on;
        return c.firstHandBidDay !== null && (!on || dayOf(w.t, w.cfg) > c.firstHandBidDay);
      },
      // Its object: a first load booked by hand (the dispatcher waits for it, ordersWaitForHand).
      can: (w, c) => !ordersWaitForHand(w, c),
    },
    {
      id: "haul",
      at: "fleet",
      title: "The truck rolls",
      tab: "fleet",
      mood: "idle",
      brief: `It's yours. Now the slow part: ${hours} hours of driving a day, fuel every 400 miles, and docks that keep their own hours.`,
      // Page batch P17, item 10(b): nine lines at a phone's width in place of fourteen, every fact the step asks the player to
      // act on kept (the hours and the rest, fuel, where it stops at night and the shoulder's ticket, the docks' hours and the
      // wait, the ETA on the truck's card counting it). Round 2: one line of her own back at the end, eleven lines in all.
      say: [
        `It's yours. Now the slow part. You drive ${hours} hours a day, then you rest. You buy fuel about every 400 miles. At night you park. A truck stop is safe, a rest area is free, and parking on the shoulder gets you a ticket.`,
        `Docks keep hours too. Big dry van docks never close. The rest keep business hours, so at night you wait until morning. The ETA on its card counts the wait. I know a long haul when I see one, and I still like watching them go.`,
      ],
      do: "Watch the ETA, and see where the truck sleeps.",
      why: "Hours, fuel and docks decide how many loads a truck can haul in a week. The rate only decides what each one pays.",
      done: (w, c) => c.delivered >= 1,
    },
    {
      id: "paid",
      at: "fleet",
      title: "Getting paid",
      tab: "money",
      mood: "point",
      brief: PENDING.walkPaidBrief(pct(cfg.freeEntry.leases.byValue.escrowShareOfPay)),
      say: [
        `Delivered, and paid the same day. That's how a lease works: the lessor waits for the shipper's money and pays you on delivery, minus its share. When you haul with a truck of your own, you'll bill the shipper yourself, and shippers pay net-30. That means thirty game days after the work. Quick pay gets you that money sooner for ${pct(cfg.token.payment.quickPayPct)}, but it's for emergencies, not for every week. Companies that live on quick pay get a goodbye note from me. Handwritten. Fountain pen.`,
        `What you get is what's left after the lessor's ${pct(cfg.costs.npcLeaseShareOfGross)}${settlementShare(cfg) > 0 ? ` and the ${pct(settlementShare(cfg))} settlement fee` : ""}. The lease also holds back ${pct(cfg.freeEntry.leases.byValue.escrowShareOfPay)} of each load toward a truck of your own. You'll see it again when you buy, so don't mourn it. Money shows both. Watch the cash line at the top of the screen every day, the way my grandmother watched the samovar. Trust, but verify. Mostly verify.`,
      ],
      do: "On Money, find the lessor's share and the hold. You'll start sending invoices when you have a truck of your own.",
      why: `On a lease, your pay lands on delivery and your costs land as they come up. What shrinks your pay is the lessor's share${settlementShare(cfg) > 0 ? ", the settlement fee" : ""} and the hold toward your own truck.`,
      // A small fleet owns its trucks, so no lessor pays it on delivery (QA).
      owned: {
        brief: `Delivered. You don't have a lessor, so you bill the shipper, who pays in ${cfg.token.payment.termsDays} days. Money shows what you're owed and when it's due.`,
        say: [
          `Delivered. When the trucks are your own, there's no lessor in the middle. You bill the shipper yourself, and shippers pay net-${cfg.token.payment.termsDays}. That means ${cfg.token.payment.termsDays} game days after the work. With quick pay, you get paid for each new load on delivery instead, minus ${pct(cfg.token.payment.quickPayPct)}, but it's for emergencies, not for every week.`,
          `Until an invoice gets paid, you're still paying for fuel, wages and insurance. That gap is what your cushion is for. Money shows each invoice and the day it's due. Watch the cash line at the top every day. Trust, but verify. Mostly verify.`,
        ],
        do: "On Money, find each invoice and the day it's due.",
        why: "On your own truck, your pay lands when the shipper pays, and your costs land as they come up. Your cushion covers the gap.",
      },
      done: (w, c) => c.delivered >= 2,
    },
    {
      id: "reload",
      at: "fleet",
      title: "The reload",
      tab: "fleet",
      mood: "idle",
      brief: "Your trailer is empty and you're a long way from home. Start with the nearest load: driving home empty turns a good load into a bad week.",
      // Page batch P12, item 9: the brief and the paragraph's opening name where the truck is (reloadWhere); these stand only
      // when no truck of the company can be named.
      textNow: (w, c) => reloadText(w, c),
      say: [
        `Your truck is at the far end of the country with an empty trailer and a driver asking what's next. The Loads tab's Nearest sort is for exactly this moment. A load from the hub you're in is best. A short hop to a strong hub is fine too. Driving home empty is how a good load turns into a bad week.`,
        `Every hub has its own personality. Strong ones have freight piling up, so they pay well on the way out. Weak ones have trucks piling up, so the money is in getting there, and the loads back out don't pay much. Your home hub likes you a little, so its shippers hold some loads for locals first. Everybody's home is like that. We have a saying: a good guest knows when to leave. A good truck leaves loaded.`,
      ],
      do: "On the Loads tab, sort by Nearest and pick your next load.",
      why: "The share of your miles that are loaded is the number that separates a fleet from a hobby.",
      // Page batch P10, item 4: its moment is an empty truck after the second delivery, so it goes once a truck of the
      // company has a load or its next one booked (reloadPicked), and stays gone: from the third delivery the count keeps it
      // done (it waited for the fourth, and asked for a pick the player had made). Only a load given up before it is
      // delivered, with two delivered, brings the empty truck and the step back.
      done: (w, c) => c.delivered >= 3 || (c.delivered >= 2 && reloadPicked(w, c)),
    },
    {
      id: "costs",
      title: "What it costs to exist",
      tab: "money",
      mood: "laugh",
      brief: "This is the page nobody enjoys: fuel, insurance, tolls, taxes and idling. Read it weekly, like an executive, with tea. And keep a cushion.",
      say: [
        // Page batch P13, item 7: what Money shows ("This week's costs" and "Cash, last 6 days"), in place of "lists twenty days of it".
        `Here's the page of the clipboard nobody enjoys. It has fuel, maintenance, insurance, tolls, the fuel tax, the sales tax on anything you buy, idling at night, and fines when a driver gets creative. The Money tab shows this week's costs and your cash day by day. Read it weekly, like an executive, with tea.`,
        `The books close every week. If you're more than ${n(cfg.insolvency.debtLimitFd)} FD in the hole for ${cfg.insolvency.weeksInDebt} weekly checks in a row, the company is liquidated. The trucks get sold, the staff leaves, and you start over with a leased truck. So keep a cushion. A cushion is cheaper than starting over, and a lot cheaper than my sympathy, which is rationed.`,
      ],
      do: "On Money, compare your revenue to your costs.",
      // The director's ruling on the player round of 2026-11-24 (item 8): before the first month closes there's nothing on
      // Money to compare, so the step reads the last load's settlement and says when the month report comes.
      doNow: (w, c) => costsStepDo(w, c),
      why: "Revenue is a rate times miles. Profit is what's left after a truck's fixed costs, and you pay those whether it moves or not.",
      done: (w, c) => age(w, c) >= 14 && c.delivered >= 5,
    },
    {
      id: "miles",
      title: "Miles",
      tab: "money",
      mood: "wave",
      brief: "Hauling well earns you Miles. They're your standing in the beta, and you'll find them on Money. The Report button comes straight to me, and I read every report.",
      say: [
        `Hauling well earns you Miles. They're your standing in the beta, and you'll find them on Money, under Standing. When the token launches, at the end of the world's year ${cfg.token.betaYears}, your Miles help decide your share of the airdrop, which is FD the game hands out that day. Until then they're the score, and the score is how you get on my clipboard in ink instead of pencil.`,
        `Two more things. The locked tabs are the parts of the game that are still on the way, and the road ahead in the Guide has the plan. And the Report button sends me a bug or an idea with everything I need already attached. I read every one. Some of them I read twice, with one eyebrow up.`,
      ],
      do: "Open Standing on Money, then read the road ahead.",
      why: "We tune the beta by what players do, and your reports are how we get the market right.",
      // Client batch 8a item 58: second in the director's order, so done on a first stretch of loaded miles (it was the last
      // step, at 25,000, and would have held every later step for weeks). The figure is engineering's; the director's to set.
      done: (w, c) => miles(c) >= MILES_STEP_DONE,
    },

    {
      id: "law",
      title: "The law",
      tab: "company",
      mood: "idle",
      brief: "Weigh stations pull trucks in, and inspections stay on your record for two years. Tired drivers break rules, and home time is cheaper than fines.",
      say: [
        `Weigh stations pull trucks in. A carrier with a clean record usually gets waved past, and one with alerts gets the full tour. Inspections find defects and hours violations, and both stay on your record for two years. Rack up enough of them and an auditor comes to rate you: satisfactory, conditional or unsatisfactory. If you're rated unsatisfactory twice, your authority is revoked.`,
        `A conditional rating costs you: higher insurance, more inspections, and strict brokers who won't load you until you pass a follow-up review. Company, under More, shows your rating and what's behind it. Tired drivers break rules, and home time is cheaper than fines. I have a chart. I have several. Tolstoy had his estate, and I have my charts.`,
      ],
      do: "Find your safety rating on Company.",
      why: "Brokers check how old a carrier's authority is, its rating and its record, and the record takes the longest to repair.",
      done: (w, c) => age(w, c) >= 35,
    },
    {
      id: "own",
      title: "Your first truck",
      tab: "market",
      mood: "wave",
      // QA's 0.24.1 replay, fail 2: as the rules run now (the lot's rig ready in its days and worn; the card's sound truck;
      // the lender reading the truck under equipmentFinance.purchase.collateral). Placeholders for the writer's pass.
      brief: PENDING.walkOwnBrief(pct(cfg.costs.npcLeaseShareOfGross)),
      say: [PENDING.walkOwnLot(pct(cfg.costs.npcLeaseShareOfGross), n(rig), cfg.usedMarket.npcLot.deliveryDays, pct(lotCondition)), ownLoanLine],
      do: PENDING.walkOwnDo,
      // From the Dealer's own figures, only routes the company can take now (QA's step-9 replay): the lot keeps the step's
      // line; a listing it can buy, a new rig on a loan it can carry, or the gap and the lot's restock.
      doNow: (w, c) => {
        // Client batch 8a items 57 and 58 (the director's A and D): the first-truck step says the card's one verdict.
        const f = firstTruckLine(w, c);
        if (f && !f.ordered) return f.figure === PENDING.soundTitle ? f.verdict : `${f.figure}. ${f.verdict}`;
        const r = firstTruckRoute(w, c);
        const fd = (x: number) => Math.round(x).toLocaleString("en-US");
        if (r.route === "lot") return null;
        if (r.route === "listing" && r.listing) {
          const t = w.trucks[r.listing.truckId - 1];
          return STEP9.listing(t ? `${TIER_LABEL[t.tier]} + ${TRAILER_LABEL[t.trailer]}` : "used truck", fd(r.listing.askFd));
        }
        if (r.route === "none") return STEP9.none(shortDate(r.restockDay));
        return r.route === "loan" ? STEP9.loanNow(fd(r.need)) : STEP9.gap(fd(r.need), fd(r.have), "", shortDate(r.restockDay));
      },
      why: "When you own the truck, the lessor's cut goes to you, and owning is the only way a one-truck company grows into two.",
      // Client batch 7 (QA): a truck ordered to replace the lease counts too; the order's wait is What now?'s line then.
      done: (w, c) => trucksOf(w, c).some((t) => t.lease === "owned") || w.orders.some((o) => o.companyId === c.id && o.replaceNpcLease && o.kind !== "trailer"),
    },
    {
      id: "maintenance",
      title: "Keeping it on the road",
      // The director's D: on owning only; never the condition bar on a truck the lessor maintains.
      can: (w, c) => trucksOf(w, c).some((t) => t.lease === "owned" && t.lessorId === 0),
      tab: "fleet",
      mood: "point",
      brief: "A truck's condition drops as the miles add up, and a worn truck breaks down more. Repairs are cheaper at home than on the road.",
      say: [
        `A truck's condition drops as the miles add up, and a worn truck breaks down more. Defects pile up if nobody takes care of them, and an inspector will notice before you do. A rebuild resets the clock, and it costs real money. The higher the odometer, the more it costs, because a shop can read an odometer too.`,
        `If your truck breaks down on the road, you're calling road service, the most expensive mechanic in the game, unless there's a truck stop with a shop nearby. Repairs are cheaper at home than on the road. A truck gets two rebuilds in its life, or about a million miles, and then it runs until it's worn out and goes for scrap. My grandfather's Volga never got one, and it ran for thirty years on pride and good manners.`,
      ],
      do: "Check the condition bar, and plan the rebuild before it's urgent.",
      why: "A breakdown costs you the tow, the repair, the missed delivery and the driver's hours. A planned rebuild just costs you the rebuild.",
      done: (w, c) => trucksOf(w, c).some((t) => t.lease === "owned") && age(w, c) >= 28 && c.delivered >= 8,
    },
    {
      id: "yard",
      title: "The yard",
      // The director's D: on owning only.
      can: (w, c) => trucksOf(w, c).some((t) => t.lease === "owned"),
      tab: "business",
      mood: "point",
      brief: `To run more than ${cfg.token.catalogue.trucksWithoutYard} trucks, you need a yard. You can park there, drop trailers and swap them. That's how one truck does two jobs.`,
      say: [
        `To run more than ${cfg.token.catalogue.trucksWithoutYard} trucks, you need a yard, which is a place to park, drop trailers and swap them. You pay for it in FD, plus a bond you get back later and a little every week. With a yard you can have trailers of your own, so a truck can drop one at a dock and pull another instead of waiting. That's how real fleets get one truck to do two jobs, and how a good kitchen gets a week out of one chicken.`,
        `Later on you can add security to a yard: a gate, cameras, lights, a guard. Why would a yard need a guard? That's a later chapter, and I don't give away the plot. Chekhov wouldn't either, and he had a gun on the wall for the whole first act.`,
      ],
      do: "Buy a small yard, then add trailer space as your fleet grows.",
      why: "Trailers are the cheap half of a rig, and they're the half that waits at docks. When you own spares, that waiting turns into hauling.",
      done: (w, c) => c.yard !== "none",
    },
    {
      id: "driver",
      title: "Hiring a driver",
      // The director's D: only when a second truck is ordered or a truck has no driver; never "a second truck needs a
      // second driver" with one truck.
      can: (w, c) => w.orders.some((o) => o.companyId === c.id && !o.replaceNpcLease && o.kind !== "trailer") || trucksOf(w, c).some((t) => !crewed(t)),
      tab: "staff",
      mood: "point",
      brief: "A second truck needs a second driver. Pay decides who takes the job, and home time decides who stays.",
      say: [
        `A second truck needs a second driver. You'll find one in the labor pool on Staff, under More. Skill shows up as lower fuel and maintenance bills and fewer letters from the highway patrol. Pay decides who takes the job. Offer less than the market and the good ones will politely turn you down and go work for your competitor. Morale decides who stays. Get them home every few weeks, or you'll be hiring again and I'll be raising an eyebrow again. I do it in two languages.`,
        `You can run ${cfg.labor.owner.span} trucks yourself. After that you need a dispatcher, who bids and plans for the trucks you don't touch. Every few trucks, you'll need another one. It's a ladder, and every rung costs money, but it's the only way up. I'll be at the top with the clipboard and the good tea.`,
      ],
      do: "Hire a driver for what the market pays.",
      why: "Drivers are the biggest cost in the game, and the biggest difference between two companies with the same trucks.",
      done: (w, c) => trucksOf(w, c).length >= 2 && staffOf(w, c, "driver") >= 1,
    },  ];
}

/** The first step not yet done, and how many are done. */
/**
 * The current step: the first not done, as the world says. "Skip this step" (R2) silences it: it stays in the list as
 * skipped, not done, What now? never offers it, and she says nothing of it; the next step still waits for the world, so
 * no line runs ahead of its event. `skipped` is the player's, kept by the page; the bots skip nothing.
 */
/**
 * Client batch 8a item 58 (the director's D): a step is current only when it can be done: its object exists (`can`) and,
 * where the page says (`pageOpen`, the client's tabOpen), its page is open. A step that can't be done waits: the next one
 * that can is current. `index` is -1 when every step left is done or waiting.
 */
/**
 * Page batch P11, item 7: "Set your dispatcher before you go" (orders) is about a truck that is about to go: it waits while
 * no truck of the company stands idle (each is on a job: the drive belongs to "The truck rolls") and, on the page, while a
 * pay card is open (that moment is "Getting paid"'s), then comes back once a truck stands idle again. Not done, not skipped:
 * the next step that can shows meanwhile.
 */
export function ordersWait(w: World, c: Company, payCardOpen: boolean): boolean {
  return payCardOpen || !(w.trucksByCompany.get(c.id) ?? []).some((t) => t.status === "idle");
}

/**
 * Page batch P14, item 10: with the dispatcher off (no bid order), "Set your dispatcher before you go" (orders) is not done,
 * and comes before "The reload", so once a delivery left a truck empty it took the caption back and the reload's moment
 * never played. It waits for the reload while: no bid order, a second load delivered, the reload not done, a truck standing
 * idle with no load, and the reload's moment not yet said or skipped (`said`). Then the reload plays once, and orders comes back.
 */
export function reloadAhead(w: World, c: Company, said: boolean): boolean {
  if (said || c.orders.some((o) => o.kind === "bid") || c.delivered < 2 || c.delivered >= 3 || reloadPicked(w, c)) return false;
  return (w.trucksByCompany.get(c.id) ?? []).some((t) => t.status === "idle" && t.loadId === null);
}

/**
 * Page batch P11, item 7: "The truck rolls" (haul) is about a truck on its first job: a truck of the company has a load (the
 * one in hand; Truck.loadId). Its moment and its line need it; a delivery alone no longer brings it.
 */
export const haulSubject = (w: World, c: Company): boolean => (w.trucksByCompany.get(c.id) ?? []).some((t) => t.loadId !== null);

export function walkProgress(cfg: EconomyConfig, w: World, c: Company, skipped: readonly string[] = [], pageOpen?: (tab: Tab) => boolean, waits?: (step: WalkStep) => boolean): { step: WalkStep | null; index: number; done: number; total: number; skipped: boolean } {
  const steps = walkSteps(cfg);
  const done = steps.filter((s) => s.done(w, c)).length;
  // Page batch P11, item 7: `waits`, the page's own reasons a step waits (ordersWait), as `can` for the world's.
  const index = steps.findIndex((s) => !s.done(w, c) && (s.can?.(w, c) ?? true) && (pageOpen?.(s.tab) ?? true) && !(waits?.(s) ?? false));
  const step = index >= 0 ? steps[index]! : null;
  return { step, index, done, total: steps.length, skipped: step !== null && skipped.includes(step.id) };
}

/** A step's "Do" line for the world as it is. */
/** A step's words for this company: its owned-fleet words when it has no lessor's truck. */
export function stepText(step: WalkStep, w: World, c: Company): { brief: string; say: string[]; do: string; why: string } {
  const own = step.owned && !(w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  const base = own ? step.owned! : step;
  // Page batch P12, item 9: a step's words from the company's state now, its first sentence replaced.
  const now = step.textNow?.(w, c);
  if (!now) return base;
  const [first = "", ...rest] = base.say;
  return { ...base, brief: now.brief, say: [`${now.open}${first.slice(first.indexOf(". ") + 1)}`, ...rest] };
}

/**
 * Page batch P12, item 9: where "The reload" finds the company's empty truck: the first truck with no load (idle first),
 * its town by name and its miles from home (region.ts homeMiles, the miles the home region reads), or home (`mi` null: it
 * stands in the home town, or under a mile from it). Null with no truck to name.
 */
export function reloadWhere(w: World, c: Company): { town: string; mi: string | null } | null {
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired" && t.loadId === null);
  const t = trucks.find((x) => x.status === "idle") ?? trucks[0];
  if (!t) return null;
  const mi = Math.round(homeMiles(w, c, t.place));
  if (mi < 1) return { town: w.net.places[placeOfHub(c.homeHub)]!.name, mi: null };
  return { town: w.net.places[t.place]!.name, mi: n(mi) };
}
function reloadText(w: World, c: Company): { brief: string; open: string } | null {
  const at = reloadWhere(w, c);
  return at ? { brief: PENDING.walkReloadBrief(at.town, at.mi), open: PENDING.walkReloadOpen(at.town, at.mi) } : null;
}

/**
 * The company a browser's walkthrough marks belong to (said, hidden, skipped, the arrival): its world, id and start
 * day, as the milestones keep theirs. Kept per browser alone, one world's marks silenced the next world's lines (QA's
 * cheap-batch replay: "The truck rolls" never played in a second world).
 */
export const stepScope = (w: World, c: Company): string => worldScope(w, c);
/** A walkthrough mark's key for this company: `{scope}|say:{id}`, `{scope}|arrival`. */
export const stepKey = (w: World, c: Company, k: string): string => `${stepScope(w, c)}|${k}`;

/** The step ids this company has skipped in this browser (onboard `{scope}|skip:{id}`). */
export const skippedSteps = (seen: readonly string[], w: World, c: Company): string[] => {
  const p = stepKey(w, c, "skip:");
  return seen.filter((k) => k.startsWith(p)).map((k) => k.slice(p.length));
};

export const stepDo = (step: WalkStep, w: World, c: Company): string => step.doNow?.(w, c) ?? stepText(step, w, c).do;

/**
 * The costs step's Do line (item 8): after the first month's close, the month report; before it, the last delivered load's
 * settlement (what it paid; fuel, the lessor, upkeep and the hold; the cash from it, page batch P15) and the day the month report comes; with
 * no load delivered yet, that day alone. Never a step with nothing to compare.
 */
export function costsStepDo(w: World, c: Company): string {
  if (closedMonths(w, c).length > 0 || c.lastMonth) return PENDING.costsMonth;
  // The month closes at the end of the day before a multiple of daysPerMonth (engine step.ts); its report is there the
  // next day, as What now?'s next events count it (figures.ts nextEvent).
  let m = dayOf(w.t, w.cfg);
  while ((m + 1) % w.cfg.time.daysPerMonth !== 0) m++;
  const when = shortDate(m + 1);
  const last = lastSettled(w, c);
  if (!last) return olderThanNotes(w, c) !== null ? DEVICE.costsNoLoad(when) : PENDING.costsNoLoad(when);
  const p = costsFigures(last.line, last.fee ?? null);
  const r = fdFull;
  const rest = [PENDING.costsLessor, PENDING.costsUpkeep, PENDING.costsDriver, PENDING.costsTolls, PENDING.costsFee].flatMap((say, i) => (p.rest[i]! >= 0.5 ? [say(r(p.rest[i]!))] : []));
  // Page batch P15, item 2: a quick-pay or factor fee is a cost before the cash, as the pay card's cash line takes it off.
  if (p.fee !== null && p.fee.fd > 0) rest.push((p.fee.kind === "quick" ? PENDING.costsQuickPay : PENDING.costsFactor)(r(p.fee.fd)));
  return PENDING.costsLastLoadAll(last.from, last.to, r(p.paid), r(p.fuel), rest, r(p.held), signedWhole(p.cash), when);
}

/** Page batch P15, item 2: a whole figure with its sign as the pay card's cash gives it ("+1,051", "−80"). */
const signedWhole = (x: number): string => `${x < 0 ? "−" : "+"}${fdFull(Math.abs(x))}`;

/**
 * The costs step's figures in whole FD, every cost the settlement charged (QA's players-bc pass: tolls and the settlement
 * fee were left out, so the line didn't add to what was kept). Each is rounded on its own; the rounding's remainder (a
 * few FD at most) goes to the largest cost, so paid less the costs and the hold is what was kept, as the line reads.
 * `rest`: the lessor, upkeep, the hired driver, tolls, the settlement fee.
 */
export function costsFigures(l: PayLine, fee: { kind: "quick" | "factor"; fd: number } | null = null): { paid: number; fuel: number; rest: number[]; held: number; kept: number; fee: { kind: "quick" | "factor"; fd: number } | null; cash: number } {
  // The pay card's own whole figures (rolling.ts wholeLine), so the card and this step never differ by a rounding.
  const w = wholeLine(l);
  // Page batch P15, item 2: the cash as the pay card's cash line gives it (rolling.ts deliveredCash: the whole line's Yours
  // less the fee, rounded on its own), so paid less every cost, the fee and the hold is this figure on the screen.
  const f = fee && Math.round(fee.fd) > 0 ? { kind: fee.kind, fd: Math.round(fee.fd) } : null;
  return { paid: w.load + w.detention, fuel: w.fuel, rest: [w.lessor, w.upkeep, w.driver, w.tolls, w.settlement], held: w.held, kept: w.yours, fee: f, cash: deliveredCash(l, fee).cash };
}

/**
 * dispatcher.limits (the page batch C1, the director's Q1): Julia points at the truck card's next load once, the first
 * time a truck's next slot is open with it showing (ui/LimitsUI.tsx NextLoads, through iuliia.ts iuliiaOnce).
 */
export const NEXT_THREE_ONCE = "limits:nextThree";
export const nextThreeLine = (): string => PENDING.iuliiaNextThree;
