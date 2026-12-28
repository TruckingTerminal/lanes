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
  aim: "Open Rates, read where the money is and which markets are moving, and keep Markets on over the map.",
  minutes: 5,
  wiki: "reading-the-market",
  steps: [
    say("The board shows you loads. To decide where a truck should be next, you need the market: which cities are busy, which are crowded, which are warming up. Rates puts it on one screen, and the Markets button paints it on the map. Dispatchers who read it send trucks before they're empty, not after.", { mood: "wave" }),
    show("more.tile.rates", "Rates lives under More. It reads for one trailer at a time: the truck in view's, or your home's.", {
      open: go.to("more.tile.rates"),
      notHere: "This would be the Rates door, under More. Rates opens at your company's first delivery: you'll want to know what a rate is before you read a whole table of them. Take this step again after that one.",
      mood: "point",
    }),
    doIt("Your turn: open Rates, or press Markets on the map. Either way the map turns into a market map. Nothing is spent, and nothing changes but the view.", {
      target: ["more.tile.rates", "map.lensOn"],
      done: did.lensOn(),
      doneSay: "There it is. Warm cities are Hot, gold ones Fair, cool ones Slow, and your truck's three best picks carry the numbers 1, 2 and 3.",
      showMe: {
        say: "This is Markets, on the map. Pressed, it paints every city by what a day's work out of it pays: warm for Hot, gold for Fair, cool for Slow. Press it again and the map goes back to plain.",
        target: ["map.lensOn", "map.lensOff"],
        notHere: "Markets sits at the top of the map. The map is out of sight right now; close the sheet over it and it's there.",
      },
    }),
    show("rates.trailer", "Pick the trailer Rates reads for here. Up top, \"Where the money is\" names the three markets your truck does best to head for, within about a day's drive, ranked by profit a day with the empty run counted. For a free truck each has a Send button, priced before you confirm.", {
      open: go.to("rates.trailer"),
      notHere: "This would be the trailer choice on Rates, with \"Where the money is\" beneath it. Rates opens at your first delivery. Come back after that.",
    }),
    say("Under it, \"On the move\" lists markets heating up or cooling. Then \"Every market\", a table for the trailer. Each column answers one question before you send a truck anywhere.", {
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
    show("rates.row", "A row of Every market. Press a market's name and the map marks it, handy when you can't place a city by name. Read Posted beside Loads/truck: a fat rate with trucks piled up won't stay fat.", {
      open: go.to("rates.row"),
      notHere: "This would be a row of the Every market table on Rates. Rates opens at your first delivery. Take this step again after that.",
    }),
    show(["map.lensOn", "map.lensOff"], "Markets is on while Rates is open. Away from Rates, this button on the map pins it on, so it stays while you work on the board or your trucks. I keep it on while I plan; one glance says where the freight is and where everyone's parked.", {
      open: go.map(),
      notHere: "This would be Markets, at the top of the map. The map is out of sight right now. Close the sheet over it and it's there.",
    }),
    say("A routine that works. Before a truck delivers, open Rates for its trailer and read where the money is from where it'll be free. Check what's on the move nearby. Then tap the best pick's city on the map: is its board crowded, are trucks heading in, is its season turning?", { mood: "laugh" }),
    ask("Every market shows one city with the highest Posted rate, and a pile of trucks sitting there. What do you make of it?", [
      right("That rate won't last: too many trucks are chasing it.", "Right. Posted with Loads/truck beside it tells the real story. The hottest market cools as trucks arrive, often before yours does."),
      wrong("Send every truck there now.", "Everyone else had the same idea, which is why the trucks are piled up. Look for good pay with few trucks."),
      wrong("Posted is what I'll be paid there.", "Posted is the average Book now of the loads open right now. By the time you arrive, it may well have moved."),
    ]),
  ],
});
