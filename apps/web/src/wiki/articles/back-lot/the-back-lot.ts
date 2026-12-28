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
    summary: "What the Back Lot will be (a season where players go up against each other with hired crews, fences, heat and the law), how its parts fit together, and which of them are in the game today.",
    level: "game",
    future: true,
    body: [
      p(`Every trucking company in LANES hauls freight in the same shared world. One day, some of them will try to take each other's. That's the ${term("back-lot", "Back Lot")}: a season where a company can hire a ${term("crew")} to rob a rival's truck, sell what the crew takes to a ${term("fence")}, and hope the law looks the other way. Meanwhile, every other company is buying locks, hiring a security manager and keeping its trucks out of reach.`),
      p(`One side needs nerve and the other needs preparation, and the law sits quietly in the corner taking notes.`),

      h2("Today, and later"),
      table(
        ["", "In the game today", "In the future season"],
        [
          ["Cargo thieves", "Yes. The game's own thieves work the roads, docks and yards.", "They're still there, alongside hired crews."],
          ["Hiring a crew against another company", "No.", "Yes, from the crew board."],
          ["The fence and the chop shop", "No.", "Yes. The game runs both, with a public price board."],
          ["Heat, investigations, convictions", "No.", "Yes."],
          ["A security manager", "Yes. A manager lowers the odds for the game's thieves today.", "A manager lowers a crew's odds too."],
          ["Truck fittings, yard security", "No.", "Yes. A truck can have a tracker, locks and a camera. A yard can have a gate, cameras, lights and a guard."],
          ["Channel 19", "No.", "Yes. It carries the road's gossip, after the fact."],
        ],
      ),
      p(`So the only thieves you can run into right now are the game's own ${term("cargo-theft", "cargo thieves")}, and ${link("cargo-theft-today")} is the page about them. Everything else here is designed, written down and switched off. It's coming in a future season, and any figure on these pages may change before then. We're telling you now so you can be ready for it, whichever side you plan to play.`),
      julia(`Think of these pages as the brochure for a neighborhood that hasn't been built yet. The streets are drawn. The prices might move.`),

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
      p(`Anyone can be a target. New companies don't get a grace period, and nobody gets a break between robberies. What protects a company is what it does, not how new it is. ${L.lessorTracker && L.lessorDeductible ? `If you start on the free path, you do get two built-in protections. The lessor's trucks carry the lessor's tracker, and the lessor's policy pays the cargo deductible when one of them is robbed. ` : ""}${link("when-youre-hit")} has the details.`),
      p(`The hirer is never invisible to the game, either. Every hire adds to its ${term("heat")}, which is how interested the law is in that company, and a crew that gets caught and talks adds much more. Heat makes an audit more likely, and if there's enough of it when the auditor comes, the audit becomes an ${term("investigation")}. A ${term("conviction")} is designed to cost more than the robberies paid. It means a fine, a suspension that ends every contract the company is running, and the loss of the Logbook's locked share. The cost and the risk are as much a part of the Back Lot as the money a crew brings in.`),

      h3("The money rule"),
      p(`Everything a player pays to the lot itself, starting with a crew's fee, is paid in FD and burned, which means it's taken out of the game's money supply for good. Nothing on the lot is sold for dollars, and the studio doesn't take a share of it. What a crew brings in arrives as FD from the game's own fence and chop shop, minus the ${term("wash-fee")}${cfg.robbery.takeLocked ? ". You can spend that FD in the game, but you can never cash it out" : ""}.`),

      h2("The parts, one page each"),
      list([
        `${link("hiring-a-crew")}: the crew board, who can hire, and what a crew costs.`,
        `${link("the-night-of-a-strike")}: when and where a crew can reach a truck, its odds, and how crews get caught.`,
        `${link("the-fence-and-the-chop-shop")}: where stolen goods go and what they sell for.`,
        `${link("heat-and-the-law")}: heat, pull-ins, reviews, investigations and convictions.`,
        `${link("when-youre-hit")}: what a robbery takes from the victim, and what insurance pays.`,
        `${link("defending-your-fleet")}: fittings, a security manager, yard security, and where trucks spend the night.`,
        `${link("channel-19-and-bounties")}: what the road hears about, and what notoriety is.`,
        `${link("the-logbooks-other-road")}: the Logbook's criminal milestones, and what you lose if you're convicted.`,
      ]),

      h2("The design in figures"),
      p(`These are the main numbers in the current design, read straight from the game's own settings. Any of them may change before the season opens.`),
      table(
        ["What", "Figure"],
        [
          ["Crews on the board", `${L.crews.count}, with new ones every ${days(L.crews.refreshDays)}`],
          ["A crew's fee, in FD, burned", `${pct(L.feeShareOfBoard)} of what the boards would pay for the truck and its freight, but at least ${fd(L.feeMinFd)}, multiplied by the crew's price`],
          ["How long a crew waits for its chance", days(r.windowDays)],
          ["A bare truck's odds, the night it's in reach", `up to ${pct(L.baseOdds)}`],
          ["The odds at a truck stop", pct(0)],
          ["Chance the rig itself is taken, on a hit", pct(r.rigShare)],
          ["The wash fee off the take", pct(r.washFee)],
          ["A conviction", `a fine of ${L.heat.fineMultOfFees}× the crew fees from the last 90 days, the authority suspended for ${days(L.heat.suspendDays)} with every running contract ended, and the Logbook's locked share lost`],
        ],
      ),

      h2("When it opens"),
      p(`The Back Lot opens with a future season. We haven't set a date yet. When we do, we'll announce it in the game and here.`),
      inLanes({ screen: "More", control: "the Back Lot tile, under Coming soon" }, [
        p(`The Back Lot already has a small tile. It opens a card that says it opens in a later beta, with a line from Julia and one button: <b>Tell us what you'd want here</b>. That button sends us your idea, and we read them.`),
      ]),

      h2("What it means for you now"),
      list([
        `<b>If you never want to hire a crew,</b> you won't have to. Nothing in the game will push you to do it.`,
        `<b>You can't opt out of being a target,</b> but you can make yourself a hard one. A security manager already lowers the odds for today's thieves and will lower a crew's odds too. ${link("defending-your-fleet")} has the rest.`,
        `<b>If you're curious about the other side,</b> read about the cost before you read about the money. ${link("heat-and-the-law")} is the page most people will skip and shouldn't.`,
      ]),
      julia(`I'll be honest. I like the defending side better. Hard targets sleep well.`, "proud"),
      p(`Before this: ${link("theft-and-fraud")}, which covers theft in the real world. Next: ${link("hiring-a-crew")}.`),
    ],
  });

  function steps4(): string {
    return p(
      `A company picks a crew from the ${term("crew-board")} and names one truck that belongs to another company. It pays the fee up front, in FD, and the fee is burned no matter what happens. The crew waits for a night when the truck is within reach, then makes one ${term("strike")}. If it works, the crew takes the truck's cargo, or the truck itself for the ${term("chop-shop")}, and sometimes both. The game's fence and chop shop buy what it took at the prices on the public ${term("demand-board")}, minus the ${term("wash-fee")}. Hit or miss, a crew can get caught, and a crew that gets caught may talk.`,
    );
  }
};
