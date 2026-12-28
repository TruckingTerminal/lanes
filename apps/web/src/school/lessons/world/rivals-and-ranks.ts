import { ask, did, doIt, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 9.1: the week's race against three rivals (ui/panels/Intel.tsx RivalCard, rivals.ts) and the three races on Ranks
 * (ui/panels/Ranks.tsx). The do: the player picks or swaps a rival (did.rival: Intel's rivals, kept in this browser).
 */
export const RIVALS_AND_RANKS = lesson({
  id: "rivals-and-ranks",
  course: "world",
  title: "Rivals and ranks",
  aim: "Race three rivals week by week, pick your own, and find your place on Ranks.",
  minutes: 5,
  wiki: "rivals-and-ranks",
  steps: [
    say("Everyone hauls in one world here, and every company can see how the others are doing, up to a point. Two screens turn that into a race: three rivals on Intel, one week at a time, and your place on Ranks, against everyone. Neither one changes a rule or a rate. They're for knowing where you stand, and bragging.", { mood: "wave" }),
    say("The week runs Monday to Sunday on three numbers: loads delivered, Miles earned, and loads on time. Whoever has more wins that one, and whoever wins more of the three takes the week. A tie counts for nobody. A line under the numbers says what it takes to win by Sunday.", {
      picture: worked(
        [
          { label: "Loads", value: "You, 6 to 5", tone: "good" },
          { label: "Miles", value: "Them", tone: "bad" },
          { label: "On time", value: "Tied, 5 each", tone: "plain" },
        ],
        { label: "The week", value: "Tied", tone: "accent" },
        "One won, one lost, one tied",
      ),
    }),
    say((x) =>
      x.cfg.population.humansOnly.enabled
        ? "You start with three rivals: one carrier from your city, or the nearest city that has one, and then the carriers closest to you in size. If the world is young and has fewer carriers than that, you start with the ones there are."
        : "You start with three rivals: one carrier from your city, or the nearest city that has one, and then the carriers closest to you in size. If a person's company and one the game runs are about the same size, the person's comes first.",
    ),
    show(["intel.swap", "intel.swapClosed"], "Here's a rival's card on Intel, with this week and past weeks as W, L and –. Swap offers other carriers close to your size, and Find any carrier lets you search by name. If a rival closes its doors, the card says so, and you can swap it out.", {
      open: go.more("intel"),
      notHere: "This would be your rivals, at the top of Intel. Intel opens once you book or bid on your first load. Do that, then take this step again.",
      mood: "point",
    }),
    show("intel.makeRival", "On any carrier's page, Make it a rival adds it to your three. If you already have three, it asks which one to replace.", {
      open: go.to("intel.makeRival"),
      notHere: "This would be Make it a rival, on another carrier's page on Intel. Intel opens once you book or bid on your first load. The button only shows for a carrier that isn't one of your three yet.",
    }),
    doIt("Pick a rival yourself. Press Swap on one of your three and choose another, or press Make it a rival on a carrier's page. It costs nothing, and they won't know. Your choice is saved in this browser.", {
      target: ["intel.swap", "intel.swapClosed", "intel.makeRival"],
      open: go.more("intel"),
      done: did.rival(),
      doneSay: "Done. There's a new name in the race. May it be close, and may you win the close ones.",
      showMe: {
        say: "This is Swap, on a rival's card. It opens a short list of carriers close to your size, and a box to find any carrier by name. Picking one changes your rivals and nothing else.",
        target: ["intel.swap", "intel.swapClosed"],
        notHere: "Swap is on a rival's card at the top of Intel, which opens once you book or bid on your first load.",
      },
    }),
    show("ranks.race", "Ranks shows your place among all the carriers in one of three races: Miles, Fleet (trucks, including parked ones) and Last month (what a company kept). Each one shows your place, the companies ahead of you and behind you, and what it takes to pass the next one.", {
      open: go.to("ranks.race"),
      notHere: "This would be Ranks, under More, with its three races. Ranks opens once you book or bid on your first load. Take this step again then.",
    }),
    ask("Which race tells you the most about how a company is really doing?", [
      right("Last month: what it kept.", "Right. A company can buy miles and trucks by losing money, but it can't buy what it kept after its costs. By the way, brokerages aren't in the carriers' races."),
      wrong("Fleet: the most trucks.", "A company can run thirty trucks at a loss. Fleet tells you size, not health."),
      wrong("Miles: the most miles.", "Miles show how much a company hauls, not whether it makes money. Last month is the honest one."),
    ]),
    say("That's the race. A close one teaches you more than a blowout, so pick rivals near your size. And whatever Ranks says on Sunday, every load you take to win the week still has to pay for itself.", { mood: "laugh" }),
  ],
});
