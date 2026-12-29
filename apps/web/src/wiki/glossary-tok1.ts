import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { days, fd, num, pct } from "./kit.js";
import { circles, launchYear, share } from "./tokenfacts.js";

/**
 * Pack TOK1's terms (round tok1): FD as the game's crypto token, its launch and airdrop, the game's reserve beside the
 * company's own Reserve, burning, buybacks and the exchange. "fd" and "miles" take the place of the first entries' words.
 */
export const terms = (cfg: EconomyConfig): Term[] => {
  const t = cfg.token;
  const on = t.enabled;
  const no = "This world doesn't have a launch.";
  const year = num(launchYear(cfg));
  const book = t.airdrop.logbook;
  return [
    { id: "crypto-token", word: "Crypto token", def: `A kind of digital money that people can hold, buy and sell. The people trading it set its price, which can go up or down and can go to zero. FD is LANES's crypto token.`, article: "the-token" },
    { id: "fd", word: "FD", def: `Freight Dollars, the money every load pays. It's the game's crypto token.${on ? ` It's play money until the token launches at the end of the world's year ${year}.` : ""}`, article: "where-fd-goes" },
    { id: "miles", word: "Miles", def: `Points you earn for hauling well. ${on ? "When the token launches, they help decide your share of the airdrop. " : ""}You can't spend or sell them.`, article: "miles" },
    { id: "airdrop", word: "Airdrop", def: `FD the game gives out to companies for what they've already done. ${on ? `The first one comes on launch day, split ${pct(t.airdrop.weights.miles)} by Miles and ${pct(t.airdrop.weights.profit)} by operating profit.` : no}`, article: "the-token", ...(on ? { heading: "the-airdrop" } : {}) },
    { id: "launch", word: "The launch", def: on ? `The day FD can first be bought and sold for dollars. It comes at the end of the world's year ${year}.` : `The day a world's FD can first be bought and sold for dollars. ${no}`, article: "the-token", ...(on ? { heading: "launch-day" } : {}) },
    {
      id: "game-reserve",
      word: "The game's reserve",
      def: circles(cfg) ? `The FD the game holds and pays for freight with. Most of what you pay the game goes back into it. It isn't the same as the Reserve on your Money tab.` : `FD a game holds and pays for freight with. This world doesn't have one, because the game makes new FD when it pays.`,
      article: "where-fd-goes",
      seeAlso: "the-reserve",
    },
    { id: "the-reserve", word: "The Reserve", def: cfg.cashReserve.enabled ? `A place on your Money tab where your company can set its own cash aside. It isn't the same as the game's reserve, which pays for freight.` : `A place where a company can set its own cash aside. It's switched off in this world.`, article: "holding-cost-and-reserve", seeAlso: "game-reserve" },
    { id: "burn", word: "Burn", def: `To take FD out of the game for good. Nobody gets burned FD, and it isn't replaced.`, article: "burned-fd-and-buybacks", seeAlso: "buyback" },
    { id: "buyback", word: "Buyback", def: on ? `After the launch, the game uses part of the dollars it takes in as fees to buy FD on the exchange, and then burns that FD.` : `When a game buys its own token on the market and burns it. ${no}`, article: "burned-fd-and-buybacks", ...(on && t.treasury.buybackShare > 0 ? { heading: "buybacks" } : {}), seeAlso: "burn" },
    { id: "exchange", word: "The exchange", def: `The market inside the game where companies buy and sell FD for dollars. ${on ? "It opens on launch day." : no}`, article: "buying-and-selling-fd" },
    { id: "bridge", word: "The bridge", def: t.bridge.enabled ? `The line FD waits in between the day you ask to sell it and the day it's sold. The wait is ${days(t.bridge.delayDays.start)} at the launch, and later ${days(t.bridge.delayDays.end)}.` : `A line FD waits in before it's sold. It's switched off in this world.`, article: "buying-and-selling-fd", ...(on ? { heading: "selling" } : {}) },
    { id: "spend-only", word: "Spend-only", def: `FD you can use to run your company but can't sell. The cash you keep through the launch is spend-only${on && book.enabled && book.paidLocked ? ", and so is the part of an airdrop you haven't unlocked" : ""}.`, article: "buying-and-selling-fd", ...(on ? { heading: "selling" } : {}) },
    { id: "logbook", word: "Logbook", def: book.enabled ? `The list of milestones that unlock an airdrop after the launch, like hauling a number of loads or owning one more truck.` : `A list of milestones that unlock an airdrop. It's switched off in this world.`, article: "the-token", ...(on && book.enabled ? { heading: "unlocking-the-airdrop" } : {}) },
    {
      id: "opening-auction",
      word: "Opening auction",
      def: on && t.launch.auction.enabled ? `Before the launch, people can bid dollars for a share of ${fd(t.launch.auction.trancheFd)}. On launch day, every bid buys FD at the same price.` : `A sale of FD for dollars before a launch, where everyone pays the same price per FD. This world doesn't have one.`,
      article: "the-token",
      ...(on && t.launch.auction.enabled ? { heading: "the-opening-auction" } : {}),
    },
    { id: "treasury", word: "The treasury", def: `FD and dollars set aside for the game's own use. ${share(t.exchange.buyFeePct)} of the dollars people spend to buy FD goes to it.`, article: "where-fd-goes" },
  ];
};
