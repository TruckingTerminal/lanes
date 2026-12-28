import type { EconomyConfig } from "@lanes/config";
import { CAPTION, CONFIRM, FIGURE_ACT, LOGIN, NEEDS, NOW, ROLLING } from "../../../copy.js";
import { MENUS } from "../../../copy-menus.js";
import { PENDING } from "../../../copy-pending.js";
import { article, h2, h3, inLanes, julia, link, list, num, p, table, term, type Html } from "../../kit.js";
import { controls, said, screenFirst, screenIntro, ui } from "../../w6b-shared.js";

/**
 * R8, the frame around every screen: the title screen and its states (help keys title.*; the owner-only "open the live
 * world" is not for players), watching, the top bar, the nav tabs, the map, the menu (TopBar.tsx menuRows), the sheets
 * that ask and explain, Julia's caption, and the keys (main.tsx keydown; Rack.tsx NAV_KEYS; Shell.tsx the handle).
 * The test speeds' names are the page's (state.ts SPEEDS); the live pace is config time.realHoursPerGameDayLive.
 */
export default (cfg: EconomyConfig) => {
  const liveHours = cfg.time.realHoursPerGameDayLive;
  const speeds: [Html, string][] = [
    [said("Pause", "ui/TopBar.tsx"), "top.speed.pause"],
    [said("Live pace", "state.ts"), "top.speed.live"],
    [said("Day a minute", "state.ts"), "top.speed.minute"],
    [said("Day in 6 s", "state.ts"), "top.speed.six"],
    [said("Day in 2 s", "state.ts"), "top.speed.two"],
  ];

  return article({
    id: "screens-shell",
    section: "reference",
    title: "The frame: title, top bar, menu, map and keys",
    summary: "Every part of the screen that stays put while the tabs change: the title screen, the top bar, the tabs, the map, the menu, the sheets that ask before acting, Julia's caption and the keyboard.",
    level: "reference",
    body: [
      p(
        `LANES is one screen with a map behind everything. A panel holds the tab you're on; a bar across the top holds your company and the clock; a menu holds the settings. This page goes through the parts that are always there. The tabs themselves have their own pages: ${link("screens-truck")}, ${link("screens-loads")}, ${link("screens-money")} and ${link("screens-more")}. Every line in the tables below is the one the game shows when you hover a control, focus it with the keyboard or press and hold it on a touch screen.`,
      ),
      h2("The title screen"),
      screenIntro("title"),
      p(
        "The title screen's big button changes with your situation. If you have a company, it reads Continue with your company's name and the game date, and takes you back to it; if not, it reads Enter the world. While the page reaches the world it says Connecting…, and if it can't, it offers to try again. If the world is moving to new rules, it says an update is in progress and asks you to reload in a little while.",
      ),
      p(
        "On the test page, where test worlds live, the same button continues your test world or starts a new one. Starting a new one while you have one asks first, because it replaces the old.",
      ),
      controls([
        [`${said("Continue", "copy.ts")}, with your company's name and the game's date`, "title.continue"],
        [ui(LOGIN.enter), "title.enter"],
        [ui(LOGIN.unreachable), "title.retry"],
        [ui(LOGIN.connecting), "title.connecting"],
        [ui(LOGIN.notOpen), "title.notOpen"],
        [ui(LOGIN.update), "title.update"],
        [`${ui(LOGIN.newTest)}, on the test page`, "title.newTest"],
        [`${ui(LOGIN.newTest)}, on the test page with a test world already there`, "title.newTestAsk", "your test company"],
        [ui(LOGIN.replace), "title.replace", "your test company"],
        [ui(LOGIN.keep), "title.keep", "your test company"],
        [`the full-screen mark, labelled ${ui(LOGIN.fullScreen)}`, "title.fullScreen"],
      ]),
      p(
        `Starting a company in either world leads to choosing your home city and naming your company; ${link("home-hub")} covers both. The difference between the worlds is in ${link("worlds")}.`,
      ),
      h3("Watching"),
      screenIntro("watch"),
      p(
        "A company runs in one tab at a time. If yours is open in another tab or on another device, this one watches, and one button moves the company here.",
      ),
      controls([[said("Play here instead", "ui/Rack.tsx"), "watch.takeover"]]),
      h2("The top bar"),
      p(
        "Across the top: your company's name, which opens Company; a list of what needs you, when anything does; a small chip when money has just gone out; Julia's What now? chip; the clock; and the menu button. If you own both a carrier and a brokerage, the name opens a switch between them. In a test world the clock carries the speed control.",
      ),
      controls([
        ["your company's name, on a laptop", "top.company", "your company"],
        [`the dot counting what ${ui(NEEDS.title)}`, "top.needs"],
        ["a row in its list", "top.needLine"],
        ["the chip with what just came out of your cash", "top.costChip"],
        ["the switch between your two companies, with a brokerage", "top.switch"],
        [ui(NOW.chip), "now.chip"],
      ]),
      h3("Speeds, in a test world"),
      p(
        `The live world never pauses and never speeds up: a game day takes ${num(liveHours)} real hours, for everyone. A test world is yours, so its clock has five settings. ${link("game-time")} explains the clock.`,
      ),
      controls(speeds.map(([label, key]) => [label, key, label.replace(/<[^>]+>/g, "")] as [string, string, string])),
      h2("The tabs"),
      p(
        `Four tabs sit along the panel: Truck, Loads, Money and More. Truck becomes Trucks once you run a second one. Until your first load is booked, only Truck and Loads open, with Staff and More open too if a truck has no driver, so the board gets your full attention. A brokerage has its own tabs: Book, Carriers, Money and More. ${link("the-screen")} walks through them for a newcomer.`,
      ),
      controls([
        [said("Truck", "tabs.ts"), "nav.fleet", "Truck"],
        [said("Loads", "tabs.ts"), "nav.loads", "Loads"],
        [said("Money", "tabs.ts"), "nav.money", "Money"],
        [said("More", "tabs.ts"), "nav.more", "More"],
        [`${said("Book", "tabs.ts")}, on a brokerage`, "nav.book", "Book"],
        [`${said("Carriers", "tabs.ts")}, on a brokerage`, "nav.carriers", "Carriers"],
        ["a locked tab", "nav.locked", "Money"],
      ]),
      h2("The map and the panel"),
      p(
        `The map is the whole country, painted, with your trucks on it. Drag to move it, pinch or scroll to zoom. A city opens its page when you press it. The ${term("market-lens", "Markets view")} colours every city by how its market treats your trailer type. The panel over the map can be dragged taller or shorter; notes from the game slide in at its edge and go again on their own.`,
      ),
      controls([
        [ui(ROLLING.follow), "map.follow"],
        [said("+", "ui/MapRegion.tsx"), "map.zoomIn"],
        [said("−", "ui/MapRegion.tsx"), "map.zoomOut"],
        [`${said("Fit", "ui/MapRegion.tsx")}, once you've zoomed in`, "map.fit"],
        [`${said("Markets", "ui/MapRegion.tsx")}, while the view is off`, "map.lensOn"],
        [`${said("Markets", "ui/MapRegion.tsx")}, while the view is on`, "map.lensOff"],
        ["the panel's handle", "shell.handle"],
        ["a note that pops up", "shell.toast"],
      ]),
      h2("The menu"),
      inLanes(
        { screen: "The top bar", control: "≡" },
        p("The menu holds the settings and a few ways out. The button turns to a cross while it's open."),
      ),
      controls([
        [said("Title screen", "ui/TopBar.tsx"), "menu.title"],
        [said("Full screen", "ui/TopBar.tsx"), "title.fullScreen"],
        [`${ui(MENUS.motionLabel)}: ${ui(MENUS.motionChoice.full)}`, "menu.motion.full"],
        [`${ui(MENUS.motionLabel)}: ${ui(MENUS.motionChoice.calm)}`, "menu.motion.calm"],
        [`${ui(MENUS.motionLabel)}: ${ui(MENUS.motionChoice.still)}`, "menu.motion.still"],
        [`${ui(MENUS.soundLabel)}: ${ui(MENUS.soundChoice.off)}`, "menu.sound.off"],
        [`${ui(MENUS.soundLabel)}: ${ui(MENUS.soundChoice.low)}`, "menu.sound.low"],
        [`${ui(MENUS.soundLabel)}: ${ui(MENUS.soundChoice.on)}`, "menu.sound.on"],
        [`${said("CB radio", "radio.ts")}: ${said("On", "radio.ts")}`, "menu.radio.on"],
        [`${said("CB radio", "radio.ts")}: ${said("Off", "radio.ts")}`, "menu.radio.off"],
        [said("Wiki", "ui/TopBar.tsx"), "menu.wiki"],
        [said("Report a bug or an idea", "ui/TopBar.tsx"), "menu.report"],
      ]),
      p(
        `Motion, sound and the radio are this browser's settings, not your company's: another device keeps its own. The radio is the ${term("cb-radio", "CB")} chatter drawn over the map from what just happened on the road; ${link("radio-and-news")} has more. ${link("feedback")} covers the report form.`,
      ),
      h2("Sheets that ask, and sheets that explain"),
      p(
        "Anything that spends money or commits a truck asks once first, on a card with the figures written out. Some ask in the row itself, with a second press. A figure you don't understand can be pressed: an explain sheet opens with how it's worked out and what moves it, from your own company's numbers.",
      ),
      controls([
        ["the go button on a card, which names what it does", "confirm.go", "Do it"],
        ["a go button in red, for what can't be undone", "confirm.goDanger", "Do it"],
        [ui(CONFIRM.cancel), "confirm.cancel"],
        ["the button's second press, when it asks again in a row", "twotap.go"],
        [ui(PENDING.sitConfirmCancel), "twotap.cancel"],
        ["a figure you can press", "explain.fig", "The figure"],
        [ui(FIGURE_ACT.ask), "explain.ask"],
        [said("Back", "ui/Back.tsx"), "back.back", "the screen before"],
        [said("Close", "ui/Back.tsx"), "back.close"],
      ]),
      p("Every screen past the four tabs has one Back or Close at its top left. Esc does the same."),
      h2("Julia's caption"),
      p(
        `Julia talks in a caption over the map: a lesson in your first days, a heads-up before a date that matters, a word when something big happens. Press the "?" beside any screen's title for her short note on that screen: what it is, what to do on it, and a first step if you're new. Her page under More keeps every lesson and your company's story. ${link("the-screen")} introduces her properly.`,
      ),
      controls([
        [`${ui(CAPTION.next)}, on her caption`, "cap.next"],
        [ui(CAPTION.hide), "cap.hide"],
        [`${ui(CAPTION.more)}, on her caption`, "cap.more"],
        [ui(CAPTION.quiet), "julia.quiet"],
        ["the question mark again, while her note on a screen is open", "helpq.close"],
        [said("More in the guide", "ui/HelpDoor.tsx"), "note.guide"],
      ]),
      p(`For the title screen her first-timer's line is: <i>${screenFirst("title")}</i>`),
      h2("Keys"),
      p("On a keyboard, these work anywhere a text box doesn't have the focus:"),
      table(
        ["Key", "What it does", "When"],
        [
          ["F", "Full screen on and off", "In the game"],
          ["+ or =", "Zoom the map in", "In the game"],
          ["- or _", "Zoom the map out", "In the game"],
          ["0", "Show the whole map", "In the game"],
          ["K", "The Markets view on and off", "With a company"],
          ["?", "Ask Julia What now?", "With a company"],
          ["T, L, M, O", "Open Truck, Loads, Money or More", "With a company"],
          ["Esc", "Close the topmost thing: a note, a sheet, a city's page, the menu; on an inner screen, go back", "Always"],
          ["Space", "Pause, or run at Day a minute", "A test world"],
          ["1 to 4", "Live pace, Day a minute, Day in 6 s, Day in 2 s", "A test world"],
          ["Enter or Space on the panel's handle", "Open or fold the panel", "Always"],
          ["Up and Down on the panel's handle", "Make the panel taller or shorter", "Always"],
        ],
      ),
      list([
        "Tab moves the focus from control to control; every button, row and card you can press can be reached this way, and each says its line when it has the focus.",
        "On a touch screen, press and hold a control to read its line without pressing it.",
      ]),
      julia(
        "Esc is the most useful key in the game. Whatever I've opened over your work, it puts away, one layer at a time. I don't take it personally.",
      ),
    ],
  });
};
