import { NOTE_SERVER } from "../copy-server.js";
import { GAME_CONFIG } from "../game.js";
import { localFreightRuns, opensCityByCity } from "../localfreight.js";
import type { Tab } from "../tabs.js";

/**
 * Julia's word on each screen: what the small "?" beside a screen's title opens in place (ui/HelpDoor.tsx). Three short
 * parts, in her voice (helplines.ts says how she writes): what the screen is, with any trucking word explained in passing
 * or left out; what you do here; and, after "New here?", the one thing to do first. At most NOTE_MAX characters in all.
 * Where the guide has a page for the screen, `guide` names it (a topic as "topic:<id>", else a page's id), and the card
 * offers "More in the guide" once the first load is booked. A figure comes from the config, never typed in.
 *
 * One entry a screen, keyed by the screen; the guard test (apps/web/test/help-screens.test.ts) fails for a screen that
 * draws no "?", for a key with no entry, for an entry over the limit and for a sentence two entries share.
 */
export interface ScreenNote {
  /** The screen's name, as the card's head says it. */
  name: string;
  what: string;
  does: string;
  /** Said after "New here?". */
  first: string;
  /** The guide's page or topic for this screen, if it has one. */
  guide?: string;
}

const cfg = GAME_CONFIG;
const sf = cfg.safety;
const legalH = cfg.hos.drivingHoursPerDay;
const ins = cfg.insurance.rating;
const times = (x: number): string => `${x}×`;
const rounds = cfg.time.boardRoundHours.length;
const roundsWord = rounds === 2 ? "twice" : `${rounds} times`;

export const SCREEN_NOTES = {
  // --- Before a company: the title and the hub choice ----------------------------------------------------------------
  title: {
    name: "The title screen",
    what: "This is the front door of LANES, one trucking world that everyone shares. It keeps running after you close the tab.",
    does: "The big button takes you in. You'll go to your company, or start one if you don't have it yet.",
    first: "Press the big button. I'll meet you on the other side.",
  },
  "hub.three": {
    name: "Choosing your home",
    what: "Your home city is where your company starts and where your first truck is waiting for you.",
    does: "I've circled three good places to start. Tap one to go there and name your company, or look through every city first.",
    first: "Pick one of my three. Any of them will work, and nothing is final until you press Start.",
  },
  "hub.all": {
    name: "Every city",
    what: `This is every city on the map: my starter cities${opensCityByCity(cfg) ? " open today" : ""} first, then the rest, busiest first.`,
    does: "Tap a city to read its card: the freight that leaves it, who's based there and what it costs to run from there.",
    first: opensCityByCity(cfg) ? "Stay with the starter cities open today. Only those can be your home for now. The rest open later." : "Stay with the starter cities. Only those can be your home, but your trucks can haul to every city here.",
  },
  "hub.card": {
    name: "A city's card",
    what: "This is one city up close: the freight it has right now, the companies based there and what it costs to run from there.",
    does: localFreightRuns(cfg)
      ? "Read it, look over its loads, and start here if you like it. Loads per truck covers the whole area around it."
      : "Read it, look over the loads waiting there, and start here if you like what you see.",
    first: "Look at its loads before you decide. Seeing the work beats reading about it.",
  },
  "hub.board": {
    name: "A city's loads",
    what: "These are the loads waiting in this city right now, so you can see the kind of work you'd find here.",
    does: "You can look but not bid until you have a company. Each line shows the run, what it pays and where its rate usually settles.",
    first: "Do you like what you see? Start here. If not, Back takes you to my three picks.",
  },
  "hub.name": {
    name: "Naming your company",
    what: "This is the last step before you start: a name for your company, and a face for its owner. That's you.",
    does: "Keep my suggestion or type your own. Then press Start, and your first truck is ready.",
    first: "Don't sweat the name. Plenty of good trucking companies started with a boring one.",
  },
  watch: {
    name: "Watching the live world",
    what: globalThis.__LANES_SERVER__ ? NOTE_SERVER.what : "You're watching the live world from the stands. You're not running a company in this tab.",
    does: globalThis.__LANES_SERVER__ ? NOTE_SERVER.does : "Look around the map and the markets. Sign in to play. If your company is open in another tab, Play here instead moves it here.",
    first: "Tap a city on the map to see the freight leaving it.",
  },

  // --- The Truck tab --------------------------------------------------------------------------------------------------
  fleet: {
    name: "Your trucks",
    what: "These are your trucks: where each one is, what it's hauling and what it does next.",
    does: "Anything that needs you is at the top, worst first. Open a truck's card to send it home, park it, fix it or find its next load.",
    first: "If a truck is sitting empty, find it a load on Loads. A truck that sits doesn't earn a dime.",
    guide: "topic:moving",
  },
  desk: {
    name: "Your dispatcher",
    what: `Your dispatcher bids on loads for your free trucks in every round of the load board, ${roundsWord} a game day, within the limits you set.`,
    does: "Turn it on, then set the lowest pay it takes and how far it can run empty. It does the legwork.",
    first: "Book your first load by hand, then turn it on. You can still pick loads yourself.",
    guide: "dispatch",
  },
  limits: {
    name: "Letting the dispatcher bid",
    what: "This turns your dispatcher on and sets the limits it has to work within.",
    does: "Pick the region it works in and the lowest pay it will take. The choices already filled in are sensible ones.",
    first: "Keep what's there and press the button. You can change any limit later on the dispatcher's card.",
  },
  plan: {
    name: "The next three days",
    what: "This shows what each of your trucks is doing for the next three days: its loads, empty runs, rest, and the gaps in between.",
    does: "Tap a block to see what it is. The line under the strip points out the first gap you could fill with a load.",
    first: "Look for gaps. If a truck has a gap tomorrow, book its next load today.",
    guide: "topic:moving",
  },

  // --- Loads -----------------------------------------------------------------------------------------------------------
  loads: {
    name: "The load board",
    what: "This is freight that shippers and brokers need moved, listed from where your truck is or will be free.",
    does: `Book now takes a load right away at its rate. A bid names your own rate and waits for the next round, ${roundsWord} a game day.`,
    first: "The big green number on a card is your profit after costs. Book one that's green.",
    guide: "topic:win",
  },
  load: {
    name: "A load",
    what: "This is everything about one load: the run, its pay, the empty miles to the pickup and the time it takes.",
    does: "Book it now at the listed rate, or slide the bid rail to your own rate and watch the profit change.",
    first: "Read the profit under the ticket. Green makes you money after costs. Red means you'd pay to haul it.",
    guide: "topic:win",
  },

  // --- Money -------------------------------------------------------------------------------------------------------------
  money: {
    name: "Money",
    what: "All your money is here: your cash, what people owe you, what you owe and when it's due.",
    does: "Watch your pay come in and see this week's bills. You can also follow your three weekly goals and the count to your next truck.",
    first: "Watch the cash line. Bills only come out of cash, so cash is what keeps your trucks rolling.",
    guide: "topic:paid",
  },
  month: {
    name: "The month's report",
    what: "This is how the month closed out: what came in, what went out and what you kept.",
    does: "The top tells you the story in a few lines. Open the books below to see every number.",
    first: "Compare what you kept with the month before. If it dropped, the books usually say why.",
    guide: "topic:paid",
  },
  reserve: {
    name: "The Reserve",
    what: "The Reserve sits next to your cash. The world takes a cut of idle money, but it can't touch FD you put here.",
    does: "Put FD in or take it out. Money you take out reaches your cash the next day.",
    first: "Leave enough in cash for this week's bills, and only shelter what's left over.",
  },
  // The fees (token.fees): the Fees page and the sheet when a fee goes unpaid (ui/panels/Fees.tsx, ui/FeeNotice.tsx).
  fees: {
    name: "Fees",
    what: "This is what it costs to run a company: a weekly fee, at the same rates for everyone, and a filing fee.",
    does: "See the bill and when it's due, choose whether the company's cash pays it, pay ahead, and file to run more trucks.",
    first: "Find the day your next bill is due, and the switch for paying it from the company's cash.",
  },
  pro: {
    name: "LANES Pro",
    what: "This is LANES Pro: more history, more breakdowns and more control over how you follow your company.",
    does: "See what's in it, when yours ends, and what a week costs in dollars and in FD. The button asks before it pays.",
    first: "Check when yours ends. Your first week is usually included, so there's no rush to pay.",
  },
  report: {
    name: "My regular report",
    what: "This is my letter to you. I write one every four game days, about the last four days.",
    does: "See how your money, loads and trucks did, and what's due next. Each button opens a screen and does nothing else.",
    first: "Read the newest letter, then tap any figure you want to know more about.",
  },
  "fees.sheet": {
    name: "A fee unpaid",
    what: "You'll hear from me here when a weekly fee isn't paid: what's on hold, what still runs, and what it costs to start again.",
    does: "Pay from here, or see where you can get the money first. A closed company comes back from here too.",
    first: "Read the line with the cost first. Paying that is what gets things going again.",
  },

  // --- More ------------------------------------------------------------------------------------------------------------
  more: {
    name: "More",
    what: "This is everything past the first three tabs: your company, your people, the market, Help and the rest.",
    does: "Tap a tile to open it. If it isn't open yet, it tells you when it will be.",
    first: "Open Company once. That's where you'll find your record and the rules you run by.",
  },
  iuliia: {
    name: "My page",
    what: "This is my page. It has the lesson you're on, the ones you've finished, and your company's story so far.",
    does: "Read a lesson again, or turn me to quiet if you'd rather work in peace.",
    first: "Follow the lesson at the top. It's the next useful thing for you to learn, and I keep it short.",
  },
  guide: {
    name: "Help",
    what: "Help covers the eight things players want to do most, in a few steps each. The full guide is underneath.",
    does: "Search for any word, like late or fuel, and I'll find the pages that talk about it.",
    first: "Start with Win a load. Most of what you'll do comes back to that one.",
  },
  teaser: {
    name: "Not open yet",
    what: "This screen isn't open yet. The card tells you what it will be and what opens it.",
    does: "You don't have anything to do here for now. More marks it New the day it opens.",
    first: "Get back to your trucks. This one will come to you, so there's no need to chase it.",
  },

  // --- Company ---------------------------------------------------------------------------------------------------------
  company: {
    name: "Company",
    what: "This is your company's office: loads delivered, how many were on time, your Miles and where you rank.",
    does: "Open the sections below for your reputation, safety, contracts, insurance, home market and what you're worth.",
    first: "Keep an eye on your on-time number. Shippers watch it, and it's most of what they think of you.",
    guide: "reputation",
  },
  "company.safety": {
    name: "Safety and authority",
    what: `This is your safety record: four scores inspectors keep, and an auditor's rating, first given about ${sf.review.newEntrantDay} days in.`,
    does: `Violations raise a score. If one passes its limit, inspectors stop you more and insurance goes up: ${times(ins.conditional)} at Conditional, ${times(ins.unsatisfactory)} at Unsatisfactory.`,
    first: "Run legal and fix defects. It's safer and cheaper.",
    guide: "record",
  },
  "company.policy": {
    name: "Your road policy",
    what: "These are the three rules all your trucks run by: hours, speed and upkeep.",
    does: `Legal is ${legalH} hours of driving a day at the road's pace, with full upkeep. Go past it and you gain time or money but risk crashes, fines and marks on your record.`,
    first: "Leave all three on Legal. A crash costs far more if you broke a rule.",
    guide: "inspections",
  },
  "broker.company": {
    name: "Your brokerage's office",
    what: "This is your brokerage's office: the loads it brokered, how many found a truck, and what it kept over thirty days.",
    does: "Check its credit, which shippers look at when they pick a broker, plus its authority and home.",
    first: "Watch the share of loads covered. A load that doesn't find a truck is a promise you couldn't keep.",
    guide: "topic:broker",
  },
  ranks: {
    name: "Ranks",
    what: "This is the race: where you place among every company in the world, and who's right ahead of you and behind you.",
    does: "Race by a different number, open the top ten, or open any name. Pass the next one and it gets a stamp.",
    first: "Look one place up. That's the company to catch this week, not the one at the very top.",
    guide: "miles",
  },
  intel: {
    name: "Intel",
    what: "Intel shows your three rivals this week, and every other company in the world.",
    does: "Pick rivals to race, search and sort the full list, or open any company's page.",
    first: "Filter the list to your home city. Those companies are after the same loads as you.",
    guide: "topic:market",
  },
  "intel.card": {
    name: "A company's page",
    what: "This is what the world can see about a company: its size, its record and how its year is going.",
    does: "Add it to your rivals to race it week by week. Nobody's net worth is shown here, including yours. It's only polite.",
    first: "Open your own page once. It's exactly what everybody else sees about you.",
    guide: "topic:market",
  },
  standing: {
    name: "Standing",
    what: "This is how the shippers in each market rate you. You get a shield for each market by hauling its freight on time.",
    does: "Tap a shield to see its ladder: every step, what each one opens and how close the next one is.",
    first: "Haul out of the same few markets. Your standing grows where you keep showing up.",
    guide: "topic:shippers",
  },
  "standing.ladder": {
    name: "A market's ladder",
    what: "This is one market's ladder: the steps of standing with its shippers, and where you are on it.",
    does: "Each step tells you what it opens. The lines at the top show how much you have and how far it is to the next step.",
    first: "Haul loads out of this market and deliver them on time. That's what moves you up.",
  },

  // --- People ------------------------------------------------------------------------------------------------------------
  staff: {
    name: "Staff",
    what: "These are your people: drivers who drive, dispatchers who find loads, and everyone in the hall looking for work.",
    does: "Hire, set pay, seat a driver in a truck, or let someone go. Auto-staff can fill empty seats for you.",
    first: "Fill every seat first. A truck with nobody in it costs money and doesn't earn any.",
    guide: "topic:people",
  },
  person: {
    name: "A person's page",
    what: "This is one of your people up close: their week, their mood, their record and the road they drove.",
    does: "Raise their pay to lift their mood, open their truck, or see what would happen if they left.",
    first: "Watch their mood. If it keeps dropping, they'll start listening to other offers.",
    guide: "topic:people",
  },

  // --- Buying, finance and the market ----------------------------------------------------------------------------------
  market: {
    name: "The Dealer",
    what: "The Dealer has new, used and leased trucks, and trailers you can own. Each one shows its price and what it costs to run.",
    does: "Look around each floor, see how much of your cash a truck takes, then buy, finance or lease.",
    first: "Point Money's goal at a truck you like, and Money counts down to it.",
    guide: "topic:buy",
  },
  finance: {
    name: "Finance",
    what: "Finance is how you get paid once you run your own truck, plus your credit, loans and staking.",
    does: "Take quick pay or wait for the full amount, sign a factoring contract, or borrow against a truck.",
    first: "While you drive the lessor's truck, the lessor pays you on delivery. This matters once you own your first truck.",
    guide: "topic:paid",
  },
  "finance.factor": {
    name: "A factoring contract",
    what: "With factoring, an outside company pays every invoice on delivery and keeps a share of each load.",
    does: "Look at the share, how many months it runs and what it costs on your average load. Then sign it or close this.",
    first: "You can't get out of it early. Only sign it if waiting for your money is the real problem.",
    guide: "topic:paid",
  },
  "finance.borrow": {
    name: "Borrowing against a truck",
    what: "This is a loan against one of your trucks. You get cash now and pay it back week by week.",
    does: "See what you'd get, the weekly payment and how many weeks it runs, then borrow or close.",
    first: "If you miss enough payments, the lender takes the truck. Only borrow what you can pay back in the weeks ahead.",
  },
  "finance.stake": {
    name: "Staking",
    what: "Staking means setting FD aside so your company can run more trucks.",
    does: "Check the amount and what it lets you run, then stake it or close.",
    first: "Staked FD isn't cash. Getting it back takes days, or costs you a share if you want it right away.",
  },
  "finance.unstake": {
    name: "Unstaking now",
    what: "This takes your staked FD back right away, instead of waiting the days it normally takes.",
    does: "The sheet shows how much comes back to your cash and how much is burned because you're in a hurry.",
    first: "If you can wait, wait. The slow way back doesn't burn anything.",
  },
  rates: {
    name: "Rates",
    what: "Rates shows what each market pays for your kind of trailer, and which way the freight is moving.",
    does: "Pick a truck to see the best markets from where it will be free, or open the full table.",
    first: "Start with your own truck's list. It's already sorted for where that truck will be.",
    guide: "topic:market",
  },
  economy: {
    name: "Economy",
    what: "These are the market's own books: what freight paid, what it cost, and the news that moved it.",
    does: "Read the month's report. It puts this month next to last month and the same month a year ago.",
    first: "Read the news first. Diesel and the seasons move every rate you see.",
    guide: "topic:market",
  },
  logbook: {
    name: "The Logbook",
    what: "The Logbook shows what your Miles turn into, and when. You earn them by hauling loads well.",
    does: "Follow your milestones and see what you have to do to unlock the share in each one.",
    first: "Keep hauling on time. The work fills in this page by itself.",
    guide: "miles",
  },
  business: {
    name: "Business",
    what: "These are things you can own besides trucks: your yard, upgrades for your trucks, shops, truck stops and warehouses.",
    does: "Buy the next step for your place, add upgrades, or open a business in a city and set its prices.",
    first: "Look at your yard first. It sets how many trucks you can run.",
    guide: "facilities",
  },

  // --- A brokerage of your own -----------------------------------------------------------------------------------------
  brokerage: {
    name: "Starting a brokerage",
    what: "A brokerage is a second company of yours. It takes freight from shippers and posts it for carriers to haul.",
    does: "Read what it takes to start and what it earns, choose its terms, and start it when you're ready.",
    first: "See what brokers earned on Intel before you start. Research is cheaper than a bond.",
    guide: "topic:broker",
  },
  "brokerage.owned": {
    name: "Your brokerage",
    what: "This is your brokerage from the carrier's side: its week, its cash and its loads right now.",
    does: "Check how it's doing, or switch over to its own desk to run it.",
    first: "Your two companies keep separate money. It only moves between them when you press the button.",
    guide: "topic:broker",
  },
  book: {
    name: "The brokerage's desk",
    what: "This is your brokerage's desk: offers from shippers, the loads you've posted, and the ones on the road.",
    does: "Take an offer. Then post it for any carrier, or tender it to one you trust, and watch it find a truck.",
    first: "Take one offer you're sure you can cover. If nobody hauls a load, you pay a fall-off charge.",
    guide: "topic:broker",
  },
  carriers: {
    name: "Carriers",
    what: "These are the carriers who haul for your brokerage, and the terms they haul on.",
    does: "Choose who can haul your loads, and the standing terms they get.",
    first: "Let in plenty of carriers at first. The more you have, the sooner your loads find a truck.",
    guide: "topic:broker",
  },
  "broker.money": {
    name: "The brokerage's money",
    what: "This is your brokerage's money: its cash, its bond, what it owes carriers and what shippers owe it.",
    does: "Post more bond or take some back, and move money between your two companies.",
    first: "Keep an eye on the bond. It sets how much you can owe carriers at one time, including for loads that are booked.",
    guide: "topic:broker",
  },

  // --- Over the map ------------------------------------------------------------------------------------------------------
  city: {
    name: "A city's page",
    what: "This is one place on the map up close: the loads out of it, its market, and who's based there.",
    does: "Open its loads, send your truck here empty, or look up the companies in town.",
    first: "Check how many loads leave. If only a few do, the place is easy to get into and slow to get out of.",
  },
} as const satisfies Record<string, ScreenNote>;

export type ScreenKey = keyof typeof SCREEN_NOTES;

/** The most a note may say, in characters: its three parts and "New here?". */
export const NOTE_MAX = 320;
/** The words before the third part. */
export const NEW_HERE = "New here?";

export const isScreenKey = (k: string): k is ScreenKey => Object.prototype.hasOwnProperty.call(SCREEN_NOTES, k);

/** A note's whole text as the card says it, for its length and its sentences. */
export function noteText(n: ScreenNote): string {
  return `${n.what} ${n.does} ${NEW_HERE} ${n.first}`;
}

/** A screen's note by the tab it stands on (ui/bits.tsx Panel's own, when the screen names none). */
export const TAB_NOTE: Record<Tab, ScreenKey> = {
  fleet: "fleet",
  loads: "loads",
  money: "money",
  more: "more",
  iuliia: "iuliia",
  guide: "guide",
  company: "company",
  ranks: "ranks",
  intel: "intel",
  standing: "standing",
  staff: "staff",
  market: "market",
  rates: "rates",
  logbook: "logbook",
  finance: "finance",
  economy: "economy",
  business: "business",
  backlot: "teaser",
  brokerage: "brokerage",
  book: "book",
  carriers: "carriers",
};
