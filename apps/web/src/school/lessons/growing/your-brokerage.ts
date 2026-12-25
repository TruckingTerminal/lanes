import { layerOpen, partnerOf } from "@lanes/engine";
import { ask, fig, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/** When a player may start a brokerage (the unlock ladder's brokerage layer), for the words. */
const opens = (x: Ctx): string => {
  const l = x.cfg.unlockLadder;
  if (x.w && layerOpen(x.w, "brokerage")) return "";
  return l.enabled || l.beta.enabled ? ` It opens on day ${l.layers.brokerage.afterDays} of the world.` : " It's under More.";
};

/** What a not-here line says: with no brokerage of the player's own, how to start one; with one, why it isn't there now. */
const noneYet = (x: Ctx, what: string, notNow = "There's none on it right now; take this step again when there is."): string =>
  x.w && x.c && partnerOf(x.w, x.c) ? `${what} ${notNow}` : `${what} Start a brokerage first, from the Brokerage screen under More.${opens(x)}`;

/**
 * 7.8: a brokerage beside your carrier: what starting one costs and holds, posting and tendering its loads, who may haul
 * them, and the bond that sets its size. No do step: starting one moves capital and binds its bond. Figures from x.cfg.
 */
export const YOUR_BROKERAGE = lesson({
  id: "your-brokerage",
  course: "growing",
  title: "Your brokerage",
  aim: "Know what a brokerage costs to start and hold, how its loads find carriers, and what its margin can't protect you from.",
  minutes: 5,
  wiki: "your-brokerage",
  steps: [
    say(
      (x) =>
        `A broker owns no trucks. It takes a shipper's load, finds a carrier, and keeps the gap between what the shipper pays and what the carrier gets. Yours is a second company beside your carrier. Shippers pick among ${x.cfg.population.humansOnly.enabled ? "players' brokerages" : "the game's brokerages and players'"}, and a thin margin gets picked most.`,
      {
        mood: "wave",
        picture: flow(["Shipper", "Your brokerage", "A carrier"], ["tenders a load", "posts it for"], "The spread is yours"),
      },
    ),
    show(
      "broker.start",
      (x) =>
        `Starting one moves money from your carrier: at least the bond, ${fig.fd(x.cfg.token.staking.roles.broker)} FD, and the licence, ${fig.fd(x.cfg.permits.brokerLicenseRenewalFd)} FD, plus working cash, with a fee of ${fig.pct(x.cfg.brokerage.transferFeePct)} on all of it. The bond is held, not spent: it pays your carriers if you can't. The licence and the fee are gone.`,
      {
        open: go.to("broker.start"),
        notHere: (x) => `Start a brokerage stands on the Brokerage screen under More, for a carrier with active authority and the cash.${opens(x)} Once you have one, that screen shows its front page instead.`,
        mood: "point",
      },
    ),
    show(
      "broker.post",
      (x) =>
        `A shipper's tender, its offer of a load, waits ${x.cfg.contracts.tenderHours} hours under Offered to you. Post sends it to the board at your margin: the most any carrier is paid is the shipper's rate less your margin. You may post thinner than you were picked at, never fatter.${x.cfg.brokerage.refusePostUnderFloor && x.cfg.brokerage.playerCarrierFloor ? " Under the lane's floor a post is refused; the card marks where." : ""} Leave it, and your standing order decides.`,
      {
        open: go.to("broker.post"),
        notHere: (x) => noneYet(x, "Post stands on a load offered to your brokerage, on its Book, while a tender waits there."),
      },
    ),
    show(
      "broker.tender",
      (x) =>
        `Or offer it to your own carrier, at a pay inside the lane's band: ${fig.pct(x.cfg.brokerage.band[0])} to ${fig.pct(x.cfg.brokerage.band[1])} of its recent market rate, never above the ceiling. Your carrier takes it, or lets it lapse to the board.`,
      {
        open: go.to("broker.tender"),
        notHere: (x) => noneYet(x, "Tender to your carrier stands on a load your brokerage holds, on its Book.", "It shows while your carrier has a free truck near the pickup; take this step again when one is."),
      },
    ),
    show(
      "broker.vetting",
      (x) => {
        const v = x.cfg.fraud.vetting;
        return `Who may haul your loads. Open: any carrier. Standard: ${v.standard.minAuthorityDays} days of authority. Strict: ${v.strict.minAuthorityDays} days and ${v.strict.minDelivered} loads delivered. Tighter is safer and slower to fill, and a load nobody hauls before pickup costs you.`;
      },
      {
        open: go.to("broker.vetting"),
        notHere: (x) => noneYet(x, "Vetting stands on your brokerage's Carriers page."),
      },
    ),
    show("broker.bondPost", "Your bond caps what you may owe carriers at once, on loads delivered and loads posted together. At the cap, new tenders pass you by until you pay carriers down. Posting more bond makes room; like the first, it's held, not spent. Nothing moves until you confirm.", {
      open: go.to("broker.bondPost"),
      notHere: (x) => noneYet(x, "Post more bond stands on your brokerage's Money page."),
    }),
    say(
      (x) =>
        `Three costs don't shrink with your margin. The board takes ${fig.pct(x.cfg.board.posterFeePct)} of what the shipper pays. About ${fig.pct(x.cfg.brokerRisk.defaultRate)} of loads are never paid for by their shipper, more in a slump, and you owe your carrier anyway. A load nobody hauls before pickup costs ${fig.pct(x.cfg.brokerRisk.fallOffShare)} of what the shipper would have paid. Price for the bad weeks.`,
    ),
    ask("You cut your margin very thin to win more tenders. What stays the same however thin it gets?", [
      right("The board's fee, and the loads shippers never pay for.", "Right. A margin under the board's fee loses money on any load taken at its ceiling, before a single shipper goes quiet."),
      wrong("Nothing: thinner always earns more.", "Thinner wins more tenders, but each one keeps less, and the fee and the unpaid shippers come out first."),
      wrong("The carrier's pay: it's fixed by the shipper.", "Your margin sets the most a carrier is paid. Thinner margin, higher ceiling, less left for you."),
    ]),
  ],
});
