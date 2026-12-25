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
    firstTruckWin ? `; and on day ${num(d28)} of the world for a company started by day ${num(d28 + cfg.guide.milestoneWindowDays)}` : ""
  }`;
  const tiles = [
    tile(said("Company", "tabs.ts"), "more.tile.company", "Always"),
    tile(said("Ranks", "tabs.ts"), "more.tile.ranks", "Always"),
    tile(said("Intel", "tabs.ts"), "more.tile.intel", "Always"),
    tile(said("Standing", "tabs.ts"), "more.tile.standing", "Shows after your first on-time delivery for a shipper"),
    tile(said("Staff", "tabs.ts"), "more.tile.staff", "At your second truck, or as soon as a truck has no driver"),
    tile(said("Dealer", "tabs.ts"), "more.tile.market", firstTruckWhen),
    tile(said("Finance", "tabs.ts"), "more.tile.finance", "With the Dealer, on the same terms"),
    ...(cfg.businesses.enabled ? [tile(said("Business", "tabs.ts"), "more.tile.business", layerWhen(L.layers.businesses.afterDays))] : []),
    tile(said("Rates", "tabs.ts"), "more.tile.rates", "At your first delivery"),
    tile(said("Economy", "tabs.ts"), "more.tile.economy", `At the world's first monthly report, ${num(cfg.time.daysPerMonth)} days in`),
    ...(cfg.brokerage.enabled ? [tile(said("Brokerage", "tabs.ts"), "more.tile.brokerage", layerWhen(L.layers.brokerage.afterDays))] : []),
    tile(said("Julia", "tabs.ts"), "more.tile.iuliia", "Always"),
    tile(said("Help", "tabs.ts"), "more.tile.guide", "Always"),
    tile(said("Logbook", "tabs.ts"), "more.tile.logbook", "At the token's launch"),
    ...(cfg.robbery.enabled ? [] : [[said("Back Lot", "tabs.ts"), `Not in the game yet: its tile says it comes with a later beta. See ${link("the-back-lot")}.`, "A future season"] as [string, string, string]]),
  ];

  return article({
    id: "screens-more",
    section: "reference",
    title: "Every screen under More",
    summary: "What each tile under More opens, when it opens, and the main controls on each of those screens.",
    level: "reference",
    body: [
      p(
        `More is the back office: everything past Truck, Loads and Money. Each screen is a tile. A tile that isn't open yet is dimmed and says when it opens; pressing it shows what it will be. Money's screens, Finance among them, are in ${link("screens-money")}.`,
      ),
      h2("More itself"),
      screenIntro("more"),
      table(["Tile", "What it opens", "When it opens"], tiles),
      p(
        "Until your first load is booked, most tiles stay shut, so the board gets your attention first. Staff, the Dealer and Finance stay open once they have opened, even if what opened them changes back. Under the tiles, More also carries the CB radio's last lines, the world's news, and a list of every city with its loads out now.",
      ),
      controls([
        ["a shut tile", "more.tileShut", "Ranks"],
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
      p(`Your office: records, trophies, the week's film and the folds. ${link("your-company-page")} goes through it in full.`),
      h2("Ranks"),
      screenIntro("ranks"),
      p(
        `Ranks is the race: every company in a table, by Miles and by other races, with your place and the companies just ahead and behind. When you pass one, a stamp says so. ${link("rivals-and-ranks")} explains the races.`,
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
        `Intel is your three rivals this week, side by side with you, and every other company in the world, searchable and sortable. Any company opens to its page. ${link("intel")} explains rivals and pages, and ${link("who-else-is-out-there")} who the companies are.`,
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
        `Every market you've hauled from has a shield: your step on its ladder with that market's shippers. A step opens perks there, like first calls on loads. ${link("standing")} explains the ladder.`,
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
        `Staff lists your people and the hiring hall: drivers, dispatchers and managers looking for work, and people at other companies who might move. Each person opens to their own page.${cfg.labor.managers.enabled && cfg.labor.managers.roles ? ` Under ${STAFF.managers}, the best of each role leads: an operations and a maintenance manager, which a growing fleet must have, then the roles that are yours to choose: ${cfg.contracts.direct.enabled ? "a sales rep, who brings contract offers, " : ""}a security manager and a chief executive. Each card says what they do and their pay; More shows the rest.` : ""} ${link("drivers")}, ${link("dispatchers")}, ${link("managers")} and ${link("hiring-and-keeping")} have the rules.`,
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
        [`the tick ${ui(STAFF.autoStaffTick(cfg.labor.managers.enabled))}`, "staff.autoStaff"],
        [ui(STAFF.youFold), "staff.youFold"],
      ]),
      h3("A person's page"),
      screenIntro("person"),
      h2("The Dealer"),
      screenIntro("market"),
      p(
        `The Dealer has four floors: the used lot, other players' listings, new trucks from the factory, and trucks to lease by the week. Each truck stands in a spotlight with its price and what it would take from your cash. Trailers and facilities are folded below. ${link("your-first-truck")}, ${link("buying-new")}, ${link("the-used-market")} and ${link("leasing")} explain each way in.`,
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
            p(`Things you can own besides trucks: your yard, upgrades for your trucks, and businesses in cities. ${link("businesses")}, ${link("facilities")} and ${link("yards-and-upgrades")} explain each.`),
          ]
        : []),
      h2("Rates"),
      screenIntro("rates"),
      p(`Rates shows what each market pays your trailer, which markets are warming or cooling, and the best markets for each truck from where it comes free. ${link("how-rates-are-set")} explains the figures.`),
      controls([
        ["a market's name in the table", "rates.row", "a market"],
        [`${said("Truck", "ui/panels/Rates.tsx")} and its number, with two trucks or more`, "rates.truck", "Truck 1"],
        ["a trailer's name", "rates.trailer", "reefer"],
        ["a market with its arrow, under the movers", "rates.mover", "a market"],
        [`${said("Every market", "ui/panels/Rates.tsx")} and how many`, "rates.every"],
      ]),
      h2("Economy"),
      screenIntro("economy"),
      p(`The world's own books: what freight paid and cost everyone, the news, and each month's report, with the CB's lines. ${link("reading-the-market")} shows how to use them.`),
      controls([
        ["a figure's fold, under its title", "economy.fold"],
        [`${said("On the CB", "radio.ts")}, with how many lines`, "economy.cb"],
        ["a line from the CB", "economy.cbLine"],
      ]),
      ...(cfg.brokerage.enabled
        ? [
            h2("Brokerage"),
            screenIntro("brokerage"),
            p(
              `Before you own one, the tile explains a brokerage and starts one: you'll need an active carrier and a bond of ${fd(cfg.token.staking.roles.broker)}. Once it runs, it has its own tabs (Book, Carriers, Money and More) and the tile shows its week from the carrier's side. ${link("your-brokerage")} has the rules.`,
            ),
            h3("The brokerage's desk"),
            screenIntro("book"),
            h3("Carriers"),
            screenIntro("carriers"),
          ]
        : []),
      h2("Julia's page"),
      screenIntro("iuliia"),
      p(`Every lesson as a row of beads, the one you're on, and "Your company so far", the scrapbook of your firsts. ${link("your-company-page")} has more on the scrapbook.`),
      h2("Help"),
      screenIntro("guide"),
      p(`Help is the game's own short guide: the things players most want to do, a few steps each, with your figures and a button to each place. Each page links to its full article in this wiki.`),
      controls([
        ["the search box", "guide.search"],
        ["a topic's card", "guide.topic", "Win a load"],
        [said("Every page, by subject", "ui/panels/Guide.tsx"), "guide.every"],
        [said("Wiki", "ui/panels/Guide.tsx"), "guide.wiki"],
        [said("Read the full article", "ui/panels/Guide.tsx"), "guide.article", "this"],
      ]),
      h2("The Logbook"),
      screenIntro("logbook"),
      p(`The Logbook opens at the token's launch and not before. ${link("miles")} explains Miles today.`),
      list([
        "A screen's “?” gives Julia's short note on it, and a link to the matching page in Help.",
        "Every inner screen has a Back at its top left. Esc does the same.",
      ]),
      inLanes({ screen: "More" }, p("If you're not sure which screen you need, ask Julia What now? from the top bar: she points at one step and takes you there.")),
      julia(`New here? ${screenFirst("more")}`),
    ],
  });
};
