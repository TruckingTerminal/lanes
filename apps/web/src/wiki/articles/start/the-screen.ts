import type { EconomyConfig } from "@lanes/config";
import { article, clock, flow, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, p, pct, steps, table, term } from "../../kit.js";

/** G3: every part of the game screen, its help lines, its ways back, its confirms and its explain sheets. */
export default (cfg: EconomyConfig) => {
  const [r1, r2] = cfg.time.boardRoundHours;
  const confirmShare = cfg.guard.confirmShareOfCash;
  return article({
    id: "the-screen",
    section: "start",
    title: "The screen and controls",
    summary: "Every part of the game screen: the top bar, the map, the four tabs, Julia and What now?, the help lines, the ways back, the confirm card and the figures that explain themselves.",
    level: "game",
    body: [
      p(`LANES is a lot of trucking on one screen. The good news: it's the same few pieces everywhere, and every button tells you what it does before you press it. Learn the pieces on this page once and the rest of the game is just reading.`),
      fromZero(
        [
          p(`A real dispatcher works from a few screens at once: a map of where the trucks are, a load board, a list of what each truck is doing, and the money. LANES puts those on one screen, with a tab for each.`),
        ],
        "A dispatcher's desk",
      ),
      h2("Two layouts, one game"),
      list([
        `<b>On a laptop</b> the map fills the window under the top bar, and the console stands over its right side: the tabs on top, the screen you chose under them. A news strip runs along the foot of the map.`,
        `<b>On a phone</b> the map fills the screen behind everything. The screen you chose rides in a sheet over it, with the tabs at the bottom. Drag the sheet's handle to any height and it settles at the nearest stop; a tap on the handle folds or unfolds it.`,
      ]),
      p(`Nothing is missing from either. Where a phone has less room, a detail moves into a sheet you open, rather than vanishing.`),
      h2("The top bar"),
      table(
        ["Piece", "What it shows", "What a tap does"],
        [
          ["The clock", "The game's weekday, date and time.", "Nothing; it's for reading."],
          ["Cash", "Your company's FD right now. Red below zero.", "Nothing by itself; Money has the detail."],
          ["The cost chip", `Appears under the cash when money leaves: "−41 FD · settlement fee", or several bills merged into one line.`, "Opens Money with every line of it."],
          ["Needs you", "A red count of what's waiting on you: a truck with nothing to do, a decision, a bill.", "One thing: opens it where it's settled. Several: a short list, each row with its own button."],
          ["Speeds", "Only in a test world: Paused and the four speeds.", "Sets the speed. Space pauses."],
          ["The company chip", "Only once you have two companies, a carrier and a brokerage.", "Switches which one is on screen; the other keeps working."],
          ["≡, the menu", "Three bars, which turn into a cross while the menu is open.", "The title screen, full screen, motion, sound, the CB radio and a note to the team."],
        ],
      ),
      p(`The figure in the cost chip above is only an example; yours names your own bills.`),
      julia(`Watch the cash line every day, the way my grandmother watched the samovar. Trust, and verify. Mostly verify.`),
      h2("The map"),
      list([
        // Page batch P85a, item 12: population.humansOnly, as the Guide's map line says it (guide/start.ts).
        `<b>Every hub and every truck.</b> ${cfg.population.humansOnly?.enabled === true ? "Yours and other players' (in a test world, the stand-ins' too)" : "Yours, other players' and the AI companies'"}. The lanes between cities are the real roads.`,
        `<b>Move it.</b> Drag, pinch or use the wheel. The + and − keys zoom, 0 fits the whole country, F goes full screen.`,
        `<b>Tap a city</b> to open its page over the map: its loads out, its market in figures, who's based there, and a way to send your truck there empty.`,
        `<b>The Markets view</b> colors every city by what its market pays your truck's trailer. K turns it on and off.`,
        `<b>Follow</b> puts the map back on your truck and keeps it there as it drives.`,
      ]),
      h2("The four tabs", "the-four-tabs"),
      table(
        ["Tab", "What's on it"],
        [
          ["Truck", "Your trucks: where each one is, what it's doing, its driver's hours, its next three days, and your dispatcher's card with its rules. The Today list of what just happened."],
          ["Loads", `The ${term("load-board", "load board")}: every open load your truck can reach, as cards or a table. ${link("load-board", "The load board")} covers it all.`],
          ["Money", "Cash, what's owed to you and when, this week's costs, this week's three goals and the next truck."],
          ["More", `The back office: a tile for every other screen.`],
        ],
      ),
      p(`Until your first load is booked or bid, only Truck and Loads open. Money, More and the rest are shut with a short line saying why: first, a load. The moment you have one, they open.`),
      h3("More, the back office"),
      p(`${term("more", "More")} is a wall of tiles, each a screen with its painting, its name and one live line from its own figures: Julia, Help, Company, Ranks, Intel, Standing, Staff, Dealer, Rates, Finance, Economy, Business, Brokerage, the Logbook and the Back Lot. A tile lit up has something waiting. A dim one isn't open yet and says when it will be. Under the tiles sit three doors for the curious: the CB radio's last lines, the news, and every city in a list. ${link("the-unlock-ladder", "The unlock ladder")} has the order the screens open in.`),
      h2("Julia and What now?", "julia-and-what-now"),
      p(`${term("julia", "Julia")} runs operations for you, in the advisory sense. Her line sits in a slim strip at the top of every screen: her face, the start of what she has to say, a chevron that opens the rest, and a chip that says <b>${term("what-now", "What now?")}</b>.`),
      list([
        `<b>Her line</b> says what's new and what she'd notice. Open it for the full text and any buttons it has.`,
        `<b>What now?</b> answers with one action, one reason in your company's own figures, and one button that goes there. The ? key asks too. An amber dot on the chip means something more urgent than the lesson you're on is waiting.`,
        `<b>Her page</b>, under More, has the lesson you're on, every lesson, and your company's story so far. Its Quiet switch mutes her remarks on tabs and cards in this browser; her walkthrough steps and What now? stay.`,
        `<b>Back after a long time away</b>, her line on the Truck tab opens as a return card: where your trucks are and why, what happened while you were gone, and What now?'s first step. It goes when you act on it, press OK or leave the tab.`,
      ]),
      h2("A line on every button"),
      p(`Every control you can press carries one line from Julia saying what pressing it does. It shows:`),
      list([
        `after a short hover with a mouse,`,
        `when you reach the control with the keyboard,`,
        `on a long press on a touch screen.`,
      ]),
      p(`The line never covers its own button, and a control that's shut says why it's shut instead. If you're ever unsure what a button will do, hold your finger on it.`),
      h2("Always a way back"),
      list([
        `Every screen you go into has a <b>Back</b> at its top left, naming where it goes back to.`,
        `Every sheet or overlay has a <b>Close</b> in the same spot.`,
        `<b>Esc</b> on a keyboard closes the help line first, then the topmost thing that's open, one at a time.`,
      ]),
      p(`Going back never undoes anything you did; it only moves you. And after going back, the keyboard's focus returns to whatever opened the screen, so you don't lose your place.`),
      h2("The confirm card"),
      p(`Some presses can't be taken back: buying a truck, hiring a driver, scrapping a worn-out tractor. Before those, and before any spend of more than ${pct(confirmShare)} of your cash, a card rises from the bottom with four lines:`),
      steps([`What it costs.`, `What's left in cash afterwards, beside the cushion you'd want.`, `What it does.`, `The one risk worth knowing.`]),
      p(`Under them, <b>Not now</b> changes nothing, and the act's own button does it. The card ignores the tap that opened it, so a quick double tap can't confirm by accident.`),
      p(`Presses that put a truck to work, like Book now on a load, ask in a lighter way: the first tap opens a short row in the button's place with what will happen, and the row's own button does it. The row's Cancel, Esc, or a tap on any other button closes it with nothing done.`),
      flow(
        [
          { label: "Press", sub: "Buy a truck" },
          { label: "Confirm card", sub: "four lines", via: "rises", tone: "sun" },
          { label: "Done", sub: "or Not now", via: "you choose", tone: "good" },
        ],
        { caption: "Anything that can't be undone asks once." },
      ),
      h2("Figures that explain themselves"),
      p(`A figure with a dotted underline can be tapped. Up comes an ${term("explain-sheet", "explain sheet")}: what the figure is, how it's worked out with your company's own numbers, what moves it, and at its foot the next step it suggests, with What now? one tap under that. The sheet never covers the figure you tapped. There are no jokes on explain sheets; Julia knows when to be plain.`),
      h2("Today, the ticker and the toasts"),
      list([
        `<b>Today</b>, on the Truck tab, lists what just happened to your company: loads won and delivered, breakdowns, inspections, staff news.`,
        `<b>The ticker</b> along the foot of a laptop's map rolls the same news past.`,
        `<b>Toasts</b> drop in under the top bar for a moment: two at most, the newest on top.`,
      ]),
      h2("Help, and this wiki"),
      p(`Help, under More, opens on a search box and eight picture cards for the things players most want to do, from winning a load to reading the market. Each card is one screen of steps with your own figures beside them and a button to each place. The full rules are folded under each card, and every page of the in-game guide is one tap away. This wiki goes further: the trucking behind the game, and every system in depth.`),
      h2("Keys at a glance"),
      table(
        ["Key", "What it does"],
        [
          ["T / L / M / O", "Open the Truck, Loads, Money or More tab (on a laptop each tab shows its letter)"],
          ["+ / − / 0", "Zoom the map in, out, or fit it all"],
          ["F", "Full screen"],
          ["K", "The Markets view on or off"],
          ["?", "Ask What now?"],
          ["Esc", "Close the line, then the topmost thing open"],
          ["Space", "Pause, or play again (test worlds only)"],
          ["1–4", "Pick a speed (test worlds only)"],
        ],
      ),
      inLanes({ screen: "Any screen", control: "a long press, or a hover" }, [
        p(`The fastest way to learn the screen is to touch everything: the line says what a control does before anything happens. Bids clear at ${clock(r1)} and ${clock(r2)} game time, so there's usually time to look around before the next round.`),
      ]),
      h2("Settings in the menu"),
      table(
        ["Setting", "Choices"],
        [
          ["Motion", "Full (everything moves), Calm (quick fades, nothing loops) or Still (nothing moves; changes happen at once)."],
          ["Sound", "Off, Low or On. On a phone that can, a few sounds come with a short buzz."],
          ["CB radio", "Off or On: truckers' chatter over the map, drawn from what just happened on the road."],
          ["Full screen", "Fills the screen with the game. F does it too."],
          ["Report", "A short form to tell the team about a bug or an idea. It sends the day, your company and this screen with it, so it can be found."],
        ],
      ),
      h3("Your company's name, top left"),
      p(`Tap your company's name to open its page: your record, your trophies, the rules you're held to. If your authority to haul is ever paused or taken away, a warning takes that spot until it's sorted, and a tap opens Company with the reason and what comes next.`),
      h2("Common mistakes"),
      list([
        `<b>Missing the red count.</b> Needs you is where trouble shows first. Clear it daily.`,
        `<b>Ignoring What now?.</b> It's not always right, but it always reads your company's real figures.`,
        `<b>Pressing through the confirm card.</b> Its four lines are there because the press is final.`,
        `<b>Hunting for a locked screen before the first load.</b> Book or bid one; everything opens.`,
      ]),
      julia(`If a button confuses you, lean on it. Gently. It will explain itself before it does anything.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("worlds", "The live world and test worlds")}.`, `Next: ${link("home-hub", "Choosing your home")} and ${link("first-load", "Your first load")}.`, `Problems or ideas: ${link("feedback", "Feedback")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "screen").html,
    ],
  });
};
