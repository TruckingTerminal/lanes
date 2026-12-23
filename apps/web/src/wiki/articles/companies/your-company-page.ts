import type { EconomyConfig } from "@lanes/config";
import { INTEL, MILESTONE } from "../../../copy.js";
import { PENDING } from "../../../copy-pending.js";
import { TROPHIES } from "../../../trophies.js";
import { article, h2, h3, inLanes, julia, link, list, p, table, term } from "../../kit.js";
import { controls, said, screenIntro, ui } from "../../w6b-shared.js";

/**
 * K3, your company's page, and the page others see. True to ui/panels/Company.tsx (the yard, the three figures, the
 * week's film, records, the trophy wall, the folds), trophies.ts (the sixteen, read from the world, paying nothing),
 * records.ts (the page's notes, read hourly from the world), replay.ts and ui/Replay.tsx (the film), ui/Postcard.tsx
 * (nothing leaves the device unless sent), trophymoment.ts and ui/HeroMoment.tsx (the moments), milestones.ts and
 * ui/Milestones.tsx (Your company so far), and ui/panels/Intel.tsx CompanyCard with copy.ts INTEL (what others see).
 */
export default (cfg: EconomyConfig) => {
  const reachWord = { week: "the first week", month: "the first month", season: "the first season", year: "the first year" } as const;
  const trophyRows = TROPHIES.map((t) => [`<b>${t.name}</b>`, t.line, reachWord[t.reach]]);
  // milestones.ts: the layers' days are noted with either ladder switch on.
  const ladder = cfg.unlockLadder.enabled || cfg.unlockLadder.beta.enabled;
  const milestoneNames = [
    `${PENDING.msOrderedName} (when your first truck of your own is ordered ahead)`,
    MILESTONE.ownTruck.name,
    MILESTONE.hiredWeek.name,
    `${MILESTONE.dispatcher.name} (or ${MILESTONE.dispatcher.nameTrucks}, when the third truck comes first)`,
    MILESTONE.monthClose.name,
    ...(ladder ? [MILESTONE.day28.name, MILESTONE.day91.name] : []),
    MILESTONE.firstBoom.name,
    MILESTONE.slump.name,
    MILESTONE.debt.name,
  ];

  return article({
    id: "your-company-page",
    section: "companies",
    title: "Your company's page",
    summary: "What the Company screen keeps about your company, from records and trophies to the week's film and postcards, and what other players see when they open your page.",
    level: "game",
    body: [
      p(
        "A trucking company is more than its cash. It has a record: loads hauled, loads late, the long run nobody else wanted, the month it finally made money. LANES keeps that record in two places. The Company screen is your office, where you see all of it. Your page under Intel is the shop window, where everyone else sees part of it.",
      ),
      h2("The Company screen"),
      inLanes({ screen: "More › Company" }, screenIntro("company")),
      h3("The yard and three figures"),
      p(
        "At the top is your yard: your company's name, your home city and how many days you've been in business, and a bay for each of your first six trucks. A truck out on the road leaves its bay empty with its number painted on the ground; one in the yard stands in it. Press a bay to open that truck on the Truck screen.",
      ),
      p(
        `Under the yard are three figures: loads delivered, the share of them on time, and your ${term("miles")} with your place among the world's carriers. Miles are the race's score; ${link("miles")} explains how a load earns them, and ${link("rivals-and-ranks")} how the race is run.`,
      ),
      h3("The week's film"),
      p(
        "Once the page has a few game hours of your company noted, a small picture shows your last seven days and what they kept you in FD. Press it and a short film plays on the map: every road your trucks took that week, drawn from what they really did. A tap skips to the end. The end stays as a picture you can watch again, keep as a postcard, or, where your browser can record, save as a short clip. On Calm motion it plays slower; on Still it opens on its end. The page keeps about five weeks of these notes.",
      ),
      h3("Records"),
      p(
        "The Records card keeps your bests, each with its lane or date and a postcard button:",
      ),
      list([
        "<b>Best load</b>: the one that paid most.",
        "<b>Longest haul</b>: the most loaded miles in one load.",
        "<b>Best day</b>: the game day your deliveries paid the most, with how many loads it took.",
        "<b>On time in a row</b>: your longest on-time streak, and whether it's still going.",
        "<b>Dearest mile</b>: the highest rate a mile you were paid.",
        "<b>Best month</b>: the month that kept you the most.",
      ]),
      p(
        "A record set in the last game day is marked New. Records start with your first delivery, and a single load holds every record at once, so until there is a second the card shows Best load alone (and Best month, once a month has closed in profit). A load's pay here is its rate times its miles; the game doesn't keep a load's profit after costs, so Best load is the best-paid load, not necessarily the best-earning one. If this page's notes began after your company did, the card says since when.",
      ),
      h3("The trophy wall"),
      p(
        `${term("trophy", "Trophies")} are things a trucker would brag about, from the first hour to the first year. There are ${TROPHIES.length}. Won ones show the day you won them; the rest are dimmed with a bar for how far along you are, and three are marked Next: the ones that usually come soonest, the furthest along first. Press one to see what it asks and how far you've got, and on a won one, a postcard button. Trophies pay nothing. They're there to be proud of.`,
      ),
      table(["Trophy", "What it asks", "Usually within reach by"], trophyRows),
      p(
        "When you win one, a note says its name and opens this screen if you press it. Each is said once per company on each device, and only if you won it in the last game day: in a test world at its fastest speeds, several can land at once, and the extras wait on the wall marked New rather than being announced late.",
      ),
      h3("The folds"),
      p(
        "Below the wall the screen folds away the rest of the office. Each opens with a press; Safety and Contracts open by themselves when something there needs you.",
      ),
      controls([
        [said("Reputation", "ui/panels/Company.tsx"), "company.fold.reputation"],
        [said("Safety and authority", "ui/panels/Company.tsx"), "company.fold.safety"],
        [said("Contracts", "ui/panels/Company.tsx"), "company.fold.contracts"],
        [said("Insurance", "ui/panels/Company.tsx"), "company.fold.insurance"],
        [said("Home market", "ui/panels/Company.tsx"), "company.fold.home"],
        [ui(INTEL.netWorth), "company.fold.worth"],
        [said("The market", "ui/panels/Company.tsx"), "company.fold.market"],
        [ui(INTEL.everyCompany), "company.intel"],
      ]),
      p(
        `Reputation is how shippers rate you (${link("reputation")}); Safety and authority holds your record and your road policy (${link("safety-record")}, ${link("how-you-run")}); Insurance shows the weekly premium, or "On the lessor's policy" while the lessor's starter truck is all you run (${link("insurance")}). Home market says how crowded your home city is: wide open, fair share, busy or crowded (${link("home-hub")}). Net worth is everything you own less what you owe, and nobody else ever sees it. Under the folds, a row leads to every company ranked by Miles.`,
      ),
      p("A brokerage's office is the same screen with a broker's figures: what it brokered, how much of it found a truck, its margin over the last month, its credit, its authority and its home city."),
      h2("Moments and postcards"),
      p(
        "A few events stop the screen for a moment. Buying a truck, whichever way it came, raises a painting over the screen; so do a new step of standing with a market's shippers and a brokerage reaching its next stage. A tap anywhere or OK puts it away. Nothing waits on it: what raised it has already happened. Bad news of the same size, like a truck taken back by a lender, gets a plain sheet instead, with a button to where you can act.",
      ),
      p(
        `A postcard is a picture of something worth showing: a record, a trophy, a month's report, the end of a film. Its button paints it, and then you keep it the ways your browser allows: send it through your device's share sheet, save it as a file, or copy it. ${term("postcard", "Postcards")} never leave your device unless you send them.`,
      ),
      controls([
        [said("Postcard", "ui/Postcard.tsx"), "pc.open"],
        [said("Send", "ui/Postcard.tsx"), "pc.share"],
        [said("Save picture", "ui/Postcard.tsx"), "pc.save", "Save picture"],
        [said("Copy picture", "ui/Postcard.tsx"), "pc.copy"],
        [`${said("Watch it", "ui/Replay.tsx")}, on a film`, "rp.watch"],
        [said("Clip", "ui/Replay.tsx"), "rp.clip"],
      ]),
      h3("Your company so far"),
      p(
        `Julia keeps a scrapbook on her page under More: your company's firsts, newest first, each with its date. Press one to read again what she said when it happened. The firsts she notes are: ${milestoneNames.join("; ")}. A few are announced ahead too, like the month's close and the first wages, so they don't come as a surprise.`,
      ),
      h2("Your page, as others see it"),
      inLanes({ screen: "More › Intel", control: "a company's row" }, screenIntro("intel.card")),
      p("Anyone can open your page from Intel, Ranks or a city's page. It shows:"),
      list([
        "<b>Who you are</b>: your company's face and name, Player, Carrier or Broker, and your home city.",
        "<b>What you run</b>: trucks, trailers by type and drivers, and how many facilities of each kind you own. Never their value.",
        "<b>How you've grown</b>: loads delivered each of the last eight weeks, and your trucks now against when they first saw you.",
        "<b>How reliable you are</b>: last month's revenue, loads and on-time share (or that it's your first month), your safety rating and open alerts, your insurance standing (clean, surcharged or heavily surcharged), for a carrier a credit band from A, the best, to E, and your authority's age and status.",
        "<b>Your Miles</b> this season and your rank, and how you did in past seasons.",
        "<b>Your other company</b>, if you own both a carrier and a brokerage: each page links to the other. Common ownership is public.",
        "<b>Your loads on the board</b>, if you post loads.",
      ]),
      p(
        "A carrier's page also sets its week beside the reader's. A reader can make you a rival from it, and you them; see " +
          link("intel") +
          ". Your cash, your net worth, your bids and your dispatcher's rules never show.",
      ),
      inLanes(
        { screen: "More › Intel", control: "How others see you" },
        p(
          "To check what you're showing, open your own page the way others get it. Your copy has a few lines only you see under it: your loan terms on your credit, your vetting with brokers, how far your premium sits over a clean record, and a link to your full books.",
        ),
      ),
      h2("What it means for you"),
      list([
        "Your page is your reference. On-time share, safety and credit are what a stranger reads first, and brokers deciding whom to trust read the same record.",
        "Records and trophies are bragging rights, not income. Chasing Long haul with a truck that should be running short lanes is a fine way to set a record and lose a week.",
        "Last month's line shows a bad month until the next month closes. Your safety rating, insurance standing and credit band move more slowly, so it takes a run of clean months to lift them.",
      ]),
      julia(
        `I keep a postcard of every first. Not to send, just to have. When a week goes badly I look at the first load and remember we didn't know what ${term("deadhead", "deadhead")} was then either.`,
        "proud",
      ),
      p(`Read next: ${link("intel")} for the companies around you, and ${link("rivals-and-ranks")} for the race.`),
    ],
  });
};
