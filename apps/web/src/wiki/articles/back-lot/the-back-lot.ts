import type { EconomyConfig } from "@lanes/config";
import { article, days, fd, flow, h2, h3, inLanes, julia, link, list, p, pct, table, term } from "../../kit.js";

/**
 * B1, the Back Lot: what it is, what's live now and what isn't, and the More card (pack W7). A future season: the design
 * of record is `robbery.lot` (packages/engine/src/backlot.ts), switched off in GAME_CONFIG. Figures from the config.
 * Heat is described in words only (no per-hire, threshold or decay figure); bounties are left out until the owner rules.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const L = r.lot;
  return article({
    id: "the-back-lot",
    section: "back-lot",
    title: "The Back Lot",
    summary: "What the Back Lot will be, the player-against-player season of hired crews, fences, heat and the law, how its parts fit together, and what of it is in the game today.",
    level: "game",
    future: true,
    body: [
      p(`Every trucking company in LANES hauls freight in the same shared world. One day some of them will try to take each other's. The ${term("back-lot", "Back Lot")} is that day: a season where a company can hire a ${term("crew")} to rob a rival's truck, sell what it takes to a ${term("fence")}, and hope the law looks the other way. Every other company, meanwhile, is fitting locks, hiring a security manager and keeping its trucks out of reach.`),
      p(`It's a game of nerve on one side and preparation on the other, with the law sitting quietly in the corner, taking notes.`),

      h2("Today, and later"),
      table(
        ["", "In the game today", "In the future season"],
        [
          ["Cargo thieves", "Yes: the game's own thieves work the roads, docks and yards.", "Still there, alongside hired crews."],
          ["Hiring a crew against another company", "No.", "Yes, off the crew board."],
          ["The fence and the chop shop", "No.", "Yes: the game's own buyers, with a public price board."],
          ["Heat, investigations, convictions", "No.", "Yes."],
          ["A security manager", "Yes: cuts the game's thieves' odds today.", "Cuts a crew's odds too."],
          ["Truck fittings, yard security", "No.", "Yes: a tracker, locks, a camera; a gate, cameras, lights, a guard."],
          ["Channel 19", "No.", "Yes: the road's gossip, after the fact."],
        ],
      ),
      p(`So: what you can meet now is the game's own ${term("cargo-theft", "cargo thieves")}, and ${link("cargo-theft-today")} is the page for them. Everything else here is designed, written down and switched off. It's coming in a future season, and any figure on these pages may change before it ships. We're telling you now so you can be ready for it, whichever side you mean to play.`),
      julia(`Think of these pages as the brochure for a neighbourhood that hasn't been built yet. The streets are drawn. The prices might move.`),

      h2("How it fits together"),
      flow(
        [
          { label: "Crew board", sub: "hire a crew" },
          { label: "The night", sub: "one try", via: "waits for" },
          { label: "Fence, chop shop", sub: "the take", tone: "warn", via: "a hit sells to" },
          { label: "Heat", sub: "the law's interest", tone: "bad", via: "and raises" },
        ],
        { caption: "The hirer's side, start to finish." },
      ),
      steps4(),
      h3("Both sides at once"),
      p(`Anyone can be a target: there's no grace period for new companies and no rest between hits. What protects a company is what it does, not how new it is. ${L.lessorTracker && L.lessorDeductible ? `The free path gets two built-in protections: the lessor's trucks carry the lessor's tracker, and the lessor's policy pays the cargo deductible when one of them is robbed. ` : ""}${link("when-youre-hit")} has the detail.`),
      p(`And the hirer is never invisible to the game. Every hire adds to its ${term("heat")}, the law's interest in it, and a caught crew that talks adds far more. Enough heat brings an auditor, and an auditor with enough reason becomes an ${term("investigation")}. A ${term("conviction")} is built to cost more than the hits paid: a fine, a suspension that ends every contract the company is running, and the Logbook's locked share. The cost and the risk are as much a part of the Back Lot as the take.`),

      h3("The money rule"),
      p(`Everything a player pays the lot itself, starting with a crew's fee, is paid in FD and burned: taken out of the game's money supply for good. Nothing on the lot is sold for dollars, and the studio takes no share of it. A crew's take arrives as FD from the game's own fence and chop shop, less the ${term("wash-fee")}${cfg.robbery.takeLocked ? ", and it can be spent in the game but never cashed out" : ""}.`),

      h2("The parts, one page each"),
      list([
        `${link("hiring-a-crew")}: the crew board, who may hire, what a crew costs.`,
        `${link("the-night-of-a-strike")}: when and where a crew can reach a truck, its odds, and how crews get caught.`,
        `${link("the-fence-and-the-chop-shop")}: where stolen goods go, and what they fetch.`,
        `${link("heat-and-the-law")}: heat, pull-ins, reviews, investigations and convictions.`,
        `${link("when-youre-hit")}: what a robbery takes from the victim, and what insurance pays.`,
        `${link("defending-your-fleet")}: fittings, a security manager, yard security, and where trucks spend the night.`,
        `${link("channel-19-and-bounties")}: what the road hears, and notoriety.`,
        `${link("the-logbooks-other-road")}: the Logbook's criminal milestones, and what a conviction forfeits.`,
      ]),

      h2("The design in figures"),
      p(`The headline numbers of the design of record, read from the game's own settings. All of them may move before the season opens.`),
      table(
        ["What", "Figure"],
        [
          ["Crews on the board", `${L.crews.count}, new ones every ${days(L.crews.refreshDays)}`],
          ["A crew's fee, in FD, burned", `${pct(L.feeShareOfBoard)} of what the boards would pay for the truck and its freight, at least ${fd(L.feeMinFd)}, times the crew's price`],
          ["How long a crew waits for its chance", days(r.windowDays)],
          ["A bare truck's odds, the night it's in reach", `up to ${pct(L.baseOdds)}`],
          ["The odds at a truck stop", pct(0)],
          ["Chance the rig itself is taken, on a hit", pct(r.rigShare)],
          ["The wash fee off the take", pct(r.washFee)],
          ["A conviction", `a fine of ${L.heat.fineMultOfFees}× the last 90 days' crew fees; authority suspended ${days(L.heat.suspendDays)}, every running contract ended; the Logbook's locked share forfeited`],
        ],
      ),

      h2("When it opens"),
      p(`The Back Lot opens with a future season. No date is set yet. When there is one, it will be announced in the game and here.`),
      inLanes({ screen: "More", control: "the Back Lot tile, under Coming soon" }, [
        p(`The Back Lot already has a small tile. It opens a card that says it opens with a later beta, with a line from Julia and one button: <b>Tell us what you'd want here</b>. That sends us your idea. We read them.`),
      ]),

      h2("What it means for you now"),
      list([
        `<b>If you never want to hire a crew,</b> you won't have to. Nothing in the game will push you to.`,
        `<b>You can't opt out of being a target,</b> but you can make yourself a poor one. A security manager already cuts today's thieves' odds and will cut a crew's too. ${link("defending-your-fleet")} has the rest.`,
        `<b>If you're curious about the other side,</b> read the cost before the take. ${link("heat-and-the-law")} is the page most people skip and shouldn't.`,
      ]),
      julia(`I'll be honest: I like the defending side better. Hard targets sleep well.`, "proud"),
      p(`Before this: ${link("theft-and-fraud")}, the real-world picture. Next: ${link("hiring-a-crew")}.`),
    ],
  });

  function steps4(): string {
    return p(
      `A company picks a crew off the ${term("crew-board")} and names one truck of another company. The fee is paid up front, in FD, and burned whatever happens. The crew waits for a night the truck is in reach and makes one ${term("strike")}. A hit takes the truck's cargo, or the truck itself for the ${term("chop-shop")}, and sometimes both; the game's fence and chop shop buy them at the prices on the public ${term("demand-board")}, less the ${term("wash-fee")}. Hit or miss, a crew can be caught, and a caught crew may talk.`,
    );
  }
};
