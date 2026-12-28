import { ask, did, doIt, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 2.6: read the whole market. The Rates screen (ui/panels/Rates), its tables, and the map's market view (marketlens.ts),
 * called by the word on its button, Markets.
 * No figure.
 */
export const RATES_AND_THE_LENS = lesson({
  id: "rates-and-the-lens",
  course: "market",
  title: "Rates and the Markets view",
  aim: "Open Rates, see where the money is and which markets are moving, and keep Markets on over the map.",
  minutes: 5,
  wiki: "reading-the-market",
  steps: [
    say("The board shows you loads. To decide where a truck should go next, you need to see the whole market: which cities are busy, crowded or heating up. Rates puts all of that on one screen, and the Markets button paints it on the map. Good dispatchers plan a truck's next move before it's empty, not after.", { mood: "wave" }),
    show("more.tile.rates", "Rates is under More. It covers one type of trailer at a time: the one on the truck you're looking at, or your home's.", {
      open: go.to("more.tile.rates"),
      notHere: "This would be the button for Rates, under More. Rates opens when your company makes its first delivery. You'll want to know what a rate is before you read a whole table of them. Come back to this step after that.",
      mood: "point",
    }),
    doIt("Your turn. Open Rates, or press Markets on the map. Either way, the map turns into a market map. You're not spending anything, and nothing changes but the view.", {
      target: ["more.tile.rates", "map.lensOn"],
      done: did.lensOn(),
      doneSay: "There it is. Warm-colored cities are Hot, gold ones are Fair, and cool ones are Slow. The numbers 1, 2 and 3 mark the best picks for your truck.",
      showMe: {
        say: "This is Markets, on the map. Press it, and every city gets a color for what a day's work out of it pays: warm for Hot, gold for Fair, cool for Slow. Press it again, and the map goes back to normal.",
        target: ["map.lensOn", "map.lensOff"],
        notHere: "Markets is at the top of the map. You can't see the map right now. Close the sheet that's covering it, and there it is.",
      },
    }),
    show("rates.trailer", "Pick the type of trailer you want to see rates for. Up top, \"Where the money is\" names the three best markets for your truck within about a day's drive, ranked by profit a day after the empty run. If the truck is free, each one has a Send button. You'll see the cost before you confirm.", {
      open: go.to("rates.trailer"),
      notHere: "This would be the trailer choice on Rates, with \"Where the money is\" below it. Rates opens when you make your first delivery. Come back after that.",
    }),
    say("Below that, \"On the move\" lists markets that are heating up or cooling off. Then there's \"Every market\", a table for the trailer you picked. Each column answers one question you should ask before you send a truck anywhere.", {
      picture: worked(
        [
          { label: "Loads/truck", value: "how crowded", tone: "plain" },
          { label: "Hot, Fair, Slow", value: "a day's pay, ranked", tone: "accent" },
          { label: "Out/in", value: "ships or consumes", tone: "plain" },
          { label: "Reload", value: "next load's ease", tone: "good" },
          { label: "Posted", value: "Book now, average", tone: "plain" },
        ],
        undefined,
        "Every market, column by column",
      ),
    }),
    show("rates.row", "This is one row of Every market. Press a market's name and the map marks it, which helps when you can't place a city by name. Check Posted against Loads/truck. If the rate is fat but trucks are piling up, it won't stay fat for long.", {
      open: go.to("rates.row"),
      notHere: "This would be a row of the Every market table on Rates. Rates opens when you make your first delivery. Come back to this step after that.",
    }),
    show(["map.lensOn", "map.lensOff"], "Markets is on while Rates is open. Once you've left Rates, press this button on the map to keep it on while you work on the board or your trucks. I leave it on while I plan. One look tells me where the freight is and where everyone's parked.", {
      open: go.map(),
      notHere: "This would be Markets, at the top of the map. You can't see the map right now. Close the sheet that's covering it, and there it is.",
    }),
    say("Here's a routine that works. Before a truck delivers, open Rates for its trailer and see where the money is from the city where it'll be free. Check what's on the move nearby. Then tap the best pick on the map. Is its board crowded? Are trucks heading in? Is its season about to change?", { mood: "laugh" }),
    ask("In Every market, one city has the highest Posted rate and a pile of trucks sitting there. What does that tell you?", [
      right("That rate won't last. Too many trucks are chasing it.", "Right. You need Posted and Loads/truck side by side to get the real story. The hottest market cools off as trucks show up, often before yours gets there."),
      wrong("I should send every truck there now.", "Everyone else had the same idea, and that's why the trucks are piling up. Look for good pay and few trucks."),
      wrong("Posted is what I'll get paid there.", "Posted is the average Book now on the loads that are open right now. By the time you get there, it may have moved."),
    ]),
  ],
});
