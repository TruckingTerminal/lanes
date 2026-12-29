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
    summary: "Every part of the game screen, including the top bar, the map, the four tabs, Julia and What now?, the help lines, how to go back, the confirm card and the figures that explain themselves.",
    level: "game",
    body: [
      p(`LANES puts a lot of trucking on one screen. The good news is that it uses the same few pieces everywhere, and every button tells you what it does before you press it. Learn the pieces on this page once, and the rest of the game is just reading.`),
      fromZero(
        [
          p(`A real dispatcher works from a few screens at once: a map of where the trucks are, a load board, a list of what each truck is doing, and the money. LANES puts those on one screen, with a tab for each.`),
        ],
        "A dispatcher's desk",
      ),
      h2("Two layouts, one game"),
      list([
        `<b>On a laptop</b> the map fills the window under the top bar. The console sits over the right side of the map, with the tabs on top and the screen you picked under them. A news strip runs along the bottom of the map.`,
        `<b>On a phone</b> the map fills the screen behind everything. The screen you picked opens in a sheet over the map, with the tabs at the bottom. Drag the sheet's handle up or down, and it settles at the nearest stop. Tap the handle to fold or unfold the sheet.`,
      ]),
      p(`You get everything on both. If a phone doesn't have room for a detail, it's in a sheet you can open.`),
      h2("The top bar"),
      table(
        ["Piece", "What it shows", "What a tap does"],
        [
          ["The clock", "The game's weekday, date and time.", "Nothing. It's just for reading."],
          ["Cash", "Your company's FD right now. It turns red below zero.", "Nothing. The Money tab has the details."],
          ["The cost chip", `It shows up under your cash when money goes out, like "−41 FD · settlement fee". Several bills can be combined into one line.`, "Opens Money, where you can see every line."],
          ["Needs you", "A red number that counts what's waiting on you, like a truck with nothing to do, a decision or a bill.", "If there's one thing, it opens the place where you take care of it. If there are several, you get a short list with a button on each row."],
          ["Speeds", "Paused and the four speeds. You only see these in a test world.", "Sets the speed. You can also press Space to pause."],
          ["The company chip", "Which of your companies you're looking at. You only see it once you have two, a carrier and a brokerage.", "Switches to the other company. The one you leave keeps working."],
          ["≡, the menu", "Three bars, which turn into an X while the menu is open.", "The title screen, full screen, motion, sound, the CB radio and a note to the team."],
        ],
      ),
      p(`The figure in the cost chip above is just an example. Yours will show your own bills.`),
      julia(`Watch your cash every day, the way my grandmother watched the samovar. Trust, but verify. Mostly verify.`),
      h2("The map"),
      list([
        // Page batch P85a, item 12: population.humansOnly, as the Guide's map line says it (guide/start.ts).
        `<b>Every hub and every truck.</b> ${cfg.population.humansOnly?.enabled === true ? "You'll see yours and other players' (and in a test world, the stand-ins' too)" : "You'll see your trucks, other players' trucks and the trucks of the game's own companies"}. The lanes between cities follow the real roads.`,
        `<b>Move it.</b> You can drag, pinch or use the mouse wheel. The + and − keys zoom, 0 shows the whole country, and F goes full screen.`,
        `<b>Tap a city</b> to open its page over the map: you'll see the loads going out, the figures for its market and who's based there, and you can send your truck there empty.`,
        `<b>The Markets view</b> colors every city by what its market pays for the kind of trailer your truck has. K turns it on and off.`,
        `<b>Follow</b> puts the map back on your truck and keeps it there as it drives.`,
      ]),
      h2("The four tabs", "the-four-tabs"),
      table(
        ["Tab", "What's on it"],
        [
          ["Truck", "Your trucks, with where each one is, what it's doing, its driver's hours and its next three days. Your dispatcher's card with its rules is here too, and so is the Today list of what just happened."],
          ["Loads", `The ${term("load-board", "load board")}: it lists every open load your truck can reach, as cards or a table. ${link("load-board", "The load board")} covers it all.`],
          ["Money", "Cash, what's owed to you and when, this week's costs, this week's three goals and the next truck."],
          ["More", `The back office, with a tile for every other screen.`],
        ],
      ),
      p(`Until you book a load or bid on one, you can only open Truck and Loads. Money, More and the rest are locked, with a short line that tells you why. As soon as you do, they open.`),
      h3("More, the back office"),
      p(`${term("more", "More")} is a wall of tiles, one for each screen. Every tile has a picture, a name and one line of live figures. You'll find Julia, Help, Company, Ranks, Intel, Standing, Staff, Dealer, Rates, Finance, Economy, Business, Brokerage, the Logbook and the Back Lot. If a tile is lit up, something is waiting for you there. If it's dim, it isn't open yet, and it tells you when it will be. Under the tiles are three more things to explore: the latest lines from the CB radio, the news, and a list of every city. ${link("the-unlock-ladder", "The unlock ladder")} shows the order the screens open in.`),
      h2("Julia and What now?", "julia-and-what-now"),
      p(`${term("julia", "Julia")} runs operations for you, meaning she gives the advice and you do the work. She has a slim strip at the top of every screen. It has her face, the start of what she has to say, an arrow that opens the rest, and a button that says <b>${term("what-now", "What now?")}</b>.`),
      list([
        `<b>Her line</b> tells you what's new and what's worth noticing. Open it to read the whole thing and see any buttons it has.`,
        `<b>What now?</b> gives you one thing to do, one reason based on your company's own figures, and one button that takes you there. You can also press the ? key. If there's an amber dot on the button, something more urgent than your current lesson is waiting.`,
        `<b>Her page</b>, under More, has the lesson you're on, every lesson, and your company's story so far. Its Quiet switch turns off her comments on tabs and cards in this browser. You still get her walkthrough steps and What now?.`,
        `<b>When you've been away for a long time</b>, her line on the Truck tab opens as a return card. It tells you where your trucks are and why, what happened while you were gone, and the first thing What now? suggests you do. It goes away when you act on it, press OK or leave the tab.`,
      ]),
      h2("A line on every button"),
      p(`Every button and control has one line from Julia that tells you what it does. You'll see it:`),
      list([
        `when you hold the mouse over the control for a moment,`,
        `when you move to the control with the keyboard,`,
        `when you press and hold on a touch screen.`,
      ]),
      p(`The line never covers the button it's about. If you can't use a control right now, the line tells you why. If you're ever not sure what a button will do, hold your finger on it.`),
      h2("Always a way back"),
      list([
        `Every screen you go into has a <b>Back</b> button at the top left that says where it takes you.`,
        `Every sheet that opens over the screen has a <b>Close</b> button in the same spot.`,
        `<b>Esc</b> on a keyboard closes the help line first, then whatever is open on top, one thing at a time.`,
      ]),
      p(`Going back never undoes anything you did. It only changes the screen you're on. If you use a keyboard, you land back on whatever opened the screen, so you don't lose your place.`),
      h2("The confirm card"),
      p(`Some things can't be undone, like buying a truck, hiring a driver or scrapping a worn-out tractor. Before you do one of those, or spend more than ${pct(confirmShare)} of your cash on anything, a card comes up from the bottom of the screen. It tells you four things:`),
      steps([`What it costs.`, `How much cash you'll have left, next to the cushion you'd want to keep.`, `What it does.`, `The one risk you should know about.`]),
      p(`Under those lines are two buttons. <b>Not now</b> closes the card and changes nothing, and the other one goes ahead. The card ignores the tap that opened it, so you can't confirm by accident with a quick double tap.`),
      p(`Buttons that put a truck to work, like Book now on a load, use a simpler check. The first tap replaces the button with a short row that tells you what will happen, and the button in that row goes ahead. To close the row without doing anything, tap Cancel, press Esc or tap any other button.`),
      flow(
        [
          { label: "Press", sub: "Buy a truck" },
          { label: "Confirm card", sub: "four lines", via: "rises", tone: "sun" },
          { label: "Done", sub: "or Not now", via: "you choose", tone: "good" },
        ],
        { caption: "The game asks you once before anything that can't be undone." },
      ),
      h2("Figures that explain themselves"),
      p(`You can tap any figure with a dotted underline. That opens an ${term("explain-sheet", "explain sheet")}, which tells you what the figure is, how it's worked out from your company's own numbers and what moves it. At the bottom it suggests a next step, with What now? right under that. The sheet never covers the figure you tapped. There are no jokes on explain sheets. Julia knows when to be serious.`),
      h2("Today, the ticker and the toasts"),
      list([
        `<b>Today</b>, on the Truck tab, lists what just happened at your company, like loads won and delivered, breakdowns, inspections and staff news.`,
        `<b>The ticker</b> scrolls the same news along the bottom of the map on a laptop.`,
        `<b>Toasts</b> are short messages that pop up under the top bar for a moment. You'll see two at most, with the newest on top.`,
      ]),
      h2("Help, and this wiki"),
      p(`Help is under More. It opens with a search box and eight picture cards for the things players want to do most, from winning a load to reading the market. Each card gives you one screen of steps, with your own figures next to them and a button that takes you to each place. You can unfold the full rules under each card, and every page of the in-game guide is one tap away. This wiki goes further. It explains the trucking behind the game and covers every system in depth.`),
      h2("Keys at a glance"),
      table(
        ["Key", "What it does"],
        [
          ["T / L / M / O", "Open the Truck, Loads, Money or More tab (on a laptop each tab shows its letter)"],
          ["+ / − / 0", "Zoom the map in or out, or show the whole map"],
          ["F", "Full screen"],
          ["K", "The Markets view on or off"],
          ["?", "Ask What now?"],
          ["Esc", "Close the help line, then whatever is open on top"],
          ["Space", "Pause, or play again (test worlds only)"],
          ["1–4", "Pick a speed (test worlds only)"],
        ],
      ),
      inLanes({ screen: "Any screen", control: "a long press, or a hover" }, [
        p(`The fastest way to learn the screen is to press and hold everything. The line tells you what a control does before anything happens. Bids are decided at ${clock(r1)} and ${clock(r2)} game time, so you usually have time to look around before the next round.`),
      ]),
      h2("Settings in the menu"),
      table(
        ["Setting", "Choices"],
        [
          ["Motion", "Full (everything moves), Calm (quick fades, and nothing loops) or Still (nothing moves, and changes happen right away)."],
          ["Sound", "Off, Low or On. If your phone can vibrate, a few sounds come with a short buzz."],
          ["CB radio", "Off or On. This is truckers chatting over the map about what just happened on the road."],
          ["Full screen", "Fills the screen with the game. F does it too."],
          ["Report", "A short form to tell the team about a bug or an idea. It also sends a few details, like the day, your company and the screen you're on, so the team can find the problem. The form lists them all."],
        ],
      ),
      h3("Your company's name, top left"),
      p(`Tap your company's name to open its page, with your record, your trophies and the rules you have to follow. If your authority to haul is ever paused or taken away, you'll see a warning in that spot until it's fixed. Tap the warning to open Company, which tells you why it happened and what comes next.`),
      h2("Common mistakes"),
      list([
        `<b>Missing the red count.</b> Needs you is where trouble shows up first. Clear it every day.`,
        `<b>Ignoring What now?.</b> It's not always right, but it always looks at your company's real figures.`,
        `<b>Pressing through the confirm card.</b> Those four lines are there because you can't undo it.`,
        `<b>Hunting for a locked screen before the first load.</b> Book a load or bid on one, and they'll open.`,
      ]),
      julia(`If a button confuses you, lean on it. Gently. It will explain itself before it does anything.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("worlds", "The live world and test worlds")}.`, `Next: ${link("home-hub", "Choosing your home")} and ${link("first-load", "Your first load")}.`, `Problems or ideas: ${link("feedback", "Feedback")}.`]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "screen").html,
    ],
  });
};
