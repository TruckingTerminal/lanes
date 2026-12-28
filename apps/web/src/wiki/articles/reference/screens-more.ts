import type { EconomyConfig } from "@lanes/config";
import { INTEL } from "../../../copy.js";
import { COMPANY, RIVALS } from "../../../copy-rivals.js";
import { FIXES } from "../../../copy-fixes.js";
import { OFFICE } from "../../../copy-office.js";
import { STAFF } from "../../../copy-staff.js";
import { WINDOWS } from "../../../copy-windows.js";
import { STANDING_UX } from "../../../copy-standing.js";
import { TIER_NAME } from "../../../format.js";
import { lostFreightLifts } from "../../../rateset.js";
import { article, fd, h2, h3, inLanes, julia, link, list, num, p, table, type Html } from "../../kit.js";
import { controls, lineOf, said, screenFirst, screenIntro, ui } from "../../w6b-shared.js";

/**
 * R7, every screen under More. True to ui/More.tsx and office.ts (the tiles and their order), tabs.ts (each tile's
 * teaser: what opens it; Dealer and Finance on firstTruckOpen; Economy at the first monthly report; Business and
 * Brokerage on their unlock layers; the Logbook at the token's launch; the Back Lot with a later beta, off while
 * robbery is), tutorial.ts (the first-load lock), and the panels: Company, Ranks, Intel, Standing, Staff, Dealer,
 * Business, Rates, Economy, Brokerage, Julia's page and Help. The control lines are the game's own (helplines.ts).
 */
export default (cfg: EconomyConfig) => {
  const L = cfg.unlockLadder;
  const ladderOn = L.enabled && L.beta.enabled;
  const layerWhen = (d: number) => (ladderOn ? `On day ${num(d)} of the beta` : "From the start");
  const tile = (name: Html, key: string, when: string): [string, string, string] => [name, lineOf(key), when];
  // The Dealer and Finance open on the first of these (tabs.ts firstTruckOpen); the last only with the ladder or its beta on.
  const firstTruckWin = L.enabled || L.beta.enabled;
  const d28 = L.layers.businesses.afterDays;
  const firstTruckWhen = `When you can afford your first truck of your own, when Julia's walkthrough gets to it, or at your second truck${
    firstTruckWin ? `. It also opens on day ${num(d28)} of the world if you started your company by day ${num(d28 + cfg.guide.milestoneWindowDays)}` : ""
  }`;
  const tiles = [
    tile(said("Company", "tabs.ts"), "more.tile.company", "Always"),
    tile(said("Ranks", "tabs.ts"), "more.tile.ranks", "Always"),
    tile(said("Intel", "tabs.ts"), "more.tile.intel", "Always"),
    tile(said("Standing", "tabs.ts"), "more.tile.standing", "Shows after your first on-time delivery for a shipper"),
    tile(said("Staff", "tabs.ts"), "more.tile.staff", "At your second truck, or as soon as a truck has no driver"),
    tile(said("Dealer", "tabs.ts"), "more.tile.market", firstTruckWhen),
    tile(said("Finance", "tabs.ts"), "more.tile.finance", "At the same time as the Dealer"),
    ...(cfg.businesses.enabled ? [tile(said("Business", "tabs.ts"), "more.tile.business", layerWhen(L.layers.businesses.afterDays))] : []),
    tile(said("Rates", "tabs.ts"), "more.tile.rates", "At your first delivery"),
    tile(said("Economy", "tabs.ts"), "more.tile.economy", `At the world's first monthly report, ${num(cfg.time.daysPerMonth)} days in`),
    ...(cfg.brokerage.enabled ? [tile(said("Brokerage", "tabs.ts"), "more.tile.brokerage", layerWhen(L.layers.brokerage.afterDays))] : []),
    tile(said("Julia", "tabs.ts"), "more.tile.iuliia", "Always"),
    tile(said("Help", "tabs.ts"), "more.tile.guide", "Always"),
    tile(said("Logbook", "tabs.ts"), "more.tile.logbook", "At the token's launch"),
    ...(cfg.robbery.enabled ? [] : [[said("Back Lot", "tabs.ts"), `Not in the game yet: its tile says it comes in a later beta. See ${link("the-back-lot")}.`, "A future season"] as [string, string, string]]),
  ];

  return article({
    id: "screens-more",
    section: "reference",
    title: "Every screen under More",
    summary: "What each tile under More opens, when it opens, and the main controls on each of those screens.",
    level: "reference",
    body: [
      p(
        `More is your back office. It has everything that isn't under Truck, Loads or Money, and each screen has its own tile. A tile that isn't open yet is dimmed and tells you when it opens. Press it to see what it will be. ${link("getting-paid")} covers the money you're owed on the Money tab, and ${link("credit-and-loans")} covers borrowing.`,
      ),
      h2("More itself"),
      screenIntro("more"),
      table(["Tile", "What it opens", "When it opens"], tiles),
      p(
        "Most tiles stay closed until you book or bid on your first load, so you can focus on the board. Once Staff, the Dealer and Finance open, they stay open, even if whatever opened them changes back. Below the tiles, More also has the latest lines from the CB radio, the world's news, and a list of every city with the loads leaving it now.",
      ),
      controls([
        ["a locked tile", "more.tileShut", "Ranks"],
        [`a tile under ${ui(OFFICE.comingSoon)}, with its name and when it opens`, "more.soon", "Economy"],
        [ui(OFFICE.radio), "more.radio"],
        [ui(OFFICE.news), "more.news"],
        [ui(OFFICE.cities), "more.cities"],
        [`the box marked ${ui(OFFICE.cityFilter)}`, "more.cityFind"],
        ["a city's row", "more.cityRow", "the city"],
        [said("Tell us what you'd want here", "ui/More.tsx"), "more.askIdea"],
      ]),
      h2("Company"),
      screenIntro("company"),
      p(`This is your office. It has your records, your trophies, the week's film and sections you can open for the details. ${link("your-company-page")} goes through all of it.`),
      h2("Ranks"),
      screenIntro("ranks"),
      p(
        `Ranks shows how every company is doing in the race. The table ranks them by Miles, and there are other races to look at too. You can see your place and the companies just ahead of you and behind you. When you pass one, you get a stamp that says so. ${link("rivals-and-ranks")} explains the races.`,
      ),
      controls([
        [`your row, marked ${said("You", "ui/panels/Ranks.tsx")}`, "ranks.you"],
        [`a race: ${said("Miles", "ui/panels/Ranks.tsx")}, ${said("Fleet", "ui/panels/Ranks.tsx")} or ${said("Last month", "ui/panels/Ranks.tsx")}`, "ranks.race", "Miles"],
        [said("Top ten", "ui/panels/Ranks.tsx"), "ranks.top"],
        [said("Every company", "ui/panels/Ranks.tsx"), "ranks.every"],
        [`${said("On to the next", "ui/panels/Ranks.tsx")}, once you pass one`, "ranks.onward"],
      ]),
      h2("Intel"),
      screenIntro("intel"),
      p(
        `Intel shows your three rivals this week, side by side with you. It also lists every other company in the world, and you can search and sort the list. Press any company to open its page. ${link("intel")} explains rivals and company pages, and ${link("who-else-is-out-there")} explains who the companies are.`,
      ),
      controls([
        ["a company to pick as a rival", "intel.pick", "a company"],
        [ui(RIVALS.swap), "intel.swap", "a rival"],
        [`the box marked ${ui(RIVALS.find)}`, "intel.findRival"],
        [`${said("Every company", "copy-rivals.ts")} and how many`, "intel.every"],
        [`the box marked ${ui(INTEL.find)}`, "intel.find"],
        [ui(INTEL.myHub), "intel.myHub"],
        [`the list of hubs, ${ui(INTEL.anyHub)} at its top`, "intel.hub"],
        [ui(INTEL.players), "intel.players"],
        [ui(INTEL.brokers), "intel.brokers"],
        [`the buttons after ${ui(INTEL.sortBy)}: ${[INTEL.sortMiles, INTEL.sortTrucks, INTEL.sortMonth].map(ui).join(", ")}`, "intel.sort", "Miles"],
        [ui(INTEL.clear), "intel.clear"],
        [ui(RIVALS.howOthers), "intel.howOthers"],
        [`${ui(COMPANY.makeRival)}, on a company's page`, "intel.makeRival"],
        [ui(INTEL.theirLoads), "intel.theirLoads", "the company"],
        [`${said("Same owner as", "copy.ts")} and the other company`, "intel.partner", "the other company"],
        [ui(INTEL.pastSeasons), "intel.past"],
        [`${said("Lost loads this week", "copy-rivals.ts")}, with the market and how many`, "intel.lost", WINDOWS.hubLostHelp(lostFreightLifts(cfg))],
        [ui(RIVALS.econFold), "intel.econ"],
      ]),
      h2("Standing"),
      screenIntro("standing"),
      p(
        `Every market you've hauled from has a shield. It shows which step you've reached on the ladder with that market's shippers. Each step opens perks there, like first calls on loads. ${link("standing")} explains the ladder.`,
      ),
      controls([
        ["a market's shield", "standing.cell", "a market"],
        ["a market with no shield yet", "standing.cellNone", "a market"],
        [`${said("Loads out of", "copy-standing.ts")} the market (with how many, when there are some)`, "standing.loadsOut", "a market"],
        ["a market's shield and its step, at the head of its ladder", "standing.ladder", "a market"],
        [ui(STANDING_UX.howFold), "standing.how"],
        [`${ui(STANDING_UX.callOpen)}, on a shipper's call`, "standing.callOpen", "a market"],
        [`${ui(STANDING_UX.callPass)}, on a shipper's call`, "standing.callPass", "a market"],
      ]),
      h2("Staff"),
      screenIntro("staff"),
      p(
        `Staff lists your people and the hiring hall. The hall has drivers, dispatchers and managers who are looking for work, and people at other companies who might move. Press a person to open their page.${cfg.labor.managers.enabled && cfg.labor.managers.roles ? ` Under ${STAFF.managers}, you'll see the best person for each role first. A growing fleet has to have an operations manager and a maintenance manager. The other roles are up to you: ${cfg.contracts.direct.enabled ? "a sales rep, who brings contract offers, " : ""}a security manager and a chief executive. Each card tells you what they do and what they're paid. The button under the cards shows the rest.` : ""} ${link("drivers")}, ${link("dispatchers")}, ${link("managers")} and ${link("hiring-and-keeping")} have the rules.`,
      ),
      controls([
        [ui(STAFF.drivers), "staff.role.driver"],
        [ui(STAFF.dispatchers), "staff.role.dispatcher"],
        [ui(STAFF.managers), "staff.role.manager"],
        [ui(STAFF.hireAway), "staff.role.poach"],
        [said("Hire", "ui/panels/Staff.tsx"), "staff.hire", "this person"],
        [ui(STAFF.terms), "staff.terms"],
        ["the pay box under it", "staff.offerPay"],
        [`${said("Offer", "ui/panels/Staff.tsx")} and the pay`, "staff.poach", "this person"],
        [`${said("Match", "ui/panels/Staff.tsx")}, when another company offers one of yours more`, "staff.match", "this person"],
        ["the pay box on one of your people", "staff.pay"],
        [said("Set pay", "ui/panels/Staff.tsx"), "staff.setPay"],
        [said("Drive it", "ui/panels/Staff.tsx"), "staff.drive"],
        [said("Co-drive", "ui/panels/Staff.tsx"), "staff.coDrive"],
        [ui(FIXES.sendByBus), "staff.send"],
        [said("Let go", "ui/panels/Staff.tsx"), "staff.letGo", "this person"],
        [`the checkbox ${ui(STAFF.autoStaffTick(cfg.labor.managers.enabled))}`, "staff.autoStaff"],
        [ui(STAFF.youFold), "staff.youFold"],
      ]),
      h3("A person's page"),
      screenIntro("person"),
      h2("The Dealer"),
      screenIntro("market"),
      p(
        `The Dealer has four floors: the used lot, other players' listings, new trucks from the factory, and trucks to lease by the week. Each truck sits in a spotlight with its price and how much it would take out of your cash. Trailers and facilities are in sections below. ${link("your-first-truck")}, ${link("buying-new")}, ${link("the-used-market")} and ${link("leasing")} explain each way to get a truck.`,
      ),
      controls([
        [said("Used", "ui/panels/Dealer.tsx"), "dealer.floor.lot"],
        [said("Listed", "ui/panels/Dealer.tsx"), "dealer.floor.listing"],
        [said("New", "ui/panels/Dealer.tsx"), "dealer.floor.new"],
        [said("Lease", "ui/panels/Dealer.tsx"), "dealer.floor.lease"],
        [`a tractor tier: ${Object.values(TIER_NAME).map(ui).join(", ")}`, "dealer.tier"],
        ["a trailer's name, under the tiers", "dealer.trailer"],
        [said("What it takes", "ui/panels/Dealer.tsx"), "dealer.takes"],
        [said("Aim Money at this truck", "ui/panels/Dealer.tsx"), "dealer.aim"],
        [`${said("Lease", "ui/panels/Dealer.tsx")}, with the deposit`, "dealer.lease"],
        [said("Your yard and truck limits", "ui/panels/Dealer.tsx"), "dealer.fold.limits"],
        [said("How the dealer works", "ui/panels/Dealer.tsx"), "dealer.fold.notes"],
        [said("Trailers alone", "ui/panels/Dealer.tsx"), "dealer.fold.trailers"],
        [said("Facilities", "ui/panels/Dealer.tsx"), "dealer.fold.facilities"],
      ]),
      ...(cfg.businesses.enabled
        ? [
            h2("Business"),
            screenIntro("business"),
            p(`This screen has the things you can own besides trucks: your yard, upgrades for your trucks, and businesses in cities. ${link("businesses")}, ${link("facilities")} and ${link("yards-and-upgrades")} explain each.`),
          ]
        : []),
      h2("Rates"),
      screenIntro("rates"),
      p(`Rates shows what each market pays for your type of trailer, which markets are heating up or cooling off, and the best markets for each truck from the place where it will be free. ${link("how-rates-are-set")} explains the figures.`),
      controls([
        ["a market's name in the table", "rates.row", "a market"],
        [`${said("Truck", "ui/panels/Rates.tsx")} and its number, with two trucks or more`, "rates.truck", "Truck 1"],
        ["a trailer's name", "rates.trailer", "reefer"],
        ["a market with its arrow, under the movers", "rates.mover", "a market"],
        [`${said("Every market", "ui/panels/Rates.tsx")} and how many`, "rates.every"],
      ]),
      h2("Economy"),
      screenIntro("economy"),
      p(`Economy shows the numbers for the whole world: what freight paid and cost everyone, the news, each month's report and the lines from the CB. ${link("reading-the-market")} shows you how to use them.`),
      controls([
        ["a figure's section, under its title", "economy.fold"],
        [`${said("On the CB", "radio.ts")}, with how many lines`, "economy.cb"],
        ["a line from the CB", "economy.cbLine"],
      ]),
      ...(cfg.brokerage.enabled
        ? [
            h2("Brokerage"),
            screenIntro("brokerage"),
            p(
              `Until you own a brokerage, the tile explains what one is and lets you start one. You'll need an active carrier and a bond of ${fd(cfg.token.staking.roles.broker)}, a deposit that's held while you broker. Once your brokerage is running, it has its own tabs (Book, Carriers, Money and More), and the tile shows you its week from the carrier's side. ${link("your-brokerage")} has the rules.`,
            ),
            h3("The brokerage's desk"),
            screenIntro("book"),
            h3("Carriers"),
            screenIntro("carriers"),
          ]
        : []),
      h2("Julia's page"),
      screenIntro("iuliia"),
      p(`Julia's page shows every lesson as a row of beads, the lesson you're on now, and "Your company so far", a scrapbook of your company's firsts. ${link("your-company-page")} has more on the scrapbook.`),
      h2("Help"),
      screenIntro("guide"),
      p(`Help is the short guide inside the game. It covers the things players most want to do, in a few steps each, with your own figures and a button that takes you to the right place. Each page links to its full article in this wiki.`),
      controls([
        ["the search box", "guide.search"],
        ["a topic's card", "guide.topic", "Win a load"],
        [said("Every page, by subject", "ui/panels/Guide.tsx"), "guide.every"],
        [said("Wiki", "ui/panels/Guide.tsx"), "guide.wiki"],
        [said("Read the full article", "ui/panels/Guide.tsx"), "guide.article", "this"],
      ]),
      h2("The Logbook"),
      screenIntro("logbook"),
      p(`The Logbook opens when the token launches, and not before. ${link("miles")} explains how Miles work today.`),
      list([
        "Press the “?” on a screen for Julia's short note about it and a link to the matching page in Help.",
        "Every inner screen has a Back button at its top left. The Esc key does the same thing.",
      ]),
      inLanes({ screen: "More" }, p("If you're not sure which screen you need, press What now? in the top bar. Julia will point you to one step and take you there.")),
      julia(`New here? ${screenFirst("more")}`),
    ],
  });
};
