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
  aim: "Read any company's record on Intel, know what others see of yours, and what only you see.",
  minutes: 4,
  wiki: "intel",
  steps: [
    say("Intel is the screen for looking at other companies. Every company sees every other the same way, and sees itself the way the others do. It shows size, standing and record. It never shows money in the bank. Nosy, but polite.", {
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
    show("intel.open", "Every company is a row: its name, its home, its size. Press one and its page opens: who it is, what it runs, how it has grown, and how reliable it is, with its safety rating, insurance band and credit band, A best to E worst.", {
      open: go.to("intel.open"),
      notHere: "This would be Intel's list of every company. Intel opens once your first load is booked or bid on. Book one, and take this step again.",
      mood: "point",
    }),
    say("Money shows only as last month's record: what came in, the loads and the share on time. A company whose first month hasn't closed has none yet. Before you haul for a broker, its page gives its credit band, whether it's bonded (money staked to back its payments) and how long it has held its authority, its licence to trade."),
    show("intel.lost", (x) => `Lost loads lists the cities where shippers lost the most loads this week: loads nobody booked before their pickup closed${lostFreightLifts(x.cfg) ? ", and how much that lifted the rates posted there next" : ""}. A city losing freight is a city short of trucks.${lostFreightLifts(x.cfg) ? "" : " It pays by what's waiting there now, though; loads already gone stop counting."}`, {
      open: go.to("intel.lost"),
      notHere: "This would be Intel's Lost loads: the cities where loads sat until nobody took them. There are none lately, or Intel isn't open yet: it opens once your first load is booked or bid on.",
    }),
    say("How others see you, a link on Intel, opens your own page as anyone else gets it, with a few lines only you see. If a safety alert or an insurance surcharge is on your record, the trade can read it. Run the company accordingly."),
    show("company.trophy", "Your Company screen has a trophy wall. Press a trophy to see what it asks and how far along you are. It pays nothing; the glow is the prize.", {
      open: go.to("company.trophy"),
      notHere: "This would be your trophy wall, on the Company screen. Company opens once your first load is booked or bid on; take this step again then.",
    }),
    show("company.fold.worth", "Net worth: everything you own, less everything you owe. Only you see this one; Intel never shows it to anyone.", {
      open: go.to("company.fold.worth"),
      notHere: "This would be your net worth, in a fold on the Company screen. Company opens once your first load is booked or bid on.",
    }),
    ask("A broker you've never hauled for posts a load. What can Intel tell you about it?", [
      right("Its credit band, whether it's bonded, and its authority's age.", "Right. Those are on its page for anyone to read, and they're what a careful carrier checks first."),
      wrong("How much cash it has.", "Nobody sees anyone's cash: not yours, not theirs. Its credit band is the honest stand-in."),
      wrong("What it bid on other loads.", "Bids stay private, everyone's. Intel shows records, never plans."),
    ]),
    say("That's Intel: a fair look at everyone, the same look everyone gets at you. Keep your on-time share high and your safety record clean, and your page does the selling for you.", { mood: "laugh" }),
  ],
});
