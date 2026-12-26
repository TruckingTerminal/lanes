# Decisions (the producer's log for Jeff; newest first)

- 2026-12-26 — the company fees are on in the test page's worlds, ruleset 0.32.0-phase0.59 (the owner's word of
  2026-12-22 for the test world, "Yes let's do it"; the live game page is not changed). The live levers take three:
  token.fees (a person's carrier pays $5 for each real week, 28 game days, from its first, and $0.50 for each truck
  over three; a bill is taken from credit, then from the company's cash, at the week's end; unpaid, the company and its
  brokerage stop, and with two weeks unpaid it is closed and what it holds is forfeited, half burned and half to the
  haulers' pot; filing its authority costs $25, with 5% a real month from its first day, and until it files it runs at
  most three trucks and sells no FD; weeks may be paid ahead, 5% off from four), token.exchange.allowance (FD sold
  beyond what a company's loaded miles allow pays at least 90%, and the part of that above the normal fee goes to
  people's carriers by the loaded mile; miles hauled before the token's launch add nothing to the allowance) and
  token.circular.teamToReserve (the team's 15% of the supply is the Reserve's, 75% in all, and nothing vests). No real
  money moves: a fee is paid in FD at the day's price, half burned and half held by the studio, never sold, or from the
  wallet's play dollars. Pro stays off. A world of the game's companies keeps the three off
  (LEVERS_BEFORE_2026_12_26) and its ten-day digest is unchanged; the live profile's changes with the Reserve's opening
  share. Measured, a simulation result: with the team's share in the Reserve a world of the game's companies read the
  same to the day until its Reserve had paid out 63.4M FD, the point where the rate factor starts to fall without it;
  with it the factor holds until 79.2M FD. A one-player test world pays out a small part of that in a season. Every
  size here is the owner's to change. A person's test world starts again on the new ruleset.
- 2026-12-26 — a carrier being wound up for its debts or with its authority revoked buys no Pro, with a fee or alone:
  like a filing, it waits for the restart (producer's pick; the owner may change it). A carrier barred for good has no
  restart: it files no authority, buys no Pro and is sold no weeks ahead, since no bill would draw them, and
  feePrepayRoom reads null for it. feeCreditCover counts no more bought today than the room left to pay ahead.
- 2026-12-26 — a fee may be paid while the carrier is being wound up for its debts or with its authority revoked
  (producer's pick, built on the owner's word of 2026-12-26; the owner may change it). Behind token.fees, still off;
  with it off both ten-day digests are unchanged. By the owner's order (pay_fee) the bills due are paid from the FD of
  the owner's brokerage, when it may send its carrier money by the ordinary rule, and the rest from the wallet's dollars
  at the day's price; nothing from the carrier's cash, and no transfer fee. Weeks ahead are paid from the same two, one
  or the other whole. The brokerage works again the day the bill is paid, and the carrier isn't stopped for it after the
  restart. No day's end takes a fee from a brokerage's FD, and outside such a wind-up a bill due takes the carrier's FD
  first, then the wallet's dollars, as before.
- 2026-12-26 — capital called back comes before a fee (producer's pick, built on the owner's word of 2026-12-26; the
  owner may change it): the fee takes only the FD the brokerage holds over what the carrier's restart would call back
  from it that day (insolvency.capitalCallBack); a carrier barred for good doesn't restart, so nothing is kept for it. A
  filing, and a fee in an order that buys Pro too, wait for the restart. The page reads what the order would take from
  feeBillPay, the brokerage's part in fromBrokerageFd, and the feed's feePaidInWindUp event tells it.
- 2026-12-26 — what the page reads of the next bill follows the token's launch (producer's pick; the owner may change
  it): with token.fees.launchEndsBetaPaid, weeks paid ahead in FD end at the launch, and the launch comes before that
  midnight's bills, so for a bill of that midnight or later feeNextDue and feeNextDraw count only the credit paid in
  dollars. feeCreditCover names the first bill the credit wouldn't pay in full, what would be left of the coming one,
  and whether the launch is what ends it, for the credit held and for more bought today.
- 2026-12-26 — a fee stop doesn't hold the insolvency count; only a closure for fees does (producer's pick; the owner
  may change it). Behind token.fees, still off; with it off both ten-day digests are unchanged. While a bill unpaid
  stops a company the weekly check runs for it and its brokerage as for any other: the count rises or goes back to 0,
  and one beyond insolvency.debtLimitFd for insolvency.weeksInDebt checks in a row is wound up for its debts, stopped or
  not. Paying the bill, early or late, doesn't change the count. The bill stays due through that wind-up and the
  restart, and a week that ends on the day it starts is added to it. A company closed for fees is in liquidation until
  its comeback, so its count stays where it was until then and starts again from 0. This replaces the pick of
  2026-12-25 that the count stays where it was while a bill unpaid stops a company.
- 2026-12-26 — whether a stopped carrier's brokerage may move money to it goes by the ordinary rule: refused while its
  own count is above 0, so one back within its debt limit may from its next weekly check on, and then any amount it
  holds (producer's pick; the owner may change it). This replaces the picks of 2026-12-26 below on the brokerage's move
  during a stop (its debt that day in place of its count) and on the most it may send (what the carrier lacks to pay all
  that is due); and with token.fees.liquidateAfterWeeks 0 the count runs through a stop as at any other setting.
- 2026-12-26 — the fees, round 3b (behind token.fees, still off; with it off both ten-day digests are unchanged). A bill
  due is paid as a comeback is (producer's pick; the owner may change it): pay_fee in FD takes the FD the company holds
  and what that doesn't cover from the wallet's dollars at the day's price, before and after the token's launch, and a
  debt it has rides along. A filing, weeks paid ahead and a bill due in an order that buys Pro too take FD only. The page
  reads what a bill due would take today, to the cent, from feeBillPay.
- 2026-12-26 — a bill unpaid is taken from the company's cash at the first day's end the cash covers all that is due
  (producer's pick; the owner may change it), before a new bill falls due that midnight; the company runs again from
  then, and a new bill the cash doesn't cover is the first unpaid week. All of it or nothing, only with
  token.fees.dueFromCash and the owner's switch on, and never from the wallet's dollars. The feed's feePaidFromCash
  event names the oldest bill's day, and feeNextDraw reads what tonight would take.
- 2026-12-26 — while a bill unpaid holds a brokerage's insolvency count where it was, whether it may move money to its
  carrier goes by its debt that day against insolvency.debtLimitFd, not by the held count (producer's pick; the owner may
  change it). Its other refusals stay. With the held count above 0 it may send no more than the carrier lacks to pay all
  that is due from its cash, the transfer's fee on top (producer's pick; the owner may change it); with the count at 0, or
  with no stop, any amount, as before.
- 2026-12-26 — FD the opening auction pays a company at the midnight that closes it for fees, or the brokerage wound up
  with it, is kept from the forfeit for token.fees.shutAuctionGraceDays from the shut, as for a company closed before the
  launch (producer's pick; the owner may change it).
- 2026-12-26 — Pro's later weeks end at the token's launch (launchEndsBetaPaid) only with the fees on. With
  token.fees.liquidateAfterWeeks 0 no bill closes a company, and its insolvency count runs through a stop (producer's
  picks; the owner may change them).
- 2026-12-25 — the balance dial is held level for the first beta season. Jeff's decision, of the three settings put
  to him (held level all season, a floor at 80%, as designed): "Let's go for your picks", the producer's pick being
  held level. With the emission cap on, the dial (`token.circular.rateStabilizer`) now moves nowhere
  (`token.emission.dialOneWay` false in the live levers; engine emission.ts dialMayMoveTo): it no longer lowers what
  shippers pay by up to 5% at a 30-day close, as it could from 2026-11-09. The cap's own levers stay the control:
  posted volume first, to x0.5, then rates, to x0.8. The live set before that day and a world of the game's
  companies keep the one-way dial (`LEVERS_BEFORE_2026_12_25`). Ruleset 0.31.3-phase0.58. One setting, his to change
  for a later season.
- 2026-12-25 — the fees, round 3, finished (behind token.fees, still off; with it off both ten-day digests are
  unchanged). One count at a time, producer's ruling: while a bill unpaid stops a company, its insolvency count
  (insolvency.weeksInDebt) and its brokerage's stay where they were, and go on from there once the bill is paid. A bill
  is cleared by paying it and by nothing else: a wind-up for debts, or for a revoked authority, leaves it due through
  the restart, and the week that ends as such a wind-up starts falls due (from credit first; nothing from the cash). A
  company's fee state answers through the wind-up and after it: stopped, what it owes, and the first bill's day if it
  restarts as soon as it can.
- 2026-12-25 — what a closure for unpaid fees would forfeit today is one getter, feeClosureForfeit: each source of the
  carrier's and its brokerage's, the paper they owe, what is kept back for it, the part burned and the part to the haul
  pot, and the total with the trucks sold at their first price or scrapped. The forfeit counts by the same functions.
- 2026-12-23 — the fees, round 3 (behind token.fees). token.fees.dueFromCash (true; producer's pick; the owner may
  change it): when a bill falls due, credit paid ahead pays first and what is left of all that is due then (a bill
  still unpaid included) is taken from the company's cash in FD at the day's price, split as any fee in FD; only if the
  cash can't cover all of it does the company stop, and then nothing is taken from it. A company's owner switches it
  off and on for its own company (set_fee_from_cash; moves no money, so it is taken while stopped). The page reads the
  next bill's draw (feeNextDraw) and is told of each bill paid that way (the feePaidFromCash event).
- 2026-12-23 — a comeback is paid the same way before and after the token's launch: pay_fee takes the FD the company
  holds and what that doesn't cover from the wallet's dollars at the day's price (after the launch the burn share to
  the buyback queue, before it to the launch escrow; the rest the studio's revenue); a debt kept rides along. A
  company closed for fees takes no order but pay_fee and set_pro, so it buys no FD. What the comeback getter names
  (feeComebackPay) is what is taken, to the cent.
- 2026-12-23 — a shut company forfeits what it holds over the paper it owes, whether or not it owes any.
- 2026-12-23 — the weekly contract round offers a carrier stopped for a fee no new contract, no new term and no
  dedicated lane, and signs no offer for it.
- 2026-12-23 — at the token's launch the haul pot's whole balance is counted spend-only. FD from the opening auction
  landing in a company closed for fees, or in the brokerage wound up with it, is kept from the forfeit for
  token.fees.shutAuctionGraceDays (28; producer's pick; the owner may change it) game days, from its landing or from
  the shut when that comes later; a comeback in that time pays from the carrier's.
- 2026-12-23 — token.fees.launchEndsBetaPaid (true; producer's pick; the owner may change it): what was paid ahead in
  FD before the launch ends there: the credit, Pro's weeks past the one running and the filing, which is owed again
  from the launch day before the company sells FD or adds a truck past includedTrucks; a credit or filing paid in
  dollars stays, and no truck it already runs is parked for the limit.
- 2026-12-23 — feeMoneyFrom also reads the stake (the usual way after the exit days, or now less the haircut, and
  what is already in the exit queue), the Equipment Finance deposit, each pool deposit (and what is already leaving)
  and the rest of the airdrop less the haircut.

- 2026-12-22 — a test world's stand-ins stand in for people's companies from the first day to the last. Every stand-in,
  at the opening or arriving later, starts with a new authority, as a person's company does: no person's company holds
  an authority older than the day it joined. At the opening the age is still drawn and set aside, so a stand-in's other
  draws are the ones it would have made. And a stand-in stays a one-truck carrier for good: its mark is set at its
  founding and kept with the bots' state, so before and after the token's launch, with the token off and after a
  restore it never adds a truck by a yard, a stake, a purchase, a lease or a parked truck put back on the road. It keeps
  a one-truck carrier's ways with its own truck: the free path's first owned truck replaces its lease, and a worn truck
  is rebuilt or run out. With the switches off nothing moves and the ten-day digest is unchanged.

- 2026-12-22 — the fees, round 2 (behind token.fees, still off; with it off the ten-day digest is unchanged).
  A company closed for unpaid fees is shut, and what it holds forfeited, only once its liquidation is over and
  insolvency.restartAfterDays have passed since it began: every truck and trailer it owns sold (its own on the lot, a
  rig with its trailer, and the tractors it leased out once they are back), nothing on order and no broker load open;
  until then it keeps its money. Its month's fuel tax so far is charged at the shut, and nothing after (no fuel tax, no
  permit renewed).
- 2026-12-22 — the owner's brokerage is wound up with its carrier at a closure for fees: its licence revoked and barred
  until the comeback, its liquidation run with the carrier's, its open loads ended as a liquidation ends them, and
  what it holds forfeited once both are over. The comeback brings it back with its carrier (its old bar, if the
  safety rules had set one, runs on to its day); a carrier barred for good leaves it closed, what it holds forfeited.
- 2026-12-22 — a comeback can be paid: once shut, the carrier may buy FD to pay it (what it doesn't spend on the
  comeback that day is forfeited at the day's end); before the token's launch the comeback's pay_fee pays in dollars,
  at the day's price, what its FD doesn't cover (the burn share to the launch escrow, the rest the studio's revenue).
  A comeback is not a bankruptcy: nothing is written off, and the balance, what it holds back for its creditors, the
  spend-only FD it owes and its judgments stay, for the ordinary insolvency rules to read.
- 2026-12-22 — the stop, finished: a stopped lessor's open lease offers are withdrawn and none of its offers is taken
  while it is stopped or closed; a stopped or closed owner's shop, fuel station, dealership, facility and parking serve
  only its own trucks, so they earn nothing, while their upkeep runs on; a stopped company may also take its own money
  back from a pool, its stake, its Equipment Finance deposit and the rest of its airdrop, and change the settings that
  move no money (compliance, standing orders, auto-staff, vetting, the night stop, standing seen).
- 2026-12-22 — the haul pot's spend-only share to a payee in the red: what can't be locked at the payout is owed as
  spend-only FD and locked from the next free FD the payee receives.
- 2026-12-22 — token.fees.prepay.discountFromWeeks is 4: four weeks or more paid at once take the 5% off; fewer pay
  full price (Pro's weeks ahead follow it).

- 2026-12-22 — who is Pro, behind token.pro (enabled, weekUsd; enabled false by default, weekUsd 5), and nothing more:
  no rule reads it yet. A company a person founds is Pro on trial to the end of its first fee week, once per account
  (World.proTrials lists the accounts, "player:<key>"); pay_fee with `pro` pays Pro with the weekly fee, a week at weekUsd
  in FD at the day's price, all held by the studio and none burned, weeks ahead at the fee's prepay discount; Pro lapses
  at the end of its last paid week (Company.pro: paidThrough, kind trial, paid or test, and a list of Pro-only orders
  asleep, none yet). In a world made as a test world the order set_pro switches it on or off; any other world refuses
  it. A person's brokerage goes by its carrier's Pro. With the switch off nothing is written and the ten-day digest is
  unchanged.

- 2026-12-22 — the fees a person's carrier pays, behind token.fees (enabled false by default; the values under it are
  the owner's): free to start, without authority (no FD sold, at most three trucks in service and tractors on order,
  whichever way they come); the authority fee, $25 with 5% a real month from the company's first day, is paid with the
  first cash-out; $5 a real week (28 game days) from the first week, billed at the week's end for up to three trucks and
  $0.50 each beyond at the most in service that week, idle ones included, prepaid weeks (up to 12, 5% off) drawn first.
  A bill due and unpaid stops the company and its brokerage: they deliver what they booked and may pay and bring money
  in (the Reserve, an invoice cashed, a cash-out taken back, FD bought, capital from the brokerage to the carrier),
  nothing else; cash-outs wait, and each week that falls due meanwhile is added to the bill. Two bills unpaid in a row
  revoke its authority and liquidate it: trucks fire-sold on the lot, leases back, contracts offered to other carriers,
  and what is left forfeited, half burned and half to the haul pot for the carriers paid up. It and its brokerage take
  no order until it comes back, which it may once the liquidation is over by paying the weeks it left unpaid with
  interest; a bar the safety rules had set runs on to its day. Paid in FD at the day's price (half burned, half held by
  the studio, never sold) or in dollars (payIn). Existing companies when the switch goes on start their weeks and
  interest that day. With the switch off the ten-day digest is unchanged.

- 2026-12-22 — work earns the right to sell, behind token.exchange.allowance (enabled false by default): each loaded
  mile a company's truck delivers adds perMile 1 FD to what it may sell at the normal fee, ramped in over its first
  100,000 haul-odometer miles; FD sold beyond that pays at least penaltyPct 0.9, in place of the calendar's early-sale
  tax, the part above the normal fee to a haul pot paid out to people's carriers by the loaded mile, the rate set every 7
  days. A brokerage sells on its carrier's allowance. And token.circular.teamToReserve (false by default): the team's
  share goes to the Reserve at genesis (60% to 75% live) and nothing vests. With both off the ten-day digest is
  unchanged.

- 2026-12-22 — a closed city on the page, and the last ways a company run by the game could join. With freight.openMap
  on, the page never offers a city the map hasn't opened for what the engine refuses there: the city pane says so in
  place of Send to, with what opens a city; the business picker keeps it, marked, its Open and Build buttons shut and
  saying why; the Truck card's Send to, the ways out, the best markets and the dealer's facility sites leave it out.
  Nothing is built on the interstate near a closed city either: a truck stop site keeps the rules of the city nearest
  it, the one its label names. A new facility's outlook at a closed city is nothing, and the rule bots choose facility
  and truck stop sites at and near open ones. An empty-run order that names a closed city keeps its round in the record
  as "closed", and the page reads the dispatcher's targets as the engine does. A refusal names the three open cities
  nearest by road, not every open one. population.humansOnly also stops the speculators' wallets, the brokerages broker
  entry founds and the brokerages carrier bots form, so in a world of people's companies a test world's stand-ins are
  the only companies the game runs, and every stand-in is an honest carrier: legal hours, speed and maintenance, never a
  load re-posted, never a theft. In such a world the CB radio's lines are said by any company's truck at the city, a
  test world's stand-ins or people's trucks in the shared one; a person's truck signs as "A trucker", never with its
  company's name, and every line keeps its words. The Company page's safety card says who else chooses from its
  options as each world has it: the AI companies, or in the shared world every other company a person's. With the
  switches off the ten-day digest is unchanged.

- 2026-12-22 — a test world's stand-ins keep arriving. population.humansOnly gains standInsPerMonth (0), standInsCap
  (20) and testTrucksPerHub (null): in a test world, standInsPerMonth more one-truck stand-ins run by the rule bots
  arrive as each game month begins while fewer than standInsCap companies of the game have a truck, each at the open
  starter hub with the fewest trucks based there and each from its own stream forked from the world's, so the same seed
  makes the same stand-ins; testTrucksPerHub, when set, is the map's trucksPerHub in a test world. The state
  (World.standIns) is made only in a test world; the shared world has none. With the switches off the ten-day digest is
  unchanged.

- 2026-12-22 — a world of people's companies, three rules and a way to open one, all off by default.
  freight.followTrucks: once a day one national multiplier on NPC shippers' expected loads is set (1 before the first
  day's end). Its target is perTruckDay 1.2 loads a day for each counted truck, swung 30% by a 180-day cycle and held
  inside 0.55-1.25 (the top clips: about 46% of the cycle at 1.25, a mean near 1.11); wanted = target x counted trucks /
  the open hubs' NPC loads at multiplier 1, before seasons and the emission's volume lever. Each day the multiplier moves
  toward the wanted one by at most 0.25 over 30 up or down (compounded, about +28% or -22% a month) and is never under
  40 / those loads. The floor and caps hold the multiplier, not the loads posted: the later factors can put the loads
  under 40 a day, a city that opens adds its loads at once, and a move of the volume dial or the player-base scale reaches
  the loads at once and is worked back at the caps' pace.
  freight.openMap: the world opens at Dallas, Houston, Memphis and Atlanta. A closed city posts and receives no NPC or
  facility freight; no company is based there; nothing is bought there (facility or business); no truck runs empty there
  (by hand, by a reposition order or on a stuck truck's way out); no contract or dedicated lane from or to it is
  offered, taken, tendered or renewed. Once the counted trucks over the open cities average more than 25 over 28 days,
  the closed city nearest by road to an open one opens.
  population.humansOnly: the shared world opens with no company run by the game, a test world with 20 one-truck
  stand-ins run by the rule bots, spread over the open starter cities; no company run by the game joins later, except a
  test world's stand-ins, by the newcomers, the join wave, the population dial's entrants, the sybil clusters, the
  speculators' wallets, broker entry or a carrier bot's brokerage, whatever their own switches say.
  The trucks counted are every company truck in service by its working weight (freight.workingTrucks), the stand-ins'
  included. Nothing is drawn from a world stream; the state (World.openMap, World.freightFollow) travels in the world's
  checkpoint. With the switches off the ten-day digest is unchanged.

- 2026-12-21 — a truck counts as capacity by its work: an engine rule behind freight.workingTrucks (enabled, days,
  barMiles; enabled false by default, days 30, barMiles 2000). Where the engine counts trucks as capacity (trucks in
  service, the idle trucks in a hub's load-to-truck ratio, the open-load surplus, contract room and the carriers fit for a
  contract offer or a dedicated lane, the idle trucks by hub for an empty run), a company's truck counts 1 with a load in
  hand, else its loaded miles delivered in the last `days` days over `barMiles`, at most 1. A truck counts 1 until the
  first daily sweep after it joins a company; a truck new to its company, or moved to another, then counts from its
  first load in hand; trucks of no company count 1. The weights are set once a day,
  just before the day's metrics close; nothing is drawn from a world stream; the state (World.workTrucks) travels in the
  world's checkpoint. With the switch off the ten-day digest is unchanged.

- 2026-12-17 — the producer, on ruleset 0.30.0-phase0.54, the fair turn and the new equipment tax, and on the new
  screens of the same night: live the same night, the empty world restarted on it (d326d3e, page v84), opening at
  day 45.
  1. The fair turn. In each look for Book now, the trucks of players' companies take their turns in one line, the truck
     that has waited longest for a load first. Before, they went in the order their companies were formed, so in a crowd
     the first ones in always chose first. Measured with 100 newcomers in one world, ten at each starter hub: the first
     company at a hub earned 8,843 FD in its month and the last 7,323; with the line all ten stand between 7,382 and
     7,890, and the mean moves by less than its error (7,704 to 7,616). AI companies keep their places.
  2. The new equipment tax (Jeff, 2026-12-17: "12% new equipment tax on top of 7% sales tax is too much. Keep it at 7%
     sales + 5% new equipment tax"). Every new truck and every new trailer pays 5% on top of the 7% sales tax, 12% in
     all; everything else stays at 7%. The United States charges a tax like it on the first sale of a heavy truck or
     trailer, at 12%. Every company pays it, AI companies too. On a purchase loan it goes into the loan with the price,
     as dealers do, so what is due at signing rises by 2,876 FD on the cheapest new rig (182,000 FD), not by 9,100.
  3. Two ways not to owe it, from the same talk with Jeff and each behind its own switch: a company's first new truck,
     with the trailer bought beside it; and a credit for a truck or trailer owned 84 days and scrapped, good for the
     next new one for 84 days.
  4. What it costs the world, ten seeds over four years set up as the live world is, against the same seeds without it:
     new trucks sold 406 to 397, new trailers 341 to 339, 1.84M FD of tax, the supply at the fourth year's end 85.9M to
     85.0M, bankruptcies 129 to 131, a newcomer's days to a first truck 43.0 to 42.7; only the tax itself and the 5%
     fewer FD spent on new equipment stand clear of the noise. In the balance runs' own world, where seasons reset, nine
     seeds say the same: 367 to 364 new trucks, the supply 75.5M to 75.2M, bankruptcies 155 to 154. Without the two
     breaks it takes 3.3M and sells 8% fewer new trucks (six seeds). At 12% on top, all in cash, it sold 29% fewer.
     With its switch off, the world is the one of 0.29.0 in every figure.
  5. The 2% holding cost stays (2026-12-17, the entry below, point 9).
  6. The screens. Each was built by itself, played on a phone and a laptop by the producer, and put live the same day:
     the buttons (P33), Loads (P34), Truck (P35), Money (P36), the map (P37), the first ten minutes (P38), pay day
     (P39), the Dealer (P40), Staff (P41), sound (P42), Ranks (P43); then, as page-only updates of the restarted
     world, two small repairs (P45), the laptop layout (P46: the map fills the window, the screens stand in a console
     over its right side) and the company's headquarters (P47: the yard, the records, sixteen trophies). The trophies'
     limits come from the freight itself: one load in 60 runs over 1,500 miles and one in 50 pays 10 FD a mile, while
     almost none runs over 2,000, so "coast to coast" is worked out over a company's loads, not one load.
  7. The way out of debt (P44). Found while playing: a company 22,185 FD in debt, two weekly checks from being wound up
     and owed 95,377 FD by its customers, was told to sell a truck. Now the warning says how many invoices to cash, what
     lands today after the fees, and has the button; What now? names it before a load, whose pay lands a month later.
  8. How the work runs now (Jeff, 2026-12-17: "I want to be much more aggressive in the development here"): four builders
     at a time, one screen and one worktree each, with a short brief and nobody waiting on anybody; the producer plays
     and corrects what they hand back, and it goes live. Rules and money are still measured before they ship. The test
     run is split over sixteen machines and a commit is tested once, on its own branch, so a batch takes about ten
     minutes from hand-back to the test page.
  9. Left for later: what the ladder counts, the 28-day limit on an owner-operator's time out and what a second
     wind-up costs (Jeff's calls, put to him on 2026-12-14 and 15); whether the two breaks on the new equipment tax
     are worth what they take from it (they about halve it).

- 2026-12-17 — the producer, on ruleset 0.29.0-phase0.53, what companies owe each other
  (economy-ruleset-0290-gate-2026-12-15.md and the producer's reviews, in the shared folder): the ruleset ships as
  gated, on Jeff's word of 2026-12-17, and the empty live world restarted on it the same day (371140b, page v80). It
  carries the director's six rulings of 2026-12-14 and Jeff's rule of 2026-12-01 on a loan in default. Every rule but
  one binds a person's company only and sits behind its own switch in the live levers; a world of bots alone is the
  same with them on and off. The one that binds everyone keeps an order's records to their known fields.
  1. Paying another company. A bill between companies is paid from what the payer holds, cash and the Reserve. The
     rest stays owed, and is paid oldest first as the payer climbs back above zero. A restart writes off what is left.
  2. Player leases. The rent is at most 3% of the tractor's value a week; the lessee holds two weeks' rent to take
     one, and the rest of the term to hand one back early. A tractor leased in isn't an owned truck.
  3. Going broke. The lease deposit and the paper the world owes are settled first. Standing orders wait for the
     restart. Capital moved to the owner's other company in the 84 days before the wind-up began is called back first,
     up to what is owed; the window is the producer's, and a config number.
  4. Hand bids. A hand bid is at least half of the load's Book now. A claim on a load won under Book now is priced on
     Book now. A load another person's brokerage posted pays its carrier at least the lane's floor.
  5. Staff. The 85% pay floor and the notices cover every kind of staff. A poach offer needs its bonus held until the
     move. Severance is paid on the most the person was paid since being hired.
  6. Tenders and maintenance. A tender is accepted when its booking is made. One released before pickup, or not picked
     up, counts as refused. Any day on deferred maintenance marks its week on the records.
  7. Truck loans. Two missed payments put a loan in default; until the next weekly check it can be restored for what
     the missed payments left unpaid and a 5% late fee (the fee is the producer's, and a config number), with a late
     mark on the credit record. After that the lender takes the truck, at that check if it stands idle at a hub, or
     else when it next delivers. The lender holds a truck with a loan on it: it isn't leased out or scrapped, and a
     sale or trade-in covers what its loans owe. A purchase loan can be paid off early: its balance and a week's
     interest.
  8. The page. Every rule has its words on the screen where it applies and in the guide. Orders that are refused name
     a truck by the player's own number. A company started again after a wind-up keeps its Money and Finance open.
  9. The holding cost stays: 2% a game week on cash over a company's working capital, the larger of 25,000 FD and its
     last four weeks of spending, with the Reserve's shelter (Jeff, 2026-12-17, after weighing three other ways: to
     drop it, to have auctions for scarce yard spots in its place, or a higher tax on new trucks). What the gate
     measured, at 2% and at 0, ten seeds each way: the floors and the band hold at both. Cash doesn't gather into a
     few hands at either; the ten richest companies hold 5 to 10% of all company cash. The charge is a small part of
     what refills the freight budget, 1% in a world's first year and 6% in its second; without it the second year's
     freight pays 1.8% less. A newcomer's month doesn't move. From the same runs, an extra 12% on new trucks and
     trailers would bring in about 8.5M FD over four years against the charge's 22.9M, and nothing from cash that
     stands idle. The charge falls each game week, 42 real hours, so four times in a real week.
  10. The gate (PASS, 10 of 10). The four-year world of bots is the same as 0.28.0's and 0.27.0's, to the byte but for
     the version's name, so that gate's floors stand: carriers at 80% of the twin at worst, 149.6M FD emitted net
     against 276M planned. The newcomer's month is the same in all 240 runs: 10,162 FD on 9.1 loads. New this time, a
     crowd: 10 or 30 newcomers in one world earn about what one alone does (8,763 and 9,413 against 9,674); 100 of
     them, ten at each starter hub, earn 7,704, and 32% end the month under their starting cash against 14%. What
     drives it is the loads at Book now going to other newcomers; the freight near the hubs doesn't thin.
  11. Left for later: what a crowd of newcomers at one hub costs each of them; a hand bid is read again only when it
     is placed, not when the round clears; the lender's write-offs when bots sell financed trucks under the loan; what
     the ladder counts, the 28-day limit on an owner-operator's time out, and what a second wind-up costs (Jeff's
     calls, put to him on 2026-12-14 and 15).

- 2026-12-12 — the producer, on ruleset 0.28.0-phase0.52, Book now first (economy-ruleset-0280-gate-2026-12-12.md and
  the producer's reviews, in the shared folder): the ruleset ships as gated, on Jeff's word of 2026-12-12, and the
  empty live world restarted on it on 2026-12-13 (b59d35f, page v79). It carries the director's five rulings of
  2026-12-11 below, one of them amended in point 2, and what a code review, a second read of the rules, six browser
  checks and a first-time player's pass found on the way. Every rule binds a person's company only and sits behind its
  own switch, fourteen of them on in the live levers; a world of bots alone is the same with them on and off.
  1. What went in. A player's dispatcher never bids under a load's Book now. Its first rules book a load at Book now
     between rounds whenever Book now pays the owner's floor, and bid only for more. An idle truck also reads the
     loads ready by the end of the next day. A truck on a load is planned from the time it is usually free, 12 hours
     ahead, and takes only what it can make from the latest. A person's new company starts with "Stop in a town at
     night" on. An order for days off can be called off until the days off start, a driver due home within five days
     takes loads that end no farther from home, and the run home empty is posted a round ahead with its miles and
     cost. The engine keeps what the cards and the log need after a reload: a line for every round with no bid, what
     each entry was judged against, the run home, and a stopped truck's cause.
  2. Amended and added by the producer. (a) Ruling 1's rule 5 counted the wait for a load ready on a later day only in
     the ranking. It now counts in the floor's test too: such a load must clear the floor plus the wait, at the
     routing's value of an hour, in the look, the bid and every card. On the first measure a newcomer booked 2.7 such
     loads a month and 27 of 64 waits ran over a day; with the rule, 1.25 a month and waits over a day fall from 1.20
     to 0.25 a month, for the same net. (b) At a round the look for Book now runs again once the round's new loads are
     posted, for a truck that took nothing at the round; before, it read the board a moment too early. It books 0.91
     loads a month. (c) The cards and the empty-run order judge a load by the dispatcher's own floor, the cheap way
     out included, so a card never calls a load paying that the dispatcher will refuse. (d) The planning clock knows
     when a resting truck's hours come back, for a night's rest and for the week's restart, so its free time stands
     still through the rest and the dispatcher plans it on time; before, the time moved an hour later with each hour
     of the rest. (e) A truck that sleeps in a town and does not drive stays in that town: the town's detour is taken
     once for a stay, not again at each duty day of a restart. (f) An owner-operator who books a load during days off
     is no longer on days off once the truck sets out: before, the days off ran on wherever the truck went, with per
     diem charged away from home and no bid placed. The page asks once, in the row that books the load, and says what
     the owner gives up: the five days at home in a row that fully rest a driver.
  3. Idle fuel on days off ships switched off, waiting on Jeff. The director's ruling 3 has a truck on days off at
     home burn no idle fuel. It is built to waive only a day that began with the driver already on days off, and it
     stays off until Jeff says, since his rule of 2026-10-29 is that a truck that sits costs money. It is worth 84 FD
     a month to a newcomer, exactly the fuel waived, and changes no decision in 240 months. The director, the economy
     and the producer recommend on.
  4. The gate. A 60-day world of bots alone is byte for byte the same on this ruleset and on live, and the same as the
     world the 0.27.0 gate proved, so that gate's four years stand: ten seeds of ten pass, carriers at 80% of the twin
     at the closest against a floor of 75%. The ten-day digest is 0.27.0's.
  5. The newcomer's first month, ten starter hubs, 24 seeds a hub, the page's first rules, on the engine as it ships:
     10,162 FD against 7,080 on live values, ahead at every hub. (The gate's own arm ran before point 2's (d) and (e)
     and read 10,063; the two are level.) Loads 9.10 against 8.14. A month of three loads or fewer comes in none of
     the 240 against 4, and a month that ends under its starting cash in 26 against 96. Six months, six seeds, on the
     gate's arm: Dallas +12,398 over live and Miami +7,112, with no liquidation; cash reaches a van's 18,000 dealer
     price 17 to 28 days sooner.
  6. What it costs, and what is watched. A newcomer's first month is 44% richer than on live values, on top of
     0.27.0's rise. One newcomer is paid 4,911 FD a month more in freight than the same seat on live; the world's FD
     created does not move with it, because the cap's budget holds and the bots' share gives way. About 28M FD of room
     stands under the planned curve at that date; the economy reads a few hundred such newcomers at once before the
     cap's rate dial reaches its floor. The supply dial stays frozen. Late loads and no-shows are watched: 6 and 2 in
     240 months against 3 and 3 on live, tied to no one booking rule; of 1,051 loads booked ahead, those planned while
     the truck rested ran late no more often than those planned on duty. Jeff may overrule the rise.
  7. How it was checked. An independent review of the engine found nine things: five are fixed in the engine, three on
     the page, and one is first on the next list (point 8). A second read of the rules as a player would lean on them
     led to (a) and (b) of point 2 and to the form of point 3. Four browser checks at phone width compared what each
     card said the dispatcher would do with what the log then showed: 12 of 14 readings held in the first re-check and
     10 of 11 in each of the next two, the misses a resting truck's time, fixed in (d), and a line that named the
     round where the look booked first, fixed on the page. Seen in a browser: no card line over six lines, the lease
     minimum the same on every card, cards fresh after an order, a resting truck's time standing still and the look
     booking at the minute named, Julia's cards in view at phone and desktop width, the wait named on bookings and
     refusals. On tests alone, not reached in a browser: two trucks of one trailer type on one board (no two cards
     name one load; a hand bid is left alone by the other truck's looks), the look after a round booking a load, the
     cheap way out's floor on the cards, a stopped truck's card. A first-time player at phone width then played
     sixteen game days with the dispatcher on: three bookings and a run home came at the minute the card had named
     (the first ten minutes 8 of 10, real trucking 8, clarity 6). Everything it met was around days off: a hand
     booking that failed without a word behind a second sheet, days off that followed the truck out (f), a heading
     that said bid where the card said book, and no word on when the run home would go. Fixed, and looked at in a
     fifth browser check: 12 of 12 of the dispatcher's actions came as the card had said, and the booking on days off
     took one row. A sixth, short look confirmed that row's words and button at phone width. The whole suite passes on
     the shipped tree: 213 test files, 1,971 tests, and the ten-day digest unchanged.
  8. Left for the next ruleset, in order. The planning clock across a missed appointment's wait can give a latest free
     time hours early. A town-night truck that begins a leg with under a day of its week left waits in town for its
     restart, is billed a night at each duty day, and its free time moves at each. A wait for a dock to open counts in
     a load's ranking and not in the floor's test: the player's truck was booked on a Saturday evening for a dock that
     opened on Monday. A newcomer's dispatcher takes a load back into a market it was just stranded in. The page's ETA
     and the free time run on two clocks, so the ETA can move ten hours when a truck stops early for the night. A card
     has no word when a truck's usual free time is past its load's deliver-by. Two lists on the page are both titled
     "Needs you". On a loaded leg the card gives the run home's miles from the delivery's hub, the idle card from the
     town. The floor's line reads backwards where a wait is added to it. Not measured: each lever alone, the cheap way
     out ticked, more than one person's company after the same Book now, a home region in miles, the first year.

- 2026-12-11 — the director, on the producer's brief after the first-time players' passes over P16 to P18
  (director-dispatcher-booknow-2026-12-11.md, in the shared folder): five rulings for the next ruleset, beside item 1
  of 2026-12-01 and the director's rulings of 2026-12-07 and 2026-12-08. Each sits behind its switch, is sized by the
  economy on the newcomer's month and gated with the ruleset. They apply to human companies only; the bots stay as
  they are.
  1. Book now is the sure thing at the posted price; a bid is the gamble for more. A player's dispatcher never bids
     under a load's Book now. Its first rules book a load at Book now, between rounds, whenever Book now pays the
     owner's floor, and bid only for more. An idle truck's dispatcher also reads loads ready by the end of the next
     day, counting the wait at the pickup against them. A pickup that closes before the next round is booked or left.
     The log gives each booking's floor.
  2. A person's new company starts with "Stop in a town at night" on. The page says before the night when the truck
     will sleep on the shoulder, and a ticket stays in Needs you until it is read.
  3. An order for days off can be called off until the days off start. A driver due home within five days takes loads
     that end no farther from home. The run home empty is posted a round ahead and logged, with its miles and cost. A
     truck on days off at home burns no idle fuel, and a night at home still resets the days out.
  4. For a truck on a load the engine gives the time it is usually free and the latest. The dispatcher starts looking
     12 hours before the usual time, and books only what the truck can make by the latest.
  5. The engine keeps what the log and the cards need after a reload: a line for every round with no bid, what each
     entry was judged against, the run home, the empty-run order's reason and a stopped truck's cause.

- 2026-12-11 — the producer, on a first-time player's pass over the P17 build and on page batch P18 (0151fd8, with a
  follow-up at 22d6d18), the page reads the round's answer as the round will find the truck, Defaults puts back a new
  game's rules, and a driver due home is told of the run home: live on 2026-12-11 as a page-only republish, with no
  rules change and no restart.
  1. The player's verdict. A first-time player at phone width, on the P17 build, said "Nearly" and gave 7 of 10, the
     third pass running at that mark. The month added up to profit and cash in its world (9 loads, cards +17,312, of
     which 2 the player booked for +3,107 and 7 the dispatcher booked for +14,205). One bid lost, and the truck sat
     about 2.3 days with a paying Book now on its card, a seventh test world to show it. It had one blocker. Idle at
     Kingman, the card read "Leave it and your dispatcher bids 3.63 at Wed 18:00: about +1,004 if it wins." and "It is
     the only load it bids on at Wed 18:00", beside a Book now at +2,015; at the round the log read "bid Phoenix, AZ →
     Bakersfield, CA at 3.87/mi, 183 mi empty (past your 180 mi, after 1 d 4 h idle): won, profit about +210 FD". The
     same at Billings: "no load to bid on at Tue 18:00, so the truck may sit", then a win 222 mi empty. Its later
     items: three 250 FD tickets for nights on the shoulder with the night-stop tick off, none of them in Needs you,
     under a strip that read "Tonight: your dispatcher picks the stop on the way."; with days off ordered on a load
     ending 273 mi from home, Today said the truck sets off for home at the next round while the card said it may sit,
     and the log named no run home; every idle reading named a bid under the Book now beside it, and the dispatcher
     twice won the card's own load for 537 and 660 FD less; a pass closed by weather read "broken down" on the truck
     card; the month's lessor note came to 3 FD over its row; a card at home counted "22 days from home"; the
     empty-run order said nothing through two idle rounds; and the idle line named a town seen nowhere else on the
     screen. It did not reach a lease week the loads did not pay, days off on a load ending inside the home radius, or
     Needs you at 2.
  2. The blocker's cause. The page asked the engine what the dispatcher would bid at the round, and the engine built
     that answer from the truck as it stood at the reading. A truck's reach and its floor both ease with the hours it
     has no load, so by the round the truck looked farther and asked less than the line had said.
  3. What P18 does. For an idle truck the page asks the engine on a view of the world at the round's minute: the
     clock, the driver's days away as each day's end will count them, and the rent week. The line's rate, profit,
     reach and floor are then the round's; the rules sentence reads "up to 360 mi empty by then (your 180 mi, wider
     after a day with no load)" where the reach will be wider; and "It is the only load it bids on" stands only where
     the round's answer holds one bid. Tests play the hours to the round with the board held still and compare the
     engine's logged bids with the page's reading. Defaults asks first ("Put back a new game's rules? ...") and writes
     the rules a new game's switch-on gives, keeping the company's other orders. With a driver due home and the truck
     outside the home radius, the Leave-it line, the idle card and the log say what the home rule does: bids on loads
     toward home, else the run home empty at a named round with its miles and cost, then the days off. A shoulder
     ticket stays in Needs you with the month's count and sum, a "Tick it" button behind a confirm row and a "Leave it
     off"; the strip no longer says the dispatcher picks the stop where no stop is in reach. A stop on the road is
     named by its cause (held by weather, broken down, out of service, stopped for the police report), and weather and
     the police report are not counted in Needs you. The month's lessor note gives its sum and its distance from the
     row. A bid under the card's own Book now adds "Book now makes 1,011 more, and the load is yours now; the bid may
     win it for less, or lose it." Days off at home read "5 days off, from Sat 00:00 to Thu 00:00, 4 days left", with
     no count of days from home. The empty-run order says why no run is planned. A pickup the truck cannot make names
     the load. A won round with named losses reads as one account, and one tap on Stop empty runs opens one row.
  4. The worker's corrections and limits. "Book now pays" became "makes", the figure being profit. The lines say "its
     driver is due home", since the engine's flag is set by the owner's order and by the home-time rule alike. For an
     idle truck the Leave-it line's floor is the round's, which replaces the earlier rule that it reads the floor as
     it stands now. The log's line for a run home, the shoulder tickets and the cause of a stop are kept by the page,
     not the engine: a reload loses them, and a stop whose cause the page did not see reads "stopped". The log's
     no-bid line gives only the rounds the empty-run order had waited, since a reading taken after the round does not
     see the board the order read.
  5. QA in a browser. A QA worker at 375 px on the worker's build: 7 passed, 2 failed, 2 not reached. Passed: Defaults
     (a 5-line row, two buttons 40 px tall, nothing saved before Put back, then the switch-on sheet's rules with every
     tick off); days off "from Thu 00:00 to Tue 00:00" with "5 days left" and then "4 days left"; "Book now makes
     1,013 more"; and six rounds where the last reading named the load the round bid on, three of them to the cent.
     Failed: the log's line for a run home read "116 mi, about 100 FD" for a run the Leave-it line had given as "273
     mi, about 244 FD" and that cost 244; and two readings said "bids 5.38 at Fri 06:00" where the round bid 5.52 on
     the same load.
  6. The producer's first amendments. The run home's log line was priced after the run began, and for a truck already
     running empty the live world prices a turn at the nearest town; the tests ran with that switch off. The line is
     now priced for the truck as it stood idle, and a test sets the switch. A bid priced from what loads usually clear
     near moves with every load booked from that market before the round, which the page cannot know: the line now
     reads "bids about 5.38", and a bid priced over break-even keeps the plain rate. A truck running home empty was
     told "this load ends at home": it now reads "this run ends at home, so the 5 days off start when it arrives". The
     eased floor's words end "by then" wherever they are the round's and not the present's.
  7. The re-check and the producer's second amendments. A second QA worker on the amended build: 6 passed, 1 failed, 1
     not reached. Passed: the run home's log line with the Leave-it line's own figures ("273 mi, about 244 FD", the
     card at 273 mi to go, cash down 244); "bids about" at every reading (5.27 read, 5.27 bid); "by then" on every
     eased count; "up to 42 mi empty by then (your 40 mi, wider after a day with no load)" with the log's 42 mi; Stop
     empty runs' row in the tapped card only; and Defaults then Put back. Failed: at 98 and at 44 mi from home, still
     running, the card read "places no bid for this truck while its driver is on days off" and "the driver is home and
     due days off". Both lines now speak of the run: "... the 5 days off start when it arrives, unless a load is
     booked ahead first. Your dispatcher places no bid for this truck until they end." From the same pass: with the
     clock paused, ordering days off left the card's earlier bid line beside the new line, the page having kept its
     answer for that minute, and the answer is now read afresh; the empty-run reasons begin "As things stand", the
     order having planned a run an hour after the card said none was planned; and the best other bid's rate takes
     "about".
  8. Seen and not seen. Seen in a browser by the two QA workers: everything marked passed in points 5 and 7. The
     second amendments were not seen in a browser: tests play a run home inside the home radius and read both lines,
     and read the answer before and after days off are ordered on one minute. Tests alone cover the shoulder ticket's
     card and its two buttons (no ticket came in either pass), a stop named by its cause, the lessor note on a played
     month (it was tested on cards built in code), the pickup the truck cannot make and the won round's one account.
     The whole page suite ran clean before CI, 882 tests, the files that timed out under another program's load
     passing when run alone.
  9. Left. For the page: the hand-run offer calls a run "the best now" where nothing pays at its end; after Put back
     the log says a planned run was dropped because "you stepped in"; a truck held about 25 hours by the 70-hour rule
     read "On time" while its ETA slid; per diem is named in the sitting line at one sit and not at later ones; the
     month has no count of days sat or bids lost; and Julia's step after Book it takes about 4 seconds to rise. For
     the engine, from the worker: an answer read at a future round with the engine's own clock advanced; a log entry
     for the home rule's run; a record of a ticket seen; a cause on a stopped truck; and the empty-run order's reason
     in the log. For the next ruleset: the dispatcher bidding under a live Book now on the same load, and letting a
     truck sit beside a paying one; whether trucks should stop in a town at night by default, three tickets and 750 FD
     in one new player's month; whether a days-off order may be called off; idle fuel on days off at home; and whether
     a day's end near home should count as home time.

- 2026-12-11 — the producer, on a first-time player's pass over the P16 build and on page batch P17 (2349720), the
  page says both ways a bid it names can come to nothing, keeps each log line's words from the hour it was written and
  brings Julia's step into view on a phone: live on 2026-12-11 as a page-only republish, with no rules change and no
  restart.
  1. The player's verdict. A first-time player at phone width, on the P16 build, said "Nearly" and gave 7 of 10, as
     the pass before did. The month added up to profit and cash in its world (8 loads, cards +12,039, of which 2 the
     player booked for +4,960 and 6 the dispatcher booked for +7,079). Seven bids lost, and the truck sat about 3.3
     days with a paying Book now on its card, the sixth test world to show it. It had two blockers. "Leave it and your
     dispatcher bids 3.65 at Sat 06:00: about +1,523 if it wins" stood beside a Book now at +1,766, and the round's
     line then read "no bid. 1 load in reach held for local carriers". And the line for a truck on a job named a round
     later than the one the dispatcher used, twice in ten readings. Its later items: Julia's step after Book it and
     after a pay card's OK came up at half height with Next under the tab bar; the shoulder ticket on the first night
     named no switch; days off once ordered left the truck card; the truck card's sitting cost read 32 where Needs you
     read 62; the month's lessor row stood 1,270 over the pay cards' lessor rows, the four weekly lease minimums
     within rounding, with no word beside it; one round left no log line; lanes on the truck card had no states; and
     two paragraphs ran 8 and 14 lines. It did not reach an empty-run notice, days off at home, a vetting line or a
     lease week part-paid from cash.
  2. The empty-run notice, seen. A QA worker in a browser on the P16 build saw the notice hold true: "Runs empty to
     Los Angeles, CA at Sat 06:00 unless a load turns up or you act: 273 mi, about 244 FD from cash. 24 loads there
     pay this truck now."; the truck left at Sat 06:00 and cash fell 244. Its other findings went into P17: Stop empty
     runs acted on one tap, a logged no-bid line changed its words with the truck's state, the floor's field took a
     figure over its own limit, and the hours line read 5.1 h driven today and later 3.8 h.
  3. What P17 does. A Leave-it line that names a bid says both ways it can come to nothing, since another carrier's
     standing order can book a load at its posted price between rounds: for one bid, "Another carrier can book it
     before then, or the bid can lose; either way the truck sits.", and for several, "It wins one at most and may win
     none: bids can lose, and other carriers can book loads before the round; then the truck sits." After a round that
     placed no bid on the load the card named, the log says what became of it (booked by another carrier, back to
     local carriers first, or off the board), from what the page saw. The line for a truck on a job gives the
     planner's free time as "about ..., often sooner" and the first round as "as things stand, or a round sooner or
     later", and the Next load card's pickup and arrival read "about". Julia's step that comes up on its own raises
     the phone's sheet and comes into view, after a waiting pay card's OK. The shoulder ticket's line in Today points
     to the night-stop tick. The truck card keeps a line for days off or a run home once ordered. What sitting costs
     names per diem where the day's end will charge it, so the truck card and Needs you agree. The month's lessor row
     has a note tying it to the pay cards' lessor rows and the weekly lease minimum. The log names the no-bid rounds
     the engine's log dropped ("No bid at the 3 rounds before either, from Fri 06:00."). Lanes on the truck card and
     in Today carry states. The Home time rows are shorter. Stop empty runs asks in a confirm row first, from the
     truck card and from Needs you. The floor's field keeps to the engine's 500% and the toast says when a figure was
     cut. The hours driven today read a fresh day after the duty reset.
  4. The worker's corrections of the producer's brief. The brief's cause for the first blocker, a first call on the
     load, was false: a load on a first call is offered to nobody else, so the dispatcher's answer never names it. The
     cause was a load booked by another carrier between rounds. An empty-run order ticked again plans "at a later
     round", not "at its next round"; the first round a truck on a job bids at can be a round later as well as sooner;
     the month's lessor note needed a second form for a minimum part-paid from cash; and the days-off row's line on
     what the load in hand pays toward the lease minimum needed three forms, since it holds as first written only when
     the load pays all of it.
  5. The producer's review sent it back once. As first built, every logged line read from its entry alone, which kept
     its words steady but dropped four things the log used to say: how far the dispatcher looked, when held loads open
     to everyone, what priced a lost bid, and that a won load was past the owner's empty miles. In the second round
     the page keeps one record for each entry, made in the entry's first hour, and the four come from it; an entry
     with no record (after the live page is reloaded, say) reads in plain words with no clause. Julia's "The truck
     rolls" was cut from 14 lines and had lost her own last line; it is back, and the step is 11 lines by the tests'
     count.
  6. QA in a browser. A QA worker at phone width on the first round's build: 24 checks passed, none failed, 3 not
     reached (the log's sentence for a named load gone by the round, a shoulder ticket, the month's lessor note).
     Seen: the first screen still shows the map; after Book it the sheet is at full height with Julia's step 8 px
     under its top and Next in view; the pay card comes first and her step after its OK; a sheet dragged to half stays
     there; both cautions, each once; the first bid came at the round the line named each time a bid came; "No bid at
     the 2 rounds before either, from Fri 06:00." against the rounds that had passed; a logged line the same idle,
     loading and after a rules change; Stop empty runs' confirm row with both buttons 40 px tall and nothing switched
     off until the second tap; the Home time rows at 4 lines; "Days off ordered" on the truck card from the order to
     the driver's arrival home; the sitting cost's figures matching what cash lost at each day's end (32, then 62 away
     from home after a day idle); lanes with states inside 337 px; 600 saved as +500% with the toast; and 0.7 h driven
     in the first hour after two days sat. It also saw an empty-run notice that will not run say so: "A load in reach
     pays this truck where it stands now, so as things stand it won't run. It checks again at Sun 06:00."
  7. The producer's amendments, from QA's other findings. With days off ordered, the line for a truck on a job still
     promised a first bid at a round; on delivery at home the driver went straight to days off and no bid came. The
     line now reads, where the load in hand ends inside the home radius: "Leave it: days off are ordered and this load
     ends at home, so the 5 days off start when it delivers, unless a load is booked ahead first. Your dispatcher bids
     at Sat 18:00 only if the load has not delivered by then, and not during the days off." And a lost bid's sentence
     read "Its bid was over your floor" straight after the winner's name; it reads "Your bid was".
  8. Seen and not seen. The producer saw the final build in a browser at phone width, in a new test world: Julia's
     "The truck rolls" at 4 and 5 lines with her own line last and Next above the tab bar; the second round's record
     across a real round ("Fri 18:00 · Truck 1: no bid. No load it can haul starts where the truck stands (empty miles
     0).", the same after the empty miles went back to 180 and after the test world was reloaded, which replays its
     hours); the days-off line at 5 lines; and, on delivery at home, the driver on 5 days off at once with no bid at
     the round between. The whole page suite passed on the final tree (853 tests). Tests alone cover: what priced a
     lost bid, a win past the owner's empty miles, when a held load opens, the log's sentence for a named load gone by
     the round, the ticket's pointer, the month's lessor note in both forms, and the three forms of the days-off row.
  9. Left. For the page, first in the next batch: the form's Defaults button saves, at one tap, the engine's default
     orders (a bid at break-even +25%, 150 empty miles, booking between rounds, empty runs up to 400 mi and
     contracts), not the rules a new world's switch-on gives. Then: a won line's "its bids on 3 other loads were
     dropped" above four separate lost lines of the same round; Stop empty runs' confirm row opening on both cards at
     once; a days-off row and a long home-region line still at 7 lines; the pay card's height; the form's floor
     reading 0 before switch-on; no count in the month of days sat or bids lost; and an empty-run order that says
     nothing before its second idle round. For the engine, from the worker: its log keeps only the newest no-bid round
     of a run and no reach, opening round, price mode or named load with an entry, which is why the page keeps its own
     record; it gives no soonest free time for a truck on a job; and an empty run cannot be stopped for one truck. For
     the next ruleset: six test worlds now show the dispatcher at its defaults letting a truck sit while Book now
     loads with profit stand on its card, so whether it may take a Book now load when its bids keep losing is the
     first question; whether a days-off order may be called off; whether trucks should stop in a town at night by
     default, since a first night with the dispatcher off can end in a 250 FD ticket; whether idle fuel should be
     charged on days off at home; and whether a day's end near home should count as home time.

- 2026-12-11 — the producer, on a first-time player's pass over the P15 build and on page batch P16 (8127728), the
  page gives a truck on a job the dispatcher's own answer, announces an empty run only where the engine will run it
  and opens a tab at its top or at Julia's step: live on 2026-12-11 as a page-only republish, with no rules change and
  no restart.
  1. The player's verdict. A first-time player at phone width, on the P15 build, said "Nearly" and gave 7 of 10; the
     two passes before gave 6. The month card added up from the pay cards kind by kind in its world (8 loads, cards
     +6,362, of which 3 the dispatcher booked for +979 and 5 the player booked for +5,383; 2,763 on no load's card;
     profit +3,599; cash 6,899 by its own ledger). It had two blockers. While the truck was loading, loaded or
     unloading, "Leave it" named a round and gave no figure: it left a Book now at +1,659 beside that line, the
     round's two bids lost, and the truck sat about two days. And with the standing empty-run order on, the card said
     "Runs empty to Indianapolis, IN at Sat 18:00 … 322 mi, about 259 FD from cash. 0 loads there pay this truck now."
     while two lines under it the same card said the truck may sit; at the round the log said it would not run.
  2. What else it found, all taken into P16: Julia's steps opened out of sight after a delivery or a tab switch; the
     idle card named strict vetting and gave no way on; each Monday said nothing of last week's lease minimum, and
     Money listed it like a cost from cash; the month card's rows used other names than the pay cards'; a tap on
     "Needs you: 1" opened nothing; the two home buttons began with the same words; idle fuel was charged on home time
     at home while Money said it burns with the driver aboard; and, smaller, an empty "⋯" menu, a fold in the log that
     did not say what it dropped, and a lost bid with no word on how a load is awarded. In its January the dispatcher
     at its defaults lost 8 bids, and the truck sat about 3½ days with a Book now load that paid standing on its card.
     It did not reach a lease minimum taken from cash, a ticket, a second truck or a defect.
  3. What P16 does, in page code only. "Leave it" reads the engine's answer for a truck on a job too: before the
     dispatcher has planned the truck's next load it says when the truck is free, when the dispatcher starts looking
     and the first round it bids at; once planned it gives the round's other bids and the most they can win; and every
     form that names a bid ends on "it may win none". A standing empty run is tested as the engine will test it at the
     round, and is never announced as running where that test fails, in the card's line, the log and Needs you. A tab
     opened from the bar opens at its top, or at Julia's step when one waits there, and her step comes into view after
     the pay card's OK. The vetting line says whose rule it is, how many loads it holds and what is open. Money notes
     how the lease minimum is paid, and Monday's line on Today says when the loads paid the week. The month card takes
     the pay cards' name for the settlement fee. "Needs you: 1" lands on the need's card. The home buttons say what
     each does. Idle fuel on days off is said on Money and shown on the truck's card. The first month's close goes by
     the world's calendar. The log's fold says what was dropped. No empty "⋯". A bid lost to a carrier that bid more
     says so, with the award rule. Julia's buttons are outlined inside another card.
  4. The worker's corrections of the producer's brief, all kept. The days-off button goes home on a load or empty, so
     it reads "Head home after this load for 5 days off", not "Run home". A load's poster scores the bids, on four
     parts (the rate, the carrier's record, the empty miles to the pickup and a home edge), so the lost-bid line does
     not say shippers weigh two. The engine tests a standing empty run at every round, not once at its due time, so
     the line says so. And the first month's close counts from the world's calendar, not the company's first day.
  5. A browser check by a QA worker before the producer's review, with a measured checklist at 375 px on the worker's
     build, played from Jan 11 to Feb 3. Three fails. A tab tap dropped a sheet dragged to full height back to half,
     so with Julia's step at the sheet's top her Next stood 112 to 236 px under the tab bar's top. On home time "Leave
     it" said "your dispatcher bids at Fri 06:00" and no bid was placed, three rounds running: the round's answer was
     a skip, and the old line named the round all the same. And one tab tap of five did not open at its top: it landed
     on a pay card not yet acknowledged, which is the pay card's own rule and stays. Smaller: the sitting line twice
     on a home-time card; "closes in 1 days"; a confirm button that said "Run home" under words that said the truck
     may go on a load; and the month's lessor row under the cards' name, 8,908, where a card's lessor row leaves out
     the part of the share that paid the week's minimum.
  6. The producer's amendments. (a) A truck the round reads no load for is told "your dispatcher places no bid for
     this truck", with the days off left for a driver at home, in place of a round it would not bid at. (b) The
     not-yet-planned line gives the truck's free time first, then when the dispatcher starts looking, then the round
     by name. (c) A tab tap raises the phone's sheet and never lowers it, and a tab opened at Julia's step opens the
     sheet at full height. (d) The sitting line shows once on home time. (e) The month's close counts "1 day". (f) The
     days-off row's confirm button reads "Head home". (g) The month's lessor row keeps its own name; only the
     settlement fee takes the cards'.
  7. Seen at 375 px by a screenshot or a measured box, by real taps. By the QA worker on the worker's build: four tabs
     opening at their top (and one at 1,280 px); a load's sheet and Back; Needs you landing on the truck's card;
     Julia's outlined buttons against the pay card's filled OK; the home buttons and their confirm rows inside the
     screen; twelve Leave-it readings on a truck on a job, each not-yet-planned round the first round the dispatcher
     then bid at; the lease minimum note, and two Mondays with "Nothing came out of cash" and cash unchanged; the
     home-time sitting line with its 32 FD chip; the month's countdown; and no console errors. By the producer on the
     amended build: with the sheet at half, a tab with no step opened at half; the Truck tab with Julia's step waiting
     opened the sheet full, her card's top 8 px under the sheet's and her buttons 141 px above the tab bar; from full
     a tab stayed full; the days-off line with "4 days left" beside the card's "4 days off left"; the sitting line
     once; and the month's two rows. Covered by tests alone: the empty-run notice where the engine's test fails, the
     vetting line, a week the loads paid in part, a bid lost to a carrier that bid more, Return lease's day on a
     phone, Needs you at 2 or more, "1 day" and the "Head home" button.
  8. Left. For the page: the Leave-it paragraphs run six to eight lines on a phone; the pay card is long; the reload
     card's buttons sit under the fold; the form's floor reads 0 before switch-on; the test page does not recount pay
     cards after a reload; the month gives no count of days sat or bids lost; and, in the test world only, Space
     unticks a focused checkbox. The worker's report on the pay card's cost rows: the books carry each load's postings
     by kind, so a card's Fuel, Truck upkeep and Tolls rows could be the books' own and tie to the month by kind, with
     empty runs, idle fuel and repairs between loads still on no card. For the next ruleset: in five test worlds now
     the dispatcher at its defaults let a truck sit while Book now loads with profit stood on its card, so whether it
     may take a Book now load when its bids keep losing is the first question; whether idle fuel should be charged on
     days off at home; whether a day's end near home should count as home time; and whether trucks should stop in a
     town at night by default.

- 2026-12-11 — the producer, on a first-time player's pass over the P14 build and on page batch P15 (aa60cd7), the
  page says what leaving a load to the dispatcher holds, what sitting costs a day and how the month's rows tie to the
  pay cards: live on 2026-12-11 as a page-only republish, with no rules change and no restart.
  1. The player's verdict. A first-time player at phone width, on the P14 build, said "Nearly" and gave 6 of 10, as
     the pass before did. P13's blocker was fixed: the month card added up to the FD in its world (9 loads, pay cards
     +21,788, 2,841 on no load's card, profit +18,947). It had two blockers. Under a Next load card the dispatcher
     would not bid on, "Leave it" said the dispatcher bids "on other loads, not this one" and gave no figure; in that
     world it left Book now loads at +2,058 and +2,239 on the card and then won a load at about +52. And Julia's
     last-load line ended "you kept −80 FD", which was the load's cash, beside a month card whose "kept" is not cash.
     The first was the producer's own amendment to P14: the line showed whenever the round's answer had no skip,
     without asking whether the answer held any bid.
  2. What else it found, for later, all taken into P15: the month's rows against the pay cards by kind (upkeep 1,863
     against 1,763, a Taxes row of 124 no card named, fuel 19 apart, the 300 of the first day); a bid lost at 8.89 a
     mile to 3.38 with no reason given; a log of five lines; a load's sheet opening at the board's scroll; "due home"
     with no word on home time; "318 unpaid" where the load in hand pays it; no cost of sitting on the idle card;
     where the night-stop tick is; and a month named January that closed on Jan 31 00:00. It did not reach Julia's
     "Turn it on", Return lease, a minimum taken from cash, a ticket or per diem charging.
  3. What P15 does, in page code only. "Leave it" under a card the round places no bid on says what the round holds as
     the board stands: no load to bid on, so the truck may sit, or how many other loads it bids on, that it can win
     one at most, and the most it can win with its lane and rate; the idle card agrees. Julia's last-load line ends
     "Cash from this load", the pay card's own cash, with a quick-pay or factor fee named. The month card gives each
     kind's figure where the kinds add, notes under Maintenance how the cards' cost rows tie to the books, splits
     Taxes by part, says where the opening 300 went and gives the month's days. A bid lost over the floor says what
     priced it. The log folds the bids a truck lost only because it won another into the won line and keeps ten more
     lines under Earlier. A load's sheet opens at its top and Back puts the list back where it was. Home time says
     when the load in hand's lessor share pays the unpaid minimum. The idle card says what sitting costs a day, and
     the shoulder line says where the night-stop tick is. The fuel tax note gives the books' 30-day period, and "Head
     for home after" says what it does and when the days out count again.
  4. The worker's corrections of the producer's brief, all kept. A pay card splits its load's whole cost into Fuel,
     Truck upkeep and Tolls rows by the page's own estimate, so a card's row and the month's row differ and only the
     rows together tie to the books; the note says so and gives both sums. The night-stop tick is just under More
     rules, not inside it. Days off do start when a due driver's truck stands within 150 mi of home, and the days out
     count from 0 at the end of any day the truck stands there, days off or not. Sitting's fuel is charged at each
     day's end, so the line gives a daily figure.
  5. The producer's five amendments. (a) The month's sentence gives the kinds' figures also where they miss the total
     by no more than rounding can make, then "Those come to N, within R FD of it: each figure is rounded."; the
     worker's draft gave no figures unless they added to the FD, which a played month seldom does. (b) A lost bid's
     line keeps its words when the bid order is changed after. (c) What sitting costs a day is also on the idle card
     of a truck a day idle with loads in reach that pay, which the worker's change had left out and which is the first
     such card a player meets, and under the Leave-it line of an idle truck with no card of its own. (d) The log's
     Earlier takes the fold's rule and a 40 px target at a phone's width; it was 21 px. (e) The upkeep note gave
     "tolls 54" over a Tolls row of 53, because the month's rows are made whole together and the note rounded alone; a
     kind whose whole row was on the loads now takes the row's own figure. (c), (d) and (e) were found in the browser,
     not by a test.
  6. Seen in a local preview at 375 px, by screenshot or measured box and by real taps: a load's sheet opening at its
     top from a card 2,976 px down the board and Back returning there (and at 1,280 px); the Home time row with "318
     unpaid now; this load's lessor share pays it when it delivers", whole above the tab bar; the Leave-it line with
     no bid and with one other load; the sitting line on the idle card, the sat card and, as page text, under the
     Leave-it line; the log's lost-over-the-floor words and Earlier opened by a tap; Julia's "Cash from this load:
     +171 FD" equal to the pay card's cash; Money's fuel tax note; and three month cards, one whose cards were
     part-counted (no sentence) and two whole months whose sentences and notes were added up by hand, the last on the
     final build with every part of the note equal to its row. Covered by tests alone: the Leave-it line with several
     other loads, the shoulder sentence, a load that pays part of the minimum, a fee in Julia's line, and a month
     where income leads.
  7. Left. For the page: the pay card's Next and OK look alike and the card is long on a phone; the reload card's
     buttons sit under the fold; the form's floor reads 0 before switch-on and 5 after; Money's "Lease minimum 318"
     beside the truck card's paid figure; the Leave-it line is long on a phone; the test page does not recount pay
     cards after a reload, so a month reloaded part-way gets no sentence; and the pay card's cost rows could be the
     books' own postings, so cards and month would tie by kind. For the next ruleset: in four test worlds now the
     dispatcher at its defaults let a truck sit while Book now loads with profit stood on its card, so whether it may
     take a Book now load when its bids keep losing is the first question; whether a day's end near home should count
     as home time; and whether trucks should stop in a town at night by default (the tick is off by default, and the
     producer's test world paid 250 to 500 a month in fines).

- 2026-12-10 — the producer, on a first-time player's pass over the P13 build and on page batch P14 (891936d), the
  month card adds up from the pay cards to the profit after the owner's pay: live the same day as a page-only
  republish, with no rules change and no restart.
  1. The player's verdict. A first-time player at phone width, on the P13 build, said "Nearly" and gave 6 of 10; the
     pass before gave 7. Both of P12's blockers were fixed: a red load's row said cash −126, its pay card said −145
     and the page explained the 19 between them, and Julia's step inside the pay card was readable. Its blocker was
     the month card. "January · kept 4,608 FD", "Kept includes 3,859 FD of your draw" and "Delivered this month: 4
     loads your dispatcher booked, profit +2,338; 3 you booked, profit +960" stood on one card and could not be put
     together: what the month made after the owner's pay was 749, and the card did not say so. Later on its list: with
     the dispatcher at its default settings the truck lost five bids at 10 to 50% over the winner (3.54 a mile against
     2.64, 4.93 against 3.38, 3.92 against 2.59, 3.56 against 2.34 and 6.11 against 2.99) and sat about four days in
     two spells at −62 a day while Book now loads of +216 and +394 stood on its card, and nothing said what had set
     those bids; the Next load card never said what leaving a load to the dispatcher would earn, and said "won't take
     it" on a load the dispatcher then bid on and won; a fuel tax of 503 came out on the 1st unannounced; per diem
     went by three names; Julia's "Turn it on" for empty runs acted on one tap; the Home time row named no cost;
     Julia's Next scrolled her words under the bar, and her dispatcher step pointed at a card 1,000 px away; the pay
     card's NEXT and OK look alike and the card is 1,367 px tall; the load sheet's arrival time ignores a night's
     rest; and the month card's "Starting money +5,000" stood against a top bar that opened at 4,700. It did not reach
     Return lease or a short lease week.
  2. What P14 does. Under Kept an owner's month card now has "Your pay as the driver, which stayed with the company"
     and "Profit, with your pay counted as a cost", its heading leads with that profit, and one sentence runs from the
     pay cards' sum, by who booked, through the costs on no load's card, named by kind, to the same profit; the Fuel
     row says how much was burned idle or resting; the draw line and the delivered line are gone. A losing bid says
     what set it: the dispatcher's form says it never bids under the floor for the load and what the floor counts, the
     log adds "Its bid was your floor for that load.", and Needs you and the idle card say the floor set the bids and
     name booking by hand. The Next load card gives the dispatcher's own bid on the load, its round and the profit if
     it wins, says "Your dispatcher won't book it" at Book now's rate in place of "won't take it" under the floor, and
     says "on other loads, not this one" under a card it won't bid on. Money gives the fuel tax so far this month, its
     rate and the day it is charged, and per diem's rule with whether it is charging now, and the cost chip names per
     diem. Julia's "Turn it on" for empty runs asks a second tap, with what it switches on, how far, the cost from
     cash and where to switch it off. Home time after this run gives the run home's miles and cost. Julia's Next
     brings her card's top back under the bar, and her dispatcher step says to scroll down the Truck tab. What now?
     gives the day Return lease opens and no button inside the term. And with the dispatcher off, "The reload" shows
     once after the second delivery.
  3. The worker's corrections. The brief allowed for a month whose trips cost less than their cards set aside; that
     cannot happen, since a pay card counts the trip's actual cost at delivery, and the worker left the case out. It
     dropped the brief's "whose row says what it does to cash" from the losing-bid sentence, since only a red load's
     row says it, wrote "the Truck tab" where the brief said "this tab" on text that shows on two tabs, found that
     Money's costs card has no total row for the tax to join, and reported that the reload step shows once, at exactly
     two deliveries with no bid order set.
  4. The producer's six amendments. From the review: where the month's sentence had no kind of cost to name, it called
     any difference between the cards and the books "each card rounded to whole FD"; it now says that only for a
     difference rounding can make and otherwise gives the figure plainly, a month the books joined part-way names no
     kinds and no idle fuel, and "on other loads, not this one" is said only where the engine's answer reads the
     round. From the browser check: on the test page a world reloaded in the middle of a month counts only the pay
     cards since the reload, so the sentence would have summed part of a month against all of it; it is now written
     only when every delivery's card was counted, and such a month shows the two new rows without it. The log read
     "lost, the truck won another load this round. Its bid was your floor for that load."; the floor sentence now
     follows only a bid another carrier won at a lower rate. And Julia's Next did nothing on a phone: the helper took
     the nearest of two boxes by name, which on a phone is one that does not scroll, inside the sheet that does. A
     real tap left her card's top at 315 px with the sheet's top at 439, her heading out of sight. It now takes the
     nearest ancestor that scrolls, and her card's top lands at 447. The batch's tests had passed on the first form,
     because they pinned its source text. From here on anything that scrolls or moves the page is judged by a real tap
     at phone width and a measured box, whoever wrote it.
  5. Seen and not seen. In a local preview at 375 px, by screenshot or measured box, the producer saw a whole January
     played without a reload: "January · profit +5,841 FD · kept 10,287 FD", the pay row at −4,446, the profit row at
     +5,841, and "Your loads' pay cards came to +8,317 (6 your dispatcher booked, +5,757; 2 you booked, +2,560). 2,476
     of the month's costs were on no load's card: the weekly lease minimum; fuel tax; office, permits and bonds; fuel
     while idle or resting; and per diem. That leaves +5,841.", every sum of which holds, ink on paper, 337 px wide.
     Also seen: the Fuel row's "of which 288 FD while idle or resting"; Money's fuel tax row with its rate and close
     date and the per diem row; the Next load card's "Leave it and your dispatcher bids 4.80 at Mon 18:00: about +517
     if it wins." above a Book now of +726; the Home time row with "about 894 mi, about 863 FD from cash", whole above
     the tab bar with 40 px buttons; "The reload" with the dispatcher off, once a market line of Julia's that held the
     caption was dismissed; her Next landing the next card's top 8 px under the sheet's top; and at 1,280 px the same
     helper finding the panel. Tests alone cover the "Its bids are losing" sentence and the log's floor sentence (in
     the producer's world the dispatcher won most rounds, and the two lost bids its log showed were above their
     floors), Julia's "Turn it on" second tap, What now?'s Return lease answer, and the fuel tax and per diem chips.
     No first-time player has judged P14; the next pass plays through a month's close without reloading.
  6. Not done, and what waits for the next ruleset. On the page: the pay card's NEXT and OK look alike and the card is
     tall; the load sheet's arrival time ignores a night's rest; the month card's "Starting money" against the top
     bar's opening cash; the test page does not recount a month's pay cards after a reload; the dispatcher form's new
     floor line is 105 px tall on a phone; nothing lists a day's costs once the chip has faded; and the smaller items
     the P13 entry lists. For the next ruleset: at its default settings the dispatcher bids over the market and the
     truck sits while Book now loads that pay stand in reach. Two worlds now show it: the player's five lost bids at
     the floor, and in the producer's world a bid of 4.65 a mile that lost to 3.51 where the usual clearing rate, not
     the floor, set it, and a won load of 88 miles at 7.21 that earned about +13 after 128 empty miles. Whether the
     dispatcher should take a Book now load when its own bids keep losing is Jeff's open question; the producer
     recommends that it should. The rules questions the P11 and P13 entries list wait with it.

- 2026-12-10 — the producer, on a first-time player's pass over the P12 build and on page batch P13 (5aed9ba), a red
  load says what it does to cash and the cost chip names what it took: live the same day as a page-only republish,
  with no rules change and no restart.
  1. The player's verdict. A first-time player at phone width, on the P12 build, said "Nearly" and gave 7 of 10; the
     pass before gave 6. It is the first pass to call the page safe to tap: every button that commits a truck or
     spends cash asked first, every confirm row sat whole on a 375 px screen and every button in one was 40 px tall.
     It ran a week that closed short of its lease minimum and found the page's account of it true. Its two blockers: a
     red load's row said "With your pay of 656 you end about 582 ahead" while the same sheet's cash line stood near −1
     and the pay card then read "Profit +51 FD · cash −18"; and Julia's "Getting paid" step, inside the first pay
     card, was dark text on a dark card. The first was the producer's own sentence in P12's brief: its figure was the
     pay less the loss, which is not cash, and the player read it as cash. It is the third batch running in which the
     producer's own call was the top blocker. The second the producer had reported as seen in the checks of P11 and
     P12, from the page's text alone. From here on, "seen" means a screenshot or measured colours and boxes, never
     text read off the page. Later on its list: the lease line never said that a load's 25% pays the minimum, and the
     Home time rows did not mention it; a night's chip read "−62 FD · 2 costs" and Money could not name idle fuel; the
     Next load card's Book now showed a rate and no profit; the after-run rows named no cost and said "You can't call
     it off" over a Cancel button; Julia gave no next step after the first delivery and pointed at a "Fleet card" the
     page does not have; the load sheet's money list squeezed its longest values; a "Send to" option was cut mid-word,
     its muted line overlapped its button and its row did not say that nothing there pays; the log said "No load for
     its trailer in reach" with no reach named; and the Newark hub read "Newark, NY". It did not reach the
     dispatcher's own bid beside Book now, because the producer's brief set the dispatcher's reach to 0, nor Julia's
     reload step and her offer of empty runs, Return lease or a ticket.
  2. What P13 does. A red load's Book now rows and the line under its sheet's Profit give the sheet's own cash figure
     ("Red by 201 at Book now, with your pay of 326 counted as a cost. Cash from this load: about −138."), with a form
     for a hired driver and one for when the cash is not known. The pay card and the month card set the paper's own
     colours for everything drawn inside them, so Julia's step inside a pay card is ink on paper. The lease line says
     the lessor's 25% of each load pays the week's minimum, the unpaid part is the minimum less what is paid, and the
     Home time row says the minimum still comes due and how much is unpaid. The cost chip names two costs with their
     figures and keeps the count for three or more, and Money's "This week's costs" has a row for fuel burned standing
     still. The Next load card's Book now gives the rate and the profit. The two after-run rows name where the truck
     runs from, the empty miles and the cost from cash, and end "Once set, it can't be called off." Julia points at
     the Money tab and the truck's card by the names the page uses, and her board step says a red load's sheet tells
     what it does to cash. On a phone the load sheet's money list gives every value at least 140 px and puts its two
     longest labels above their values. A closed "Send to" list ends in an ellipsis inside its card, its options say
     "0 loads pay" where none does, its confirm row says "Nothing there pays this truck today." and its muted line
     sits under its button. A round with no bid reads "No load it can haul within 180 mi empty." A second lease inside
     its minimum term says when Return lease opens. And a hub's own town takes the hub's name with the state at the
     hub's coordinates, so the page says "Newark, NJ".
  3. The worker's corrections and the producer's send-back. At an empty-miles setting of 0 the brief's no-bid line
     would have read "within 0 mi"; the worker wrote "No load it can haul starts where the truck stands (empty miles
     0)." It left Julia's order after the first delivery as it is, since the dispatcher's step is designed to come
     next, and reported that a player who keeps the dispatcher off never sees "The reload". The first hand-over set
     the new state on a place in the list the economy's tables also read. The producer sent it back, and the page now
     labels its own copy of the places while the economy's places stay the data's own, with tests that the economy's
     rows and the Newark market's mixes are equal to the data's. From here on a page batch that touches how a world is
     built gets a search of the data and engine packages for readers before it is accepted.
  4. The producer's amendment, from the browser check. The cost chip hung from the cash box's right edge, 180 px from
     the left of a 375 px screen, so a chip wider than that ran off the left side: the two-cost chip this batch adds
     measured 313 px and lost its first words, and P12's "fuel while idle" chip had already lost 11 px. The chip now
     starts at the cash box's left edge at every width, and on a phone it hangs from the top bar's left edge and wraps
     inside the screen. And the rules charge idle fuel in two places, at a day's end for a truck that stands idle and
     at a night's rest on the road; the chip named only the first and called the second "fuel", while Money's new row
     counted both. The chip now says "fuel while resting" for the second, and the row is "Fuel while idle or resting"
     with both in its note. P12's chip word shipped without its box being measured; from here on a chip or popover
     anchored to a small box is measured with its longest text before it ships.
  5. Seen and not seen. In a local preview at 375 px, by screenshot or measured box, the producer saw: a red load's
     sheet with the new line under Profit and a cash line that agrees with it, and its confirm row whole above the tab
     bar with nothing booked on the first tap; the money list with no value narrower than 172 px; the two after-run
     rows whole, with their costs; the lease line before and after a delivery; the first pay card with Julia's step
     inside it at 12.99 to 1, her buttons and the card's OK readable; the Next load button on one line inside its
     card; the "Send to" list at 337 px with a clean ellipsis and its row's "Nothing there pays this truck today.";
     "Newark, NJ"; the chip after the amendment at 320, 375, 900 and 1,280 px, and in play "−62 FD · fuel while idle
     32 · wages and per diem 30" and "−282 FD · fines and tickets 250 · fuel while resting 32" inside the screen;
     Money's "Fuel while idle or resting" row with its note; a month card on paper, its muted text at 7.96 to 1; and
     the log's "no bid. No load it can haul starts where the truck stands (empty miles 0)." Tests alone cover Julia's
     new board sentence and her steps after a first delivery, the line on when Return lease opens, the hired-driver
     form of the red line, and once more the dispatcher's own bid beside Book now: in the producer's world the
     dispatcher won a load every time the truck sat. No first-time player has judged P13; the next pass keeps the
     dispatcher at its default reach so that line can show.
  6. Not done, and what waits for the next ruleset. On the page: What now? still offers Return lease inside the
     minimum term, where the rules refuse it; with the dispatcher off Julia never shows "The reload"; nothing lists a
     day's costs once the chip has faded; the first pay card is 1,322 px tall on a phone; the board's profit pill has
     no word; "tight" on the market note reads as "hard to get a load"; the truck card's count of loads in reach and
     the log's can differ by one; Today's "Booked" line gives the gross; the market note can name another town than
     the delivery; and the month card's Fuel row does not set idle fuel apart. For the next ruleset: whether the
     dispatcher should take Book now when its own bid would earn less, which is Jeff's open question; that no action
     calls off a queued trip home, and a load booked ahead always goes before it; that the Newark hub's own town in
     the data is New York City; and the rules questions the P11 entry lists.

- 2026-12-10 — the producer, on a first-time player's pass over the P11 build and on page batch P12 (346e677), the
  load sheet asks too and a red load gets one answer: live the same day as a page-only republish, with no rules change
  and no restart.
  1. The player's verdict. A first-time player at phone width, on the P11 build, said "Nearly" and gave 6 of 10; the
     pass before gave 7. It played a good start, booked a red load on purpose and ran a week with the dispatcher at
     its highest floor and smallest reach. Its four blockers: the load sheet's Book now booked on one tap, a red load
     included; the "Send to" list was 897 px wide on a 375 px phone, so its confirm row's question and Cancel sat off
     the screen; a red load's sheet gave four different figures for one decision, and the pay card then gave two more;
     and a typed 0 in "Empty miles to a pickup" was saved as 180. The first was the producer's own exemption in P11's
     brief, which took a sheet opened for one load as the ask. It is the second time such an exemption was the top
     blocker, so from here on no Book now is exempt by where it sits. The second was a confirm row P11 added that
     passed on tests alone and was never seen in a browser, so from here on every confirm row is measured at 375 px
     before it ships. Later on its list: the idle card's Book now button showed cash where its sentence and its
     confirm row spoke of profit; "leave it: your dispatcher bids on it then" stood over loads that were gone by then;
     the dispatcher won a load at 3.91 per mile where Book now offered 5.10; the pay card's Profit and OK sat below
     the fold; Julia's board steps showed over a load sheet, her pay step did not show at the first delivery, her
     reload step said "the far end of the country" 100 miles from home and her offer of empty runs named no cost;
     nothing said the unpaid part of a lease week's minimum leaves cash on Monday; and a truck sitting idle showed a
     nightly fuel chip with no word on why. It found good that the idle truck explains itself round by round and that
     the log gives every round without a bid a reason. It did not reach a week that closes short of its lease minimum,
     the after-run home rows on a working truck, a ticket or Return lease.
  2. What P12 does. The load sheet's Book now, on the board and in the loads table, takes P9's second tap with the
     lane, the empty miles and the profit, and after a booking from the sheet the Truck tab opens at its top. Every
     Book now confirm row on a red load says where the load leaves the player. "Send to" options are short ("Columbus,
     OH · 109 mi · 87 FD · 2 loads pay"), no select is wider than its card, and a confirm row wraps inside its card. A
     red load's sheet gives one sentence under its Profit row ("Red by 283 at Book now. With your pay of 495 you end
     about 212 ahead."), with forms for a loss over the pay, a loss equal to it and a hired driver; the fold keeps
     only its part on bids, and the cash line drops its second total. A typed 0 in the empty miles is saved as 0, the
     form and the truck card say what 0 means, the other number fields keep a typed 0, and Save's toast names a figure
     it held to the form's limit. The idle card's Book now speaks in profit and its confirm row names the wait;
     leaving a load says it can go to someone else first; and the dispatcher's own planned bid, read from the engine's
     answer, sits beside Book now's rate and profit. The pay cards lead with one line, profit and cash. Julia's board
     steps wait while a load sheet is open, her pay step goes first while a pay card is open, her reload step names
     where the truck is, and her offer of empty runs names their cost. The lease minimum's line says the rest comes
     out of cash when the week closes and names that time, and the cost chip says "fuel while idle".
  3. The worker's corrections. The brief had the dispatcher bid at break-even plus the floor. It bids near where bids
     on the lane clear, and the floor is a least that eases as the truck waits, so the line that stands in when the
     engine gives no bid says so. An empty move costs fuel, tolls and other running costs, not fuel alone. The chip
     says "idle" where the brief said "parked", since parked is the page's word for a truck that burns nothing. The
     red sentence got a form for a loss equal to the pay. The producer took all four and made no amendment.
  4. Seen and not seen. In a local preview at 375 px the producer saw the "Send to" list at 337 px inside its card and
     its confirm row whole, with Cancel and the action both 40 px tall and cash unchanged; a typed 0 saved as 0 with
     the form's and the truck card's lines on what 0 means; a red load's sheet with the one sentence under Profit, one
     cash total and the fold's line on bids; the sheet's confirm row on a red load and on a green one, whole above the
     tab bar, with nothing booked after the first tap, Escape back to the button, the second tap booking and the Truck
     tab opening at its top; a pay card landing with its lead line in view; the lease line with its Monday; and, in a
     new world, Julia's board step gone while a load sheet was open, the first booking through the sheet's row with
     her card on screen, and "Getting paid" inside the first pay card. Tests alone cover the idle card's profit button
     and the wait in its confirm row, the clause on a load going to someone else, the dispatcher's bid beside Book
     now, Julia's reload line and her offer's cost, the "fuel while idle" chip, the loads table's confirm row at
     laptop width and the toast's clause on a held figure. No first-time player has judged P12; the next pass is aimed
     at a truck that sits a full day with the dispatcher on, a week that closes short of its lease minimum and every
     confirm row.
  5. Not done, and what waits for the next ruleset. On the page: the load sheet's money list still gives its figures a
     68 px column on a phone; the board's profit pill has no word; "tight" on the market note reads as "hard to get a
     load"; the truck card's count of loads in reach and the log's can differ by one; Today's "Booked" line gives the
     gross; the market note can name another town than the delivery with no word why; Return lease is not shown while
     the minimum term runs; and Money's fuel row does not set idle fuel apart. For the next ruleset: whether the
     dispatcher should take Book now when its own bid would earn less, which is Jeff's open question and now has its
     first evidence from play (3.91 per mile won against 5.10 offered); and the rules questions the P11 entry lists.
     That entry's last item, the dispatcher's log on rounds it leaves no line for, gets a check first: this player saw
     a reason on every round without a bid.

- 2026-12-10 — the producer, on a first-time player's pass over the P10 build and on page batch P11 (de4797e), every
  button that commits asks once: live the same day as a page-only republish, with no rules change and no restart.
  1. The player's verdict. A first-time player at phone width, on the P10 build, said "Nearly" and gave 7 of 10; the
     pass before gave 6. It found these fixed: the lessor's row reads as a cost, every pay card and cash line adds up,
     the Next load card shows what the lease holds, a load's time reads "takes about 7 h", the guide's table is one
     row per field, and the switch-on sheet's two lines are in view. Its two blockers: the Next load card's Book now
     and "Send home after this run" committed on one tap, and the idle truck's heading said nothing pays at Book now
     above a Next load card that showed a profit. The first was the producer's own call in P10's brief, and it was
     wrong. Later on its list: the night stop has no name on the form, the log says nothing on rounds with no bid, the
     board shows two pills that look alike, the pay card opens with only OK in view, Julia's steps lag, and Release's
     price moves with no reason given. The pass did not reach a red load, a lean lease week or a full idle day.
  2. What P11 does. Every button that commits a truck or spends cash takes P9's second tap with its own figures: the
     Next load card's Book now, the two Send home after this run, Return lease and Return to its owner, Fix, Send
     (driver), Send to and every run to a town, Rent, a yard trailer's Refurbish, Needs you's Fix, Accept and tired
     Send home, and What now?'s lease, hand-over and stranded runs. Bid stays one tap. The idle truck's heading names
     the dispatcher's reach, and a line under it names the paying load past that reach. The queued trip home names the
     job it follows and says a load booked ahead goes first. The night stop leads with its name, and the shoulder line
     points to it. The board's market note is plain muted text beside the one profit pill, and the load sheet gives
     the market line beside its reload line, each with its own measure. On a phone the pay card comes into view when
     it opens, its figure buttons and the last small controls (the cost chip, the alert dot, the return card's links
     and the company switch) are 40 px, and the home button's price line wraps inside its box. Julia's dispatcher,
     drive and pay steps show while their subject is on screen. The pay card's lease clause is two sentences that say
     what it does to profit. Release's rule sits under its button, the ETA uses the weekday form, and the guide's
     table ends every row with a period.
  3. The worker's corrections and the producer's amendment. The brief put the night stop's pointer "on the form"; the
     switch sits past the More rules fold, so the pointer says "on your dispatcher's card". The brief's "That is why
     profit is N above the board's" holds only when nothing else moves profit, so the clause has a second form for the
     other case. The producer took both. The producer's amendment: one sentence came out of the Return lease row, with
     its figure and its test expectations.
  4. Seen and not seen. In a local preview at phone width the producer saw the Next load card's confirm row with the
     lane, the empty miles and the profit, cash unchanged after the first tap, focus on the action, Escape back to the
     button and the second tap booking the load; both after-run home rows, one open at a time, with the miles home;
     the Release rule line; the night stop's name; the market note as text beside the pill and the sheet's two lines;
     a pay card landing with its title and rows in view after a later delivery and after a first delivery; and Julia's
     "The truck rolls" during the drive, "Getting paid" in the open pay card and "Set your dispatcher before you go"
     only after OK with the truck idle. Tests alone cover the idle heading with the reach and its "Farther out" line,
     the confirm rows on Return lease, Fix, Send driver, Send to, Rent, Refurbish and a tender's Accept, Needs you's
     rows and What now?'s, the shoulder pointer, the lease clause's cases, the ETA form and laptop width. No
     first-time player has judged P11; a pass aimed at a red load, a lean lease week and a full idle day is next.
  5. Not done, and what waits for the next ruleset. On the page: the pay card is taller than a phone's sheet, so on
     landing its Profit row is cut by 11 px and the cash line needs a scroll; the load sheet's money list gives its
     figures a 68 px column on a phone; the board's profit pill has no word. Rules questions the page cannot answer,
     for the next ruleset: whether a queued trip home can be called off, whether a load booked ahead goes before it
     every time, what the order does when the job ends with no crew, the ticket notice's wording (the engine's, naming
     no rule), whether the night stop starts on, and the dispatcher's log on rounds it leaves no line for.

- 2026-12-10 — the producer, on page batch P10 (baf9695), the home buttons, the phone's small controls and one name
  per rule: live the same day as a page-only republish, with no rules change and no restart. It takes three of the
  four items P9 left; the fourth, the dispatcher's log on rounds it leaves no line for, is the engine's and waits for
  the next ruleset.
  1. What it does. The truck card's home buttons (Send home · back to work, Home time · N days off and the two Send
     home now), the ways-out list's run home and What now?'s Send home take P9's second tap: a confirm row with the
     run's own miles and cost, one row open on the page at a time. "Send home after this run" stays one tap. On a
     phone every button, field, select and fold header is at least 40 px tall. The switch-on sheet opens with its
     empty-miles line and its no-run line first. Julia's "The reload" step leaves once a load is picked. The form's
     floor and home region lead with their names, the guide's Standing orders table is one row per form field, built
     from the form's own strings, and the guide's staff page and the truck card name the home rule as the form does.
     The board's market chip reads "Reno: market hot", and the hub card uses the Rates table's and the load sheet's
     words.
  2. The worker's correction. The producer's brief asked for the chip to say "reload good". The worker showed that the
     chip measures loads per truck, the Rates table's measure (hot, tight, loose, balanced), while the load sheet's
     reload line is another measure, so each keeps its own words. The producer took the correction.
  3. Seen and not seen. In a local preview at phone width the producer saw the confirm row on both Send home now
     buttons and on the idle truck's Send home, with the same figures as the button's own price line: the first tap
     spends nothing, a tap on the other home button swaps the row, Escape closes it. Every control measured was 40 px
     or more, the form's labels matched the guide's table row for row, the chip sat on one line beside the profit
     figure, the switch-on sheet showed its two lines first, and "The reload" left when a load was booked. Tests alone
     cover the second tap sending the idle truck home, the confirm in What now? and in the ways-out list, the spend
     card that follows on a run over a quarter of cash, and laptop width. No first-time player has judged P8, P9 or
     P10; a pass at phone width is next.
  4. Not done: Return lease, Fix defects and Send driver act on one tap, as does the tired driver's Send home in Needs
     you; a few small controls are still under 40 px (the cost chip, the alert dot, the figure links, the return
     card's links and the company switch); the idle home button's price line runs 8 px past its box on a phone;
     Julia's "The truck rolls" can show early; the board's chip and the load sheet's reload line are two measures of
     one town with nothing saying so. The engine's items stand for the next ruleset, the log's missing rounds first.

- 2026-12-10 — the producer, on page batch P9 (6952820), the idle truck and the load it takes next: live the same day
  as a page-only republish, with no rules change and no restart. It takes the first two items left on 2026-12-09 and
  five smaller fixes.
  1. What it does. The idle truck's card names the load that is ready later (the one with the most profit, and how
     many more there are), with its empty miles and ready time, and puts its Book now first when the page's reading of
     the board gives the engine's count. Book now and the empty runs on that card take a second tap: a confirm row with
     the button's own figures. The Next load card says what the lease holds toward the owner's own truck, and gives the
     time a load takes in place of a rate a day. The reach lines give the rate: the owner's figure again for each day
     with no load after the first. Today no longer repeats the idle line for a truck whose own card is on the Truck
     tab. A profit that rounds to 0 reads 0, with no sign and not in red.
  2. The producer's amendment. A named load whose Book now would lose money read as a profit with a minus sign beside
     "your dispatcher bids on it then", as if the dispatcher were going after a loss. The card now says Book now would
     be red by that much.
  3. Seen and not seen. In a local preview at phone width the producer saw the Next load lines, the reach lines on the
     card, the form and the switch-on sheet, a named load on the idle card, and the confirm row on Run empty: the first
     tap spends nothing, Escape closes it, the second tap sends the truck. Tests alone cover Book now placed first with
     its confirm, the home run's confirm, a profit of 0 and the amended line. No first-time player has judged P8 or P9.
  4. Not done: Send home and Home time on the truck's own card still act on one tap; the dispatcher's log on rounds it
     leaves no line for, which is the engine's and waits for the next ruleset; one name per field between the form and
     the guide; tap targets under 40 px.

- 2026-12-09 — the producer, after a first-time player's pass on the build that shipped (ruleset 0.27.0-phase0.51 at
  b148dff; a leased truck from one hub, a phone-width screen, twelve game days): the player said "Nearly", 6 of 10, and
  its two blockers are fixed in page batch P8 (88acb8e), live the same day with no rules change and no restart.
  1. The blockers were both in how money is worded. The pay card showed the part of the lessor's share that paid the
     week's lease minimum as a row with a plus sign, which read as money coming in. It is now one cost row, the share
     past the minimum, with the whole share in its words and a note under it with no figure. A red load's sheet said the
     load likely loses money while the guide said a load red by less than your pay still leaves you ahead. The sheet now
     gives the three figures: red by how much, your pay, and what that leaves you ahead.
  2. Three smaller fixes went with them: the "At booking" sentence says what the card counts against the load in place
     of "more profit"; the board has a one-line legend for its green or red figure; a pickup past the owner's empty
     miles shows the hours with no load only at a day or more.
  3. Not done, for the next ruleset's page work: the idle truck's card naming a load that is ready later, a confirm on
     Run empty, the dispatcher's log on rounds it leaves no line for, one name per field between the form and the guide,
     and tap targets under 40 px. No first-time player has judged P8; the producer saw both pay cards, the red sheet and
     the legend in a local preview at phone width.

- 2026-12-09 — the producer, on ruleset 0.27.0-phase0.51, the dispatcher's ruleset (economy-ruleset-0270-gate-2026-12-08.md,
  economy-dispatcher-runs-2026-12-08.md and the producer's reviews, in the shared folder): the ruleset ships as gated,
  and the empty live world restarts on it. It carries the dispatcher's limits (item 1 of 2026-12-01), the two faults of
  2026-12-06's point 5, and the director's rulings of 2026-12-08 below, two of them amended in points 2 and 3.
  1. What went in. A player's dispatcher bids and books only inside limits the owner sets: a floor (the truck's
     break-even plus a margin), a home region, and how far it goes empty to a pickup. Every company's dispatcher, the
     bots' too, reads the loads within reach of where the truck stands and no longer only its hub's. A leased truck's
     floor counts the lessor's share only past what is still unpaid of the week's lease minimum, and the week is the
     earliest in which any truck could deliver the load. When a truck's bids would win several loads in one round, it
     gets the one its dispatcher ranked first. A player's empty miles and home region are measured by the road. Every
     screen gives one money figure for a load, its profit, with the owner's pay as the driver beside it. A truck with no
     load says why on its card from the round's own reading of the board, and each round with no bid leaves a line with
     its cause in the dispatcher's log.
  2. A truck with no load looks farther; its dispatcher does not run it empty on its own. This amends the director's
     points 3 and 4. The dispatcher looks one more of the owner's empty-miles figure each day the truck has no load, up
     to five times it and never past 800 miles, so every empty mile it drives is to a load already won. The empty run
     on a hope stays as the owner's own tick, off by default: a notice one round ahead, only to where a load pays the
     truck, at most a fifth of cash. In the second preview the run on by default sent a first-time player's truck 524
     miles to loads that were gone and then 714 more. On 24 seeds the wide reach alone kept 5,317 FD a month against
     5,087 with the run, level within the spread, for about three more idle days a month. Jeff may overrule this.
  3. A new dispatcher starts at 180 road miles empty and a home region of Anywhere. A region in miles pens a truck that
     starts at the map's edge: a newcomer at Miami kept 1,600 FD a month at 700 miles and 2,417 at 1,000, against 3,173
     on live values and 6,065 with no region. The owner can still set one, and the form says what it holds a truck to.
  4. The gate: ten seeds of ten pass over four years, in both arms. The bots' world moves little, and only through the
     wider read of the board: in year 1 they clear 1.1% more loads at a rate 0.9% lower a loaded mile, and idle
     truck-days are lower in every year. Bankruptcies 155 against 156; the bots' fleets 23 against 21. A careful
     starter buys a first truck at day 187 against 182. Net emitted 149.6M FD against 145.8M, both far under the
     planned 276M. The gate ran before the last three engine changes, which bind only a player's company: its 60-day
     world replays byte for byte on the engine as shipped, and with every new switch off the ten-day digest is
     0.26.0's.
  5. The bar of 2026-12-06 is met at all ten starter hubs. A newcomer's first month on the lessor's truck, the
     dispatcher on at its first rules, keeps 7,080 FD against 4,426 on live values (24 seeds a hub), ahead at every hub
     (the least at Atlanta, +1,989; the most at Houston, +3,967). A month of three loads or fewer comes in 4 of the 240
     against 34, never more than one at a hub. Dallas keeps 6,526 against 3,817, which is over 0.25.6's 5,900 with the
     lessor's ten points paid. The first year, ten seeds: Dallas 113,298 against 87,046 and Miami 98,212 against
     65,876, ahead on every seed.
  6. What it costs, and what is watched. A newcomer's first year is 30% richer at Dallas and 49% at Miami. That is one
     stand-in player among bots; a world of players earning it puts more FD in carriers' hands than the supply path
     assumes. This ruleset has no counterweight: the first live months are read against the path, and a counterweight
     goes to Jeff with figures if supply runs over it. Cash went under zero in two runs of 260 (a Columbus month, a
     Miami year). The rule that lets a dispatcher take a load under break-even to leave a dead market stays unticked:
     it cost about 340 FD a month for 1.5 such loads, not firm either way.
  7. Left for the next ruleset. The first rules bid at rounds and do not use Book now between them, so a dispatcher can
     lose a bid on a load whose Book now paid, or win one well under its Book now price (the tenth preview: a load won
     at 4.88 a mile with Book now at 7.51): the first rules with it are measured first, since it raises a player's
     income again. A bid follows what loads like it cleared near, which on a thin lane can stand at 1.5 to 2 times what
     wins (3% of lost bids): a cap at the lane's market is sized. After those, as planned on 2026-12-06: what makes an
     owned fleet pay over a truck's whole life, and what gives a player's brokerage volume and makes skill count. In
     the engine's next batch, small: the dispatcher's log keeps on each entry what it was judged against (a passed
     load's ceiling, when a held load opens, the owner's empty miles at the bid), which the page holds only until a
     reload; a no-bid line for a truck on a job; and the lease minimum's parts in whole FD (the week's parts can stand
     1 FD from the minimum shown).
  8. Shipped on 2026-12-09 (b148dff). Checked by the red team in three passes, by an independent review of the engine,
     and in eleven previews. A first-time player judged four of the previews and said "Nearly" each time; the ninth's
     two blockers (a pay card's lessor row reading "−0", and a red load's cash under zero beside "it comes to you either
     way") are fixed, and QA's rows on the tenth and eleventh previews pass (the eleventh: 8 of 9, none failed, one not
     reached). No first-time player has judged the build that ships. The live world restarted the same day with no
     company in it, opening at day 45.

- 2026-12-08 — the director, on the dispatcher's ruleset beside item 1 of 2026-12-01: the four rulings of 2026-12-07,
  amended after the preview's QA and first-time player's passes (director-sitting-2026-12-07.md and
  director-dispatcher-preview-2026-12-08.md, in the shared folder). Each sits behind its switch, is sized by the
  economy and gated with the ruleset; human companies only, the bots as they are.
  1. One money figure: a load's profit, what it pays less every cost, the owner's pay as the driver included (Jeff,
     2026-11-04, "pay it to myself"). Every screen shows it and the dispatcher's floor reads it. "Take home" and the
     board's cash figure are gone; an owner who drives sees their pay beside it. The pay card ends on the profit, then
     one line from it to the cash.
  2. A leased truck's break-even counts the lessor's 25% only past the week's unpaid lease minimum, owed anyway (the
     2026-12-07 insurance rule is void: the lessor's truck already counts none).
  3. A truck with no load for a day looks farther: its dispatcher's empty-mile limit grows to twice the owner's by the
     second day, inside the home region. One clock, from the last load, serves the player and the dispatcher.
  4. The dispatcher runs a truck empty only under the owner's tick (on by default), only to a market where a load pays
     the truck with the run counted, never for more than a tenth of the company's cash, after a notice whose market
     never changes. Unticked, the truck waits.
  5. From a day with no load, the truck's card says why in one figure and offers up to three one-tap ways out fitted to
     the reason, each with its cost; at two days it goes first in Needs you. The truck card shows one next load, the
     best the dispatcher would also take, with two folded. R1's wait for the first bid by hand stays.

- 2026-12-06 — the producer, on the ten-seed gate for ruleset 0.26.0-phase0.50 (economy-ruleset-0260-gate-2026-12-06.md
  and the producer's review of it, in the shared folder): the ruleset ships as gated, and the empty live world restarts
  on it. It carries Jeff's two answers of 2026-12-06 on their own; the dispatcher's limits (item 1 of 2026-12-01) follow
  in the next ruleset, with the two faults in point 5.
  1. What went in, as the economy sized it (economy-sizing-2026-12-06.md): the lessor takes 25% of a leased truck's
     gross (15% before); a tractor's rebuild costs three quarters of what it did (23,625 / 30,000 / 36,000); a broker's
     lost load costs 7% of the shipper's contract (10% before; with the cover rule on, 7% served a well-run brokerage
     better than 5%); the cover rule holds every broker; and a carrier takes its own brokerage's load only at or over
     the lane band's floor, and never one it passed to that brokerage.
  2. The gate: ten seeds of ten pass over four years, in both arms. Against live values: bankruptcies 156 against 175.
     A careful one-truck owner's owned truck is about level with a leased one in years 1 and 2 (+56 and −97 FD a month,
     against −1,798 and −7,451) and 3,000 to 3,500 a month behind in years 3 and 4 (7,600 to 8,500 behind before), so
     the decision is met for a truck's first two years only. A well-run brokerage on 93,000 FD makes about 2,700 FD a
     month and loses no licence in ten worlds (it lost about 2,100 a month and six licences in ten).
  3. What it costs. A newcomer's first month on the lessor's truck keeps about 3,800 FD against 5,900 (24 seeds): 1,200
     to 1,400 of that is the lessor's ten points and the rest is fewer loads, and six seeds in 24 haul three loads or
     fewer against one. In years 3 and 4 the world clears 6 to 7% fewer loads with 6 to 9% fewer trucks, and a careful
     starter buys a first truck at about day 182 against 159. All of it is inside the gate's floors.
  4. Corrected from the sizing: a brokerage left on its default orders about breaks even (−35 FD a month) and loses its
     licence in five worlds of ten, where the sizing's stand-in for the cover rule gave +3,457 and one in ten. That is
     better than live values, where it runs out of cash, and still a coin flip.
  5. The next ruleset is the dispatcher's: the limits of 2026-12-01 and two faults the gate's traces showed in a truck
     that sits. A dispatcher reads loads by the truck's hub, so a truck at an outlying place bids on nothing while
     paying loads stand inside its deadhead limit. And a leased truck's floor counts the lessor's share in full in a
     week whose minimum rent is still unpaid, so the truck is priced out of a weak market and sits. The bar: the
     newcomer's month on 24 seeds with at most one seed at three loads or fewer, and the month's mean within the
     lessor's ten points of 0.25.6's. If the first month is still too thin after that, a starter rate on the lease goes
     to Jeff with figures. After it: what makes an owned fleet pay over a truck's whole life, and what gives a player's
     brokerage volume and makes skill count.
  6. Shipped on 2026-12-06. The red team's pass brought the last rule of point 1, and the producer reviewed it. QA's
     replay found no blocker in the rules and one fault on the page: on some loads the pay card's lessor row stood
     1 FD over its own sheet's figure, from the card's rounding. It was fixed in the page (16063b7) before the restart.
     The live world restarted with no company in it, opening at day 45. QA's newcomer found every load on the first
     board at a loss at Book now, because the board's profit counts the owner's draw as a cost and the lessor's 25%
     raises break-even; the month still kept 6,728 FD, 5,384 of it the draw. What the first board tells a newcomer goes
     into the dispatcher's brief.

- 2026-12-06 — Jeff, on the economy's money measurements (economy-money-2026-12-05.md, in the shared folder) and the
  producer's review of them: "Yes, both." Both go into the next ruleset beside item 1 of 2026-12-01 (the dispatcher's
  limits): sized by the economy first, gated on ten seeds, passed by the red team and QA, with a restart of the empty
  world.
  1. Owning a truck should pay a careful operator more than leasing one. Measured on live values it pays less at every
     fleet size: a one-truck owner keeps about 4,400 FD a month on a truck they own against about 10,400 on the
     lessor's, and with every driver's seat paid a wage an owned truck loses about 2,700 a month where a leased one
     clears about 3,200. The economy sizes a re-pricing between the two: the lessor's share up and the cost of keeping
     a truck down (rebuilds first), with the FD created and destroyed a month kept about level. A careless operator
     still loses.
  2. The brokerage. The fall-off charge (brokerRisk.fallOffShare) is halved, and a player's brokerage comes under the
     cover rule the AI brokers have (windows.brokerMaxLostShare): no tender from a hub where brokered loads aren't
     being covered. The economy confirms the exact charge with the rule on. Measured at 0.05 alone, a well-run
     brokerage on 93,000 FD makes about 5,000 FD a month after its first quarter, against a loss of about 2,100 on live
     values. The bond, the surety premium and the licence stay as decided on 2026-12-01.

- 2026-12-01 — Jeff, on the director's seven questions after the 2026-11-24 player round
  (director-players-proposals-2026-11-24.md, in the shared folder), 2026-11-25 to 2026-12-01: "1. B / 2. B. / 3. B /
  4. Keep both ... / 6. B", then "5. B / 7. B", on 4 "Yes keep both", and "Resume let's rock and roll." One ruleset
  carries them, each behind its switch, gated on ten seeds, passed by the red team and QA, with a restart of the empty
  world (the director's rules, director-rules-players-2026-12-01.md):
  1. A human company's dispatcher never takes a load under the load card's break-even unless the owner ticks "a cheap
     load out of a dead market". It stays inside a home region the owner sets, logs every bid with its net and result,
     and books only what the owner left open; the truck card offers the next load as a short list of three. Bots keep
     their eased floor and roam as now.
  2. Intel shows head to head with the companies you meet, named in the month report. A shipper's contract lane goes to
     a sealed bid at renewal among carriers in good standing there, the incumbent's record counting. First contracts
     stay local-first, and standing tiers 7, 9 and 10 hold a fixed number of carriers a market.
  3. Money set aside toward one named goal (the brokerage, more bond, a truck, a yard or facility) is kept from the
     weekly holding cost and leaves only to that goal or back to cash; taken back, it pays what it saved.
  4. The brokerage's 75,000 FD bond and the yearly surety premium both stay ("Brokers should be very well
     capitalized"). A brokerage may post more bond: it raises what the brokerage may owe carriers, and comes back by
     the staking exit while what's owed stays covered. Bond beyond use pays the holding cost. The economy measures what
     a well-run brokerage earns against the same 93,000 FD in trucks, and why the AI brokers lose money; the numbers go
     to Jeff before any tuning.
  5. The rate levels stay, closing 2026-11-03's open question. A load card says why a rate is far from its lane's going
     rate. A load is priced on its own miles, and long hauls take the direct road. Rates are capped at a multiple of the
     lane's going rate except on a named hot load, and hot loads come a few a week nationwide.
  6. Paying all that's owed plus a late fee by the next weekly check restores a loan in default, with a credit mark;
     otherwise the lender takes the truck at its next delivery.
  7. The token, the Logbook date and the dollar prices stay on the beta's screens as now.
- 2026-12-01 — the director, beside Jeff's answers: auto-staff keeps R8's guard and says when it holds a hire, and
  before hiring it buses a spare paid driver to an empty truck at any distance (bots too), so no paid driver sits while
  a company truck stands empty. A "Deliver by" that falls while the receiver is shut moves to its next opening. The
  economy sizes both before the ruleset.
- 2026-11-16 — Jeff: "Let's change Iuliia's name to Julia." Done the same day: every line a player reads, and the
  studio's living docs (the bible, the roles, the specs, the handoff, the README), call her Julia. Her opening line's
  joke on the spelling ("with two i's; my mother was thorough") is gone: she now says "Good morning. I'm Julia.", and
  the writer may give her another joke in a later pass. Her code id keeps the old spelling (`apps/web/src/iuliia.ts`,
  the `iuliia*` names, the tab id, `ui.iuliia`, her art's files and kit.json entries, the browser keys), so no saved
  setting resets and the art bank's packer still matches; `apps/web/test/julia-name.test.ts` keeps the old name out of
  the client's strings and comments. The playtests, reviews, sprints and this log keep the name as it was then.
- 2026-11-15 — Jeff, on the director's §3 and §16 (studio/reviews/director-sprint-2026-11-15.md) with the economy's
  studies (economy-broker-entry, economy-broker-windup, economy-windup-pair and economy-fleet-entry, all 2026-11-15):
  "Let's do it for now, but ideally we want players to open brokerages." APPROVED for now: new AI brokerages enter by
  conditions (brokered freight per trading broker over 1.5× the opening's and the AI brokers' margin over 5%, at most
  one a week, opening 120 days later; players' brokerages count, so an entrant never arrives where players supply the
  freight; each entrant's capital about 80,000 FD from the cap's budget, about 3.6M over four years), and an AI broker
  or NPC fleet that stops trading is wound up and counted once instead of restarting. The aim stands that players
  open the brokerages: the AI entrants are the market's backstop, and the director rules how entry yields to players
  and how the game invites them in. Built behind switches, gated by the economy on ten seeds with twins and passed by
  the red team before it goes live, with a restart of the empty world.
- 2026-11-13 — the economy's baseline gate on the whole 0.25.0 bundle (windows, the 1% settlement fee, early delivery,
  rules C, H and I and the mid-leg night; ten seeds, cap-off twins), before the red team's fixes: the gate passes 10 of
  10, and the carriers' floor is wider with windows than with the fee alone (worst seed 80% and 79% of the twin
  against the 72% and 75% lines). A CORRECTION for Jeff: carriers' profit per truck-week with the bundle is about 19%
  lower than today (owner-operators 1,736 against 2,134 FD, fleets 1,632 against 2,032); windows alone account for
  about 15% and the fee for 4–6%. Batch 8's reading of windows as level on profit leaned on the bots' facility churn
  (carriers paid at lifted rates out of the fleets' capital), which batch 9 ended. The cap pays carriers the same
  total; bankruptcies fall (147 against 179); the free path reaches a first truck sooner (39 days against 46); the
  economy is smaller (cleared loads 7% fewer, the rate 3.64 against 3.76, FD in circulation 79M against 118M at year
  4, and the cap releasing 158M of its 276M schedule). Not a gate line; put to Jeff before the live step. The decisive
  rerun on the red team's fix commit follows.
- 2026-11-13 — Jeff: "Since this is mostly a menu screen game/sim, let's make the menus as beautiful and interactive
  as graphically possible… beautiful and animated." Also: use every remaining PixelLab generation before he cancels
  the plan (5,743 left of 19,672 on Tier 3, resetting in about a week), on assets the game will use. The producer's
  plan: the UX role designs the menu system (visual language, motion, each screen's backdrop, legibility rules, and a
  byte and frame-rate budget that the test page's site and the live artifact's file limits can hold); the art role
  spends the PixelLab balance, the menu kit and backdrops first, then the feature scenes (broker, shipper, standing
  badges, the Back Lot), into an art bank outside the public repo; engineering builds the menus after ruleset 0.25.0
  goes live.
- 2026-11-13 — Jeff: "1. B, 2. this bundle, 3. done, max effort". One bundled ruleset, 0.25.0, goes live once; delivery
  windows are in it. It carries windows (batches 1 to 9), the settlement fee at 1% with its follow-ups, early
  delivery for a fee, and the director's rules C, H and I with the night in town mid-leg. Not in it: the AI brokers'
  fix, the trade-in, standing, the days-away rule and the listing at the next idle. Because the client shows almost
  nothing of windows yet, the critical path is their screens: the director designs them, engineering builds them
  (strings in a new copy-windows.ts), the writer words them. In parallel: the economy's combined gate with every
  bundle key on (whether the fee and windows together keep the carriers' floor, which the fee alone left at 74%
  against 72%), the red team's exploit pass on the bundle, and the writer's catch-up on every placeholder since
  batch 8a. Then the producer's switch-on commit with engineering's test fixes, QA's replay, and the live rebuild and
  restart at max effort. The plan: producer-bundle-0250-plan-2026-11-13.md in the shared folder.
- 2026-11-13 — the economy's pair on the settlement fee as built (studio/reviews/economy-settlement-fee-pair.md; ten
  seeds, 0.24.1 on, off against 1%): ready for a ruleset at 1%. It burns 13.3M FD over four years, 96% of it on
  loads; FD in circulation ends 4.4% lower; cleared loads, the rate and bankruptcies stay inside the spread; loan
  defaults rise 11%; the gate passes 10 of 10. It reads harder than the prototype in two places: carriers' profit per
  truck-week is 5–6% lower, not 3% (the fee alone is 3.7% of an owner-operator's profit), and the carriers' floor
  against the twin is now the closest line (worst seed 74% against the 72% floor), because carriers spend less on
  operating sinks and the refill pays the cap less on top of what is burned. 1% is the rate; 2% would need a fresh
  pair and would likely break that floor. Also: the mid-leg night in town leaves a bot world identical day for day,
  so like rules C, H and I it acts for players only and needs no pair. The producer's proposal: one next ruleset
  carrying the settlement fee at 1%, rules C, H and I, the night in town mid-leg, and delivery windows if Jeff says
  yes, then QA's replay and a single live rebuild and restart. OPEN FOR JEFF.
- 2026-11-13 — the economy on three commits. (1) The director's rules C, H and I (home, home time, the owner's seat)
  cannot move the bots, who book through their dispatchers and staff themselves: a four-year world on two seeds is
  identical day for day with all three on, so they ride in a ruleset with no economy pair; their test is a player's.
  (2) Windows batch 9 ends the bots' facility churn (seven and four bought a run against hundreds, the goods' share
  of the cap's pay back to the world without windows), takes fleet bankruptcies from 52 to about 20 a run, passes
  the gate, and leaves the rate 1.5–2.5% under batch 8's. Windows are ready on the economy's side for a ruleset;
  Jeff's word is open. (3) The settlement fee's build matches the spec; two small follow-ups (a refund of the fee
  when a player shipper defaults, and three display figures) go to engineering; its ten-seed pair is running.
- 2026-11-13 — the economy on why the AI brokers lose money every month (studio/reviews/economy-ai-brokers.md; QA saw
  it, engineering confirmed the books read right): they alone pay for the board's unhauled freight. A third of NPC
  freight is never hauled; an unhauled direct load costs nobody, an unhauled brokered one costs its broker 15% of the
  contract, and 27–36% of their loads fall off in year one, while the board's walk pays carriers up to 15% over the
  contract and nothing limits which tenders they take with windows off. It matters mostly to the brokers' own books:
  cleared loads do not move, carriers gain from the brokers' capital, and 24–30 of 60 brokers liquidate over four
  years. The producer's call on the economy's fix: the per-hub cover rule with windows off too (a fall-off counting
  as lost) and the walk's reach capped at the contract plus the fall-off share, behind a switch, then a ten-seed pair
  before any ruleset. Queued for engineering after the settlement fee.
- 2026-11-13 — the economy's sixth reading of delivery windows, on batch 8 (studio/reviews/economy-delivery-windows-
  batch8.md; ten seeds, 1460 days, 0.24.1 on in both arms): windows can go into a ruleset after one small bot fix.
  The gate passes 10 of 10; the rate is within 2% of the world without windows (4% over in year 1, 3–6% under
  later); the carriers keep 94.5% of the cap's pay; owner-operators' and fleets' profit per truck-week are level with
  the world without windows; the prudent lose nothing. What windows cost, by design ("lost means lost"): 54% of posted
  loads are lost at their close against 44% given up today, cleared loads 7.5% fewer, the cap's paid freight 13%
  lower, FD in circulation 32% lower by year 4, the greedy and random owner-operators liquidated more, loan defaults
  up by three fifths. The fix: bots still buy hundreds of facilities that all lose, because their test prices the haul
  at the plain reference while windows lift what carriers are paid; with windows on, the test reads the hub's lift.
  Then a two-seed check. The producer's path to a ruleset: that fix and check, then the windows' screens (the client
  batch), the red team and QA, then a ruleset and a live restart. OPEN FOR JEFF: take windows on that path, knowing
  the smaller economy they make.
- 2026-11-13 — Jeff, reaffirming his 2026-11-08 ruling: "this game must be cutthroat like real trucking." The economy
  is never tuned to the days to a first truck; that pacing guard left the gate on 2026-11-08 and is reported only.
- 2026-11-13 — Jeff: "Yes as recommended, but instead of having 3 tiers for shipper loyalty, make it 10 tiers, 3 tiers
  is too small with all of the variance in trucking." Approved: the public monthly report (a minimum group of ten
  companies); the settlement fee at 1% on the seller, burned outside the refill, behind its own switch and into a
  ruleset after QA, with the gate's band counting it; and the director's standing with a shipper, earned and lost,
  never bought, with ten tiers. The producer's view, sent to the director as a suggestion: a standing score from the
  trailing on-time share, the loads hauled and the claims, shown as ten tiers; perks unlocking at a few milestones
  rather than every tier, the tier ordering first call between them; a tier moving at most one step a week so
  variance does not swing it; decay slow enough that a month away costs one tier. The director redesigns it, the
  economy sizes the perks that move the market, engineering builds the report and the fee first.
- 2026-11-13 — the three ideas from EVE Online, sized by the economy (studio/reviews/economy-eve-sinks.md) and given a
  player side by the director (studio/reviews/director-eve.md). The economy: build all three, the report first.
  (1) A public monthly report on Intel, "The freight economy", one frozen page per game month: freight, trucks,
  companies, then money (FD in circulation, what came in and went out by kind, the net), aggregates only, no figure
  from fewer than ten companies, never a company named or ranked by cash; four new tallies. No rule change. (2) A
  settlement fee (the director's name; never "burn" on a player's screen): 1% of every cleared load and every sale
  between companies, paid by the seller, burned outside the cap's refill, shown as one named line with any market
  fee, the same for everyone, a change announced a game month ahead. From a ten-seed pair at 0, 1% and 2%: at 1% it
  burns about 270k FD a month (thirteen times the early-delivery fee), FD in circulation ends 3% lower, carriers'
  profit per truck-week 3% lower, loan defaults 9% higher, cleared loads, the rate and bankruptcies unmoved; the
  gate's band must count it among its sinks. 2% is the most the economy would set. (3) Loyalty: the economy proposed
  points per on-time delivery spent with FD on looks (a small sink), with access perks later; the director rules
  against any store bought with FD as false to trucking and proposes "standing with a shipper" instead: tiers
  (Approved, Preferred, Core) earned by on-time delivery and lost by failure, giving first call on that shipper's
  tenders for one round, better pay terms, dock priority and contracts; not a sink. The producer recommends the
  report now, the settlement fee at 1% behind a switch into a ruleset after QA, and the director's standing, paired
  by the economy for the perks that move the market. OPEN FOR JEFF.
- 2026-11-12 — the director on QA's three doubts (studio/reviews/director-qa-0241.md): the night in town reaches
  mid-leg (a rule behind its own switch, with honest words until then); a hand bid in a local hold is right as
  designed, and a lost bid names what beat it (engineering found no clearing bug); the sound-truck verdict stays,
  with progress toward it on the card.
- 2026-11-12 — QA's replay of 0.24.1 and client batch 8a on the test page (studio/reviews/qa-0241-8a.md): the nine
  rules work (Send home back to work, the turn of an empty truck, a night in town, the hand bid in a local hold, the
  loan sheet, the lot rig from stock in a week, the hand-over at the next idle moment, the cushion after a loan), the
  first-truck card, the walkthrough, the bid floor and ceiling, the truck numbers and the loaded miles pass, and the
  two-tab guard works. Three fails, for engineering's client batch 8b before the live build: the brokerage's funding
  field still takes no typing; wording that still describes the old rules (the lot rig's confirm, What now?'s
  ordered reason, the walkthrough's first-truck step); and a truck listed right after its driver was hired loses the
  driver for good, unseen by What now?. Three design doubts to the director: a night in town does not stop a
  shoulder ticket at the end of a leg; a hand bid in a local hold can lose at the opening; the sound-truck verdict
  can send a beginner to a truck 64 loads away. The live page is rebuilt on 0.24.1 once these, the red team's two
  live-page fixes and its last re-check are done.
- 2026-11-12 — the economy's fifth reading of delivery windows, on batch 7 (studio/reviews/economy-delivery-windows-
  batch7.md; ten seeds, 1460 days, 0.24.1's nine rules on in both arms): the gate passes on all ten seeds for the
  first time (band 0.89–0.93), and the brokers' leak is closed: the carriers' share of the cap's pay is back to 94%,
  fall-off 1.5% of it. Windows still cost the carriers about a fifth of their pay: the cap pays 18% less for freight,
  the rate is 7% lower, cleared loads 6% fewer, and owner-operator liquidations, bankruptcies and loan defaults rise.
  The cause is the price, not the cap: under windows a load walks up only in its last two days. Bots also still
  build and close facilities in a churn. The producer's call on the economy's sizing: windows batch 8, behind the
  same switch, a ratio exponent of 0.5 under windows (today 0.35 for every load) after a two-seed check, and a
  26-week block on bot facilities at a hub where one closed at a loss; then the ten seeds again. Windows stay out of
  any ruleset until a batch passes on the carriers' pay as well as the gate.
- 2026-11-12 — Jeff: "Yes, size them", on three ideas from EVE Online's economy put to him by the producer: a small
  burn on every cleared load and every player-to-player sale (EVE's market taxes, its largest sink, and the economy's
  finding that a real sink has to sit on something every company does), a public monthly economic report on the
  Intel tab (EVE's Monthly Economic Report), and shipper loyalty points redeemed with points plus FD for perks
  (EVE's loyalty-point stores). The economy sizes them (economy-eve-sinks-2026-11-12.md, with a verdict for Jeff) and
  the director gives the player-facing side; Jeff picks what is built. Also: the director rules the first-truck card
  keeps its verdict on the cheapest sound truck and names the used lot's worn rig under "Why"
  (studio/reviews/director-sound-lot.md; words, for client batch 8b); the red team's re-check of the persistence
  fixes passes every stale-writer case but finds two client holes that block the live build, which engineering is
  fixing first, and one store rule the producer adds at the live publish.
- 2026-11-12 — Jeff: "Make sure all agent models are set to opus 5.5 (you choose appropriate effort level. Do it all",
  in answer to the producer's seven open questions. Every role session runs on Opus 5.5 (engineering, the economy and
  the red team at xhigh; QA, the director, the writer and the player at high; UX and art at medium; the producer on
  Opus since 2026-11-11). Read as yes to the producer's recommendation on each: (1) QA replays client batch 8a, with
  0.24.1's rules, in one pass; (2) 0.24.1 is approved: its nine rules switched on in the live levers
  (0.24.1-phase0.42), the test page first, QA's replay, the red team's re-check of the persistence fixes, then the
  live page rebuilt and the empty live world restarted on it; (3) the director's three rule changes (the home rule
  never driving a truck with the dispatcher off, no booking a hired driver out of his days off, the owner choosing
  his truck) are built behind switches and paired; (4) the NPC dealer's trade-in at 65% of book is built behind a
  switch and paired; (5) the red team's write-up stays in the public repo; (6) the early-delivery fee stays as a
  small feature and its screens are built; (7) the server work for forged order times waits. Engineering's queue in
  order: windows batch 7, client batch 8b with the fee's screens, the three rules, the trade-in, the days-away rule,
  the listing bought while the lease runs. Usage at the time: all models 62% of the week, Fable 95%, resetting
  Nov 14 at 8 pm Eastern.
- 2026-11-10 — the economy's pair on early delivery for a fee (studio/reviews/economy-expedite-pair.md; 0.24.1's nine
  switches on in every arm, ten seeds, 1460 days, the fee off, on with the kept-per-truck term, on without it): it
  works as a choice and barely exists as a sink, and the economy does not notice it. With the term the bots expedite
  107 orders a run at about 8,900 FD each, 958k FD burned a run: 20k a month, about 0.07% of the cap's monthly budget
  and a third of the 50–60k first estimated; without the term, four a run. The slots are a quarter taken and run dry
  only in two boom months a run, so the director's fault line (a pool emptied by bots) is clear; the wait for those
  who do not pay is 33 days in every arm. Cleared loads, the rate, carriers' profit, the fleets' size and orders, the
  first truck, liquidations and defaults are all inside the spread; the gate reads 9 of 10 in all three arms, the fee
  off included (seed 7 at the band's floor in each), so the fee moves nothing. The economy's reading for Jeff: no
  size in its block makes it a sink (the burn is bounded by the fleets' 210 orders a year), and a sink of size would
  have to sit on something every company pays; it is worth having for the honest date and the trade-off Iuliia can
  price. OPEN FOR JEFF: keep it as a feature (its screens are not built and are on hold), or look for a real sink.
  Also 2026-11-10: the red team's persistence fixes are on main (a5788d9, client only; the live page unchanged
  until its next build), and on Jeff's word ("We need to tone it down", the Fable week at 92%) the studio is cut
  back to one builder: engineering on client batch 8a at high effort; windows batch 7, batch 8b, the fee's screens,
  the red team's re-check and every further gate run on hold.
- 2026-11-10 — QA's reload hunt (studio/reviews/qa-reload-hunt.md): the reload that "came back a different world" is a
  display lag, not a different world, and the red team's fifth finding is closed. QA reproduced the player's case
  exactly (the same clock and cash, a truck 193 miles from its drop before the reload and unloading after) and
  found the cause on screen and in the code: the test page's clock redraws every frame, while the trucks, the ETAs
  and the top bar's cash redraw about once a second of real time, so at "Day in 2 s" a panel can sit several game
  hours behind the clock beside it. Twenty-four reloads: every restored world was byte for byte the world saved;
  five readings differed and all five were taken while running, none after a pause; no exception in the hour's
  step and no order dropped by a restore. The fix is a line in the page's loop (redraw the panels whenever the
  minute changes), on engineering's client list. On the live page, where a game hour is fifteen real minutes, the
  lag is a second of real time and shows nothing.
- 2026-11-10 — the director's rulings on the playtest round (studio/reviews/director-playtest-rulings.md): "one
  instruction at a time, from a ranking, and never a step that can't be done." Words, for the writer and engineering:
  (A) the first-truck card gives one verdict ("Buy it now", "Not yet: buy at 9,400 FD in cash, about 3 loads from
  here", or "Order it now · ready May 23") for the cheapest sound truck in the company's own freight that the page
  shows, the figures under "Why"; this amends her 2026-11-09 call, and "sound" is a figure the economy sets. (B) The
  walkthrough's step after the first hand-booked load is "Set your dispatcher before you go"; the first bid by hand
  stands. (C) What now? warns of the home rule from five days ahead with a load toward home. (D) A step shows only
  when it can be done; the order for a leased one-truck owner is the dispatcher, miles, the law, the first truck,
  then on owning the condition bar and the yard, and hiring only with a second truck ordered or a truck without a
  driver. (E) Every return after a day away shows that interval: what went wrong, the money, on time, one next step.
  (F) What now? ranks across all trucks: losing an asset or going under, money bleeding now, a load at risk, due home
  or near a breakdown, a load to book, a walkthrough step, follow-ups; a lost-bid follow-up expires at the next
  round. (G) The bid's floor is break-even itself, the default only where the lane has enough clears, and a lane
  that clears under the player's break-even is said to be one. (K) A broker's margin is shown against the market
  before it is saved. (M) The standing orders stay off, each offered once at its moment. (J) The dollar price is
  plain text on every first-truck screen and "to the launch pool" goes. (L) The fee's line when no truck is seated.
  OPEN FOR JEFF, three rule changes she recommends, each needing the economy's look: with the dispatcher off the
  game tells an owner the truck is due home and never drives it there; a hired driver on home time cannot be booked
  out before his days off end, and an owner may cut his own short with a warning; and the owner chooses which truck
  he drives, the day's staffing never leaving a paid driver without a truck while one stands empty.
- 2026-11-10 — the player's sixth diary, the cautious owner-operator (studio/playtests/play-2026-11-10-cautious-owner-
  operator.md; 191 game days at Los Angeles doing exactly what Iuliia and What now? said). The answer to the round's
  question is yes: obedience loses money. Following the guide by hand for eighty days kept cash between 3,000 and
  8,000 FD while the 21-day home rule sent the truck home empty three times (about 3,000 FD each) without a word
  from What now?; the dispatcher, which no step of the walkthrough mentions, then took cash from 3,579 to 25,592 in
  the wait for the truck. The first-truck advice gave four instructions at once (519 FD away, wait for a sounder
  one, waiting costs 6,680, keep 8,900 back) and later priced a reefer at 28% condition for a dry-van company; step
  10 sent a one-truck owner to a locked Staff page; the lot rig's row and its confirm showed two prices and two
  dates; a default bid lost by half a dollar a mile. What worked: the stranded state and its way out, the hand-over
  with no idle gap, and the cash forecast, "the best thing on the screen". In the player's words: "The guide's
  advice is honest about each number and wrong about the path." The producer's call: the guide's path goes to the
  director as one bundle with the advice findings of all six diaries, before engineering touches the walkthrough.
- 2026-11-10 — engineering's triage of the middleman's stalled carrier: not a hole in the game. The dispatcher is the
  engine's: every carrier's bids and bookings come from its standing orders in every round and every hour, with no
  "away" state, no company on screen and no client loop anywhere; on the live world a player with no page open still
  has a dispatcher bidding. What the player read ("the dispatcher is off, so nobody bids for this truck while you're
  away", with the box ticked) was the client explaining the carrier's truck from the brokerage's orders, because the
  brokerage was the company in view; a client fix, on engineering's list. A headless run with a brokerage in view
  throughout started the same jobs as the carrier alone. One question stays, for the economy and the red team: a
  player's brokerage holds the tenders it is offered off the board, its own carrier included, so a brokerage at a bad
  margin can take its hub's best loads away until they fall off (each fall-off costs it, and it holds twenty at
  most): what that costs the brokerage against what it takes from the carriers there.
- 2026-11-10 — the player's fifth diary, the stubborn specialist (studio/playtests/play-2026-11-10-stubborn-
  specialist.md; 63 game days from Miami with a reefer, the dispatcher off, no advice taken). The niche is real and
  the game rewards it: reefer out of Florida in winter paid 6.9 to 10.9 a mile, the thin hub's sheet was true in
  every word, and "Send to Wichita" got a stranded truck out in one tap. The game does not trap a player who reads
  the truck card. What it does not do is watch a second truck: with the reefer and its driver idle nine days in
  Nebraska, What now? was still advising a re-bid on a van load lost on day 1. The producer's triage, for
  engineering's list: a bid whose lowest allowed price (break-even plus 5%) was above the price that won, offered as
  "a gamble"; Book now enabled on a truck with no driver; Staff locked from More and open from What now?; a parked
  truck's "idle N d" line written into Today every day. For the director with the last diary: the bid floor (her
  ruling named break-even), booking through a driver's home time without a word, and the owner unable to move from
  one truck to another. No setting to sleep in town was found: that is 0.24.1's rule, not yet on the test page.
- 2026-11-10 — the player's fourth diary, the absentee (studio/playtests/play-2026-11-10-absentee.md; 181 game days at
  Los Angeles, a dispatcher set in week one and three check-ins weeks apart). The company did not stall: six months
  of profit with no taps, 8 to 15 loads a month. But it never grew: after six months it still leased, with 96,560 FD
  in cash, because the one prompt (Iuliia's "Go to dealer") twice led to a truck the Dealer's page did not show, and
  only the first return said what had happened while away. For engineering, raised to the top of its client list
  with the borrower's same finding: the first-truck card must price a truck the player can open. For the director,
  with the cautious owner-operator's diary: a "while you were away" on every return. And one more reading for the
  reload question: this player's screen read "Mon 14:00 · 20,921 FD" before a reload and "Thu 06:00 · 27,450 FD"
  after, with the title's Continue naming Thursday. The player's pane was hidden, where a browser stops repainting,
  so the likeliest answer is a page whose words stood still while the world ran on, not a world that replays
  differently; QA's reload hunt checks exactly that.
- 2026-11-10 — the red team's persistence pass (studio/reviews/redteam-persistence.md), from the exploit hunter's two
  findings. TWO REACH THE LIVE WORLD. (1) Shown on a stand-in store: a tab that sleeps through its writer lease and
  wakes after the player's other device has played and gone writes its old list of orders over the player's record,
  erasing the other device's orders for everyone and for good, while pages that had already seen them keep them: an
  undo on the live world for anyone with two devices and four minutes, and a split world. The fix is small (re-read
  the record before every write and append; treat a lease renewed after a gap as lost; drop entries a re-read no
  longer holds). (2) Read from the code: the minute an order takes effect is stamped by the client, and the store
  takes whatever the player's page writes. An honest clock more than ten minutes off puts every order into everyone's
  past and every page replays; with the browser's console a player can file a bid on a load whose round has already
  cleared, or an FD trade with hindsight. The honest half has a small fix (always use the server's clock, refuse a
  stamp outside the window); the forged half needs a writer the client cannot be, a server or an owner-run relay:
  OPEN FOR JEFF, with the server sprint. Until then the live world is honest-clients-only. Also: any late order makes
  every page replay from the seed (minutes, growing with the world's age); the two-tab overwrite is the test page
  only (the live page has a lease) and a Web Lock closes it; the reload that came back different was NOT reproduced
  (the replay matched the live run to the hash in every check) and needs the saved log of a world that shows it; and
  the store's access rules must be confirmed on the published page (the records say players, players/{self} and
  reports were declared; world/meta is not in that list). The producer's order for engineering: where a dispatcher
  runs (the middleman's finding), then these live fixes, ahead of windows batch 7. The live world has no players
  today; none of this is in 0.24.1's nine rules, but the two live fixes should be on the live page before anyone
  joins it.
- 2026-11-10 — the player's third diary, the middleman (studio/playtests/play-2026-11-10-middleman.md; 112 game days at
  Atlanta, a brokerage from day 84) and QA's version check. The version check passes (QA, on the 9c9d004 deploy): a
  stale cached page saw the newer build, reloaded itself once at ?v=9c9d004, did not loop, and the saved world was
  intact; a tab left open across a deploy changes build only at its next load. The middleman: the brokerage's cost
  screen is a model of saying every number first, and brokering lost 19,000 FD in its first month, much of it from a
  90% margin the game accepted without a word. The producer's triage, first the one that could be a hole in the game
  itself: while the player sat in the brokerage's view for six days the carrier's truck stood idle with its
  dispatcher ticked ("the dispatcher is off, so nobody bids for this truck while you're away") and was booked within
  the hour of switching back; engineering triages where a dispatcher runs before anything else, since on the shared
  world a player is away most of the time, and the player's absentee session tests the same thing. Then: the
  brokerage's funding field jams on a negative figure and then takes no typing; one load at a 10% margin paid its
  carrier the whole shipper price; "See what brokers earned" lists every broker as "#1" with no figure; the
  prefilled name cut mid-word and fixed for life; the broker's quick pay near 10%; "Due Feb 29" again; and a world
  that takes two and a half minutes to load at day 84.
- 2026-11-10 — the player's second diary, the borrower (studio/playtests/play-2026-11-10-borrower.md; 151 game days at
  Chicago: a lot rig on a loan, two more trucks on loans to the lender's cap of three, a cash crunch on purpose). The
  rules held: a starter cannot borrow before the first truck, the lender carries three loans at most, two missed
  payments and the truck is taken, and the company survived with one truck and its debt. Last round's blockers are
  gone (a replaced world inherits nothing; Send home shows on a moving truck; the two cash figures agree). What the
  game does not do is say so. The producer's triage, for engineering's client batch with QA's and the exploit
  hunter's: the lender took two trucks without a notice, a log line or a line in the month report, and the surviving
  truck was renumbered; May's report counted bought trucks' odometers as the month's miles ("18,741 of 435,579 miles
  loaded"); What now? named the four-week clock while repossession was a week away; the loan's sheet never says the
  payments run from the order (twelve weeks paid on a truck still on the lot; 0.24.1's lot rig from stock cuts that
  to one); the first-truck card priced a truck no listing showed and gave three pieces of advice at once; a hire
  sometimes confirms and sometimes does not, and a shifting list hired a second dispatcher; the phone's Dealer clips
  its button and draws a dollar price as a button on the first-truck screen. The advice items go to the director
  with the cautious owner-operator's diary, which is about exactly that.
- 2026-11-10 — the director on a truck's worth, the sell sheet and a certain exit
  (studio/reviews/director-listing-worth.md). Ruled, for client batch 8: "worth" goes, since it named a price nobody
  pays; the card says "Book value" and a second figure in FD worded by how sure it is ("Usually sells for about
  40,500 within two weeks" inside a starter's budget; above it "Few buyers at this price. Fleets pay about 103–137k
  for trucks like this, when one is buying; it can take weeks, or not sell"). The sell sheet says, in this order, the
  price path (5% a week to 60% of today's book value in week eight), the idle fee while it waits, the end (off sale
  and parked at the floor) and, for a dear truck, that few carriers have the cash; the listing carries "Take it off
  sale" from day one. Her view for Jeff on the economy's trade-in: yes, a certain exit at wholesale is true to life
  and keeps the downside a real loss instead of a frozen truck. Her guards: the loan repaid first (the player may pay
  a shortfall from cash); only an idle truck with nothing booked; never inside liquidation; every way out shown
  together, a dealership's 80% first; no round trip that does not lose after fees and tax; the bots on the same
  rule. OPEN FOR JEFF: build the NPC dealer's trade-in at 65% of book behind a switch, the economy's ten-seed pair
  before any ruleset.
- 2026-11-10 — the economy on who buys a listing and what "would fetch today" is worth
  (studio/reviews/economy-listing-worth.md, from the exploit hunter's stuck reefer): the buyers are bots only (a
  starter's first truck, a growing fleet, a dealership's trade-in at 80% of book), the lowest ask against book value
  inside the buyer's budget wins whatever the trailer, and a 159k truck found nobody because no buyer had the budget,
  not because of the reefer or the test page. The card's "worth" is book value, the figure the lender and the lot
  price from, and no price sells a dear truck with certainty: at the 60% floor, week eight, a listing is withdrawn and
  the truck parked, and a listed truck pays the idle fee meanwhile, none of it said on the sheet. Its
  recommendations: words now (the card says "book value" and a realistic "would sell for about"; the sell sheet says
  the weekly drop, the floor and the idle fee); the drop unchanged; and a certain exit, an NPC dealer's trade-in at
  65% of book behind a switch, which is a new rule that moves money. OPEN FOR JEFF: whether to build the trade-in
  (the director's view is asked first); the economy would then run a ten-seed pair before any ruleset.
- 2026-11-10 — QA's replay of client batches 7 and 7b (build c8c67db; world 7 played from Feb 16 to Jun 1): the
  walkthrough against an order, the table's ceiling, the milestones' log, the lot rig's order, the word "ready", the
  sooner line and its countdown, the wait's basis, the small items, the worn line and the ringed hub all pass. Fails,
  for client batch 8: the leased truck's engine id shown for its number ("truck 897"); Iuliia's caption on the order
  day saying the lessor's cut ends today; an open What now? answer keeping an old countdown; the bid sheet lowering
  an over-ceiling bid without a word (the producer: it refuses with the table's message; a rate is never shown above
  the shown ceiling); and the small ones (the lot rig's loan button and toast, "Reload at ABE" against "Reload at
  Allentown", "It costs 44.7k FD with tax" under "Price 48.9k FD"). The hand-over came eight days after the ready
  day with the dispatcher on, which is what 0.24.1's on-time hand-over answers. The version check is still
  unverified: QA tests it as the next deploy lands. Pushes are released.
- 2026-11-10 — the early-delivery fee's engine part is on main behind assets.expedite.enabled (6754516; the off digest
  unchanged, the 60-day sim figure-identical). Engineering's smoke showed no bot expediting under either reading of
  the wait's cost: a fleet that orders to grow never has a driver without a truck, since a hire needs an empty seat.
  The director re-ruled (studio/reviews/director-expedite-wait-cost.md): the earnings count when the company staffs
  what it owns, none of its trucks standing without a driver today and at least one seated; an owner who already
  drives does not count as the second truck's driver. Engineering changes the guard, then windows batch 7.
- 2026-11-10 — the player's first diary of Jeff's round, the exploit hunter (studio/playtests/play-2026-11-10-exploit-
  hunter.md; build c8c67db, 61 game days, the small-fleet start at Los Angeles). No money from nowhere: the ceiling
  equals book-now, a truck bought on a loan and sold repays the loan first, nothing charges twice. What is open is
  the plumbing. The producer's triage: (1) the same world in two tabs, the last to save wins, which is an undo in a
  game with none; and (2) a reload mid-trip came back at the same clock 73 miles further on and 20 FD lower. Both go
  to the red team for a persistence pass before engineering touches them, with the question that matters: does either
  reach the live world and its store. (3) A truck listed for seven weeks never sold while its card says what it
  "would fetch today": the economy reads who buys listings and whether that worth is a price anyone pays; the engine
  already has withdraw_listing and the client never offers it. For engineering's client batch 8, with QA's fails: the
  loan's second confirmation opening off screen ("the buy button is broken"), no word when a listing sells or its
  loan is repaid, the sell sheet silent on the loan, a name of spaces replaced without a word, number fields that
  take anything in silence, the Staff list redrawing every second even paused, the lot row without its condition,
  the pause control before the first load, "Wed Feb 29" in Year 1, and February's bridge with no "invoices not yet
  paid" line. Three shoulder tickets under the dispatcher with no choice offered: 0.24.1's sleep-in-town rule is the
  answer, not yet on the test page.
- 2026-11-10 — the economy's fourth reading of delivery windows, on batch 6 (studio/reviews/economy-delivery-windows-
  batch6.md; ten seeds, 1460 days): it fails the gate on every seed and reads worse than batch 5 (the band 0.75–0.80).
  The crash fix holds: both twins that died ran to the end. The facility leak is closed (the cap's goods purchases
  0.6% of its pay), but the bots still buy 128 facilities a run and close every one eight weeks later, because the
  test's fallback reads a 0.52 fill over four rounds as 95% covered. The brokers' cover rule never fires (zero tenders
  passed up on every seed): its tally is per broker and hub, and four loads a week per broker-hub is almost never
  reached. With no brake and contracts priced on the memory-lifted index, the AI brokers take 73% of the cap's
  freight pay (26% off) and burn a quarter of it as fall-off (6.7% of the cap's pay); the carriers' share of the cap's
  pay falls to 75–76% (94% off), their freight income per truck-week −19%, fleets' profit −53%, owner-operators' −29%;
  the cap sits at its volume floor 586 days of 1,460 (245 off) and cleared loads end 18% under. The miss is priced
  in, not sized: no value of batch 6's keys reaches it. The producer's call on the economy's sizing: windows batch 7,
  same switch: the AI brokers' contracts priced on the memory-free reference, as the facilities' goods are, so the
  memory lifts what the board pays a carrier and not what the shipper pays the broker; the cover tally per hub
  across the AI brokers; the facility test's fallback on the hub's NPC lost share from the lost-load memory. Then the
  ten seeds with the same lines (the carriers' share at 90% or better, the brokered share near half, fall-off under
  3%, facilities standing in the tens, the volume lever off the floor). Engineering builds it after the early-
  delivery fee's engine part. Windows stay out of 0.24.1.
- 2026-11-10 — the director, on the early-delivery fee (studio/reviews/director-expedite-wait-cost.md), where her
  design and the economy's sizing pulled apart: her rule showed only the lessor's share and the payments running as
  the cost of a wait, and on those a fleet's 115k rig says no (6,900 for four weeks against about 4,400), while the
  economy's sink assumed the fleets say yes. Ruled: the wait's cost may also count the company's own kept per truck,
  a fact from its books and not a forecast, for the bots and for Iuliia alike. The guards: only an order that adds a
  truck (never a lease replacement, never a trailer alone); only when the truck would have a driver; trailing eight
  weeks (the economy may set the span), floored at zero, nothing under four weeks of history; the payments and the
  earnings said as two figures, the earnings as "have kept … if this one does the same", the verdict conditional on
  the freight. The producer's calls to engineering with it: the term sits behind a key so the economy's pair reads
  the rule both ways; a bot's cushion after the fee mirrors its loan rule (cash over its working cushion covers two
  months of every loan payment; with no loan the fee comes out of cash over the working cushion); the slots count
  the NPC dealer's queue only, one order one delivery; the fee's burn is proven outside the cap's refill.
- 2026-11-10 — Jeff: "I want the player agent to play the game with multiple different playstyles again and find holes
  in the logic or bugs etc." The player role is briefed for six sessions on its own copy of the test page (build
  c8c67db, ruleset 0.24.0-phase0.41), a diary each with a ranked "Holes and bugs" table and a summary of the ten worst
  at the end: the exploit hunter (every field at its limits, book and release, buy and resell, reloads and two tabs),
  the borrower (growth on debt into a cash crunch, on purpose), the middleman (a brokerage, equipment trading, the
  businesses), the absentee (a dispatcher and weeks away), the stubborn specialist (the thinnest hub, one trailer, no
  advice taken, trying to get stranded) and the cautious owner-operator again (does following every instruction ever
  lose money or dead-end). At high effort. Findings are routed to engineering as each diary lands. This round plays
  today's rules; the nine rules of 0.24.1 get a pass of their own once Jeff approves them for the test page.
- 2026-11-10 — the director, on two questions from the writer's pass on client batch 7
  (studio/reviews/director-listing-idle.md). One: "ready" stands as the one word for the day an ordered truck can be
  handed over (the lot rows said "arrives", the card "delivered", the ordered line "ready"); it is the honest word,
  the date being the earliest day and not a promise. Past its date the line is to say since when and why ("ready
  since Mar 8 · handed over when truck 1 next stands idle"); the writer has written the lines and engineering wires
  them in client batch 8. Two, a rule for a later ruleset: a used listing can be bought while the leased truck runs
  and is handed over at that truck's next idle moment, as an order is under assets.swapAtNextIdle, because a window
  that is minutes long with a dispatcher on is a rule the player cannot use. The guards: the sale at once and a player
  seller paid at the sale; no cancelling; the truck stands where it was listed and runs no loads; the lessor's cut
  runs until the hand-over; the dispatcher books no new load for the leased truck once a hand-over is pending; others
  see "Sold". Behind its own switch, the economy sizing any carrying cost. On engineering's list after the
  early-delivery fee and the days-away rule.
- 2026-11-10 — windows batch 6 is on main behind the switch (31dffac; the off digest unchanged, the 60-day sim
  figure-identical): an AI broker at or over a quarter lost at a hub over the trailing week takes no tender there, the
  bots' facility test reads the window's rounds and the hub's facility lost share, and a bot closes a facility still
  at a loss after eight weeks. Engineering's 60-day smoke on ten seeds: the carriers' share of the cap's pay level
  with off, no facility built at all under windows, the brokers' fall-off about double off's. The economy runs the
  ten seeds at four years for the gate. Client batch 7b (e19698e) and the writer's lines (e14a746, c8c67db) are on
  the test page with batch 7, build c8c67db, and QA replays them; pushes are held until QA reports. Engineering is on
  the early-delivery fee's engine part.
- 2026-11-10 — engineering's triage of the "Ledger entry to itself" that stopped two of the economy's windows-on twins
  (a7c1ad4): it cannot be reached with delivery windows off, so nothing in 0.24.1 is exposed. The cause: after a round
  the board re-posts some of what a dispatcher won; with windows on a win can be booked ahead for a truck still heading
  for another pickup, and the re-post abandoned that leg and started the truck on the very load being re-posted, which
  then reached its re-poster as its own hauler. Fixed: a load booked ahead leaves the truck's plan as a release does,
  and a company is never paid from itself. The off digest is unchanged (79e553e47d838330) and the 60-day live-profile
  sim figure-identical. Client batch 7 is on main too (897247a), from QA's replay of batches 6 and 6b: an ordered truck
  meets the walkthrough's own-truck step; a listing that cannot change hands while the leased truck runs says when it
  can; the shown ceiling is a ceiling a bid can be placed at; "Your own truck" dates the hand-over and the order has a
  milestone of its own; the lot rig's sheet says it is an order; the wait's figure names its basis. With the writer for
  its new lines and three standing slips (one word for the day an ordered truck is ready, Iuliia's worn-truck line,
  a ringed hub above "A little thin"), then QA's replay. Engineering is on windows batch 6. Still open for Jeff:
  0.24.1's approval, with its nine rules, and max effort for the producer.
- 2026-11-10 — the economy's pair on capital as spending (ledger.capitalNotSpending, 5a38fc1;
  studio/reviews/economy-capital-spending.md; 0.24.1's set on in both arms, seeds 1–2, 1460 days, the twin beside): it
  does what was asked and moves nothing else. The gate two of two, the band 0.848–0.862 against 0.841–0.853 with it off
  (seven thousandths up: less cash sheltered); cleared loads 445k → 446k, the rate 3.77 both, bankruptcies 181 → 173,
  owner-operator profit per truck-week 2,153 → 2,150, the holding cost's sink 2.33M → 2.05M, owned trucks 535 → 606 as
  the prudent bots put unsheltered cash into equipment. The week after an owner-operator buys its lot rig on a loan the
  cushion reads 0.8–1.9 weeks instead of 0.1–0.5, and the Reserve's cap 44–77k instead of 196–228k. The economy's call,
  and the producer's: it rides in 0.24.1 as the ninth switch; with Jeff, whose approval of the ruleset is open.
- 2026-11-10 — the economy's third reading of delivery windows, on batch 5 (studio/reviews/economy-delivery-windows-
  batch5.md; ten seeds, 1460 days): the price is back and the carriers are not. The rate reads 3.67 against 3.73 off and
  the cap's paid freight −3%, cleared −8%; but the carriers' freight income per truck-week is still −12.6% (their share
  of the cap's pay about 85% against 94%), owner-operator liquidations 0.303 against 0.187, and the gate fails every
  seed (the band 0.79–0.83). Two bot rules under windows take the difference: the AI brokers accept tenders they cannot
  cover (brokered pay 65% of the cap's against 26%, fall-off 7.3% of it burned, 31 of 60 brokers liquidated), and the
  bots build 69 facilities a run where none stand today, because their payback test counts ten rounds of chances to be
  hauled where a window gives two to four (the memory-free goods price of batch 5 is right and the leak is the count).
  Also an engine error on two twins, "Ledger entry to itself" from fraud.ts settleDoubleBroker with windows on. The
  producer's call on the economy's sizing: windows batch 6: an AI broker accepts a tender only while its trailing-week
  lost share at the hub is under a quarter; the facility test reads the window's rounds of life and the hub's facility
  lost share, and a bot sells a facility that has lost money for eight weeks; the crash fixed; then the ten seeds with
  the carriers' share, the facilities and the fall-off as lines of their own. Windows stay out of 0.24.1. The
  director's question answered: under windows "usually clears near" reads 1.1–1.3 times the reference at every hub
  (1.5–2.3 today, from rolled loads), loads clear one to three rounds from posting, and the waiting switch earns
  nothing, so it is off by default there, with the sheet saying "loads that cleared here this week". A note on the
  baseline: the cross-engine fix replays a world differently, so the off arm is being rerun on today's code; every
  difference above is many times that shift.
- 2026-11-10 — the economy's size for Jeff's sink, early delivery for a fee (studio/reviews/economy-early-delivery.md, on
  the director's design, studio/reviews/director-early-delivery.md): 1.5% of the truck's price per week saved, read to
  the day, a floor of 300 FD and a cap of 9% (six weeks); expedite slots at half the trailing four weeks' deliveries a
  week, never under two; the bots expedite only past a 21-day wait and with two months of payments kept, else the
  fleets empty the pool; the fee a burn outside the cap's refill. It sinks about 50–60k FD a month at years 1 and 4,
  0.2% of the cap's budget: its worth is the choice and the honest date more than the FD. Engineering builds it behind a
  switch on these sizes; it comes to Jeff with its ruleset.
- 2026-11-10 — the economy's pair on the on-time hand-over (assets.swapAtNextIdle, 6fa465f;
  studio/reviews/economy-swap-at-idle.md; the loan rule and the starter's lot rig from stock on in both arms, ten seeds,
  1460 days): a hand-over rule the economy does not notice. Late hand-overs of a starter's replacement truck 58% → 36%,
  the days late a median of 5.5 → 1 (the worst 194 → 4), trucks still waiting past their day at day 60 13.5 → 0.3 a run;
  cleared loads 447k → 450k, the rate 3.76 both, the cap's paid freight 1,392M → 1,399M, bankruptcies 178 → 180,
  owner-operator liquidations 0.196 both. The gate reads nine of ten: seed 7's band at 0.837, three thousandths under
  the floor, on the seed that sits at the floor on every run of this code (0.843 the baseline, 0.840 the loan rule), the
  ten seeds' ratios within four thousandths of the off arm's: a different realization, not a mechanism. The economy's
  call, and the producer's: it rides in 0.24.1 as the eighth switch, as the fix to a date the game gives and did not
  keep; put to Jeff with the ruleset's contents, since his approval of 0.24.1 is still open.
- 2026-11-10 — the director's design for Jeff's sink, early delivery for a fee (director-early-delivery-2026-11-10.md in
  the shared folder; read, as the producer read it, as an ordered truck delivered sooner; a load delivered early would
  pay a carrier and is no sink). What can be expedited: a new tractor or trailer from the NPC dealer's queue, each its
  own fee; not a used-lot rig (from stock in a week under 0.24.1, and that week is the floor), not a player
  dealership's order (its own price, a transfer), nothing not on order. Offered on the Dealer's order sheet and then on
  the ordered truck's card, with the date without it, the date with it, the fee ("paid now, not refunded") and what
  waiting costs where the game computes it (the lessor's share, payments already due), never invented lost earnings. A
  fixed number of expedite slots a week nationally, apart from the ordinary queue, so nobody else's ordered date moves;
  paying takes the earliest open slot; the fee scales with the days saved, capped; never sooner than seven days from
  payment; payable after ordering; no refund. Iuliia prices both sides and recommends it only when the figures and the
  cushion say so, and never suggests buying FD to pay it. Bots use it under the same rule. The economy sizes the slots,
  the fee and the floor and reads the gate (a new sink refills the cap's budget); engineering builds it behind a switch
  after that; a later ruleset than 0.24.1.
- 2026-11-10 — Jeff: "Agreed, and let's add another sink: early delivery for a fee." (1) AGREED: a starter's used-lot
  truck comes from the lot's stock (usedMarket.npcLot.startersFromStock), on the economy's pair (the OPEN FOR JEFF entry
  below); it rides in 0.24.1, which is then seven switches: Send home back to work, turning an empty truck (with the
  red team's guard), one reach for bids, a night in town, the hand bidder's round, the worn-truck loan rule (the points
  on the company's age) and the starter's lot rig from stock, with the cross-engine fix. (2) NEW, Jeff's: a sink, early
  delivery for a fee, read by the producer as paying to have an ordered truck delivered sooner than the dealer's queue
  gives it (to be confirmed with Jeff). To the director for the design (where it is offered, what the player is told,
  whether paying moves others back) and to the economy for the size, the bots' use of it (the same rule for everyone)
  and the gate, since under the cap the NPC freight budget refills from sinks; behind a switch, a later ruleset. Jeff
  asked for 0.24.1 itself to be explained before he answers it; that approval is still open.
- 2026-11-10 — QA's replay of client batches 6 and 6b (qa-client6-2026-11-10.md, build 9f46d1f): every item passes,
  the director's order-today lines among them; QA's ordered truck was handed over two days after its date, as
  engineering's probe predicted. Its new findings are client batch 7 (the walkthrough's step 9 contradicting an order,
  "You can buy today" while a purchase is blocked by the leased truck's trip, a bid at the shown ceiling refused because
  the display rounds up, and smaller ones). One went to the economy and came back confirmed
  (studio/reviews/economy-weekly-spend.md): the ledger counts a truck bought from the dealer or the lot as that week's
  spending, in full, while a listing bought from another company is a transfer and is not, so the cushion read 0.4 weeks
  after a purchase and differs by route for the same truck; the same list feeds the holding cost's working capital, the
  season's carryover, the Reserve's cap, the prudent bots' floor and the guide's cushion, all sized as operating burn,
  and counting capital there shelters cash (the Reserve's cap 160k higher for four weeks after a 50k rig). The
  economy's fix, the producer's call to build: the ledger's not-an-outflow list gains the capital refs (a truck's or a
  facility's or a business's purchase and its tax, a listing's market fee), behind ledger.capitalNotSpending (off); a
  two-seed pair against the twin before it turns on; it rides 0.24.1 if it is built and reads clean before the cut,
  else the next ruleset.
- 2026-11-10 — OPEN FOR JEFF, with 0.24.1: a starter's used-lot truck from the lot's stock (usedMarket.npcLot.
  startersFromStock, 1633cc7; the economy's pair, studio/reviews/economy-starters-from-stock.md: the loan rule on in both
  arms, ten seeds, 1460 days). On: a starter's lot rig arrives in 7 days instead of 36–72 in the first quarter (33–37
  after), and the dealer's wait for everyone falls from ten weeks at the peak to five, since the rush was the starters'
  rigs in the queue; on the test page's world a newcomer is delivered 30–65 days sooner and no date slides. The cost:
  owner-operator liquidations 72 → 79 a run over four years (0.181 → 0.196 of the free path), loan defaults 158 → 206,
  seizures 71 → 110, the finding of 2026-11-03 back at its size, all of it on the greedy and random starters (median
  wealth 17k → 10k, 36k → 22k) and none on the conservative (liquidated 0.178 both, median wealth 22k → 31k): a truck
  five weeks sooner is five weeks sooner to be imprudent with. The economy is unchanged (cleared 448k → 447k, the rate
  3.73 → 3.76, carriers 77–89% of the twin's, the band 0.842–0.871) and the gate passes ten of ten. The economy's call:
  ride in 0.24.1; if Jeff keeps the queue as the brake on the imprudent, the economy's lines are the same either way.
  The spot check: the loan rule's gate stands on the age-keyed points (two of two seeds, the band 0.851–0.857).
- 2026-11-10 — the producer, on engineering's flag from the director's check (client batch 6b, 74ebc41): an ordered
  truck's due day never changes, but a truck that replaces the lessor's is handed over only at a day's close with the
  leased truck idle (dealer.ts deliverOrders), and a dispatcher rebooks the moment a truck goes idle: in a 60-day probe 7
  of 13 such trucks came late (median two days, at most sixteen) and 15 were still at the dealer past their day. The
  director's line: the date a player is given is the date the truck arrives, and a slip is a bug or a rule question.
  Treated as a bug in the hand-over's timing: engineering builds the hand-over at the leased truck's next idle once the
  order is due, behind a switch (off), and the economy reads it before a ruleset, since the bots' own trucks arrive on
  time under it and the sims move. Until then the client says the truth ("it takes over when the leased one is next
  idle").
- 2026-11-10 — the director, on the days-away count (the red team's 0.24.1 pass §2; for a later ruleset, since it moves
  the bots): a night at home is one day of recovery, not a reset. A night at home is the duty day closing with the truck
  at home (the economy's definition); passing through counts for nothing. The days-away count steps back one day for a
  night at home instead of adding one, and zeroes only on a full day off at home (24 hours off duty there); fatigue
  recovers one day's worth for a night at home and clears only with days off; hired drivers, an owner-operator and bots
  alike. A regional driver home three nights a week nets about one day out a week and never reaches the home-time
  threshold; a truck that touches home once in twenty days nets eighteen, tires, and owes its five days. Until that
  ruleset the "Back to work" button says nothing new (today's code still resets the count); then the writer adds "Back
  to work · no days off · your driver's fatigue carries on" and Iuliia names the trade on the truck card. The economy
  runs the pair when engineering builds it behind a switch, after windows batch 5.
- 2026-11-10 — the director, on a dispatcher that waits for the roll (the economy's rule for the clears-near ratio):
  the default bids now; waiting is a switch the player turns on ("Wait for loads to reach their usual price", off for
  everyone at first, offered by Iuliia once the player has seen a rolled load clear high), with a limit the economy
  sizes so a truck never waits forever. While it waits every surface says why, with figures: the idle reason ("Waiting
  on purpose: Dallas loads usually clear near 4.10/mi after about three rounds; your dispatcher bids at 18:00"), What
  now? as one action ("Bid now on Dallas → Tulsa at 3.10/mi (+X FD today), or let it wait until 18:00"), and Iuliia
  naming the trade ("Waiting usually pays about 4% more here, and the truck sits until then. Your call."). The sheet
  reads rates and clock times, never ratios and rounds ("Loads here usually clear near 4.10/mi by Wed 18:00 · this
  one's ceiling today is 3.10"), and says the figure comes from loads that rolled. And for the economy: under delivery
  windows loads no longer roll ten rounds, so a figure built from rolled loads goes stale the day windows go on; the
  waiting rule and its figure are sized on the windows build. The producer's consequence: freight.clearsNear.ratio and
  the waiting switch ride the windows ruleset, not 0.24.1 and not one between.
- 2026-11-10 — the economy's calls on the red team's 0.24.1 findings (studio/reviews/economy-redteam-0241-calls.md), and
  the producer's on the ruleset's contents. (1) The loan rule's ten new-business points are keyed to the company's age
  alone, the authority under a year, whatever it owns: what a lender means by time in business; the wreck-first dodge
  closes; the gate pair stands (a first truck is identical under both forms, only a second financed truck inside a
  company's first year changes). Engineering makes it. (2) "Usually clears near" as a ratio is true as built and stays
  (Dallas loads really clear at 1.4–1.9 times their reference after rolling; neither of the red team's forms helps);
  what is wrong is the default bid, min(figure, ceiling), which takes every fresh load at its ceiling while the patient
  bot is paid more for the rolled ones. The economy's rule: under the clears-near mode the dispatcher places no bid this
  round on a load whose figure sits more than freight.clearsNear.waitOverCeiling (5%) over its ceiling, and the table
  carries the mean rounds to a clear so the sheet can say "near 1.6× after about three rounds". A dispatcher that
  declines to bid changes what a player sees their truck do, so it goes to the director first, then engineering, then
  the economy's trucker's-month probe. THE PRODUCER'S CALL: freight.clearsNear.ratio stays off in 0.24.1 and rides a
  later ruleset with that rule; 0.24.1 is six switches (Send home back to work, turning an empty truck with the red
  team's guard, one reach for bids, a night in town, the hand bidder's round, the loan rule keyed to the company's age)
  and the cross-engine fix. (3) The fatigue reset: the economy would reset the days-away count on a night at home (the
  duty day closed with the truck at home), not on a pass through and not only on a day off; with the director, for a
  later ruleset.
- 2026-11-10 — the red team's pass over the 0.24.1 set (studio/reviews/redteam-0241.md; seven rules behind switches):
  one hole the ruleset closes before it turns on, and three notes. THE HOLE: turning an empty truck starts a new leg at
  the nearest town and the night-in-town rule reads "a leg's start", so a company that chose the town turns its truck an
  hour before its hours run out and sleeps there with no ticket (two shoulder nights and 500 FD of fines became none on
  the probe); engineering guards it (the town night only for a leg the truck began idle at that town). THE LOAN RULE'S
  DODGE: the ten new-business points end the day any truck is owned or ordered, so a 9.6k wreck bought and resold costs
  about 1.2k and takes 18.2k off a new rig's cash at signing; the economy chooses the key (the company's age alone, or a
  truck owned thirty days or in service) and engineering makes it. THE CLEARS-NEAR LEVEL: nobody can move the figure
  for others, but at a thin hub it reads 1.3–1.9 times the reference all year, because loads that clear after rolling
  clear at walked ceilings and are written against the posting reference, so the client's default dispatcher bids the
  ceiling on every fresh Dallas load; the economy calls the form of the fix and whether the switch rides in 0.24.1.
  FATIGUE: a pass home with no day off zeroes the days-away count, today's rule, which Send home back to work makes one
  click; a rules question for the director and the economy, for a later ruleset since it moves the bots. No exploit in
  the one reach for bids, the hand bidder's round, turning alone or a night in town alone. The producer's consequence:
  0.24.1 waits for the guard, the loan rule's key and the economy's word on clears-near, then QA's replay on the test
  page, then Jeff's word for the live restart.
- 2026-11-10 — the economy's second reading of delivery windows, on batch 4 (studio/reviews/economy-delivery-windows-
  batch4.md; ten seeds, 1460 days): most of the way back and not there. Against the off arm: cleared loads −5% (the
  first sizing −22%), NPC freight pay −13% (−42%), the rate −7% (−19%), bankruptcies 243 a run (488; 185 off), the gate
  six of ten (none), the four fails on the band's floor with every other line passing; a newcomer's month at Dallas +15%
  on today's; release on a breakdown works (1,354 releases against 618 no-shows; 2,017 no-shows before). What stops
  short is the carriers' income: direct NPC freight clears at 2.92 a mile against 3.57, owner-operators' profit per
  truck-week −22% and fleets' −38%, loan defaults doubled. Two causes, measured: the memory's lift on a hub's reference
  is capped by rates.ratioClamp at ×1.38 (at a top of 6, ×1.87, pay, rate and cleared loads come back within 3%); and
  the carriers then receive 81–84% of the cap's freight money against 94%, because a facility's sale value reads the
  same reference the memory lifts, so the bots' facilities' goods inflate with it and take the budget (2% of the cap's
  pay to 6–10%), and the brokers' fall-off on loads lost at the close goes 26M to 72M. The producer's call, on the
  economy's sizing: windows batch 5 behind the same switch, windows.ratioClampTop 6 and the facilities' sale value
  reading the reference without the memory; nothing on the fall-off yet; then the ten seeds again with the carriers'
  share of the cap's pay at 90% or better and their profit and the fleets' truck count within the off arm's range as
  added targets. Windows stay out of 0.24.1. A correction the economy made to its first sizing: its "NPC pay" was the
  NPC faucets in all; the gate reads the cap's paid total, and the direction was the same.
- 2026-11-10 — the economy's gate pair on the worn-truck loan rule (studio/reviews/economy-worn-truck-loans-gate.md; the
  rule as built in ad349e3, ten seeds, 1460 days, each against its cap-off twin): the market with the rule on is the
  market with it off (cleared loads 448k against 447k, the mean rate 3.72 against 3.73, NPC freight pay (the cap's paid total) 1,379M against 1,381M,
  companies bankrupt 178 against 185); the equipment-sink coupling feared from the bound arms does not appear (the bots
  buy the same trucks a few weeks later); loans written −7%, defaults −9%, FD written off −17%; the free path's median
  first truck 30 → 49 days, and on the test page's world a route to "You can buy today" opens on day 25 instead of 16.
  The gate reads eight of ten: seeds 7 and 8 fail the band's floor by 0.002–0.005, and the baseline on the same code
  passes ten of ten with those two seeds at 0.843 and 0.840, so the fails are the floor's margin, not the rule (it moves
  them by 0.002–0.003). The economy recommends the rule ride in 0.24.1 with the five switches of c1af286 and the hand
  bid, at the one restart; windows stay out. OPEN FOR JEFF with the 0.24.1 decision: a gate that reads eight of ten on
  the calibration he approved. Also found: the dealer's queue, which a starter's used-lot rig still waits in (the call
  of 2026-11-03), peaks at ten weeks in the first quarter's order rush and settles at five; with the loan rule the brake
  at its cause, the economy recommends a starter's lot rig come from stock in the lot's own days, to be read on a pair
  once engineering gives it a key (usedMarket.npcLot.startersFromStock, default off); switching it on is a rule change
  for Jeff.
- 2026-11-10 — the director, on QA's replay of client batch 5 (qa-client5-2026-11-09.md; items 1–4 passed): "You can
  buy today" only for a truck that delivers today; a truck from the queue reads "You can order today · delivered Apr
  19" on the card and in Iuliia's line, and What now? counts the wait ("Your truck arrives in 68 days; until then the
  leased one runs"); before the order the date may move with the queue, after it the date given is the date the truck
  arrives (if the engine can slip an ordered truck's date, engineering flags it: a bug or a rule question for Jeff). The
  wait is said, not counted: the one figure stays the least cash needed today; a second line names a truck that
  delivers sooner ("Or a dry van, 7.2k today, delivered today"), and Iuliia prices the wait in figures ("Waiting to Apr
  19 keeps the lessor's 15% for 68 days, about X FD"). The trailer type is said when it does not match the company's
  freight ("…a reefer, 480k miles, 48%; your company hauls dry van"). QA's seven smaller findings are client batch 6.
- 2026-11-09 — Jeff: "Yes, build it", the economy's worn-truck loan rule (studio/reviews/economy-worn-truck-loans.md; the
  OPEN FOR JEFF entry below), behind equipmentFinance.purchase.collateral, default off: the purchase loan reads the truck
  as well as the borrower (down by age over three years and mileage over 300k, capped at 50%, ten points more for a
  company under a year old that has never owned a truck; declined past ten years or 700k miles, "cash only" with the
  figure; the term ending by the truck's seventh birthday, never under 26 weeks; the rate rising with age). Engineering
  builds it after windows batch 4; the economy runs the ten-seed gate pair on the built rule against its twin (the
  coupling to watch: fewer and later truck purchases are fewer equipment sinks for the cap's budget); then it rides in a
  ruleset at a restart with no players. The harder pacing option (no purchase loan in a company's first three months) was
  not taken.
- 2026-11-09 — Jeff: "Yes, allow it", the same-day premium of 1.10 on loads posted for pickup the same day, as a market
  rule (a shipper pays more for a truck today than for one next week), for windows batch 4. The director the same day
  confirmed the economy's batch 4 with amendments: (1) the hub's ratio remembers loads lost at the close, but only NPC
  postings count toward the memory, since a player brokerage or shipper could otherwise post cheap loads to be lost and
  raise a hub's rate at will (the red team adds that attack to its windows list); (2) pickupHours 24/48 and urgencyRounds
  4, amending the two-round call (four steps reach about +46%, true of a load nobody will cover at its deadline), the
  guards standing (never over the walked ceiling, player posters' pay never walks; the red team retests urgency farming
  at these sizes); (3) release on a breakdown that breaks canMake for the load booked ahead, under the rule that nothing
  happens to a company the player did not set up: with the dispatcher on it releases at once at the early share and
  Needs you reports it with the claim and why; with the dispatcher off, or a hand-booked load, Needs you asks first with
  the figures ("Truck 2's breakdown means it can't reach Tulsa by 14:00. Release it now (−X FD) or keep it."), and an
  unanswered ask becomes a no-show at its share; the bots release. For the guidance spec when batch 4 is scheduled: a
  hub's rising price as Iuliia's reason to move, the release decision under the Needs-you item, and a load lost at the
  close that the player bid on ("No carrier took it by its pickup; it's gone, not reposted").
- 2026-11-09 — the economy's item 4 sizing batch (studio/reviews/economy-delivery-windows-sizing.md): delivery windows as
  built in batches 1–3 (a644f14, 584f920, ea48c67) and sized fail the gate on all ten seeds and halve the bot economy
  (72% of posted loads lost at the pickup's close, cleared loads −22%, rates −19%, NPC pay −41%, bankruptcies 185 → 488;
  the cap-off twin collapses the same way), because today's price discovery is the pile-up and the slide and a windowed
  load that does not pay at posting holds flat, steps twice and is lost, so nothing learns the freight went unhauled.
  What works: 70% of wins booked ahead, on-time 0.72 → 0.81, claims 0.15% of pay, locals' share unchanged. Consequence,
  the producer's: windows.enabled rides in no ruleset until the engine prices unserved demand and the ten seeds pass;
  0.24.1 carries the five switches of c1af286 and the hand bid alone. The economy's fix for a windows batch 4 (the
  director's design word asked): the hub's load-to-truck ratio remembers loads lost at the close over the trailing week,
  decayed, so refRate rises where freight goes unhauled; pickupHours 24/48 and urgencyRounds 4 as the changed sizes;
  the dispatcher and the bots release a load booked ahead when a breakdown breaks canMake for it (the cancel claim),
  instead of a fault margin or 2,000 dead loads a run. OPEN FOR JEFF: a same-day premium of 1.10 on loads posted for
  pickup the same day, as a market rule (a shipper pays more for a truck today than for one next week) rather than a
  fallback; the economy asks for it alongside the ratio fix. The bond cap's call stands. Then the ten seeds again, the
  target the off arm's cleared loads, NPC pay and rate within seed range, lost under a quarter of posted, the cap binding.
- 2026-11-09 — OPEN FOR JEFF: the economy's worn-truck loan rule (studio/reviews/economy-worn-truck-loans.md), on the
  director's suspicion from the day-2 Dealer. Today the purchase loan reads the borrower's credit only (down 10–20%, 0.2–
  0.4% a week, 104 weeks) and never the truck: a 500k-mile reefer and a new Workhorse get the same down, rate and term, and
  no age or odometer refuses a loan; a day-2 company's 14% down puts QA's 17.8k listing at 4,620 FD cash on the day. Real
  lending (eleven sources in the note): 25–35% down on a worn truck or a thin-credit startup, a premium or a decline past 7
  years or 500k miles, many lenders stopping at 700k, terms shortening with age. Proposed, behind a switch
  (equipmentFinance.purchase.collateral): down = the credit share + 3 points a year of age over 3 + 3 points per 100k miles
  over 300k (cap 50%) + 10 points for a company under a year old that has never owned a truck; declined past 10 years or
  700k miles ("cash only", with the figure); the term ends by the truck's 7th birthday, never under 26 weeks; the rate
  +0.03% a week per year of age over 3. QA's listing then takes 33% down, about 7,670 cash on day 2; a new rig 24%. At the
  diary's pace the listing route moves from day 2 to about day 5 and the new-rig route from about day 12 to 18: the rule
  makes the loan true, it does not by itself make the first truck hard (the harder version, no purchase loan under three
  months of authority, is in the note as Jeff's pacing option, not the economy's recommendation). Bots, bounds on today's
  keys (730 days, seeds 1–2): the free path's median first truck 28/51 days → 44/82, loans written halve, defaults −19–38%,
  write-offs −45–64%, liquidations flat, profit per truck-week within ±4%; one coupling for the gate: NPC pay −3.4–5.0%
  (fewer equipment sinks refill the cap's budget), to be read on the built rule's ten-seed pair against its twin before any
  ruleset. Order: Jeff's yes, engineering builds it behind the switch, the economy runs the gate pair, then a ruleset at a
  restart with no players; independent of windows. The first-truck figure itself stays true.
- 2026-11-09 — the director, on QA's replay of client pass 2 (qa-client2-2026-11-09.md): the Dealer opened on day 2 in
  both worlds with "You can buy today", because a worn listing (462k–502k miles, 47–52% condition) needs under 5k FD cash
  on the day. Ruling: the figure stays true and so does "You can buy today" (it answers "can I buy?", and a beater as a
  first truck is a real and risky choice); the Dealer card names what it prices ("the cheapest truck for sale: a 2014
  reefer, 480k miles, 48%") and Iuliia's advice line names the catch with figures, not taste ("That one's 480k miles at
  48%; expect about X FD a month in repairs. I'd wait for a sounder one.", X the engine's wear figure); never a floor on
  condition behind the figure, which would make it false. For the economy, not the batch: buying on day 2 sits badly
  with Jeff's ruling that the first truck is hard to get; the falsehood is likely in the loan (real lenders want far more
  down on a 480k-mile truck, or will not finance it), so the economy checks the down payment and terms on worn trucks
  against real lending; if they are off, the fix is a rule change for Jeff and a ruleset. QA's replay otherwise passed
  all nine items; its three smaller fails go into client batch 4.
- 2026-11-09 — the economy's look at the locals-first change (studio/reviews/economy-locals-first.md): the rule Jeff approved
  is what the engine already does. A locals-first load is held for local carriers for one clearing only
  (leverage.localRounds 1) and opens to every dispatcher and bot at the next; the ten-seed cap runs are runs of this rule,
  so it moves no sim and needs no ruleset. The gap behind the Palm Coast diary is the hand bidder's round: place_bid
  refuses a bid on a locals-first load in the interval before it opens ("first call this round"), so a player's first
  clearing comes a round after the bots', and the opened loads had cleared to the visiting bots' dispatchers before the
  player could file. The build is therefore small: accept a hand bid on a locals-first load in the round before it opens,
  held for the opening clearing (the bots' filter unchanged, so the digest is identical), behind its own switch, default
  off, riding with the five switches of c1af286 in 0.24.1. One round stays the hold (two rounds give locals two points of
  their hub's locals-first loads and nothing of all wins). Under delivery windows the one round after posting stays as
  batch 1 has it; anchoring the opening to the urgency rounds would hold a lead-three-day load for locals through about
  seven rounds and leave visitors the walked leftovers, so that part of the recommendation is not built; the director confirmed the economy's version the same day
  ("holding it longer would make the rule the trap I asked to remove"; the urgency walk stays its own rule) and gave
  Iuliia's line for a filed bid, for the guidance spec when the switch is scheduled on. Red team: letting loads lapse buys nothing cheaper; a one-truck company based at any of the fifty hubs
  without bot carriers has an uncontested first call on 38–53% of its loads, the intended play.
- 2026-11-09 — Jeff: "agreed", on the director's recommendation from the diaries (the cautious owner-operator stranded at
  Palm Coast, seeing loads it could not bid on): a load a shipper offers to local carriers first, which no local carrier
  took in its first round, opens to everyone from its next round; under delivery windows, once it is in its urgency
  rounds. A market rule, so it goes to the economy for its look (the bots take the opened loads too, so the sims move)
  and lands in a ruleset at a restart with no players; engineering builds it behind a switch after windows batch 2.
- 2026-11-09 — the director, on the board's suggested bid (client pass 2, QA's replay finding 4; engineering's objection
  upheld): the brief's "a suggested bid never exceeds Book now" was wrong, since a bid pays the bidder's own rate and a
  booking at Book now takes the load first, so a bid capped there is Book now that also waits for the round. The default
  bid sits at what the load usually clears near, never over the ceiling and never under break-even; when the usual-clears
  figure is at or under Book now, or under break-even, the sheet shows no suggested bid, only Book now and an empty bid
  field, and Iuliia's line says booking is the better call. Under a suggested bid the line reads "A gamble: pays N FD
  more than Book now if it wins at HH:MM. Anyone who books first at R takes it." (the bid's gross less Book now's, the
  round's time, Book now's rate); no odds unless the engine computes them from real clears. A default bid is never placed
  for the player. Engineering applies it as client pass 2b; the capped version is in f10a59e until then. The same day:
  engineering's rules batch (c1af286) put five player-facing rules behind switches, all off, each waiting for a ruleset
  and Jeff's word before it turns on: "usually clears near" as a ratio to the load's reference (the economy's rule), Send
  home back to work, turning a truck running empty, one reach for a bid and Book now, a legal night in town.
- 2026-11-09 — the director, on QA's replay of the diaries' batch and the writer's pass: (1) the one figure for the first
  truck is the cash the cheapest truck takes from the player on the day (down payment, fees, anything due at signing; the
  loan covers the rest) against what the player can put toward it, named "To your first truck: N FD" and "You can buy
  today" once met; the Dealer opens on that same figure; the cushion is Iuliia's advice under it, never part of the
  figure; one function feeds the teaser, her page and the Dealer's card. (2) "Send home after this run" (the writer's
  wording, true of a loaded and an empty truck); the queued line and the toast say what was chosen: "for days off" only
  after "Home time", "home after this run, then back to work" after "Send home · back to work". The browser's seen and
  visited marks are the same leak as the inherited cards: a new world starts with none.
- 2026-11-09 — the director's calls on the five player diaries of 0.24.0 (play-2026-11-09-*.md in the shared folder), for
  engineering's client batch, which the producer put ahead of delivery windows batch 2 because the diaries found first-hour
  and first-truck blockers on the live ruleset. (1) The Dealer opens the moment the first truck is affordable (or the deposit
  gap closes), whatever the walkthrough's step; a skipped step never keeps a tab closed and no tab ever vanishes from More;
  before then the Dealer is a teaser with the price; and Iuliia never names an action whose screen the player can't open.
  (2a) "Stranded" is a What now? state of its own, naming the cheapest exit with its figures, then the next; the ways-out
  sheet carries the exits first and the board below, never an empty board alone; "pick the next load" with nothing to pick
  and "5 loads pay enough" against an empty board are false and go with it. (2b) Send home never gives time off nobody asked
  for: an owner-operator gets "Send home · back to work" (repositions only) and "Home time · 5 days off" (the days on the
  button); a hired driver's home-time rule stands. (2c) The director's recommendation, not his to switch on: a locals-first
  load that rolled over once opens to everyone from its next round (with delivery windows, once it enters its urgency
  rounds), because a broker whose locals pass widens the net and the rule as built makes a thin town a trap; a market rule,
  so it needs Jeff's yes, the economy's look in its next batch and a ruleset. (3) Send home on the road: on any truck,
  whenever the player asks; empty or repositioning, "Send home now" with the miles, the FD and the days; loaded, "Send
  home after this delivery", queued; with a load booked ahead (windows batch 2) a warning of that load's cancel claim; the
  24 days out stays the rule for a driver's own demand; a visible button stays pressable (the Day-in-2-s re-render is a
  bug). One cash figure everywhere, and a warning before net-30 takes a fleet below zero, need no call.
- 2026-11-09 — Jeff: "Let's make the repo public", then "Public now" after the producer's facts: GitHub had refused
  the day's CI run over the account's Actions billing (about 200 runs and 1,800 minutes since November 1 on a 2,000-minute
  free plan; a private repo's minutes are paid, a public repo's are free). The 511-commit history was scanned first:
  no keys, tokens, env or credential files, no personal strings; the CI deploy key lives in GitHub's secrets. Accepted
  with it: the studio folder is public (the bible, the decisions, the handoff, the 68 reviews with the red team's
  attack analyses and their figures, the economy's cap sizing and gate), with Trucking Terminal's themes and logo and
  the NPC name lists before the trademark search. The alternative offered, a self-hosted runner on the Mac Studio,
  was declined. TruckingTerminal/lanes is public from 2026-11-09 15:10Z; the refused run was re-run and started.
- 2026-11-09 — Jeff: "Approved on all 3. Go", on the three decisions put to him in depth (the gate's calibration
  from the first ten seeds, band floor 0.84 from year 4 and the carriers' line 72% at year 3 and 75% at year 4; the
  fixed 5M-a-month subsidy as the supply curve, 36M to open, 271M by year 4, the 600M spent in month 114; the word
  for 0.24.0). Done the same day by the producer: ruleset 0.24.0-phase0.40 (6f1a397): the emission cap on in the
  live levers with the economy's block (economy-emission.md §16.7), a driver sent home while the truck is moving
  (labor.sendHomeWhileMoving) and the board's "usually clears near" weighted by time
  (freight.clearsNear.halfLifeDays 1); the test page deployed from it; the live page rebuilt from it and
  republished (artifact version 50 (1794234575-7a38)); the live world restarted with no players (world/meta v29: seed
  477630989, epochMs 1794013175000, ruleset lanes-live-1/0.24.0-phase0.40). The economy and the red team drop to high: the
  design work is done, what remains is running and reading. Found on the way, by the two web tests that failed on
  the new levers: under the cap's warm start (half NPC volume for the world's first seven days, which lands month 1
  on budget) a new test world's opening board at day 2.25 had 0 to 13 paying loads within 300 miles of LAX (cap off
  20 to 59), while from day 10 it reads 37 to 137 (cap off 128 to 332): a week-one effect of a board still filling,
  not the cap's steady state. The rules stand. The director amended ruling 5 of 2026-11-02 the same day: a new test
  world opens at 06:00 of day 10 (246 hours) instead of day 2, the company still joining as a round clears, nothing of it shown
  to the player as a warm week (engineering, 75d61df); the live world's epoch was set 246 game hours before the
  publish, so it too opened at 06:00 of day 10, past its warm week, with no players in it. Next: the red team's pass over 0.24.0 on main, the player diaries (item 9), the economy's claim
  sizes for item 4, then engineering's item 4 batch 1.
- 2026-11-08 — the producer, on Jeff's "I trust you", after the first ten seeds of the gate (economy-emission.md §16.7;
  reversible before the restart): the gate's calibration moves one step. The band's floor is 0.84 (read from the fourth
  year, never lower) and the carriers' line reads 72% of the twin's at the end of year 3, while the cap is still
  releasing, and 75% at the end of year 4; cleared loads and the debt line stand. Why: on the fixed 5M curve the ten
  seeds describe a healthy capped world (carriers 74–90% of the twin's hauling 93–106% of its loads, debt at the twin's
  level, the cold start inside its budget, no band reading under 0.84), and the gate as first set failed seven of them by
  one or two points, because the band and the floor pull against each other by construction (more subsidy, more
  carriers, a lower ratio) with a window a point wide, inside seed noise. The freed cap reads a point or two under its
  twin on every seed: fewer carriers haul the same freight and each keeps a little more. Starvation still fails by
  twenty points. The step is recorded as the calibration from the first ten seeds, with the twin-relative reading
  reported beside the band for the next one. Jeff to confirm before 0.24.0.
- 2026-11-08 — the director's calls on item 4, delivery windows (engineering's proposal; the note
  director-item4-calls-2026-11-08.md in the shared folder), on Jeff's standing word that the director decides design:
  (1) past the latest delivery time, a late claim plus the reputation hit, never a refusal (refusal stays where it is:
  perishables that spoil); the claim's size is the economy's, as one flat share a player can read in advance. (3) The
  urgency walk is today's +10% step, applied only in the last two rounds and never over the walked ceiling. (4) Hot
  loads keep their draw for this item; deriving hotness from the window comes later as its own proposal. (5) Bots book
  ahead under the same canMake, the same two-deep limit and the same claims. Question (2), the claim sizes, waits for
  the economy after the gate. Three new What-now states for the guidance spec when batch 4 is scheduled.
- 2026-11-08 — Jeff, on the economy's item 1 (the emission cap retune, studio/reviews/economy-emission.md "Retune"):
  (1) The first truck is hard to get, as in the real world, and the economy is never tuned to it ("the days to acquire
  it should not really have an effect on the economy… Make the first truck hard to acquire just like in the real
  world"); buying FD is what gets a truck faster. The bible's week-one line no longer promises an owned truck inside
  the first game month (edited by the producer on Jeff's word; the writer polishes it in item 7), and the first-truck
  pacing guard leaves the gate, reported only. (2) The gate's band is the corrected ratio (the NPC advance and its
  repayment out of both sides), read over the trailing four quarters, in [0.85, 1.00] from the third year, as the
  check on the rules; the check on the cap is a set of floors read at the ends of years 3 and 4 against a cap-off twin
  of the same seed on the same code (carriers in service and cleared loads a day at or above 75% of the twin's;
  companies' debt in FD within a multiple the economy sets from the twins), plus a cold-start line (month 1 commits
  at most 110% of its budget); supply, spread and free path as before; ten seeds, cap and twin, twenty sims in two
  waves. (3) The schedule is the refill design: the budget re-emits the trailing sinks net of the other faucets plus a
  published subsidy (3M a month decaying 5% a month, 60M in all, after a 36M opening month); a fixed decay is not a
  mechanism, since at the lever floors it starves the world; the 1B cap is structural; the reserve's remainder is a
  cushion that only a future decision touches. Jeff: "I approve of all 3 of your calls. Think about them one more time
  before committing and if you still feel it's the best way to go, do it. I trust you." The producer re-thought them
  and confirmed all three. Open before the gate runs: the economy's two-seed re-run of the recommended levers on the
  corrected refill base, which prices the 60M subsidy in liveness.
- 2026-11-02 — Jeff's answers to the bible's questions: (1) the pitch and the feeling stand for now, the feeling
  stated as "real accomplishment from your decisions and grinding"; (2) the token surfaces may stay on the beta
  screens for now, since nobody plays until the Mac mini server; (3) YES to the dispatcher idle for a one-truck
  company until the first hand-booked load (a rule change: the economy designer sizes it, then a ruleset bump and
  a restart with no players); (4) the tabs that matter come first and the rest stay visible as teasers, "coming
  soon" (this overrules the bible's position against locked teasers); (5) beta one's people come from Jeff's
  freight list, with crypto people if he can; (6) the theme picker goes for now; (7) the Back Lot teaser tab stays;
  (8) the end-of-session feeling: yes. Still open: the title cycle push.
- 2026-11-02 — Sprint 1: the first ten minutes, built on the test page (the server gates real players, so it runs
  in parallel as engineering's next design); the economy designer sizes the dispatcher rule and the first board.

- 2026-11-01 — The live world restarted on beta one: page version 37 (Iuliia, the parallax title, the Report
  button's store rule), world/meta version 21, seed 614203851, ruleset 0.19.1-phase0.30, no players.
- 2026-11-01 — The roles got their own sessions (director, UX, QA, writer, engineering; art already had one);
  models: Fable for the director and the writer, Opus for UX and engineering, Sonnet for QA; the plan is Pro, so
  roles run a few at a time.

- 2026-11-01 — Studio formed: eight roles, one point of contact (the producer), a weekly loop with a review
  gate; sprint 0 is the slop audit and the bible.
- 2026-11-01 — Beta one: the trucking sim opened in layers (businesses day 28, re-brokering day 91), crews off
  until the Back Lot leaves the simulator; ruleset 0.19.1; on the test page, not yet on the live world.
- 2026-11-01 — The team allocation 15% of the cap, six real months then four years linear; the tranche 40M.
- 2026-11-01 — Iuliia: Russian, classy, an executive, long flowing hair, brown eyes; drawn and on main.
- 2026-11-02 — The first bid by hand is on: a one-truck company's dispatcher waits until its owner bids or books
  once by hand (Jeff's yes; economy's v55-a found no cost the batch can see). Ruleset 0.19.2-phase0.31; the live
  world restarts with it on the next republish. Chicago's May board is the director's call (economy-first-board.md).
- 2026-11-02 — Jeff: the title screen is only a login screen with nice animations. The starting hub is chosen
  inside the world on first entry, where the player sees the map, the date, the freight and the hubs' numbers
  before starting; Iuliia guides everything once inside. S0 and S1 of the first-ten-minutes spec go to draft 4
  (director); engineering's step 3 reshaped to it.
- 2026-11-02 — Jeff, on the map: the clouds take too much of the screen and the other trucks are too faint and
  small to read; the weather becomes a hint, the AI trucks go to 80% and get a minimum dot size zoomed out so
  the interstates look busy, and the player's trucks stand out above both. Overrides draft 4's "AI carriers at
  35%". Engineering, with step 5.
- 2026-11-02 — Jeff: the recommended starter hubs are not a fixed best-on-average three; the first entry rings
  the hubs with the best freight for a new carrier at that moment of the game year, read live from the boards
  (the season measure), so Chicago is ringed in September and not in May. Replaces the director's fixed Dallas,
  Los Angeles, Phoenix (ruling 4), which stays as the tie-break and the fallback when the reading is not ready.
- 2026-11-02 — Jeff, factoring and quick pay: Iuliia explains both to an owner-operator about to buy a truck;
  the risk is real and they must be well capitalized. A factoring contract lasts three full game months and
  covers every truck in the fleet; the rate is a straight line by fleet size, 6% at one truck down to 1.5% at fifty,
  set at signing and re-read at each renewal.
  No pools for now: factoring and insurance are NPC, and their fees are sinks. Economy sizes it behind a
  switch; the writer words the step; engineering wires the contract into Getting paid after.
- 2026-11-02 — Director: Finance opens on the same trigger as the Dealer, when walkthrough step 9 ("Your first
  truck") becomes current, so Iuliia's explanation of factoring and quick pay never points at a locked tab.
  Engineering takes it into the step that wires Getting paid.
- 2026-11-02 — Jeff, factoring, amended: the carriers' rate floors at 2.5% at fifty trucks (linear from 6% at
  one). Brokers can factor their receivables too, at a flat 5% whatever the volume: a broker is a capital
  depot and does not scale with factoring. Both under the economy's switch; both fees refill the reserve.
- 2026-11-02 — Jeff: a public Intel tab, every company visible to everyone: trucks, drivers, authority age,
  home hub, Miles, the safety, insurance and credit bands, last month's revenue and hauls. Live cash stays
  private. The director writes the page for sprint 2.
- 2026-11-02 — Jeff: the title's head-on shot keeps the painting's lane (the truck comes on the right). The
  traffic pass goes a third round: vehicles must pass the camera at full size with wheels, bounce and lamps
  that read, headway kept in time so nothing overlaps at any depth, tumbleweeds off the road.
- 2026-11-02 — Jeff: a population dial. The loads-per-truck ratio stays within a band so the game always
  welcomes new players; the dial acts on the simulated carriers, never on freight, so it adds no faucet; the
  band is wide and the dial slow, so boom and bust cycles persist and prudent players win in the long run.
  Economy builds it behind a switch and sizes it with a join wave (v57) after factoring.
- 2026-11-02 — Jeff: a red team role (studio/roles/redteam.md) that tries to exploit, break and game the
  rules; it runs once a day while rules are changing, not on every push, and as the last step before any
  republish. First pass once factoring and the population dial are in, so one pass covers both.
- 2026-11-02 — Jeff: the pools come off the Finance tab for a long time; Finance holds Getting paid, credit and
  the staking discounts. Staking reworked: no stake gate on fleet or facility size (truck prices are the entry
  fee); a stake is a lock with a term, the discount set by the term and held for the term on purchases and the
  running costs it covers; leaving early forfeits a slash, a multiple of the discounts taken plus a base,
  burned. Economy builds it behind a switch.
- 2026-11-02 — Jeff: four tractor makes modelled on Freightliner, Volvo, Peterbilt and Kenworth under fictional
  names, with their own prices, economy, upkeep, breakdowns, driver appeal and depreciation; trailers unbranded,
  by type. A teaser for PvP on the Back Lot's coming-soon card. Iuliia speaks differently by tab and by button
  or card, humor allowed. All sprint 2; the director plans it after the gate.
- 2026-11-02 — Jeff: three truck makes, not four, one per tier: Keystone the workhorse, Meridian the economical
  highway truck, Ironwood the premium driver's favourite (the Peterbilt and Kenworth of it in one make).
  Westmark dropped. Names pending counsel's trademark search.
- 2026-11-02 — Jeff: the title's head-on shot keeps the painting's rig fixed in frame and moves the world
  past it in perspective, as the side view does; oncoming traffic sparse or none, nothing drawn as a still in
  motion. The approaching-vehicle work stops. Both shots 30 seconds.
- 2026-11-02 — Jeff: traffic drives in the correct lane in both title shots, on the right as in the USA; this
  supersedes "keep the painting as is": the head-on shot is mirrored, with the diner's sign redrawn to read
  forward.
- 2026-11-02 — Correction (the producer misread Jeff): the head-on shot is NOT mirrored; the painting's
  orientation and lane were right. The side view's rig faces right in the bottom lane, oncoming traffic in the
  top lane moving left, as it was. The fix the head-on shot needed was the roadside moving with the road.
- 2026-11-02 — Jeff ("go with your recommendation for all 3"): (1) the live world is republished now from main
  with the factoring contract and the population dial switched on (ruleset 0.20.0-phase0.33, live.ts; demand no
  longer scales with the carrier count) and the lock discounts off until a four-year batch has run; no players,
  so the restart costs nothing. (2) Prudent-versus-greedy: option A first, the conservative bot made a prudent
  businessman rather than a timid one, then B (loan rates by leverage and a bust covenant, behind a switch) only
  if the pair still shows the greedy bot ahead. (3) The Back Lot card takes the director's softer line: player
  against player, the gate and the cameras stay; the hiring and the temptation go.
- 2026-11-02 — Jeff (a Staff screenshot: two driver faces for the whole roster, "Tanya Mills" on the man's,
  "Earl Kowalski" on the woman's): new driver portraits, a set of them, and men must have men's names and women
  women's names, the portrait matching. Art paints eight of each look; engineering splits the name list by look
  and stores the look on the person, no replay change.
- 2026-11-02 — Jeff, on the broker path: "Brokerages and carriers should be different companies. Each player can
  have 1 of each at most." So a player's brokerage is a second company formed as a broker, not a desk inside the
  carrier; one carrier and one brokerage per player. The director writes the rule brief (forming it, the bond and
  licence at day 91, the two companies under one login, self-dealing between a player's own two companies, Intel
  and the ladder), the economy sizes it after the prudence pair, then UX, the writer and engineering; a ruleset
  bump and a restart while the world has no players.
- 2026-11-02 — Jeff, two rules for the brokerage: (1) a carrier with a brokerage arm may broker the loads a
  shipper tenders DIRECTLY to it (never a load it took off the board), with every brokerage requirement standing,
  the bond first; (2) a player's brokerage that receives direct shipper freight may tender it straight to the
  player's own carrier without posting it on the board. This replaces the brief's "own carrier only through the
  board". Producer's guard, to the economy: the hauler's pay on such a tender stays inside the lane's band, so the
  tender channel can't move money untaxed; a load counts once per person. Jeff asks whether the two companies may
  transfer FD to each other and whether to tax it: the producer recommends yes, both ways, as the owner's capital
  (equity, never revenue), guarded, with a 1% fee to the reserve; Jeff to confirm the fee.
- 2026-11-02 — Jeff: FD transfers between a player's own carrier and brokerage are allowed both ways, as the
  owner's capital (equity, never revenue), guarded, with a fee of 3% to the reserve ("higher than 1%; let's do
  3%"): `brokerage.transferFeePct` 0.03.
- 2026-11-02 — Jeff ("go with your recommendation for both"): (1) the hoarding tax stays, but on hoards, not
  cushions: the Reserve, a sheltered account up to thirteen weeks of the company's own spending, no fee, no
  yield, counted toward credit, withdrawable any time with a one-day settle; above the cap the season burn and
  the holding cost apply as today; the economy builds it behind a switch, sizes it, and measures running the
  weekly holding cost in both phases in place of the year-end burn (conditional on the sink-to-faucet target
  holding). (2) Step 9 keeps the rule: no easier first truck; the step reads the exact gap from the Dealer and
  advances when either route opens; the economy checks the used lot's restock cadence so a lessor rarely waits
  more than a game week.
- 2026-11-02 — Jeff: "I need to make sure that Iuliia is guiding people every step of the way. As this is a true
  sim and very complex." A standing rule for every screen and every stage: the player is never without Iuliia's
  next step and an explanation one tap away. The director writes the guidance spec (the path through the first
  month, the first truck, the first hire, day 28, day 91, the first bust; help on every figure; a "What now?"
  prompt), UX the surface, the writer the lines, engineering the wiring.
- 2026-11-03 — Jeff: (1) the live world restarts once, later, carrying ruleset 0.20.1 (the deposit fix) and the
  used lot's levers (usedMarket.npcLot.perWeek 60, stock 120) once the lot's four-year check passes; (2) the
  prudent persona (option A) stays and option B (loan rates by leverage, the bust covenant) stays off, per the
  economy's pair: the greedy fleets' lead is outside money, not debt; (3) double brokering closes to player
  carriers in the rules with the brokerage bump, not only in the chrome; (4) the Mac mini as the studio's batch box
  and the beta's hosting are for later.
- 2026-11-02 — Jeff: "Add cashing open invoices definitely. If a carrier needs it now, he needs it NOW. Waiting
  would cause them to go bust regardless of the contract." So an open invoice can be cashed now: under a
  factoring contract at the contract rate plus an aging surcharge; without one at a spot rate, the economy to
  size both behind a switch; the fee to the reserve. Iuliia's collect advice offers it first when it exists. The
  economy sizes it, the red team probes it, UX puts "Cash it now" on the invoice rows, the writer rewrites the
  collect lines, engineering builds it with the brokerage bump.
- 2026-11-02 — Jeff ("Let's do which you think is best", after the players' market finding): (1) the market fix
  goes ahead of the brokerage: the next restart carries the market rules (R17 a ceiling is a ceiling; R11
  book-now between the clearing rate and the ceiling, rate levels in a band a trucker recognises, booms and
  slumps paced and announced, a minimum charge on short loads; R16 the pay floor; R12's hours values) and the
  before-restart chrome; the brokerage switches on in the same restart only if its build is QA-clean by then,
  otherwise in the next free restart before live day 91. (2) Both premiums halve: the surety premium for brokers
  to 1–6%, the credit premium's ceiling to 10%. (3) R1 and its fleet-start extension: the dispatcher stays off
  after the first hand-booked load until the player switches it on, a fleet start meets the same first decision,
  and the default bid anchors to "usually clears near" with break-even as the floor. (4) R4: no lit dollar button
  on the first month's screens; FD is the button and the dollar price is text; the $900 yard moves under the
  token fold. (5) R8 for players only, as the economy sized it: auto-staff starts off, and on it never hires
  without four weeks of the wage in cash. (6) The compliance page's 15-hour day and 56 mph "always" options stay
  only if the same bump gives them R18's teeth (fines that scale with the gain, out-of-service days, audits and
  a rating); otherwise they come off the screen until it does. The producer decided all six on Jeff's word; any
  can be reversed before the restart.
- 2026-11-03 — the producer, on Jeff's "do which you think is best", from the economy's package
  (studio/reviews/economy-player34.md): (1) the hold stays at 30% of each leased load in this restart (15% for
  longer costs seven more owner-operator liquidations over four years and runs supply over the path); the
  diary's complaint is answered by the hold's explanation text. (2) The owner-driver's 0.75 FD a mile stays and is
  labelled "Your draw"; removing it would add about 5.1M FD a month of bot supply. (3) A lot rig bought to grow a
  fleet arrives from stock in seven days (usedMarket.npcLot.deliveryDays 7); a starter's first truck keeps the
  queue; the bots are byte-identical. (4) "Pools off" covers Equipment Finance too, behind a key flipped in the
  bump, so nothing lends while the pools are off. (5) The NPC lender never writes cash-out loans. (6) R18 goes in
  at the economy's values; whether to soften the cutters' revocation rate is the director's design call. All
  reversible before the restart. Open for Jeff: the levels (today's hot rates or a true band).
