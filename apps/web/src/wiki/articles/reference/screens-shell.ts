import type { EconomyConfig } from "@lanes/config";
import { CAPTION, CONFIRM, FIGURE_ACT, LOGIN, NEEDS, NOW, ROLLING } from "../../../copy.js";
import { MENUS } from "../../../copy-menus.js";
import { PENDING } from "../../../copy-pending.js";
import { PLAY, WIKI_SERVER } from "../../../copy-server.js";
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
        `LANES is one screen with a map behind everything. A panel shows the tab you're on, a bar across the top shows your company and the clock, and a menu has the settings. This page goes through the parts that are always there. Three of the tabs have their own pages: ${link("screens-truck")}, ${link("screens-loads")} and ${link("screens-more")}. For the Money tab, start with ${link("getting-paid")}. The descriptions in the tables below are the same ones the game shows when you hover over a control, move to it with the keyboard, or press and hold it on a touch screen.`,
      ),
      h2("The title screen"),
      screenIntro("title"),
      p(
        "The big button on the title screen changes with your situation. If you have a company, it says Continue, with your company's name and the game date, and takes you back to your company. If you don't, it says Enter the world. While the page connects to the world, the button says Connecting…, and if it can't connect, it offers to try again. If the page and the world are on different rules, it says an update is in progress and asks you to reload in a little while.",
      ),
      p(
        "On the test page, where test worlds live, the same button continues your test world or starts a new one. If you already have a test world, the game asks before it starts another, because the new one replaces the old one.",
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
        [`the full-screen mark, labeled ${ui(LOGIN.fullScreen)}`, "title.fullScreen"],
      ]),
      p(
        `When you start a company in either world, you choose your home city and name your company. ${link("home-hub")} covers both steps, and ${link("worlds")} explains the difference between the worlds.`,
      ),
      h3("Watching"),
      screenIntro("watch"),
      p(
        globalThis.__LANES_SERVER__ ? WIKI_SERVER.watching : "You can only run your company in one tab at a time. If it's open in another tab or on another device, this tab just watches. Press one button and your company moves here.",
      ),
      controls([globalThis.__LANES_SERVER__ ? [ui(PLAY.here), "server.here"] : [said("Play here instead", "ui/Rack.tsx"), "watch.takeover"]]),
      h2("The top bar"),
      p(
        "Across the top, you'll find your company's name, which opens Company. Next to it are a list of what needs you, when anything does, and a small chip when money has just gone out. You'll also see Julia's What now? chip, the clock and the menu button. If you own both a carrier and a brokerage, the name opens a switch between them. In a test world, the clock has the speed control too.",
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
        `The live world never pauses and never speeds up. A game day takes ${num(liveHours)} real hours for everyone. A test world is yours alone, so its clock has five settings. ${link("game-time")} explains the clock.`,
      ),
      controls(speeds.map(([label, key]) => [label, key, label.replace(/<[^>]+>/g, "")] as [string, string, string])),
      h2("The tabs"),
      p(
        `The panel has four tabs: Truck, Loads, Money and More. Truck becomes Trucks once you run a second one. Until you book or bid on your first load, only Truck and Loads are open, so you can focus on the board. If one of your trucks has no driver, More and Staff are open too. A brokerage has its own tabs: Book, Carriers, Money and More. If you're new, ${link("the-screen")} walks you through them.`,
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
        `The map is a painting of the whole country with your trucks on it. Drag to move it, and pinch or scroll to zoom. Press a city to open its page. The ${term("market-lens", "Markets view")} colors every city by how good its market is for your trailer type. You can drag the panel over the map to make it taller or shorter. Notes from the game slide in at its edge and go away on their own.`,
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
        p("The menu has the settings, the School, the wiki, the report form and the way back to the title screen. The button turns into an X while the menu is open."),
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
        `The motion, sound and radio settings belong to this browser, not to your company, so another device has its own. The radio is ${term("cb-radio", "CB")} chatter that shows up over the map, based on what just happened on the road. ${link("radio-and-news")} has more. ${link("feedback")} covers the report form.`,
      ),
      h2("Sheets that ask, and sheets that explain"),
      p(
        "Before anything spends money or commits a truck, the game asks you once, on a card that shows the figures. Some buttons ask right where they are, with a second press. If you don't understand a figure, press it. A sheet opens that explains how it's worked out and what changes it, using your own company's numbers.",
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
      p("Every screen beyond the four tabs has a Back or Close button at its top left. The Esc key does the same thing."),
      h2("Julia's caption"),
      p(
        `Julia talks to you in a caption over the map. She gives you lessons in your first days, a heads-up before a date that matters, and a word when something big happens. Press the "?" beside any screen's title for her short note on that screen. It tells you what the screen is, what to do there, and a first step if you're new. Her page under More keeps every lesson and your company's story. ${link("the-screen")} introduces her properly.`,
      ),
      controls([
        [`${ui(CAPTION.next)}, on her caption`, "cap.next"],
        [ui(CAPTION.hide), "cap.hide"],
        [`${ui(CAPTION.more)}, on her caption`, "cap.more"],
        [ui(CAPTION.quiet), "julia.quiet"],
        ["the question mark again, while her note on a screen is open", "helpq.close"],
        [said("More in the guide", "ui/HelpDoor.tsx"), "note.guide"],
      ]),
      p(`Here's what she tells first-timers on the title screen: <i>${screenFirst("title")}</i>`),
      h2("Keys"),
      p("These keys work any time you aren't typing in a text box:"),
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
          ["Esc", "Close whatever is on top: a note, a sheet, a city's page or the menu. On an inner screen, go back", "Always"],
          ["Space", "Pause, or run at Day a minute", "A test world"],
          ["1 to 4", "Live pace, Day a minute, Day in 6 s, Day in 2 s", "A test world"],
          ["Enter or Space on the panel's handle", "Open or close the panel", "Always"],
          ["Up and Down on the panel's handle", "Make the panel taller or shorter", "Always"],
        ],
      ),
      list([
        "Press Tab to move from one control to the next. You can reach every button, row and card this way, and each one shows its description when you land on it.",
        "On a touch screen, press and hold a control to read its description without using it.",
      ]),
      julia(
        "Esc is the most useful key in the game. It closes whatever I've put in front of you, one layer at a time. I don't take it personally.",
      ),
    ],
  });
};
