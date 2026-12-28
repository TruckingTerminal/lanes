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
  "truck.row": (no: string) => `Opens Truck ${no}'s card: where it is, what it's hauling, its next few days and its buttons. Press again to close it.`,
  "truck.bidByHand": "Opens the load board for this truck so you can pick its next load yourself. Your dispatcher won't take it personally.",
  "truck.sendSelect": "Picks a town to send the truck to, empty. For each one you'll see the miles, the cost and how many loads there would pay you.",
  "truck.sendTo": (town: string) => `Drives the truck empty to ${town} to look for better loads. Fuel costs money, so you'll see the price first.`,
  "truck.runHomeWork": "Drives the truck home empty. It starts taking loads again from there, with no days off. You'll see the cost first.",
  "truck.runHomeDays": "Drives the truck home empty and gives the driver days off there. You'll see what the run costs first.",
  "truck.turnHomeWork": "Turns this empty run toward home, and the truck keeps working from there. The driver gets no days off. You'll confirm first.",
  "truck.turnHomeDays": "Turns this empty run toward home, where the driver takes some days off. You'll see the numbers and confirm first.",
  "truck.afterHomeWork": "When this job is done, the truck drives home and keeps working from there, with no days off. I'll check with you first.",
  "truck.afterHomeDays": "When this job is done, the truck heads home and the driver gets some days off. I'll check with you first.",
  "truck.callOffHome": "Cancels the days off you ordered, so the driver stays on the road. I'll tell you first what happens to any run home.",
  "truck.homeFold": "Shows the ways to send this truck home right after this job, with or without days off.",
  "truck.hireDriver": "Opens Staff so you can hire a driver for this truck. It can't earn anything until somebody is in the seat.",
  "truck.sendRider": "Sends one of your own drivers to this truck by bus. The fare is on the button, and I'll check with you first.",
  "truck.release": "Gives this load back to whoever posted it, for the amount on the button. A card shows what else that means and asks first.",
  "truck.keepLoad": "Keeps the load. The truck hauls it as planned once it's fixed. Keeping your word doesn't cost you anything.",
  // Page batch P84, part 2 (e): the shop's days are wear.rebuildDays (actions.ts rebuild).
  "truck.rebuild": `Sends the truck to the shop for ${shopDays(GAME_CONFIG.wear.rebuildDays)} to restore its condition. The price is on the button, and a card asks first.`,
  "truck.park": "Parks the truck. It won't take any loads until you bring it back, which helps when there's nothing worth hauling.",
  "truck.unpark": "Puts the parked truck back to work, so you and your dispatcher can find it loads again.",
  "truck.sell": "Lists the truck for sale at the price shown. The price drops a little each week until someone buys it. A card asks you first.",
  "truck.returnLease": "Gives this leased truck back to the company that leases it to you. You can't undo that, so I'll show you the terms first.",
  "truck.offSale": "Takes the truck off the market and puts a driver back in the seat if one is free. You're allowed to change your mind.",
  "truck.fixDefects": "Pays the shop to fix the defects found on this truck. The money comes out of your cash, and you'll confirm first.",
  "truck.moreActions": "Shows this truck's other buttons: send it empty, park it, sell it, fix it and so on. They're tucked away to save space.",
  "truck.termsFold": "Opens the truck's details: the lease, its hours, the crew, condition, odometer and trailer. The Scrap button is in here too.",
  "truck.nextFold": "Shows the next loads your dispatcher has its eye on for this truck. Each one has its own Book now button.",
  "truck.expedite": "Pays a fee to get this order sooner. The card shows you the new day and the fee before you spend anything.",
  "truck.todayFold": "Opens today's log for your trucks, newest first: bookings, deliveries and other news from the day. It starts fresh every day.",
  "truck.yardFold": "Opens your yard: your spare trailers and how many trucks you can run. It's worth a look before you buy another one.",
  "truck.waysBoard": "Opens the load board for this truck, starting from where it is now. Sometimes the way out is a load you pick yourself.",

  // --- Needs you and the idle cards (logic.tsx) ----------------------------------------------------------------------
  "needs.loan": "Opens this loan on Finance, with the amount and the day you have to pay it by. The sooner you settle it, the better.",
  "needs.money": "Opens Money: your cash, what's due and when, and what people owe you. It's the whole picture in one place.",
  "needs.hireDispatcher": "Opens Staff so you can hire a dispatcher. Then every idle truck gets a bid in each round.",
  "needs.coDriver": "Opens Staff so you can add a second driver. Two drivers take turns at the wheel, so a tight deadline becomes doable.",
  "needs.showBoard": "Opens the load board for this truck. Your dispatcher waits until you book or bid on a load by hand, then takes over.",
  "needs.letBid": "Turns your dispatcher on, so it bids for this truck every round. You can still bid by hand any time.",
  "needs.waysOut": "Shows the ways out for this truck: nearby towns where loads pay, and what it costs to drive to each one.",

  // --- A way out of a town, and the confirm row they share (ui/SitsUI.tsx, ui/WaysOut.tsx) -------------------------
  "ways.book": "Books this load for the truck at its Book now rate. I'll show you the numbers once more before it's done.",
  "ways.bid": "Opens the load's sheet with a bid at this rate already filled in. Nothing is placed until you press Bid there.",
  "ways.order": "Changes the dispatcher rule named on this line right away, so it can find this truck a load. You can change it back any time.",
  "ways.run": "Drives the truck empty to a town where loads pay. The cost is on this line, and you'll confirm before it rolls.",
  "ways.runHome": "Drives the truck home empty, and it keeps working from there. You'll see the cost and confirm first.",
  "ways.stopRuns": "Stops your dispatcher from driving trucks empty to other towns on its own. It asks first. More rules turns it back on.",
  "twotap.cancel": "Puts the question away without changing anything. Esc does the same.",
  "twotap.go": "Goes ahead, with the numbers you see just above. Once you press this, it's done.",
  "twotap.noteOk": "Clears this note. It only tells you what happened while you were deciding.",

  // --- The truck's next loads (ui/LimitsUI.tsx NextLoads) -----------------------------------------------------------
  "next.book": "Books this load at its Book now rate, for the profit on the button. I'll show it to you once more before it's done.",
  "next.bid": "Bids this rate for the load in the next round. You'll confirm first, and you can take the bid back before the round runs.",

  // --- Your dispatcher's card (ui/panels/Dispatcher.tsx) -------------------------------------------------------------
  "desk.bidForMe": "Turns your dispatcher on or off. When it's on, it bids for your idle trucks every round, by the rules on this card.",
  "desk.nightStop": "When this is on, your drivers stop for the night in a town instead of on the shoulder. What each way costs is beside it.",
  "desk.fold": "Opens your dispatcher's desk: its rules, what it plans next for each truck, and what it did lately.",
  "desk.styleRolling": "Sets the rules to take nearly any load that pays, so trucks rarely sit. You stay busy on thinner profit. Save keeps it.",
  "desk.styleBalanced": "Sets the rules in the middle: a fair margin and a fair empty distance. It's a sensible place to start. Save keeps it.",
  "desk.stylePicky": "Sets the rules to wait for loads that pay well. You make more per load but sit more often. Save keeps it.",
  "desk.floor": "How far above break-even a load has to pay before the dispatcher takes it. At break-even, a load just covers its costs.",
  "desk.floorSlide": "Slide this to set how picky the dispatcher is. Farther right means better-paying loads, but trucks may sit longer.",
  "desk.empty": "The most miles a truck can drive empty to reach a pickup. Empty miles burn fuel and don't pay you anything.",
  "desk.emptySlide": "Slide this to set how far a truck can drive empty to a pickup. Farther finds more loads. Shorter wastes less fuel.",
  "desk.spot": "Lets the dispatcher book a load at its Book now price between rounds, as long as it pays your margin. No waiting.",
  "desk.spotPct": "How far above break-even a Book now load has to pay before the dispatcher books it on the spot.",
  "desk.homeAfter": "How many days a driver stays out before heading home for days off. The line below says how the trip home works.",
  "desk.homeLess": "Sends drivers home one day sooner. The trips are shorter and the drivers are happier, but they have less time to earn.",
  "desk.homeMore": "Sends drivers home one day later. They have more time to earn, but tired drivers are slow drivers.",
  "desk.how": "Opens the fine print on what each control here does. It's bedtime reading, if you run a trucking company.",
  "desk.moreRules": "Opens the rules you won't need as often: the bid price, the region, empty runs and contract loads.",
  "desk.bidPct": "Sets the dispatcher's bid against the mark named beside it. Bidding higher earns more per load, but you win fewer of them.",
  "desk.region": "How far from home the dispatcher can send your trucks. Close keeps them near home. Anywhere keeps them busy.",
  // Page batch P90: the same tick with dispatcher.backhaul on (ui/LimitsUI.tsx): the backhaul rule for a person's company.
  "desk.cheapOutRule": "Lets a stuck truck take a cheaper load to a busier town instead of sitting. It never costs you more than driving there empty.",
  "desk.cheapOut": "Lets the dispatcher take a small loss to get a truck out of a town where nothing pays, rather than leave it sitting.",
  "desk.runOrder": "Lets the dispatcher drive an idle truck empty to a busier town after it sits a while. With this off, the truck waits for you.",
  "desk.runRounds": "How many bidding rounds a truck sits with nothing before the dispatcher drives it empty to somewhere busier.",
  "desk.runMiles": "The longest empty run the dispatcher can make on its own. A longer one reaches better towns but burns more fuel.",
  "desk.tenders": "Lets the dispatcher accept contract loads for you. A shipper offers them to you at the rate you already agreed on.",
  "desk.tenderLapse": "When to let a contract load go: never, or once the open market pays that much more than the contract.",
  "desk.didFold": "Shows what the dispatcher did lately, newest first: bids, bookings and empty runs. It's a diary without the coffee stains.",
  "desk.didEarlier": "Shows the entries before these, for when you want the whole story.",
  "desk.save": "Saves the rules above. The dispatcher starts using them the next time it checks the board.",
  "desk.defaults": "Goes back to the rules a new company starts with. You'll lose your own settings, so I'll check with you first.",

  // --- The switch-on sheet (ui/LimitsUI.tsx LimitsSheet) --------------------------------------------------------------
  "limits.region": "Sets how far from home the dispatcher can send trucks. Closer keeps them near home. Farther finds more loads.",
  "limits.margin": "Sets how far above break-even a load has to pay. Break-even covers the costs, and anything above it is profit.",
  "limits.go": "Saves these choices and turns the dispatcher on. It bids every round from now on. You can change anything on its card.",

  // --- The next three days (ui/panels/Plan.tsx) ----------------------------------------------------------------------
  "plan.truck": (no: string) => `Opens Truck ${no}'s card below and moves the map to it.`,
  "plan.block": "Tells you what the truck does during this stretch: the load, the empty run or the wait. Press it again to close it.",
  "plan.gapFill": "Opens the load board for this truck, from when and where it's free. A stretch with no load is a stretch with no pay.",
  "plan.gap": "Tells you why nothing can fill this stretch yet: the hours, days off, or a load that isn't done. Press it again to close it.",
  "plan.findLoads": "Opens the load board for that truck, from when and where it's free, so you can fill its open time.",
  "plan.openTruck": "Opens that truck's card below and moves the map to it.",

  // --- Tenders and contracts (ui/panels/Contracts.tsx) ----------------------------------------------------------------
  "tender.truck": "Picks which of your idle trucks takes this contract load. Each one shows how far it would drive empty to the pickup.",
  "tender.accept": "Takes the load at your contract rate with the truck you picked. It counts toward your acceptance on this contract.",
  "tender.decline": "Turns it down. Your own brokerage posts the load to the open board instead.",
  "tender.leave": "Lets this load go to the open board. That counts against your acceptance on this contract, which is the number above.",
  "contract.decline": "Turns this contract offer down. It doesn't cost you anything. The shipper looks for somebody else.",
  "contract.sign": "Signs the contract: a set number of loads a week at a fixed rate for its term. The card shows the terms and asks first.",
  "contract.staff": "Opens Staff, where you can hire a sales rep. That's who brings in contract offers.",
  "contract.how": "Explains contracts: local shippers, a fixed rate for a set term, and the trust you earn by taking their loads.",

  // --- Your call (ui/YourCall.tsx) ----------------------------------------------------------------------------------
  "call.why": "Shows why the dispatcher picked this one. Press it again to hide it.",
  "call.book": "Books this load instead of the dispatcher's pick. I'll show you the numbers once more before it's done.",
  "call.bid": "Opens this load's sheet with the bid filled in. Nothing is placed until you press Bid there.",
  "call.home": "Sends the truck home for days off, just like the button on its card. You'll see what the run costs before it goes.",
  "call.leave": "Leaves the truck to the dispatcher's plan. That's a perfectly good answer. It's what you hired a dispatcher for.",

  // --- An order offered, no trucks (ui/OrderOffers.tsx, ui/NoTrucks.tsx) ---------------------------------------------
  "offer.yes": "Turns this rule on for your dispatcher. You can turn it off again on the dispatcher's card.",
  "offer.no": "Says no thanks. I won't bring it up again, but it's still on the dispatcher's card if you change your mind.",
  "notrucks.guide": "Opens the Help page on coming back from a rough patch: what's still running and what to do next.",
  "notrucks.dealer": "Opens the Dealer, where you can buy or lease a truck and get back on the road.",

  // --- The yard and a truck's assets (ui/panels/Yard.tsx) -----------------------------------------------------------
  "yard.scrap": "Scraps the tractor for the amount shown. Its trailer goes to your yard. You can't undo this, so a card asks you first.",
  "yard.loan": "Opens the loan on this truck in Finance. Until you pay it off, the lender has a say in what happens to the truck.",
  "yard.hook": "Hooks this spare trailer to the truck in place of the one it's pulling. A different trailer hauls different loads.",
  "yard.rentPick": "Picks a trailer to rent, with its weekly price.",
  "yard.rent": "Rents the trailer you picked for a minimum term, paid from your cash. You'll see the terms and confirm first.",
  "yard.tradeIn": "Trades the truck in at the dealership for the offer shown. You can't undo this, so a card asks you first.",
  "yard.leasePrice": "The weekly rent you want another carrier to pay for this truck.",
  "yard.offerLease": "Offers this truck to other carriers at that weekly rent for a minimum term. It earns money while someone else drives it.",
  "yard.returnOwner": "Gives this truck back to the company you're leasing it from. You can't undo this, so I'll show you the terms first.",
  "yard.refurb": "Sends the trailer to the shop for a day to restore its condition. It's paid from your cash, and you'll confirm first.",
  "yard.sellTrailer": "Lists this spare trailer for sale. The price drops a little each week until it sells.",
  "yard.offSale": "Takes the trailer off the market. It goes back to sitting in your yard.",
  "yard.scrapTrailer": "Scraps this spare trailer for the amount shown. You can't undo this, so a card asks you first.",
  "yard.buyTrailer": "Opens the Dealer and goes to its trailers.",
  "yard.more": "Opens Business, where you can buy a bigger yard, or see when yards open. It's room to grow, quite literally.",
  "yard.makeRoom": "Takes you to your trucks, where you can make room by parking one, selling one or leasing one out.",

  // --- The Loads tab: the board (ui/panels/Board.tsx) -----------------------------------------------------------------
  "board.cards": "Shows the loads as cards that are easy to scan. You see the same loads either way. This view has more personality.",
  "board.table": "Shows the loads as a table with every column. It's the best way to compare them, and yes, it's a spreadsheet. Sorry.",
  "board.truck": (no: string) => `Shows the loads for Truck ${no}, starting from where and when it's free.`,
  "board.sort": "Sorts the loads: nearest first, best pay, the hottest markets, or the pickup that closes soonest.",
  "board.filter": "Opens the filters: destination, rate, trip length, empty miles and a search. You'll see only the loads you want.",
  "board.dest": "Type a town or a state to see only the loads going there.",
  "board.minRpm": "Hides loads that pay less than this per loaded mile. Leave it empty to see them all.",
  "board.maxMiles": "Hides trips longer than this. Short hauls keep a driver closer to home.",
  "board.maxEmpty": "How far the truck can drive empty to a pickup. Empty miles cost you fuel and don't pay anything.",
  "board.query": "Search by cargo or place. Try produce, or Tulsa.",
  "board.rates": "Opens Rates: what loads have paid from each city lately. It's good for finding a route worth going after.",
  "board.newLoads": "Adds the loads that came in while you were looking. They wait here so the list never jumps under your finger.",
  "board.widen": "Clears your filters and shows every load the truck can reach.",
  "board.more": "Shows more loads from farther down the list.",
  // Page batch P85a, item 11: a hot load's mark (ui/panels/Loads.tsx HotMark). Its premium and deadline: freight.ts makeHot,
  // windows.ts; who may make it legally: standingOrders.ts canMakeHot (a team).
  "board.hot": "This is a rush load. It pays extra for a tight deadline. A team, two drivers taking turns, can make it without breaking the law.",
  // Page batch P90: a load's Headhaul or Backhaul mark (ui/HaulMark.tsx, standingOrders.ts loadHaul), on its board row and
  // beside its sheet's Reload line. The mark compares the two markets' reload words, so it always agrees with the Reload line.
  "load.backhaul": "Loads like this usually pay less because each one ends in a busier market than it starts in. It's your ride back toward the good loads.",
  "load.headhaul": "Loads like this usually pay more because each one ends in a quieter market than it starts in. Check the way out before you take one.",
  "board.card": "Opens this load: the route, all the money, who's shipping it, and Book now or a bid at the bottom.",
  "board.bidOut": "Opens the load you bid on, so you can change the bid or take it back before the round.",
  "board.takeBack": "Takes your bid back before the round. There's no fee, and the load stays on the board for anyone, including you.",
  "board.lostTo": "Opens the card of the carrier that won it, so you can see who they are and how they bid. Know your rival.",
  "board.resultOk": "Puts this result away. The rest of the story is on the Truck tab.",
  "board.nextBest": "Opens the truck's next best load, ready to book or bid on. The one that got away isn't the only one out there.",
  "board.bidAgain": "Sorts the board by where loads like this one usually clear, so your next bid lands closer to the mark.",
  "board.nextResult": "Shows the next result from the same round.",
  "board.showEvery": "Clears the filter for one poster and shows every load again.",

  // --- A load's sheet and the bid rail (ui/panels/Board.tsx LoadSheet, ui/BidRail.tsx) --------------------------------
  "sheet.route": "Opens the full route: pickup and delivery times, miles, driving hours, and how easy it is to find the next load after it.",
  "sheet.shipper": "Tells you who posted the load: their on-time record and how strict they are about carriers.",
  "sheet.poster": "Opens the page of whoever posted this load, so you can see who they are and how they treat the carriers they hire.",
  "sheet.more": "Opens the rest of the details: the cargo, its value, tolls, two-lane roads and the season.",
  "sheet.book": "Books the load right away at its Book now rate. I'll show you the numbers once more first.",
  "sheet.bid": "Places your bid at this rate. The best bid wins the load at the next round. You'll confirm first.",
  "sheet.withdraw": "Takes your bid back before the round. There's no fee, and the load stays on the board.",
  "sheet.down": "Lowers your bid one step. A lower bid wins more often, but the load pays you less.",
  "sheet.up": "Raises your bid one step. A higher bid pays you more if it wins, but it wins less often.",
  "sheet.bidField": "Type your bid per loaded mile. When the round runs, the best bid that isn't over the poster's limit wins the load.",
  "rail.slider": "Drag this to set your bid, or use the arrow keys. In the red, you're under break-even and the load would lose you money.",
  "rail.mark": (name: string) => `Sets your bid to the ${name} mark. It's a quick way to get to the rates that matter.`,

  // --- The load table, on a laptop (ui/panels/Loads.tsx) ---------------------------------------------------------------
  "table.truck": "Picks which idle truck you're finding loads for in this table.",
  "table.origin": "Where the truck is now. The table counts empty miles from here.",
  "table.maxEmpty": "How far the truck can drive empty to a pickup. Empty miles cost you fuel and don't pay anything.",
  "table.dest": "Shows only the loads going to one market, or loads going anywhere.",
  "table.equip": "The trailer on this truck. Every load needs the right one: a reefer for cold cargo, a flatbed for steel, and so on.",
  "table.query": "Search by cargo or place. Try produce, or Tulsa.",
  "table.sort": (col: string) => `Sorts the table by ${col.toLowerCase()}. Press again to flip the order.`,
  "table.row": "Opens this load's details under its row, with Book now and a bid. Press it again to close it.",
  "table.bid": "Puts your bid in for the next round at the rate you typed, or changes the one you already have in. You'll confirm first.",
  "table.withdraw": "Takes your bid back before the round. There's no fee, and the load stays on the board.",

  // --- The Money tab (ui/panels/Money.tsx) ---------------------------------------------------------------------------
  "money.ahead": "Opens Finance with your cash day by day, so you can see a dip coming and plan around it.",
  "money.goal": "Opens the place to buy this goal: the Dealer for a truck, Business for a yard, Finance for a stake.",
  "money.goalTakes": "Shows everything it takes: the price, the down payment, and the cushion of cash I'd keep on hand.",
  "money.goalPick": "Opens the other trucks you could aim for.",
  "money.goalChoice": (name: string) => `Aims for the ${name} instead. The progress bar and the weeks to go change to match.`,
  "money.goalDefault": "Goes back to aiming for the cheapest sound truck that fits your company.",
  "money.reserveShort": "Withdraws what you're short on cash from the Reserve. The money reaches your cash the next day.",
  "money.lastMonth": "Opens last month's report: what came in, what went out, and what was left over.",
  "money.cashFold": "Opens your cash in detail: how it's trending, what's held toward your own truck, the Reserve and your cushion.",
  // Page batch P92, item 2: the same figure under the cash on Money; its word is finance.ts heldHow.
  "money.heldBeside": (how: string) => `Shows the math. It's your own money, held toward your truck: ${how}. It isn't a fee.`,
  "money.reserveLink": "Opens the Reserve below. That's money you set aside, separate from your everyday cash.",
  "money.owedFold": "Shows what you're owed: each invoice, the day it pays, and the option to cash it early for a fee.",
  "money.weekFold": "Opens this week's bills, one by one, with the day the weekly check charges each of them.",
  "money.reserveFold": "Opens the Reserve: what's in it, what's sheltered, and the buttons to move money in or out.",
  "money.standingFold": "Opens your standing, which is the Miles your company has earned so far.",
  "money.tokenFold": "Opens the FD exchange: what FD is, how it works, and its buttons.",
  "money.yardUsd": "Buys a small yard with dollars instead of FD.",
  "money.auctionField": "How many dollars to bid in the opening auction.",
  "money.auctionBid": "Bids that many dollars in the opening auction. Every bid buys FD at the same price when the pool opens.",
  "money.buyField": "How many dollars to spend on FD.",
  "money.buyFd": "Buys FD with those dollars at today's price.",
  "money.sellField": "How much FD you want to withdraw.",
  "money.sellFd": "Sells that FD for dollars, on the terms next to the button.",
  "money.cancelWithdraw": "Takes back your withdrawals that are still waiting. Part of the FD is burned, as the button says.",
  "money.claimAirdrop": "Claims the rest of your airdrop now, at half its size, instead of waiting for it to unlock.",

  // --- Cash an invoice now (ui/panels/CashNow.tsx) ------------------------------------------------------------------
  "cashnow.newPill": "Adds the invoices that came in while you were looking.",
  "cashnow.open": "Opens the terms for cashing this invoice today: the fee, what you get, and your cash afterward.",
  "cashnow.several": "Cashes these invoices today for the fee shown, instead of waiting for the days they're due.",
  "cashnow.go": "Cashes this invoice now. The fee shown comes out, and the rest lands in your cash today.",
  "cashnow.notNow": "Leaves the invoice alone. It pays in full on the day it's due.",

  // --- The month report and this week (ui/MonthReport.tsx) ----------------------------------------------------------
  "month.books": "Opens the books for the month: every line of money in and out, and how it compares with the month before.",
  "month.past": "Opens the reports from earlier months.",

  // --- This week's three goals (ui/NearGoals.tsx) -------------------------------------------------------------------
  "goals.row": "Shows what counts toward this goal. You get three a week, from things you already do. They don't pay anything.",

  // --- The Reserve (ui/ReserveCard.tsx) ------------------------------------------------------------------------------
  "reserve.deposit": "Opens the deposit sheet, where you can move cash into the Reserve and keep it apart from your everyday cash.",
  "reserve.withdraw": "Opens the withdrawal sheet, where you can move money from the Reserve back to cash. It takes a short wait to arrive.",
  "reserve.amount": "The amount, in FD. The buttons below it fill in the usual amounts.",
  "reserve.chip": (label: string) => `Fills in ${label.toLowerCase()}. Nothing moves until you press the button below.`,
  "reserve.depositGo": "Moves the amount into the Reserve now. Taking it back out later takes a day.",
  "reserve.withdrawGo": "Moves the amount back to cash. It lands on the day shown above.",

  // --- The pay card (ui/panels/Rolling.tsx) --------------------------------------------------------------------------
  "pay.each": "Shows the pay card for each delivery, one at a time.",
  "pay.clear": "Puts all the pay cards away. You've already been paid for every load. This only tidies up.",
  "pay.list": "Lists each delivery with its profit. Press one to see its pay card.",
  "pay.row": "Opens this delivery's pay card.",
  "pay.adds": "Opens the pay line by line: what the load paid, what each cost took, and what reached your account.",
  "pay.queueNext": "Shows the next pay card. The others are lined up behind it.",
  "pay.closeAll": "Puts all the waiting pay cards away. You have the money either way.",
  "pay.nextLoad": "Opens this truck's next load on its card, so you can get it rolling again.",
  "pay.ok": "Puts the pay card away. The money is already in your account.",
} satisfies Record<string, HelpEntry>;
