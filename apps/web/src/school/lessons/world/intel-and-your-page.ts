import { lostFreightLifts } from "../../../rateset.js";
import { ask, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 9.2: what any company can read of another on Intel (ui/panels/Intel.tsx: Every company, a company's page, Lost loads), and
 * your own Company screen's trophy wall and net worth (ui/panels/Company.tsx).
 */
export const INTEL_AND_YOUR_PAGE = lesson({
  id: "intel-and-your-page",
  course: "world",
  title: "Intel and your page",
  aim: "Read any company's record on Intel, and know what others see of yours and what only you see.",
  minutes: 4,
  wiki: "intel",
  steps: [
    say("Intel is the screen for looking at other companies. Every company sees the others the same way, and you see your own the way they do. It shows size, standing and record. It never shows money in the bank. Nosy, but polite.", {
      mood: "wave",
      picture: worked(
        [
          { label: "Trucks, trailers, drivers", value: "Shown", tone: "good" },
          { label: "Last month's record", value: "Shown", tone: "good" },
          { label: "Safety, insurance, credit", value: "Shown", tone: "good" },
          { label: "Cash, worth, loans", value: "Never", tone: "bad" },
        ],
        undefined,
        "What Intel shows of a company",
      ),
    }),
    show("intel.open", "Every company has a row with its name, its home and its size. Press one to open its page. It shows who they are, what they run, how they've grown and how reliable they are, with their safety rating, insurance band and credit band. A is the best and E is the worst.", {
      open: go.to("intel.open"),
      notHere: "This would be Intel's list of every company. Intel opens once you book or bid on your first load. Do that, then take this step again.",
      mood: "point",
    }),
    say("The only money shown is last month's record: what came in, the loads and the share on time. A new company has none until its first month closes. Before you haul for a broker, check its page for its credit band, whether it's bonded (money staked to back its payments) and how long it's had its authority (its license)."),
    show("intel.lost", (x) => `Lost loads lists the cities where shippers lost the most loads this week, meaning nobody booked them before their pickup closed${lostFreightLifts(x.cfg) ? ". It also shows how much that raised the rates posted there next" : ""}. A city that's losing freight is short on trucks.${lostFreightLifts(x.cfg) ? "" : " But it pays by what's waiting there now. Loads that are already gone don't count anymore."}`, {
      open: go.to("intel.lost"),
      notHere: "This would be Lost loads on Intel: the cities where loads sat and nobody took them. There haven't been any lately, or Intel isn't open yet. It opens once you book or bid on your first load.",
    }),
    say("How others see you, a link on Intel, opens your own page the way everyone else gets it, plus a few lines only you see. If a safety alert or an insurance surcharge is on your record, other companies can read it. Run your company with that in mind."),
    show("company.trophy", "Your Company screen has a trophy wall. Press a trophy to see what it takes and how far along you are. It doesn't pay anything. The glow is the prize.", {
      open: go.to("company.trophy"),
      notHere: "This would be your trophy wall, on the Company screen. Company opens once you book or bid on your first load. Take this step again then.",
    }),
    show("company.fold.worth", "Net worth is everything you own minus everything you owe. Only you see this one. Intel never shows it to anyone.", {
      open: go.to("company.fold.worth"),
      notHere: "This would be your net worth, in a section on the Company screen. Company opens once you book or bid on your first load.",
    }),
    ask("A broker you've never hauled for posts a load. What can Intel tell you about it?", [
      right("Its credit band, whether it's bonded, and how old its authority is.", "Right. Anyone can read those on its page, and a careful carrier checks them first."),
      wrong("How much cash it has.", "Nobody can see anyone's cash, yours or theirs. The credit band is the honest stand-in."),
      wrong("What it bid on other loads.", "Everyone's bids stay private. Intel shows records, never plans."),
    ]),
    say("That's Intel. You get a fair look at everyone, and everyone gets the same look at you. Keep your on-time share high and your safety record clean, and your page does the selling for you.", { mood: "laugh" }),
  ],
});
