import { ask, did, doIt, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 9.1: the week's race against three rivals (ui/panels/Intel.tsx RivalCard, rivals.ts) and the three races on Ranks
 * (ui/panels/Ranks.tsx). The do: the player picks or swaps a rival (did.rival: Intel's rivals, kept in this browser).
 */
export const RIVALS_AND_RANKS = lesson({
  id: "rivals-and-ranks",
  course: "world",
  title: "Rivals and ranks",
  aim: "Race three rivals week by week, pick your own, and read your place on Ranks.",
  minutes: 5,
  wiki: "rivals-and-ranks",
  steps: [
    say("Everyone hauls in one world here, and every company can see how the others do, up to a point. Two screens turn that into a race: three rivals on Intel, a week at a time, and your place on Ranks, against everyone. Neither changes a rule or a rate. They're for knowing where you stand, and for bragging.", { mood: "wave" }),
    say("The week runs Monday to Sunday on three figures: loads delivered, Miles earned, and loads on time. Each goes to whoever has more; the week goes to whoever wins more of the three. A tie counts for nobody. A line under the figures says what it takes to win by Sunday.", {
      picture: worked(
        [
          { label: "Loads", value: "You, 6 to 5", tone: "good" },
          { label: "Miles", value: "Them", tone: "bad" },
          { label: "On time", value: "Tied, 5 each", tone: "plain" },
        ],
        { label: "The week", value: "Level", tone: "accent" },
        "One won, one lost, one tied",
      ),
    }),
    say((x) =>
      x.cfg.population.humansOnly.enabled
        ? "Your three start as one carrier from your city, or the nearest city with one, then the carriers closest to you in size. In a young world with fewer carriers than that, you start with the ones there are."
        : "Your three start as one carrier from your city, or the nearest city with one, then the carriers closest to you in size. Between a person's company and one the game runs of about the same size, the person's comes first.",
    ),
    show(["intel.swap", "intel.swapClosed"], "Here's a rival's card on Intel, with its week and its past weeks as W, L and –. Swap offers others close to your size, or Find any carrier by name. A rival that closes its doors says so, and you swap it out.", {
      open: go.more("intel"),
      notHere: "This would be your rivals, at the top of Intel. Intel opens once your first load is booked or bid on. Book one, and take this step again.",
      mood: "point",
    }),
    show("intel.makeRival", "On any carrier's page, Make it a rival adds it to your three. With three already, it asks which one it replaces.", {
      open: go.to("intel.makeRival"),
      notHere: "This would be Make it a rival, on another carrier's page on Intel. Intel opens once your first load is booked or bid on. The button needs a carrier that isn't among your three yet.",
    }),
    doIt("Pick a rival yourself: press Swap on one of your three and choose another, or Make it a rival on a carrier's page. It costs nothing, and they won't know. Your choice is kept in this browser.", {
      target: ["intel.swap", "intel.swapClosed", "intel.makeRival"],
      open: go.more("intel"),
      done: did.rival(),
      doneSay: "Done: a new name in the race. May it be close, and may you win the close ones.",
      showMe: {
        say: "This is Swap, on a rival's card. It opens a short list of carriers close to your size, and a box to find any by name. Picking one changes your rivals, and nothing else.",
        target: ["intel.swap", "intel.swapClosed"],
        notHere: "Swap sits on a rival's card at the top of Intel, which opens once your first load is booked or bid on.",
      },
    }),
    show("ranks.race", "Ranks places you among every carrier in one of three races: Miles, Fleet (trucks, parked ones too) and Last month (what a company kept). Each shows your place, the companies ahead and behind, and what it takes to pass the next one.", {
      open: go.to("ranks.race"),
      notHere: "This would be Ranks, under More, with its three races. Ranks opens once your first load is booked or bid on. Take this step again then.",
    }),
    ask("Which race tells you most about how a company is really doing?", [
      right("Last month: what it kept.", "Right. Miles and trucks can be bought with losses; what a company kept after its costs can't. A brokerage isn't in the carriers' races, by the way."),
      wrong("Fleet: the most trucks.", "A company can run thirty trucks at a loss. Fleet tells you size, not health."),
      wrong("Miles: the most miles.", "Miles show how much a company hauls, not whether it pays. Last month is the honest one."),
    ]),
    say("That's the race. A close one teaches more than a rout, so keep rivals near your size. And whatever Ranks says on Sunday, every load you take to win the week still has to pay on its own.", { mood: "laugh" }),
  ],
});
