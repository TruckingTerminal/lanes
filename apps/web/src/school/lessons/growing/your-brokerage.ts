import { cleanLoads, countWord, fallOffSaid, tenderReach, tenderWalk, type TenderWalk } from "../../../brokerrules.js";
import { layerOpen, partnerOf } from "@lanes/engine";
import { ask, fig, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/** When a player may start a brokerage (the unlock ladder's brokerage layer), for the words. */
const opens = (x: Ctx): string => {
  const l = x.cfg.unlockLadder;
  if (x.w && layerOpen(x.w, "brokerage")) return "";
  return l.enabled || l.beta.enabled ? ` It opens on day ${l.layers.brokerage.afterDays} of the world.` : "";
};

/** What a not-here line says: with no brokerage of the player's own, how to start one; with one, why it isn't there now. */
const noneYet = (x: Ctx, what: string, notNow = "It isn't there right now. Come back to this step later."): string =>
  x.w && x.c && partnerOf(x.w, x.c) ? `${what} ${notNow}` : `${what} First you need a brokerage. You start one from the Brokerage screen under More.${opens(x)}`;

/** What the post step says of the pay to trucks: the most it can be, or with brokerage.tenderWalk on, how it moves. */
const postPay = (k: TenderWalk | null): string =>
  !k
    ? "at your margin, so a carrier can earn at most the shipper's rate less your margin. You can post a thinner margin than they picked, never fatter"
    : `at your margin. ${k.raises ? `If it sits, its pay climbs, and so does the shipper's${k.minPassOn > 0 ? ", unless your margin's too wide" : k.overOwn === null ? "" : ", up to a point"}.` : "If it sits, its pay climbs to the shipper's rate less your margin."} You can go thinner than they picked, never fatter`;

/**
 * 7.8: a brokerage beside your carrier: what starting one costs and holds, posting and tendering its loads, who may haul
 * them, and the bond that sets its size. No do step: starting one moves capital and binds its bond. Figures from x.cfg.
 */
export const YOUR_BROKERAGE = lesson({
  id: "your-brokerage",
  course: "growing",
  title: "Your brokerage",
  aim: "Know what a brokerage costs to start and to run, how its loads find carriers, and what its margin can't protect you from.",
  minutes: 5,
  wiki: "your-brokerage",
  steps: [
    say(
      (x) =>
        `A broker doesn't own any trucks. It takes a load from a shipper, finds a carrier to haul it, and keeps the difference between what the shipper pays and what the carrier gets. Yours would be a second company next to your carrier. Shippers choose among ${x.cfg.population.humansOnly.enabled ? "players' brokerages" : "the game's brokerages and players'"}, and a thin margin gets chosen most.`,
      {
        mood: "wave",
        picture: flow(["Shipper", "Your brokerage", "A carrier"], ["tenders a load", "posts it for"], "The spread is yours"),
      },
    ),
    show(
      "broker.start",
      (x) =>
        `To start one, you move money over from your carrier. You need at least the bond, ${fig.fd(x.cfg.token.staking.roles.broker)} FD, the license, ${fig.fd(x.cfg.permits.brokerLicenseRenewalFd)} FD, and some working cash. There's a ${fig.pct(x.cfg.brokerage.transferFeePct)} fee on all of it. The bond is held, not spent, and it pays your carriers if you can't. You don't get the license money or the fee back.`,
      {
        open: go.to("broker.start"),
        notHere: (x) => `You start a brokerage from the Brokerage screen under More. Your carrier needs active authority and enough cash.${opens(x)} Once you have a brokerage, that screen shows its front page instead.`,
        mood: "point",
      },
    ),
    show(
      "broker.post",
      (x) =>
        `A shipper's tender, its offer of a load, waits ${x.cfg.contracts.tenderHours} hours under To decide. Post puts it on the board ${postPay(tenderWalk(x.cfg))}${x.cfg.brokerage.refusePostUnderFloor && x.cfg.brokerage.playerCarrierFloor ? ", never under the lane's floor" : ""}. Leave it, and your standing order decides.`,
      {
        open: go.to("broker.post"),
        notHere: (x) => noneYet(x, "Post is on your brokerage's Book, on a load a shipper has offered you."),
      },
    ),
    show(
      "broker.tender",
      (x) =>
        `Or you can offer the load to your own carrier. You set the pay, from ${fig.pct(x.cfg.brokerage.band[0])} to ${fig.pct(x.cfg.brokerage.band[1])} of what the lane has been paying lately, and never above the ceiling. Your carrier takes it, or lets it go to the board.`,
      {
        open: go.to("broker.tender"),
        notHere: (x) => noneYet(x, "Tender to your carrier is on your brokerage's Book, on a load it holds.", "It shows up when your carrier has a free truck near the pickup. Come back to this step then."),
      },
    ),
    show(
      "broker.vetting",
      (x) => {
        const v = x.cfg.fraud.vetting;
        const clean = cleanLoads(x.cfg);
        return `This sets who ${clean ? "hauls" : "can haul"} your loads. Open means ${clean ? "anyone" : "any carrier"}. Standard means ${clean ? "" : "at least "}${v.standard.minAuthorityDays} days of authority${clean ? `, or ${countWord(clean)} loads delivered, none released or missed` : ""}. Strict means ${v.strict.minAuthorityDays} days, plus ${v.strict.minDelivered} loads delivered or ${v.strict.orAuthorityDays} days in business. ${tenderReach(x.cfg) ? "Tighter is safer, but loads take longer to fill. You may get fewer offers too, since shippers look for a truck you'd accept nearby." : "Both also check the carrier's record, and Strict is pickier. Stricter is safer, but loads take longer to fill, and one nobody hauls before pickup costs you money."}`;
      },
      {
        open: go.to("broker.vetting"),
        notHere: (x) => noneYet(x, "Vetting is on your brokerage's Carriers page."),
      },
    ),
    show("broker.bondPost", "Your bond limits how much you can owe carriers at one time, counting both delivered loads and posted ones. When you hit that limit, you stop getting new tenders until you pay some carriers. Posting more bond gives you more room. Like the first bond, it's held, not spent. Nothing moves until you confirm.", {
      open: go.to("broker.bondPost"),
      notHere: (x) => noneYet(x, "Post more bond is on your brokerage's Money page."),
    }),
    say(
      (x) =>
        `Three costs don't shrink with your margin. The board takes ${fig.pct(x.cfg.board.posterFeePct)} of what the shipper pays. On about ${fig.pct(x.cfg.brokerRisk.defaultRate)} of loads, more in a slump, the shipper never pays, and you still owe your carrier. A load nobody hauls before pickup costs you ${fallOffSaid(x.cfg)} of what the shipper would have paid. Set your price for the bad weeks.`,
    ),
    ask("You cut your margin very thin to win more tenders. What stays the same no matter how thin it gets?", [
      right("The board's fee, and the loads shippers never pay for.", "Right. If your margin is smaller than the board's fee, you lose money on any load a carrier takes at its ceiling. And that's before a single shipper stops paying."),
      wrong("Nothing. Thinner always earns more.", "A thinner margin wins more tenders, but you keep less on each one. And the board's fee and the unpaid loads come out before you see a dime."),
      wrong("The carrier's pay. The shipper sets it.", "Your margin sets the most a carrier can be paid. With a thinner margin, the ceiling goes up and you keep less."),
    ]),
  ],
});
