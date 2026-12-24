import type { HelpEntry } from "../helplines.js";
import { GAME_CONFIG } from "../game.js";

/**
 * Julia's help lines for the Truck, Loads and Money screens and their sheets. How a line is written: helplines.ts. Where a
 * press spends money, can't be undone or answers something gone wrong, the line is plain and calm, with no aside.
 */
/** A count of days in words, as the help lines say them: "a day", "two days", … ("9 days" past seven). */
const shopDays = (d: number): string => (d === 1 ? "a day" : `${["", "", "two", "three", "four", "five", "six", "seven"][d] || String(d)} days`);

export const HELP_DESK = {
  // --- The Truck tab: a truck's card (ui/panels/Fleet.tsx) ---------------------------------------------------------
  "truck.row": (no: string) => `Opens Truck ${no}'s card: where it is, its load, its next days and its buttons. Press again to fold it away.`,
  "truck.bidByHand": "Opens the load board for this truck, so you pick its next load yourself. Your dispatcher won't take it personally.",
  "truck.sendSelect": "Picks a town to send the truck to, empty. Each shows the miles, the cost and how many loads there would pay you.",
  "truck.sendTo": (town: string) => `Drives the truck empty to ${town}, to find better loads there. Fuel costs money, so you'll see the price first.`,
  "truck.runHomeWork": "Runs the truck empty to your home city, then it takes loads again from there. No days off. You'll see the cost first.",
  "truck.runHomeDays": "Runs the truck empty to your home city and gives the driver days off there. You'll see the run's cost first.",
  "truck.turnHomeWork": "Turns this empty run toward home; from there the truck keeps working. No days off. You'll confirm first.",
  "truck.turnHomeDays": "Turns this empty run toward home, where the driver takes days off. You'll see the figures and confirm first.",
  "truck.afterHomeWork": "Once this job is done, the truck runs home and keeps working from there. No days off. I ask once first.",
  "truck.afterHomeDays": "Once this job is done, the truck heads home and the driver gets days off there. I ask once first.",
  "truck.callOffHome": "Calls off the days off you ordered, so the driver stays on the road. I'll say what happens to any run home first.",
  "truck.homeFold": "Shows the ways to send this truck home: right after this job, with days off or without.",
  "truck.hireDriver": "Opens Staff to hire a driver for this truck. With its seat empty, the truck earns nothing.",
  "truck.sendRider": "Sends one of your own drivers by bus to this truck, for the fare on the button. I ask once first.",
  "truck.release": "Gives this load back to its poster, for the sum on the button. A card shows what else it means and asks first.",
  "truck.keepLoad": "Keeps the load, and the truck runs it as planned once it's fixed. Keeping your word costs nothing.",
  // Page batch P84, part 2 (e): the shop's days are wear.rebuildDays (actions.ts rebuild).
  "truck.rebuild": `Sends the truck to the shop for ${shopDays(GAME_CONFIG.wear.rebuildDays)} to restore its condition. The price is on the button; a card asks first.`,
  "truck.park": "Parks the truck: it takes no loads until you bring it back. Useful when a truck has nothing worth doing.",
  "truck.unpark": "Puts the parked truck back to work, so your dispatcher and the board can find it loads again.",
  "truck.sell": "Lists the truck for sale at the price shown; it drops a little each week until someone buys. A card asks first.",
  "truck.returnLease": "Hands this leased truck back to the company that leases it to you. It can't be undone, so I show the terms first.",
  "truck.offSale": "Takes the truck off the market and seats its driver again if one is free. Changing your mind is allowed.",
  "truck.fixDefects": "Pays the shop to fix the defects found on this truck. The bill comes from cash; you'll confirm first.",
  "truck.moreActions": "Shows this truck's other buttons: send it empty, park, sell, fix and the rest. Tucked away to keep the card short.",
  "truck.termsFold": "Opens the truck's details: the lease, its hours, the crew, condition, odometer and trailer. Scrap lives here too.",
  "truck.nextFold": "Shows the next loads your dispatcher has its eye on for this truck, each with its own Book now.",
  "truck.expedite": "Pays a fee to have this order ready sooner. The card shows the new day and the fee before anything is spent.",
  "truck.todayFold": "Opens today's log for your trucks, newest first: bookings, deliveries, the lot. Yesterday's is already history.",
  "truck.yardFold": "Opens the yard: where spare trailers wait and how many trucks you may run. Worth a look before you buy more.",
  "truck.waysBoard": "Opens the load board for this truck, from where it sits. Sometimes the way out is a load you pick yourself.",

  // --- Needs you and the idle cards (logic.tsx) ----------------------------------------------------------------------
  "needs.loan": "Opens the loan on Finance, with the sum and the day it must be paid by. The sooner it's settled, the better.",
  "needs.money": "Opens Money: your cash, what's due and when, and what you're owed. The whole picture in one place.",
  "needs.hireDispatcher": "Opens Staff to hire a dispatcher, so every idle truck gets its bid each round.",
  "needs.coDriver": "Opens Staff to seat a second driver. Two drivers take turns at the wheel, so a tight deadline becomes doable.",
  "needs.showBoard": "Opens the load board for this truck. Your dispatcher waits for your first bid by hand, then takes it from there.",
  "needs.letBid": "Switches your dispatcher on, so it bids for this truck every round. You can still bid by hand any time.",
  "needs.waysOut": "Shows the ways out for this truck: nearby towns where loads pay, and what each run there costs.",

  // --- A way out of a town, and the confirm row they share (ui/SitsUI.tsx, ui/WaysOut.tsx) -------------------------
  "ways.book": "Books this load for the truck at its Book now rate. I'll show the figures once more before it's done.",
  "ways.bid": "Opens the load's sheet with a bid ready at this rate. Nothing is placed until you press Bid there.",
  "ways.order": "Changes your dispatcher's rule as the line says, at once, so it can find this truck a load. Change it back anytime.",
  "ways.run": "Runs the truck empty to a town where loads pay. The cost is on the line; you'll confirm before it rolls.",
  "ways.runHome": "Runs the truck empty home, then it keeps working from there. You'll see the cost and confirm first.",
  "ways.stopRuns": "Stops your dispatcher running trucks empty to other towns on its own. It asks first; More rules turns it back on.",
  "twotap.cancel": "Puts the question away and changes nothing. Esc does the same.",
  "twotap.go": "Does it, with the figures written just above. This is the step that counts.",
  "twotap.noteOk": "Clears this note. It only says what happened while the question stood.",

  // --- The truck's next loads (ui/LimitsUI.tsx NextLoads) -----------------------------------------------------------
  "next.book": "Books this load at its Book now rate, for the profit on the button. I'll show it once more before it's done.",
  "next.bid": "Bids this rate for the load at the next round. You'll confirm first, and a bid can be taken back before then.",

  // --- Your dispatcher's card (ui/panels/Dispatcher.tsx) -------------------------------------------------------------
  "desk.bidForMe": "Switches your dispatcher on or off. On, it bids for your idle trucks every round, by the rules on this card.",
  "desk.nightStop": "On, your drivers stop for the night in a town rather than on the road's shoulder. What each way costs is beside it.",
  "desk.fold": "Opens your dispatcher's desk: its rules, what it does next for each truck, and what it did lately.",
  "desk.styleRolling": "Sets the rules to take nearly any load that pays, so trucks rarely sit. Busy wheels, thinner profit. Save keeps it.",
  "desk.styleBalanced": "Sets the rules halfway: a fair margin, a fair distance empty. A sensible place to start. Save keeps it.",
  "desk.stylePicky": "Sets the rules to wait for loads that pay well. More profit a load, more time sitting. Save keeps it.",
  "desk.floor": "How much over break-even a load must pay before the dispatcher takes it. Break-even is where a load just covers its costs.",
  "desk.floorSlide": "Slide to set how picky the dispatcher is. Further right, only better-paying loads, and trucks may sit longer.",
  "desk.empty": "The most miles a truck may drive empty to reach a pickup. Empty miles burn fuel and pay nothing.",
  "desk.emptySlide": "Slide to set how far a truck may drive empty to a pickup. Further finds more loads; shorter wastes less fuel.",
  "desk.spot": "Lets the dispatcher book a load at its Book now price between rounds, when it pays your margin. No waiting.",
  "desk.spotPct": "The margin over break-even a Book now load needs before the dispatcher books it on the spot.",
  "desk.homeAfter": "How many days out before a driver heads home for days off. The line under it says how the trip home goes.",
  "desk.homeLess": "One day fewer before a driver heads home. Shorter trips, happier drivers, a little less time earning.",
  "desk.homeMore": "One day more before a driver heads home. More time earning, though tired drivers are slow drivers.",
  "desk.how": "Opens the small print: what each control here does, in full. Bedtime reading, if you run a trucking company.",
  "desk.moreRules": "Opens the rarer rules: the bid price, the region, empty runs and contract tenders.",
  "desk.bidPct": "Sets the dispatcher's bid against the mark named beside it. Higher earns more a load and wins fewer; lower wins more.",
  "desk.region": "How far from home the dispatcher may send your trucks. Close keeps them near home; anywhere keeps them busy.",
  // Page batch P90: the same tick with dispatcher.backhaul on (ui/LimitsUI.tsx): the backhaul rule for a person's company.
  "desk.cheapOutRule": "Lets a stuck truck take a cheaper load toward a busier town rather than sit. Never one that costs more than driving there empty.",
  "desk.cheapOut": "Lets the dispatcher take a small loss to get a truck out of a town where nothing pays, rather than leave it sitting.",
  "desk.runOrder": "Lets the dispatcher run an idle truck empty to a busier town after it sits a while. Unticked, it waits for you.",
  "desk.runRounds": "How many bidding rounds a truck sits with nothing before the dispatcher runs it empty somewhere busier.",
  "desk.runMiles": "The longest such an empty run may be. Longer reaches better towns, and burns more fuel getting there.",
  "desk.tenders": "Lets the dispatcher accept contract tenders for you: loads a shipper offers at the rate you agreed with them.",
  "desk.tenderLapse": "When to let a contract load lapse: never, or once the open market pays that much more than the contract.",
  "desk.didFold": "Shows what the dispatcher did lately, newest first: bids, bookings, runs. Its diary, minus the coffee stains.",
  "desk.didEarlier": "Shows the entries before these, for when you want the whole story.",
  "desk.save": "Saves the rules above. The dispatcher works by them from its next look at the board.",
  "desk.defaults": "Puts back the rules a new company starts with. Your own settings go, so I'll ask once first.",

  // --- The switch-on sheet (ui/LimitsUI.tsx LimitsSheet) --------------------------------------------------------------
  "limits.region": "Sets how far from home the dispatcher may roam. Closer keeps trucks near home; farther finds more loads.",
  "limits.margin": "Sets how much over break-even a load must pay. Break-even covers the costs; anything above it is profit.",
  "limits.go": "Saves these choices and switches the dispatcher on. It bids every round from now; change anything on its card.",

  // --- The next three days (ui/panels/Plan.tsx) ----------------------------------------------------------------------
  "plan.truck": (no: string) => `Opens Truck ${no}'s card below and moves the map to it.`,
  "plan.block": "Says what the truck does in this stretch: the load, the empty run, the waits. Press again to put it away.",
  "plan.gapFill": "Opens the load board for this truck from when and where it comes free. An open stretch is a stretch with no pay.",
  "plan.gap": "Says why nothing can fill this stretch yet: the hours, days off, or a load still to arrive. Press again to put it away.",
  "plan.findLoads": "Opens the load board for that truck, from when and where it comes free, so its open time gets filled.",
  "plan.openTruck": "Opens that truck's card below and moves the map to it.",

  // --- Tenders and contracts (ui/panels/Contracts.tsx) ----------------------------------------------------------------
  "tender.truck": "Picks which of your idle trucks takes this contract load. Each shows how far empty it is from the pickup.",
  "tender.accept": "Takes the load at your contract rate with the truck picked. It counts in your acceptance on this contract.",
  "tender.decline": "Declines it; your own brokerage posts the load to the open board instead.",
  "tender.leave": "Lets this load go to the open board. It counts in your acceptance on this contract, the figure written above.",
  "contract.decline": "Turns this contract offer down. Nothing is charged; the shipper simply looks elsewhere.",
  "contract.sign": "Signs the contract: a weekly number of loads at a fixed rate for its term. The card shows the terms and asks first.",
  "contract.staff": "Opens Staff, where you hire a sales rep. Contract offers come through one.",
  "contract.how": "Explains contracts: local shippers, a fixed rate for a term, and the trust you keep by taking their loads.",

  // --- Your call (ui/YourCall.tsx) ----------------------------------------------------------------------------------
  "call.why": "Shows why the dispatcher picked this. Press again to hide it.",
  "call.book": "Books this load in place of the dispatcher's pick. I'll show the figures once more before it's done.",
  "call.bid": "Opens this load's sheet with the bid filled in. Nothing is placed until you press Bid there.",
  "call.home": "Sends the truck home for days off, as its card would. The run's figures show before it goes.",
  "call.leave": "Leaves the truck to the dispatcher's plan. Perfectly respectable; it's what you hired a dispatcher for.",

  // --- An order offered, no trucks (ui/OrderOffers.tsx, ui/NoTrucks.tsx) ---------------------------------------------
  "offer.yes": "Turns this order on for your dispatcher. You can switch it off again on the dispatcher's card.",
  "offer.no": "Says no thanks. I won't offer it again; it's still there on the dispatcher's card if you change your mind.",
  "notrucks.guide": "Opens Help's page on coming back from a rough patch: what still runs and what to do next.",
  "notrucks.dealer": "Opens the Dealer, to buy or lease a truck and get back on the road.",

  // --- The yard and a truck's assets (ui/panels/Yard.tsx) -----------------------------------------------------------
  "yard.scrap": "Scraps the tractor for the sum shown; its trailer waits in the yard. This can't be undone, so a card asks first.",
  "yard.loan": "Opens the loan on this truck on Finance. Until it's paid, the lender has a say in what happens to the truck.",
  "yard.hook": "Hooks this spare trailer to the truck in place of the one it pulls. A different trailer takes different loads.",
  "yard.rentPick": "Picks a trailer to rent, with its weekly price.",
  "yard.rent": "Rents the trailer picked, for a minimum term paid from cash. You'll see the terms and confirm first.",
  "yard.tradeIn": "Trades the truck in at the dealership for the offer shown. It can't be undone, so a card asks first.",
  "yard.leasePrice": "The weekly rent you'd ask another carrier to pay for this truck.",
  "yard.offerLease": "Offers this truck to other carriers at that weekly rent, for a minimum term. Your truck earns while someone else drives.",
  "yard.returnOwner": "Returns this leased-in truck to its owner. It can't be undone, so I'll show the terms and ask once.",
  "yard.refurb": "Sends the trailer to the shop for a day to restore its condition. Paid from cash; you'll confirm first.",
  "yard.sellTrailer": "Lists this spare trailer for sale; its price drops a little each week until it sells.",
  "yard.offSale": "Takes the trailer off the market. It goes back to waiting in the yard.",
  "yard.scrapTrailer": "Scraps this spare trailer for the sum shown. It can't be undone, so a card asks first.",
  "yard.buyTrailer": "Opens the Dealer at its trailers.",
  "yard.more": "Opens Business, where a bigger yard is bought, or says when yards open. Room to grow, quite literally.",
  "yard.makeRoom": "Takes you to your trucks, where you can park, sell or lease one out to make room.",

  // --- The Loads tab: the board (ui/panels/Board.tsx) -----------------------------------------------------------------
  "board.cards": "Shows the loads as cards, easy to scan. The same loads either way; this view just has more personality.",
  "board.table": "Shows the loads as a table with every column. Best for comparing; a bit like a spreadsheet, sorry.",
  "board.truck": (no: string) => `Shows the loads for Truck ${no}, read from where and when it comes free.`,
  "board.sort": "Sorts the loads: nearest first, best pay, the hottest markets, or the pickup that closes soonest.",
  "board.filter": "Opens the filters: destination, rate, trip length, empty miles and a search. Shows only what you want.",
  "board.dest": "Type a town or a state to see only the loads going there.",
  "board.minRpm": "Hides loads paying less than this per loaded mile. Leave it empty to see them all.",
  "board.maxMiles": "Hides trips longer than this. Short hauls keep a driver nearer home.",
  "board.maxEmpty": "How far the truck may drive empty to a pickup. Empty miles cost fuel and pay nothing.",
  "board.query": "Search by cargo or place, like produce or Tulsa.",
  "board.rates": "Opens Rates: what loads have paid from each city lately. Good for spotting a lane worth chasing.",
  "board.newLoads": "Lets in the loads that came while you looked. They wait here so the list never jumps under your finger.",
  "board.widen": "Clears your filters, to show every load the truck can reach.",
  "board.more": "Shows more loads further down the list.",
  // Page batch P85a, item 11: a hot load's mark (ui/panels/Loads.tsx HotMark). Its premium and deadline: freight.ts makeHot,
  // windows.ts; who may make it legally: standingOrders.ts canMakeHot (a team).
  "board.hot": "A rush load: it pays a premium for a tight deadline. A truck with a team, two drivers taking turns, can make it legally.",
  // Page batch P90: a load's Headhaul or Backhaul mark (ui/HaulMark.tsx, standingOrders.ts loadHaul), on its board row and
  // beside its sheet's Reload line. The mark compares the two markets' reload words, so it always agrees with the Reload line.
  "load.backhaul": "Tends to pay less: it ends in a busier market than it starts in. Your ride back toward the good loads.",
  "load.headhaul": "Tends to pay more: it ends in a quieter market than it starts in. Look at the way out of there before you take it.",
  "board.card": "Opens this load: the route, the money in full, the shipper, and Book now or a bid at the bottom.",
  "board.bidOut": "Opens the load you bid on, to change the bid or take it back before the round.",
  "board.takeBack": "Withdraws your bid before the round. No fee; the load stays on the board for anyone, you included.",
  "board.lostTo": "Opens the card of the carrier that won it: who they are and how they bid. Know thy rival.",
  "board.resultOk": "Puts this result away. The Truck tab has the rest of the story.",
  "board.nextBest": "Opens the truck's next best load, ready to book or bid. The one that got away isn't the only one.",
  "board.bidAgain": "Sorts the board by where loads like this one clear, so your next bid lands nearer the mark.",
  "board.nextResult": "Shows the next result from the same round.",
  "board.showEvery": "Clears the filter to one poster and shows every load again.",

  // --- A load's sheet and the bid rail (ui/panels/Board.tsx LoadSheet, ui/BidRail.tsx) --------------------------------
  "sheet.route": "Opens the route in full: pickup and delivery times, miles, driving hours, and how easily the truck reloads after.",
  "sheet.shipper": "Opens who posted the load: their on-time record and how strict they are about carriers.",
  "sheet.poster": "Opens the poster's card: who they are and how they treat the carriers they hire.",
  "sheet.more": "Opens the rest: the cargo, its value, tolls, two-lane roads and the season.",
  "sheet.book": "Books the load now at its Book now rate; it's yours at once. I'll show the figures once more first.",
  "sheet.bid": "Places your bid at this rate. At the next round the best bid wins the load. You'll confirm first.",
  "sheet.withdraw": "Takes your bid back before the round. No fee; the load stays on the board.",
  "sheet.down": "Lowers your bid one step. A lower bid earns more if it wins, and wins less often.",
  "sheet.up": "Raises your bid one step. A higher bid wins more often and leaves less for you.",
  "sheet.bidField": "Type your bid per loaded mile. At the round, the best bid at or under the ceiling wins.",
  "rail.slider": "Drag to set your bid; the arrow keys work too. Red is under break-even, where the load would lose you money.",
  "rail.mark": (name: string) => `Sets your bid to the ${name} mark, a quick way to the rates that matter.`,

  // --- The load table, on a laptop (ui/panels/Loads.tsx) ---------------------------------------------------------------
  "table.truck": "Picks which idle truck the table finds loads for.",
  "table.origin": "Where the truck is now. The table measures empty miles from here.",
  "table.maxEmpty": "How far the truck may drive empty to a pickup. Empty miles cost fuel and pay nothing.",
  "table.dest": "Shows only the loads going to one market, or to anywhere.",
  "table.equip": "The truck's trailer. A load needs the right one: a reefer for cold cargo, a flatbed for steel, and so on.",
  "table.query": "Search by cargo or place, like produce or Tulsa.",
  "table.sort": (col: string) => `Sorts the table by ${col.toLowerCase()}. Press again to flip the order.`,
  "table.row": "Opens this load's details under its row, with Book now and a bid. Press again to fold it.",
  "table.bid": "Places the bid you typed for the next round, or changes the one you have in. You'll confirm first.",
  "table.withdraw": "Takes your bid back before the round. No fee; the load stays on the board.",

  // --- The Money tab (ui/panels/Money.tsx) ---------------------------------------------------------------------------
  "money.ahead": "Opens Finance with your cash day by day, so you can see the dip coming and plan around it.",
  "money.goal": "Opens where this goal is bought: the Dealer for a truck, Business for a yard, Finance for a stake.",
  "money.goalTakes": "Opens what it takes in full: the price, the down payment, and the cushion of cash I'd keep beside it.",
  "money.goalPick": "Opens the other trucks you could aim for instead.",
  "money.goalChoice": (name: string) => `Aims for the ${name} instead. The road and the weeks to go change to match.`,
  "money.goalDefault": "Goes back to aiming for the cheapest sound truck that fits your company.",
  "money.reserveShort": "Withdraws what your cash is short from the Reserve. It lands in cash the next day.",
  "money.lastMonth": "Opens last month's report: what came in, what went out, and what was left.",
  "money.cashFold": "Opens your cash in detail: its trend, what's held toward your own truck, the Reserve and your cushion.",
  // Page batch P92, item 2: the same figure under the cash on Money; its word is finance.ts heldHow.
  "money.heldBeside": (how: string) => `Opens how it's worked out. Your own money, held toward your truck: ${how}. Not a fee.`,
  "money.reserveLink": "Opens the Reserve below: money set aside, apart from your everyday cash.",
  "money.owedFold": "Opens what you're owed: each invoice, the day it pays, and the choice to cash it early for a fee.",
  "money.weekFold": "Opens this week's bills, row by row, with the day the weekly check charges them.",
  "money.reserveFold": "Opens the Reserve: what's in it, what's sheltered, and the buttons to move money in or out.",
  "money.standingFold": "Opens your standing: the Miles your company has driven.",
  "money.tokenFold": "Opens the FD exchange: what FD is, how it works, and its buttons.",
  "money.yardUsd": "Buys a small yard with dollars instead of FD.",
  "money.auctionField": "How many dollars to bid in the opening auction.",
  "money.auctionBid": "Bids those dollars in the opening auction. Every bid buys FD at the same price when the pool opens.",
  "money.buyField": "How many dollars to spend on FD.",
  "money.buyFd": "Buys FD with those dollars at today's price.",
  "money.sellField": "How much FD to withdraw.",
  "money.sellFd": "Sells that FD for dollars, on the terms written beside the button.",
  "money.cancelWithdraw": "Takes your waiting withdrawals back. Part of them is burned, as the button says.",
  "money.claimAirdrop": "Claims the rest of your airdrop now, at half its size, instead of waiting for it to unlock.",

  // --- Cash an invoice now (ui/panels/CashNow.tsx) ------------------------------------------------------------------
  "cashnow.newPill": "Lets in the invoices that arrived while you looked.",
  "cashnow.open": "Opens the terms for cashing this invoice today: the fee, what lands, and your cash after.",
  "cashnow.several": "Cashes these invoices today for the fee shown, instead of waiting for their due days.",
  "cashnow.go": "Cashes this invoice now: the fee shown is taken and the rest lands in your cash today.",
  "cashnow.notNow": "Keeps the invoice as it is. It pays in full on its due day.",

  // --- The month report and this week (ui/MonthReport.tsx) ----------------------------------------------------------
  "month.books": "Opens the month's books: every line in and out, and how this month compares with the last.",
  "month.past": "Opens the reports of earlier months.",

  // --- This week's three goals (ui/NearGoals.tsx) -------------------------------------------------------------------
  "goals.row": "Shows what counts toward this goal. Three a week, from things you already do; nothing is paid for them.",

  // --- The Reserve (ui/ReserveCard.tsx) ------------------------------------------------------------------------------
  "reserve.deposit": "Opens the deposit sheet, to move cash into the Reserve, set apart from your everyday cash.",
  "reserve.withdraw": "Opens the withdrawal sheet, to move money from the Reserve back to cash. It lands after a short wait.",
  "reserve.amount": "The amount, in FD. The chips under it fill in the usual amounts.",
  "reserve.chip": (label: string) => `Fills in ${label.toLowerCase()}. Nothing moves until you press the button below.`,
  "reserve.depositGo": "Moves the amount into the Reserve now. Taking it back out waits a day.",
  "reserve.withdrawGo": "Moves the amount back to cash. It lands on the day written above.",

  // --- The pay card (ui/panels/Rolling.tsx) --------------------------------------------------------------------------
  "pay.each": "Shows each delivery's pay card, one at a time.",
  "pay.clear": "Puts all the pay cards away. Every load is already paid; this only tidies up.",
  "pay.list": "Lists each delivery with its profit. Press one to see its card.",
  "pay.row": "Opens this delivery's pay card.",
  "pay.adds": "Opens the pay line by line: what the load paid, each cost, and what reached your account.",
  "pay.queueNext": "Shows the next pay card. The others wait their turn behind it.",
  "pay.closeAll": "Puts all the waiting pay cards away. The money is in either way.",
  "pay.nextLoad": "Opens this truck's next load on its card, so it can roll again.",
  "pay.ok": "Puts the pay card away. The money is already in your account.",
} satisfies Record<string, HelpEntry>;
