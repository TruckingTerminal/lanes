/**
 * The words of the page a server serves (server/boot.ts), and of its session (server/world.ts): the join screen, what is said
 * when an invite doesn't work, when the connection drops and when a session ends, and the lines that read differently there
 * than on the page that keeps its own worlds. The refusals of apps/server (world/host.ts, world/limits.ts) are the only other
 * ones a player there reads.
 *
 * Two forms. A notice is whole sentences. A reason (CANT_SEND) starts with a small letter, like the engine's own: the page puts
 * it after its own words. One of a single sentence has no period at its end; one of two has.
 *
 * `globalThis.__LANES_SERVER__` is the build's flag (build.mjs): true in the server's page; false in every other, which leaves
 * all of this out; undefined in a test. It is written out where it is read, so that the bundler can drop what it shuts.
 */
declare global {
  // eslint-disable-next-line no-var
  var __LANES_SERVER__: boolean | undefined;
}

// --- The join screen --------------------------------------------------------------------------------------------------------

/**
 * What a player accepts by joining. `name` is what the server records with the account (apps/server http/app.ts TERMS): new
 * words take a new name, in both places.
 */
export const NOTICE = {
  name: "invited-test-1",
  title: "Before you start:",
  body: [
    "This is an invited test of LANES. Everything in this world is play money: its FD and its dollars have no real value and can't be taken out.",
    "The world can be restarted at any time, and nothing in it carries over to a later one.",
    "One company per person, and please don't share your invite link.",
    "We keep what you do in the game and the reports you send, so we can fix what breaks. If your page and the server ever disagree, the page sends a short report on its own, with the name and version of your browser. We don't ask you for your name or your email. Whoever invited you keeps a note of who got which link.",
  ],
} as const;

export const JOIN = {
  lead: "You're invited to LANES, a crypto game about running your own trucking company. Everyone plays in one shared world, and it keeps running day and night, even while you're away.",
  back: "If you already have a company, it's waiting for you.",
  agree: "When you press Join LANES, you agree to this.",
  button: "Join LANES",
  busy: "Joining…",
} as const;

/** What a sign-in that didn't go through says, by its reason (server/link.ts SignInAnswer). */
export const SIGN_IN = {
  unknown: "This invite link doesn't work. Make sure you opened the whole link, exactly as it was sent to you. If it still doesn't work, ask the person who invited you for a new one.",
  used: "This invite link has already been used, and each link works only once. Ask the person who invited you for a new one.",
  expired: "This invite link doesn't work anymore. Ask the person who invited you for a new one.",
  suspended: "This account has been suspended, so you can't play right now. If you have questions, please get in touch with the person who invited you.",
  rate: "There have been too many tries in the last minute. Wait a minute, and then press the button again.",
  offline: "The game's server isn't answering. Check your internet connection, and then press the button again.",
} as const;

// --- The title --------------------------------------------------------------------------------------------------------------

export const TITLE = {
  /** Nobody is signed in, and the address has no invite. */
  noInvite: "LANES is open by invitation right now. To play, open the invite link you were sent. If you already have a company here, ask the person who invited you for a new link.",
  updating: "The game is being updated right now. Please try again in a few minutes.",
  /** The browser lacks what the page opens the world with (server/boot.ts canOpen). */
  old: "Your browser is too old to run LANES. Please update it, and then open this page again. On an iPhone or an iPad, the browser updates along with the device's own software.",
  again: "Try again",
} as const;

// --- While playing ----------------------------------------------------------------------------------------------------------

/** The notices that stand over the game for as long as they are true, by what is wrong (server/world.ts Trouble). */
export const SERVER_WORDS = {
  offline: "You've lost the connection to the game. This page is trying to get it back, and you can give orders again as soon as it does.",
  "catching-up": "The world is catching up after a break. You can give orders again as soon as it's done.",
  stopped: "The world has stopped for repairs, so it isn't taking orders right now. Please come back a little later.",
  "signed-out": "You've been signed out, so this page has stopped. Reload the page to try again. If you can't get back in, ask the person who invited you for a new link.",
  suspended: "This account has been suspended, so this page has stopped. If you have questions, please get in touch with the person who invited you.",
  release: "There's a new version of the game. Reload the page to keep playing.",
  elsewhere: "You have the game open in several other places, so this page has stopped. You can go on playing there, or start this page again.",
  browser: (other: string) =>
    `This browser keeps losing track of the world, so some of what you see here may be wrong for a while. Try the game in ${other} instead. You'll need a new invite link to open it there, so ask the person who invited you for one.`,
  broken: "This page ran into a problem and can't go on. Reload the page to keep playing.",
} as const;

export const PLAY = {
  /** In place of SERVER_WORDS.release while the page is about to reload by itself. */
  reloading: "There's a new version of the game. This page will reload in a few seconds, and your company will be right where you left it.",
  connected: "You're connected again, and you can give orders.",
  /** In place of that when the world the server has now is an earlier one than the page had. */
  setBack: "You're connected again. The world was set back to an earlier time, so check your trucks before you give an order.",
  open: "The world is open again, and you can give orders.",
  reload: "Reload the page",
  here: "Play here",
  hereDone: "This page is running again.",
  hereFailed: "This page couldn't start again. Reload it to keep playing.",
  /** An order the server has, and stopped before it could answer (world.ts SentRecord). */
  saved: "Your order is in. You'll see the result as soon as the world is back.",
  /** An order no answer came to, while the page finds out what became of it (world.ts SentRecord `unsure`); then what it found. */
  unsure: "No answer yet, so your order may or may not have gone through. Checking now.",
  gone: (what: string) => `This order didn't go through: ${what}. You can send it again.`,
  /** An order no answer came to, when the page can't find out. */
  noAnswer: "No answer from the game's server, so that order may or may not have gone through. Check before you send it again.",
  /** An order whose answer is taking a while. */
  sent: (what: string) => `Sent: ${what}. You'll hear back in a moment.`,
  registering: (company: string) => `Registering ${company}. Your truck will be ready in a moment.`,
  /** After an order in the list of those on their way. */
  onItsWay: "on its way",
  /** The same of an order no answer came to. */
  findingOut: "no answer yet",
  /** Why Start waits on the name's screen, while the page makes its world again; at any other time the notice's words say why. */
  startSoon: "This page is catching up with the world. You can start your company in a moment.",
  /** On the Fees page, on the notice of a fee, and in a new company's first line about one. */
  fees: "Fees in this world are paid with play money, and nothing is ever charged to you.",
} as const;

/** The panel of a page with no company on it that can't start one now (ui/Rack.tsx WatchPanel). */
export const WATCH = {
  registering: { title: "Registering your company", text: "Your leased truck will be ready in a moment." },
  /** The server has the join, and stopped before it could answer. */
  saved: { title: "Registering your company", text: "Your order is in. Your company starts as soon as the world is back." },
  /** No answer came to the join. */
  unsure: { title: "One moment", text: "The game's server hasn't answered yet, so your company may or may not be registered. Checking now." },
  waiting: { title: "One moment", text: "You can pick your home city as soon as this page is connected to the world again." },
  over: { title: "This page has stopped", text: "The note at the top of the page says why, and what you can do about it." },
} as const;

// --- Why an order or a report wasn't sent -----------------------------------------------------------------------------------

/** Reasons: they come after "Couldn't send that order: " and "Couldn't join: ", so only for an order the server doesn't have. `noReason` stands alone, in place of both. */
export const CANT_SEND = {
  offline: "the connection to the game is down. Try again once it's back.",
  "catching-up": "the world is catching up after a break. Try again in a moment.",
  stopped: "the world has stopped for repairs and isn't taking orders right now",
  "signed-out": "you've been signed out. Reload the page to try again.",
  suspended: "this account has been suspended",
  release: "there's a new version of the game. Reload the page first.",
  elsewhere: "this page has stopped, because you have the game open in several other places",
  opening: "the world is still opening. Give it a moment, and then try again.",
  unsure: "the game's server hasn't answered your last try yet. Wait until you know whether it went through.",
  noReason: "Something went wrong, and that order didn't go through. Try again in a moment.",
  broken: "this page ran into a problem. Reload it, and then try again.",
  tooLong: "that order is too long to send",
  hasCompany: "you already have a company",
  noCompany: "your company isn't registered yet",
  hasBrokerage: "you already have a brokerage",
} as const;

/** Reasons: they come after "Couldn't send it: ", and before ". Try again in a moment." (ui/Walkthrough.tsx ReportCard). */
export const CANT_REPORT = {
  "signed-out": "you've been signed out",
  suspended: "this account has been suspended",
  lost: "the game's server didn't answer",
} as const;

// --- Julia's help lines -----------------------------------------------------------------------------------------------------

/** The controls only this page has (helplines.ts). */
export const HELP_SERVER = {
  "title.join": "Signs you in and opens the world. This browser will remember you, so you won't need the link each time.",
  "title.again": "Checks again, right now. If nothing has changed, give it a little time and try once more.",
  "server.reload": "Loads this page again. Your company keeps running in the meantime, so you won't lose anything.",
  "server.here": "Starts this page again, so you can run your company from here. One of your other pages stops instead.",
} as const;
/** What a line that both pages have says here. */
export const HELP_SERVER_SIGN_IN = "Checks this browser again. Your invite link is what lets you in, so if you have one, open that instead.";

/** Julia's word on a page with no company on it (help/screens.ts "watch"; the wiki's "Watching" opens with it). */
export const NOTE_SERVER = {
  what: "You're watching the live world from the stands. You're not running a company on this page.",
  does: "Look around the map and the markets. If this page stopped because you have too many open, press Play here to start it again.",
} as const;

// --- The wiki and the Guide: how fast an order takes effect, and what this page has ---------------------------------------

/** `link`: the link to the article "One fair world"; `round`: when the first board round runs. */
export const WIKI_SERVER = {
  worldsOrder: "<b>Orders count right away.</b> Whatever you do takes effect as soon as it reaches the world, usually within a second or two, and it shows up on everyone's screen.",
  worldsTabs:
    "You can have the game open in more than one tab or on more than one device, and every one of them runs the same company. If you open it in too many places at once, the page you opened first stops. It tells you so, and you can start it again there.",
  feeMoney: "This world is an invited test, so both the FD and the dollars in your wallet are play money.",
  worldsDevices: "Each browser or device needs its own invite link. To play on another browser or on your phone, ask the person who invited you for another one.",
  worldsTest: "Test worlds aren't part of this page. They're on the public test site, and this is how they work there.",
  watching: "Every page you have open runs the same company, in any tab or on any device. If you have too many open, the one you opened first stops and tells you so. Press <b>Play here</b> on that page to start it again.",
  orders:
    "Anything you do that changes the world is an <b>order</b>: a bid, a booking, a hire, a standing order. In the live world, your order goes to the game's server as soon as you press the button. The server puts every player's orders in one line, as they arrive, and carries them out one at a time. That usually takes a second or two, and then the result shows up on everyone's screen. If two players try to book the same load, the one whose order got there first gets it.",
  flow: [
    { label: "You press", sub: "Bid, Book, Hire…" },
    { label: "Sent", sub: "to the game's server", via: "the order" },
    { label: "In line", sub: "first come, first served", via: "then" },
    { label: "Lands", sub: "on everyone's screen", tone: "good", via: "then" },
  ],
  orderWait: (round: string) => `That short wait only matters when you cut it close. If you place a bid in the last moments before the ${round} round, it can arrive after the round and wait for the next one.`,
  /** What an older page does (server/boot.ts). */
  update: "The live world runs on the rules it was opened on. If your page has different rules, it won't run the live world. The page reloads itself to get the new ones, and if they aren't ready yet, the title screen asks you to try again in a few minutes.",
  gameTime: (link: string) => `When you give an order, it takes effect as soon as it reaches the world, usually within a second or two, and it's the same on every screen (${link}).`,
  guide: "Your orders take effect as soon as they reach the world, usually within a second or two, and everyone sees the result.",
} as const;

/**
 * A page whose own records begin after the company did (server/notes.ts): the records, the trophies and the week's race are
 * kept on each device, from the day it first opened the world. Each line says from when it counts, and none says that
 * nothing happened before.
 */
const DEVICE_WORDS = {
  /** Once on a device: `race` when the week in hand is counted from that day, too. */
  joined: (day: string, race: boolean) => `Your records on this device start on ${day}${race ? ", and so does its count for this week's race" : ""}. Your company's cash, trucks, and loads are all here.`,
  counted: (date: string) => `Counted on this device since ${date}.`,
  since: (date: string) => `Since ${date}`,
  recordsNone: (date: string) => `No deliveries since ${date}, when this device's records start.`,
  won: "Won",
  wonEarlier: "Won. This device doesn't have the day.",
  trophies: (date: string) => `This device has counted toward these since ${date}.`,
  /** What a trophy still needs, by the count here. */
  left: (left: string, date: string) => `${left} since ${date}`,
  leftNone: (date: string) => `None since ${date}`,
  nobodyHired: "Nobody on the payroll now",
  // Intel: the week's race.
  race: (date: string) => `Counted on this device since ${date}. The full week may come out differently.`,
  raceNone: "No deliveries counted on this device yet.",
  idle: (date: string) => `No load delivered since ${date}.`,
  lane: (a: string, b: string, n: string, date: string) => `Ran ${a} to ${b} ${n} since ${date}.`,
  late: (late: string, loads: string, date: string) => `Late on ${late} of ${loads} loads since ${date}.`,
  loads: (them: string, you: string, date: string) => `${them} loads since ${date} to your ${you}.`,
  weekLoads: (date: string) => `Loads since ${date}`,
  weekOnTime: (date: string) => `On time since ${date}`,
  // The office's tiles.
  raceTile: (ahead: number, behind: number, of: number, date: string) => `${ahead === of ? `Ahead of all ${of}` : ahead > 0 ? `Ahead of ${ahead} of ${of}` : behind > 0 ? `Behind ${behind} of ${of}` : `Tied with all ${of}`} since ${date}`,
  raceNoneTile: (date: string) => `No loads counted since ${date}`,
  marginTile: (fd: string, date: string) => `${fd} FD margin since ${date}`,
  // Money: the week's bar, and the next truck.
  weekNone: (date: string) => `Nothing in or out since ${date}.`,
  paceYoung: (date: string) => `Your pace shows up after a week of records on this device. They start on ${date}.`,
  // A person's page, a city's page, the week's goals, the costs step and the brokerage's desk.
  roadNone: (date: string) => `No miles for you since ${date}.`,
  lostProfit: (fd: string, date: string) => `You'd lose what they bring in: about ${fd} FD a day since ${date}.`,
  cityNone: (date: string) => `No loads in or out since ${date}.`,
  cityRing: "No stamp",
  cityFirst: (date: string) => `First load on this device: ${date}`,
  towns: (n: number, date: string) => (n === 1 ? `Load in a town you haven't loaded in since ${date}.` : `Load in ${n} towns you haven't loaded in since ${date}.`),
  allThree: (n: number, date: string) => `Weeks with all three since ${date}: ${n}`,
  costsNoLoad: (month: string) => `Your next delivery's settlement shows what the load paid and what it cost. The month report shows up on Money on ${month}.`,
  callEmpty: (date: string) => `No carrier has hauled for you since ${date}.`,
};
export const DEVICE = (globalThis.__LANES_SERVER__ === false ? {} : DEVICE_WORDS) as typeof DEVICE_WORDS;
