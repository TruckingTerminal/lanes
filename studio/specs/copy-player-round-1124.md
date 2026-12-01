# Copy: the player round of 2026-11-24, engineering's placeholders reworded (writer, 2026-12-01)

Engineering's second page batch (parts 1 and 2) added lines in `apps/web/src/copy-pending.ts` for the rules the round
found hidden: a loan in default, the repossession sheet, a hire auto-staff held, the buy and hire sheets, a stake's
confirm, the debt answer, a brokerage's bond, a deadline while the receiver is closed, the guide's costs step and the
numbers that disagreed. This pass rewords them for a player on a phone. Words only: every key, parameter and condition
is engineering's, and every figure comes from the code. `{x}` is a figure the code passes in. Julia's lines (the costs
step, `unlockedBid`) are in her voice; the rest is the game's plain voice.

## Changed

| Key | Where the player sees it | New words |
|---|---|---|
| `dispatcherUnsaved` | under the dispatcher's form with changes not saved | Not saved yet. Tap Save to put these rules to work. |
| `loanTakeWeekly` | Finance's defaulted loan, the truck's card | The lender takes Truck `{truck}` at the weekly check on `{day}` if it's idle or parked at a hub then, or else at the first weekly check that finds it so. |
| `loanTakeDaily` | the same, an equipment loan | The lender takes Truck `{truck}` at the end of the first day it's idle or parked at a hub, or up for sale, and sells it on the used lot. |
| `loanTakeOnOrder` | the same, a truck still on order | The lender takes this truck at the first weekly check after the dealer hands it over that finds it idle or parked at a hub. |
| `repoFigures` | the repossession sheet | Truck `{truck}` was worth `{value}` FD, against the `{owed}` FD its loan owed. |
| `repoOver` | the sheet, worth more than the loan | The `{over}` FD it was worth over the loan came back to you, and so did the loan's `{stake}` FD stake. |
| `repoShort` | the sheet, worth less than the loan | The truck covered `{covered}` FD of the loan. The lender kept `{stakeKept}` FD of the loan's stake[ and took `{cash}` FD from your cash][, and wrote off the rest, `{writtenOff}` FD]. |
| `repoStakeBack` | the sheet, stake left over | The rest of the loan's stake, `{fd}` FD, came back to you. |
| `hireHeld` | Staff's alert card, Needs you, the truck's card | Auto-staff is holding the hire of `{who}`. It hires only when cash covers `{weeks}` weeks of the new wages: `{need}` FD, at `{weekly}` FD a week. You have `{cash}` FD. |
| `hireHeldWay` | the same, the way | Hire by hand now, or auto-staff hires when your cash reaches `{need}` FD. |
| `hireHeldWayNow` | the same, cash already covers it | Cash covers it now: auto-staff hires at the end of today, or you can hire by hand now. |
| `buyNoDriver` | the buy sheet's risk | No driver is free for this truck. It earns nothing until someone drives it[, and its loan payments start `{pay}`]. Hire a driver before it's handed over, or drive it yourself. |
| `buyStretches` | the buy sheet, dispatch stretched | With it you run `{run}` trucks, and your dispatch covers `{span}`. Until you hire a dispatcher, about `{share}` of your idle trucks would sit out each round. |
| `hireDispatchLower` | a dispatcher's hire sheet, skill goes down | That's a step down: they're less skilled than your dispatch now, and every truck is bid at the team's blended skill. |
| `hireHomeFirst` | a driver's hire sheet, past the home rule | `{name}` has been out `{out}` days and your home rule says home at `{after}`, so they go home first. |
| `hireHomeHere` | the same, the truck at home | They take `{days}` days off at home from today; Truck `{truck}` can roll `{date}`. |
| `hireHomeAway` | the same, the truck away | Truck `{truck}` takes only loads toward `{home}`, or runs there empty; then they take `{days}` days off. |
| `hireHomeAwayHand` | the same, dispatcher off | With your dispatcher off, Truck `{truck}` goes to `{home}` only when you send it: Send home, or a load you book that way. Then they take `{days}` days off. |
| `stakeSheetAmount` | the stake's confirm | Stake `{fd}` FD · `{after}` FD staked in all |
| `stakeOpensTrucks` | the same | Trucks you may run: from `{from}` to `{to}`. |
| `stakeOpensFacilities` | the same | Facilities you may own: from `{from}` to `{to}`. |
| `stakeOpensDiscount` | the same | Discount on running costs: from `{from}` to `{to}`. |
| `stakeOpensNothing` | the same, nothing moves | On its own, this stake raises no limit and no discount. |
| `stakeYardHolds` | the same, the yard binds first | Your yard holds `{yard}` trucks. The stake allows `{tier}`, but you need more yard space first. |
| `stakeBack` | the same, how it comes back | To get it back, unstake: it waits `{days}` days in the exit queue, or comes out at once with `{now}` back and the rest gone for good. |
| `debtStop` | What now?'s debt answer | To stop the debt count at the `{day}` check, your cash (cash and the Reserve together) must be above `{line}` FD after that day's bills. You have `{now}` FD and the bills come to about `{bills}` FD, so about `{need}` FD more has to come in by then. |
| `debtStopHold` | the same, already enough | To stop the debt count at the `{day}` check, your cash (cash and the Reserve together) must be above `{line}` FD after that day's bills. You have `{now}` FD and the bills come to about `{bills}` FD: hold it there and the count stops. |
| `debtStopLoans` | the same, loans due | Your loan's payment is / Your `{n}` loans' payments come to `{fd}` FD that day. Each is taken only if cash covers it; a payment cash can't cover is missed, not taken. |
| `loanDefaultAll` | What now?'s loan answer | The next payment is `{fd}` FD. With your other loan / `{n}` loans, `{all}` FD falls due that day, taken loan by loan while cash covers each. |
| `bondCapsFreight` | the brokerage's bond row, after "You can never owe carriers more than it." | That caps the freight you run at once: pay owed to carriers, booked loads included, can't pass `{bond}` FD. |
| `bondFull` | the brokerage's Money | When it's full, carriers can't book your loads and you can't post new ones until you pay carriers down. Post more bond to run more at once. |
| `bondSheetRaises` | Post more bond's confirm | Then you can owe carriers up to `{fd}` FD at once, booked loads included. |
| `bondSheetBack` | the same | To get it back, use Take bond back: it waits `{days}` days in the exit queue. The `{licence}` FD your licence needs, and what you owe carriers, stay posted. |
| `bondTakeBackDone` | the toast after Take bond back | Bond down by `{fd}` FD. It reaches your cash on `{date}`. |
| `bondTakeBackOver` | above Take bond back's box | Free to take back: `{fd}` FD (the bond over your licence and what you owe carriers) |
| `bondBackCaps` | Take bond back's confirm | Then you can owe carriers only up to `{after}` FD at once, booked loads included. You owe them `{owed}` FD now. |
| `nameSpacesOnly` | under a name box of only spaces | Only spaces so far: that's no name yet. |
| `deadlineShutOnTime` | under Deliver by, receiver closed at the deadline | The receiver is closed then and opens `{opens}`. Arrive by the deadline and wait at the gate: that counts as on time, with no claim. |
| `deadlineShut` | the same, without the on-time rule | The receiver is closed then; it opens `{opens}`. |
| `costsMonth` | Julia, guide step 7, after the first month | Last month's report is on Money: what came in, what went out, and what you kept. Read the bottom line first; I always do. |
| `costsNoLoad` | Julia, step 7, before any delivery | Deliver a load first; its settlement says what it paid and what it cost. The month report comes to Money on `{date}`. |
| `costsLastLoad` | Julia, step 7, after a delivery | Your last load, `{from}` → `{to}`, paid `{paid}` FD. Fuel took `{fuel}`, the lessor `{lessor}`, upkeep `{upkeep}`, and `{held}` was held toward your own truck; you kept `{kept}` FD. The month report comes to Money on `{date}`, with the whole picture. |
| `unlockedBid` | Julia, the first lock lifted by a bid still in | Your bid is in. The round clears at `{hour}`; I'll tell you if it's yours. Meanwhile Money and More are open: Money is what you earn and what it costs, and More has me, the Help and your Company. |
| `payProfit` | the pay card's row | Profit (as on the board) |
| `soundProgressOf` | the first-truck bar | `{pct}` of the way: `{have}` of `{of}` FD, counting what's held toward your truck |
| Help, Your first week (`guide/start.ts`) | the starting money | …one leased Workhorse with a dry van, `{grant}` FD of starting money, and you behind the wheel. Your operating authority takes `{fee}` FD of that on day one, so you have `{inHand}` FD in hand. |
| Help, Your first week, First goal | the worn lot rig | …sells a worn one for about a quarter of the `{rig}` FD a new rig costs; … That's only its price: the first-truck card on Dealer names the cheapest sound truck and the cash it takes to sign, and Julia says how much you still need. |

## Left as engineering wrote them

Already plain, or quoted exactly by a test that checks the rule: `loanDefaulted`, `linkLoansDefaulted`,
`truckInDefault`, `repoSeizedPlain`, `repoCashNow`, `hireHeldWho`, `hireHeldButton`, `rideArrives`, `hireDispatchTrade`,
`stakeSheetTitle`, `stakeGo`, `bondPostField`, `bondPost`, `bondSheetTitle`, `bondSheetAmount`, `truckCapRefused`,
`bondTakeBack`, `bondPosted`, `bondBackField`, `bondBackTitle`, `bondBackAmount`, `bondBackLeaves`, `bondBackGo`,
`unlockedOpen` (the same words as the lock's own line), `cutDaysOffLeft`, `soundName`, `soundNotYet`.
