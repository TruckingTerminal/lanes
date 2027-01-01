import { cleanLoads, countWord, tenderReach, tenderWalk } from "../../../brokerrules.js";
import { localFreightRuns } from "../../../localfreight.js";
import { ask, fig, flow, go, lesson, right, say, show, timeline, wrong, type Ctx } from "../../kit.js";

/**
 * 2.9: who posted it and who may haul it. Brokers (engine brokers, config brokerRisk, freight.npcBrokerOnlyShare) and
 * vetting (engine fraud.ts, vetting only; config fraud.vetting). Figures from the config (x.cfg); no rate figure.
 */

const humansOnly = (x: Ctx): boolean => x.cfg.population.humansOnly?.enabled === true;
/** How far a broker's contract rates have followed a jump in the market after `days` (the brokers article's own sum). */
const caughtUp = (x: Ctx, days: number): number => {
  const rounds = x.cfg.time.boardRoundHours.length;
  return 1 - (1 - 1 / (x.cfg.brokerRisk.contractLagDays * rounds)) ** (days * rounds);
};

export const BROKERS_AND_VETTING = lesson({
  id: "brokers-and-vetting",
  course: "market",
  title: "Brokers and vetting",
  aim: "Tell who posted a load and who pays you, and know which posters will work with a new company and when the rest will too.",
  minutes: 5,
  wiki: "vetting",
  steps: [
    say(
      (x) =>
        humansOnly(x)
          ? "A broker doesn't own any trucks. It gets a shipper's business, posts the load, pays the carrier and keeps the difference. Every brokerage here belongs to a player. If no player's brokerage can take a shipper's load, the shipper posts it on the board itself."
          : `A broker doesn't own any trucks. It gets a shipper's business, posts the load, pays the carrier and keeps the difference. ${localFreightRuns(x.cfg) ? `At most ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of a busy city's freight goes through a broker first, and far less where few trucks work.` : `About ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of the shippers' freight goes through a broker first.`} The shippers post the rest themselves.`,
      { mood: "wave", picture: flow(["Shipper", "Broker", "You"], ["pays", "pays you"], "A broker's load") },
    ),
    say(
      (x) =>
        humansOnly(x)
          ? `When a player's brokerage posts a load, its owner sets the pay${tenderWalk(x.cfg) ? ", and it can go up as pickup gets close" : ""}. Either way, the one who posted the load is the one who owes you for it. If you ever get a trucking tattoo, make it that rule. Somewhere discreet.`
          : `A broker's rates run behind the market. When rates jump, brokers have caught up about ${fig.pct(caughtUp(x, x.cfg.brokerRisk.contractLagDays))} of the way after ${fig.n(x.cfg.brokerRisk.contractLagDays)} days. So when rates climb, a broker's loads pay less than the shippers' own, and when rates fall, they hold up better. And if a shipper never pays the broker, the broker still pays you.`,
    ),
    show(["sheet.poster", "sheet.shipper"], "Inside the Shipper section, press the poster's name to open their card. It tells you who they are and how they treat the carriers they hire. Every load that a company posts has one.", {
      open: go.to("sheet.poster"),
      notHere: (x) => `This would be the poster's card, inside a load's Shipper section. None of your trucks can take a load posted by a company right now. ${cleanLoads(x.cfg) ? `They may be busy, or there may be no such load near them. Most brokers also want to see ${countWord(cleanLoads(x.cfg))} delivered loads first.` : "Either they're busy, or your company is too new. In the first weeks, most brokers' vetting keeps you off their loads."} Come back to this step later.`,
      mood: "point",
    }),
    say(
      (x) => {
        const v = x.cfg.fraud.vetting;
        const clean = cleanLoads(x.cfg);
        return `Not every poster will give a load to every carrier. Open means anyone. ${clean ? `Standard means ${fig.n(v.standard.minAuthorityDays)} days of authority, or ${countWord(clean)} loads delivered, with none released or missed. Strict means ${fig.n(v.strict.minAuthorityDays)} days, plus either ${fig.n(v.strict.minDelivered)} loads delivered or ${fig.n(v.strict.orAuthorityDays)} days in business. Both want a clean record too.` : `Standard means at least ${fig.n(v.standard.minAuthorityDays)} days of authority, no open cargo claim and no unsatisfactory safety rating. Strict means ${fig.n(v.strict.minAuthorityDays)} days, plus either ${fig.n(v.strict.minDelivered)} loads delivered or ${fig.n(v.strict.orAuthorityDays)} days in business, and a clean record too.`}`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Open" },
            { at: (x) => x.cfg.fraud.vetting.standard.minAuthorityDays, label: (x) => (cleanLoads(x.cfg) ? "Standard, at the latest" : "Standard") },
            { at: (x) => x.cfg.fraud.vetting.strict.minAuthorityDays, label: "Strict" },
            { at: (x) => x.cfg.fraud.vetting.strict.orAuthorityDays, label: "Strict, any count" },
          ],
          "Days since your authority began, with a clean record",
        ),
      },
    ),
    say(
      (x) => {
        const split = x.cfg.fraud.botBrokerVetting;
        // What the brokerage's desk says of tighter vetting (copy.ts tighter, copy-broker.ts vetOffers), for the one whose load it is.
        if (humansOnly(x))
          return `Loads that shippers post themselves are open, except hot loads, the urgent ones, which need at least standard. A brokerage sets the vetting on its own loads. Tighter is safer, but loads take longer to fill${tenderReach(x.cfg) ? ", and it may get fewer offers" : ""}. With an open cargo claim or an unsatisfactory safety rating, you can't take new standard or strict loads.`;
        const brokers = `Among the game's brokers, about ${fig.pct(split[0]!)} post open loads, ${fig.pct(split[1]!)} standard and ${fig.pct(split[2]!)} strict.`;
        return `Loads that shippers post themselves are open, except hot loads, the urgent ones, which need at least standard. ${brokers} While you have an open cargo claim or an unsatisfactory safety rating, you can't take on any new standard or strict load.`;
      },
    ),
    show("sheet.shipper", (x) => `The Shipper section also shows the poster's vetting, and whether the load counts toward your standing with that market. If you can't take a load yet, its card tells you why. It ${cleanLoads(x.cfg) ? "says how many loads the poster wants and how many you have, or the date your authority will be old enough" : "gives the date your authority will be old enough, or how many loads a strict poster wants and how many you have"}.`, {
      open: go.to("sheet.shipper"),
      notHere: "This would be the Shipper section on a load's sheet. None of your trucks can take a load right now, so there's no sheet to open. Come back when a truck is free.",
    }),
    say((x) => cleanLoads(x.cfg) ? `Everyone starts out on the open loads, so don't take it personally. Deliver your first ${countWord(cleanLoads(x.cfg))} and the standard loads open up too. But if you release a load you booked or miss its pickup in your first ${x.cfg.fraud.vetting.standard.minAuthorityDays} days, you'll wait those days out. Your dispatcher never bids on a load your company can't take.` : "Everyone starts out on the open loads, so don't take it personally. Use the first month to learn the roads and deliver on time while more loads open up. You can't hurry the calendar, but you can hurry the number of loads, so start on day one. Your dispatcher never bids on a load your company can't take.", { mood: "laugh" }),
    ask("It's day 10 for your company, and the best load on the board is from a strict broker. Why can't you book it?", [
      right(
        (x) => `Strict means ${fig.n(x.cfg.fraud.vetting.strict.minAuthorityDays)} days of authority and a record of loads.`,
        "Right. Time and deliveries will open it up. Until then you have the other loads, and that's where you build your record.",
      ),
      wrong("The broker doesn't like the look of my trucks.", "It's nothing personal. Vetting only looks at how old your authority is and what's on your record. Give it time and loads."),
      wrong("Brokers only give loads to companies they own.", "No, a broker gives loads to any carrier its vetting allows. Strict wants a record you haven't had time to build yet."),
    ]),
  ],
});
