import { GAME_CONFIG } from "../game.js";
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
    what: "The front door of LANES: one trucking world that everyone shares, and that keeps running after you close the tab.",
    does: "The big button takes you in, to your company or to starting one.",
    first: "Press the big button. I'll meet you on the other side.",
  },
  "hub.three": {
    name: "Choosing your home",
    what: "Your home city is where your company starts and your first truck waits for you.",
    does: "I've ringed three good starts. Tap one to land there and name your company, or browse every city first.",
    first: "Pick one of my three. Any of them works, and nothing is final until you press Start.",
  },
  "hub.all": {
    name: "Every city",
    what: "Every city on the map: my starter cities open today first, then the rest, busiest first.",
    does: "Tap a city to read its card: the freight that leaves it, who's based there and what it costs to run from it.",
    first: "Stay with the starter cities open today. Only they can be your company's home; the rest come later.",
  },
  "hub.card": {
    name: "A city's card",
    what: "One city up close: its freight right now, the companies based there and what running from it costs.",
    does: "Read it, peek at the loads waiting there, then start here if it suits you.",
    first: "See its loads before you decide. Looking at the work beats reading about it.",
  },
  "hub.board": {
    name: "A city's loads",
    what: "The loads waiting in this city right now: a preview of the work you'd find from here.",
    does: "Look, don't touch: bidding starts once you have a company. Each line gives the run, its pay and where its rate usually settles.",
    first: "Liked what you saw? Start here. If not, Back takes you to my three picks.",
  },
  "hub.name": {
    name: "Naming your company",
    what: "The last step before you start: your company's name, and a face for its owner, which is you.",
    does: "Keep my suggestion or type your own, then press Start and your first truck is ready.",
    first: "Don't sweat the name. Plenty of fine carriers started with a dull one.",
  },
  watch: {
    name: "Watching the live world",
    what: "The live world from the stands: you're watching here, not running a company.",
    does: "Look around the map and the markets. To play, sign in; if your company runs in another tab, Play here instead brings it over.",
    first: "Tap a city on the map to see the freight that leaves it.",
  },

  // --- The Truck tab --------------------------------------------------------------------------------------------------
  fleet: {
    name: "Your trucks",
    what: "Your trucks at a glance: where each one is, what it's hauling and what it does next.",
    does: "Anything that needs you sits at the top, worst first. Open a truck's card to send it home, park it, fix it or find its next load.",
    first: "If a truck sits empty, find it a load on Loads. A truck that waits earns nothing.",
    guide: "topic:moving",
  },
  desk: {
    name: "Your dispatcher",
    what: `Your dispatcher bids on loads for your free trucks at every board round, ${roundsWord} a game day, inside the limits you set.`,
    does: "Switch it on, set the lowest pay it takes and how far it may run empty, and it does the legwork.",
    first: "Book your first load by hand, then switch it on. You can still pick loads yourself.",
    guide: "dispatch",
  },
  limits: {
    name: "Letting the dispatcher bid",
    what: "Switching your dispatcher on, and the limits it works inside once it is.",
    does: "Pick the region it works in and the lowest pay it will take. The choices already set are sensible ones.",
    first: "Keep what's set and press the button. Every limit can be changed later on the dispatcher's card.",
  },
  plan: {
    name: "The next three days",
    what: "Each of your trucks' next three days on one strip: its loads, empty runs, rest, and the gaps in between.",
    does: "Tap a block to see what it is. The line under the strip names the first gap a load could fill.",
    first: "Look for gaps. A truck with a gap tomorrow wants its next load booked today.",
    guide: "topic:moving",
  },

  // --- Loads -----------------------------------------------------------------------------------------------------------
  loads: {
    name: "The load board",
    what: "Freight that shippers and brokers want moved, listed from where your truck is or will be free.",
    does: `Book now takes a load on the spot at its rate. A bid names your own rate and waits for the next round, ${roundsWord} a game day.`,
    first: "The big green figure on a card is your profit after the trip's costs. Book one that's green.",
    guide: "topic:win",
  },
  load: {
    name: "A load",
    what: "One load in full: the run, its pay, the empty miles to the pickup and the time it takes.",
    does: "Book it now at the listed rate, or slide the bid rail to your own rate and watch the profit move before you commit.",
    first: "Read the profit under the ticket. Green pays after fuel and the rest; red means you'd pay to haul it.",
    guide: "topic:win",
  },

  // --- Money -------------------------------------------------------------------------------------------------------------
  money: {
    name: "Money",
    what: "Your money in one place: cash, what you're owed, what's due out and when.",
    does: "Watch pay land, see this week's bills, and follow this week's three goals and the count to your next truck.",
    first: "Watch the cash line. Bills are paid from cash only, so cash is what keeps the trucks rolling.",
    guide: "topic:paid",
  },
  month: {
    name: "The month's report",
    what: "A month closed out: what came in, what went out and what you kept.",
    does: "The top tells the story in a few lines; the books fold opens every figure.",
    first: "Set what you kept beside last month's. When it dropped, the books usually say why.",
    guide: "topic:paid",
  },
  reserve: {
    name: "The Reserve",
    what: "The Reserve: a shelf beside your cash that keeps FD out of reach of what the world takes from idle money.",
    does: "Put FD in or take it out. A withdrawal reaches your cash the next day.",
    first: "Leave this week's bills in cash, and shelter only what's left over.",
  },
  // The fees (token.fees): the Fees page and the sheet when a fee goes unpaid (ui/panels/Fees.tsx, ui/FeeNotice.tsx).
  fees: {
    name: "Fees",
    what: "What running a company costs: a weekly fee, at the same rates for every company, and a filing fee.",
    does: "See the bill and its day, choose whether the company's cash pays it, pay ahead, and file to run more trucks.",
    first: "Find the day your next bill falls due, and the switch for paying it from the company's cash.",
  },
  "fees.sheet": {
    name: "A fee unpaid",
    what: "My word when a weekly fee goes unpaid: what waits, what still runs, and the cost of starting again.",
    does: "Pay from here, or see where you can raise the money first. A closed company finds its way back here too.",
    first: "Read the cost line first: paying it is what starts things again.",
  },

  // --- More ------------------------------------------------------------------------------------------------------------
  more: {
    name: "More",
    what: "Everything past the first three tabs: your company, your people, the market, Help and the rest.",
    does: "Tap a tile to open it. One that isn't open yet says when it will be.",
    first: "Open Company once. Your record lives there, along with the rules you run by.",
  },
  iuliia: {
    name: "My page",
    what: "My page: the lesson you're on, the lessons behind you, and your company's story so far.",
    does: "Read a lesson again, or switch me to quiet if you'd rather work in peace.",
    first: "Follow the lesson at the top. It's the next useful thing, and I keep it short.",
  },
  guide: {
    name: "Help",
    what: "Help: the eight things players most want to do, a few steps each, with the full guide folded underneath.",
    does: "Search with any word, like late or fuel, and I'll find the pages that talk about it.",
    first: "Start with Win a load. Most of what you'll do follows from that one.",
  },
  teaser: {
    name: "Not open yet",
    what: "A screen that isn't open yet: what it will be, and what opens it.",
    does: "Nothing to do here for now. The card says when, and More marks it New the day it opens.",
    first: "Carry on with your trucks. This one comes to you; there's no need to chase it.",
  },

  // --- Company ---------------------------------------------------------------------------------------------------------
  company: {
    name: "Company",
    what: "Your company's office: loads delivered, how many on time, your Miles and where you rank.",
    does: "Below sit the folds: reputation, safety, contracts, insurance, your home market and what you're worth.",
    first: "Keep an eye on the on-time figure. Shippers watch it, and it's most of what they think of you.",
    guide: "reputation",
  },
  "company.safety": {
    name: "Safety and authority",
    what: `Your safety record: four scores inspectors keep, and a rating from an auditor, the first about ${sf.review.newEntrantDay} days in.`,
    does: `Violations raise a score. Past its line you're inspected more and insurance climbs: ${times(ins.conditional)} at Conditional, ${times(ins.unsatisfactory)} at Unsatisfactory.`,
    first: "Run legal and fix defects: the safe default, and the cheap one.",
    guide: "record",
  },
  "company.policy": {
    name: "Your road policy",
    what: "The three rules every truck of yours runs by: hours, speed and upkeep.",
    does: `Legal is ${legalH} hours of driving a day at the road's pace, with full upkeep. Past it you gain time or money, and risk crashes, fines and marks on your record.`,
    first: "Leave all three on Legal. A crash with a broken rule behind it costs far more.",
    guide: "inspections",
  },
  "broker.company": {
    name: "Your brokerage's office",
    what: "Your brokerage's office: what it brokered, how much found a truck, and what it kept over thirty days.",
    does: "Check its credit, which shippers weigh when they pick a broker, along with its authority and home.",
    first: "Watch the covered share. A load that finds no truck is a promise you couldn't keep.",
    guide: "topic:broker",
  },
  ranks: {
    name: "Ranks",
    what: "The race: where you place among every company in the world, and who's right ahead and behind.",
    does: "Switch the race to another measure, open the top ten, or open any name. Pass the next one and it gets a stamp.",
    first: "Look one place up. That's the company to catch this week, not the one at the very top.",
    guide: "miles",
  },
  intel: {
    name: "Intel",
    what: "Intel: your three rivals this week, and every other company in the world.",
    does: "Pick rivals to race, search and sort the full list, or open any company's page.",
    first: "Filter to your home city. Those are the companies after the same loads as you.",
    guide: "topic:market",
  },
  "intel.card": {
    name: "A company's page",
    what: "A company's page, the way the world sees it: its size, its record and how its year is going.",
    does: "Add it to your rivals to race it week by week. Nobody's worth is shown here, yours included; manners.",
    first: "Open your own page once. It's exactly what everyone else sees about you.",
    guide: "topic:market",
  },
  standing: {
    name: "Standing",
    what: "How the shippers in each market rate you: a shield a market, earned by hauling their freight on time.",
    does: "Tap a shield for its ladder: every step, what each one opens and how close the next is.",
    first: "Haul out of the same few markets. Standing grows where you keep showing up.",
    guide: "topic:shippers",
  },
  "standing.ladder": {
    name: "A market's ladder",
    what: "One market's ladder: the steps of standing with its shippers, and where you are on it.",
    does: "Each step says what it opens. The lines at the top say how much you have and how far the next step is.",
    first: "Loads out of this market, delivered on time, are what climb it.",
  },

  // --- People ------------------------------------------------------------------------------------------------------------
  staff: {
    name: "Staff",
    what: "Your people: drivers who drive, dispatchers who find loads, and everyone in the hall looking for work.",
    does: "Hire, set pay, seat a driver in a truck, or let someone go. Auto-staff can fill empty seats for you.",
    first: "Fill every seat first. A truck with nobody in it costs money and earns none.",
    guide: "topic:people",
  },
  person: {
    name: "A person's page",
    what: "One of your people up close: their week, their mood, their record and the road they drove.",
    does: "Raise pay to settle a mood, open their truck, or see what would happen if they left.",
    first: "Watch the mood. Someone whose mood keeps sinking starts listening to other offers.",
    guide: "topic:people",
  },

  // --- Buying, finance and the market ----------------------------------------------------------------------------------
  market: {
    name: "The Dealer",
    what: "The Dealer: new, used and leased trucks, and trailers of your own, each with its price and running costs.",
    does: "Walk each floor, see what a truck takes from your cash, then buy, finance or lease.",
    first: "Point Money's goal at a truck you like, so Money counts down to it.",
    guide: "topic:buy",
  },
  finance: {
    name: "Finance",
    what: "Finance: how you're paid once you run your own truck, plus your credit, loans and staking.",
    does: "Choose quick pay or the full sum later, sign a factoring contract, or borrow against a truck.",
    first: "On the lessor's truck the lessor pays you on delivery, so this screen matters from your first own truck.",
    guide: "topic:paid",
  },
  "finance.factor": {
    name: "A factoring contract",
    what: "Factoring: an outside company pays every invoice on delivery and keeps a share of each load.",
    does: "Read the share, the months it runs and what it comes to on your average load, then sign or close.",
    first: "It has no early exit. Sign it when waiting for your money is the real problem.",
    guide: "topic:paid",
  },
  "finance.borrow": {
    name: "Borrowing against a truck",
    what: "A loan against one of your trucks: cash now, paid back week by week.",
    does: "See what you get, the weekly payment and for how many weeks, then borrow or close.",
    first: "Miss enough payments and the lender takes the truck. Borrow what the weeks ahead can carry.",
  },
  "finance.stake": {
    name: "Staking",
    what: "Staking: FD you set aside so your company may run more trucks.",
    does: "Check the sum and what it lets you run, then stake it or close.",
    first: "Staked FD isn't cash. Getting it back takes days, or costs a share if you want it at once.",
  },
  "finance.unstake": {
    name: "Unstaking now",
    what: "Taking staked FD back at once, rather than waiting out the days it normally takes.",
    does: "The sheet shows what comes back to your cash and what is burned for the hurry.",
    first: "If you can wait, wait. The slow way back burns nothing.",
  },
  rates: {
    name: "Rates",
    what: "Rates: what each market pays your kind of trailer, and which way the freight is running.",
    does: "Pick a truck to see the best markets from where it will be free, or open the full table.",
    first: "Start with your own truck's list. It's already sorted for where that truck will be.",
    guide: "topic:market",
  },
  economy: {
    name: "Economy",
    what: "The market's own books: what freight paid, what it cost, and the news that moved it.",
    does: "Read the month's report, this month beside the last and the same month a year ago.",
    first: "Read the news first. Diesel and the seasons move every rate you see.",
    guide: "topic:market",
  },
  logbook: {
    name: "The Logbook",
    what: "The Logbook: what your Miles become, and when. Miles are points each delivered load earns.",
    does: "Follow your milestones, and what each asks of you before its share unlocks.",
    first: "Keep hauling on time. The work fills this page on its own.",
    guide: "miles",
  },
  business: {
    name: "Business",
    what: "Things you can own besides trucks: your yard, upgrades for your trucks, shops, truck stops and warehouses.",
    does: "Buy your place's next step, fit upgrades, or open a business in a city and set its prices.",
    first: "Look at your yard first. It decides how many trucks you may run.",
    guide: "facilities",
  },

  // --- A brokerage of your own -----------------------------------------------------------------------------------------
  brokerage: {
    name: "Starting a brokerage",
    what: "A brokerage: a second company of yours that takes freight from shippers and posts it for carriers to haul.",
    does: "Read what it takes and what it earns, choose its terms, and start it when you're ready.",
    first: "See what brokers earned on Intel before you start. Research is cheaper than a bond.",
    guide: "topic:broker",
  },
  "brokerage.owned": {
    name: "Your brokerage",
    what: "Your brokerage seen from the carrier's side: its week, its cash and its loads right now.",
    does: "Glance at how it's doing, or switch over to its own desk to run it.",
    first: "Your two companies keep separate money. Moving it between them is always a press you make yourself.",
    guide: "topic:broker",
  },
  book: {
    name: "The brokerage's desk",
    what: "Your brokerage's desk: offers from shippers, the loads you've posted, and the ones on the road.",
    does: "Take an offer, post it for carriers or tender it to one you trust, and watch it find a truck.",
    first: "Take one offer you can cover with room to spare. A load nobody hauls costs you a fall-off charge.",
    guide: "topic:broker",
  },
  carriers: {
    name: "Carriers",
    what: "The carriers who haul for your brokerage, and the terms they haul on.",
    does: "Choose who may haul your loads, and the standing terms they get.",
    first: "Keep the door wide at first. More carriers in the running means your loads find a truck sooner.",
    guide: "topic:broker",
  },
  "broker.money": {
    name: "The brokerage's money",
    what: "Your brokerage's money: its cash, its bond, and what it owes carriers and is owed by shippers.",
    does: "Post more bond or take some back, and move money between your two companies.",
    first: "Mind the bond. It sets how much you may owe carriers at once, booked loads included.",
    guide: "topic:broker",
  },

  // --- Over the map ------------------------------------------------------------------------------------------------------
  city: {
    name: "A city's page",
    what: "A place's page over the map: the loads out of it, its market, and who's based there.",
    does: "Open its loads, send your truck here empty, or look up the companies in town.",
    first: "Check how many loads leave. A place few loads leave is easy to reach and slow to get out of.",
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
