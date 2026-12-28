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
    `${PENDING.msOrderedName} (when you order your first truck, before it's handed over to you)`,
    MILESTONE.ownTruck.name,
    MILESTONE.hiredWeek.name,
    `${MILESTONE.dispatcher.name} (or ${MILESTONE.dispatcher.nameTrucks}, if you get a third truck before you hire a dispatcher)`,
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
        "A trucking company is more than its cash. It has a history: the loads it hauled, the ones that were late, the long run nobody else wanted, the month it finally made money. LANES keeps that history in two places. The Company screen is your office, where you see all of it. Your page under Intel is your front window, where everyone else sees part of it.",
      ),
      h2("The Company screen"),
      inLanes({ screen: "More › Company" }, screenIntro("company")),
      h3("The yard and three figures"),
      p(
        "At the top is your yard. It shows your company's name, your home city, how many days you've been in business, and a parking spot for each of your first six trucks. When a truck is out on the road, its spot is empty with its number painted on the ground. When it's in the yard, you see it parked there. Press a spot to open that truck on the Truck screen.",
      ),
      p(
        `Under the yard are three figures: how many loads you've delivered, what share of them were on time, and your ${term("miles")}, with your rank among the world's carriers. Miles are how the race is scored. ${link("miles")} explains how a load earns them, and ${link("rivals-and-ranks")} explains how the race works.`,
      ),
      h3("The week's film"),
      p(
        "After the page has kept notes on your company for a few game hours, you'll see a small picture of your last seven days and how much FD you kept. Press it and a short film plays on the map. It shows every road your trucks took that week, drawn from what they really did. Tap to skip to the end. The last frame stays up as a picture, and you can watch the film again, keep it as a postcard or, if your browser can record, save it as a short clip. With the motion setting on Calm, the film plays slower. On Still, it opens on the last frame. The page keeps about five weeks of these notes.",
      ),
      h3("Records"),
      p(
        "The Records card keeps your best results. Each one shows its lane or date and has a postcard button:",
      ),
      list([
        "<b>Best load</b>: the load that paid the most.",
        "<b>Longest haul</b>: the load with the most loaded miles.",
        "<b>Best day</b>: the game day when your deliveries paid the most, and how many loads it took.",
        "<b>On time in a row</b>: your longest on-time streak, and whether it's still going.",
        "<b>Best-paying mile</b>: the highest rate per mile you've been paid.",
        "<b>Best month</b>: the month when you kept the most money.",
      ]),
      p(
        "If you set a record in the last game day, it's marked New. Records start with your first delivery. One load by itself would hold every record at once, so until you deliver a second one, the card shows only Best load (plus Best month, if you've closed a month with a profit). A load's pay here is its rate times its miles. The game doesn't keep track of a load's profit after costs, so Best load is the one that paid the most, not necessarily the one that made you the most. If this page started keeping notes after your company was already running, the card says when they start.",
      ),
      h3("The trophy wall"),
      p(
        `${term("trophy", "Trophies")} are things a trucker would brag about, from your first hour to your first year. There are ${TROPHIES.length} of them. The ones you've won show the day you won them. The rest are dimmed, with a bar that shows how far along you are. Three of those are marked Next. They're the ones that usually come soonest, with the one you're closest to first. Press a trophy to see what it takes and how far you've gotten. If you've won it, you'll see a postcard button too. Trophies don't pay anything. They're just there to be proud of.`,
      ),
      table(["Trophy", "What it takes", "Usually within reach by"], trophyRows),
      p(
        "When you win one, you get a note with its name. Press the note to open this screen. You get it once per company on each device, and only if you won the trophy in the last game day. In a test world running at its fastest speeds, you can win several at once. When that happens, the extras go up on the wall marked New, and you don't get a late note about them.",
      ),
      h3("The sections", "the-folds"),
      p(
        "Below the wall is the rest of the office, in sections that stay closed until you press them. Safety and Contracts open by themselves when something in there needs you.",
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
        `Reputation is how shippers rate you (${link("reputation")}). Safety and authority has your record and your road policy (${link("safety-record")}, ${link("how-you-run")}). Insurance shows your weekly premium, or "On the lessor's policy" if the lessor's starter truck is the only one you run (${link("insurance")}). Home market tells you how crowded your home city is: wide open, fair share, busy or crowded (${link("home-hub")}). Net worth is everything you own minus what you owe, and nobody else ever sees it. Under these sections, one more row takes you to every company ranked by Miles.`,
      ),
      p("If you run a brokerage, its office is the same screen with a broker's figures: what it brokered, how much of that found a truck, its margin over the last month, its credit, its authority and its home city."),
      h2("Moments and postcards"),
      p(
        "A few events stop the screen for a moment. When you get a truck, whichever way you buy it, a painting comes up over the screen. The same thing happens when you move up a step with a market's shippers, or when your brokerage reaches its next stage. Tap anywhere or press OK to put it away. Nothing is waiting on you, because whatever caused it has already happened. Bad news that's just as big, like a lender taking back a truck, gets a plain sheet instead, with a button that takes you to where you can do something about it.",
      ),
      p(
        `A postcard is a picture of something worth showing off: a record, a trophy, a month's report or the end of a film. Press its button to make one, then keep it whichever way your browser allows. You can send it through your device's share sheet, save it as a file or copy it. ${term("postcard", "Postcards")} never leave your device unless you send them.`,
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
        `Julia keeps a scrapbook on her page under More. It has your company's firsts, newest first, each with its date. Press one to read what she said when it happened. The firsts she keeps are: ${milestoneNames.join("; ")}. She also tells you about a few of them ahead of time, like the month's close and the first wages, so they don't come as a surprise.`,
      ),
      h2("Your page, as others see it"),
      inLanes({ screen: "More › Intel", control: "a company's row" }, screenIntro("intel.card")),
      p("Anyone can open your page from Intel, Ranks or a city's page. Here's what it shows:"),
      list([
        "<b>Who you are</b>: your company's picture and name, its Player chip, whether you're a Carrier or a Broker, and your home city.",
        "<b>What you run</b>: your trucks, trailers by type and drivers, and how many facilities of each kind you own. It never shows what they're worth.",
        "<b>How you've grown</b>: how many loads you delivered in each of the last eight weeks, and how many trucks you have now compared to when they first saw you.",
        "<b>How reliable you are</b>: last month's revenue, loads and on-time share (or that it's your first month), your safety rating and open alerts, your insurance standing (clean, surcharged or heavily surcharged), your authority's age and status and, if you're a carrier, a credit band from A, the best, to E.",
        "<b>Your Miles</b> this season, your rank, and how you did in past seasons.",
        "<b>Your other company</b>, if you own both a carrier and a brokerage. Each page links to the other, because it's public when one owner has both.",
        "<b>Your loads on the board</b>, if you post loads.",
      ]),
      p(
        "If you're a carrier, other carriers who open your page also see your week next to theirs. They can make you a rival from there, and you can do the same to them. See " +
          link("intel") +
          ". Your page never shows your cash, your net worth, your bids or your dispatcher's rules.",
      ),
      inLanes(
        { screen: "More › Intel", control: "How others see you" },
        p(
          "To check what you're showing, open your own page the way other people see it. Your copy has a few extra lines under it that only you can see: the loan terms your credit gets you, how you do when brokers vet you, how much more you pay for insurance than a company with a clean record, and a link to your full books.",
        ),
      ),
      h2("What it means for you"),
      list([
        "Your page is your reference. A stranger looks at on-time share, safety and credit first, and brokers deciding who to trust read the same record.",
        "Records and trophies are bragging rights, not income. Chasing Long haul with a truck that should be running short lanes is a great way to set a record and lose a week.",
        "A bad month stays on your page until the next month closes. Your safety rating, insurance standing and credit band move more slowly, so it takes several clean months in a row to bring them up.",
      ]),
      julia(
        `I keep a postcard of every first. I don't send them. I just like to have them. When a week goes badly, I look at the first load and remember that we didn't know what ${term("deadhead", "deadhead")} was then either.`,
        "proud",
      ),
      p(`Read next: ${link("intel")} for the companies around you, and ${link("rivals-and-ranks")} for the race.`),
    ],
  });
};
