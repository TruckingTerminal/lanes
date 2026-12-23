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
  aim: "Tell who posted a load and who pays you, and know which posters will load a new company and when the rest open.",
  minutes: 5,
  wiki: "vetting",
  steps: [
    say(
      (x) =>
        humansOnly(x)
          ? "A broker owns no trucks. It holds a shipper's business, posts the load, pays the carrier and keeps the difference. Here every brokerage is a player's. When no player's brokerage can take a shipper's load, the shipper posts it on the board itself."
          : `A broker owns no trucks. It holds a shipper's business, posts the load, pays the carrier and keeps the difference. About ${fig.pct(x.cfg.freight.npcBrokerOnlyShare)} of the shippers' freight goes through a broker first; the rest the shipper posts itself.`,
      { mood: "wave", picture: flow(["Shipper", "Broker", "You"], ["pays", "pays you"], "A broker's load") },
    ),
    say(
      (x) =>
        humansOnly(x)
          ? "A player's brokerage posts at the pay its owner sets. Either way, whoever posted the load owes you for it. That's the one rule worth tattooing somewhere discreet."
          : `A broker's rates trail the market: after ${fig.n(x.cfg.brokerRisk.contractLagDays)} days they've followed about ${fig.pct(caughtUp(x, x.cfg.brokerRisk.contractLagDays))} of a jump. When rates climb, its loads lag the shippers' own; when rates fall, they hold up better. And if a shipper never pays the broker, the broker still pays you.`,
    ),
    show(["sheet.poster", "sheet.shipper"], "Inside the Shipper fold, the poster's name opens their card: who they are and how they treat the carriers they hire. A load posted by a company always has one.", {
      open: go.to("sheet.poster"),
      notHere: "This would be the poster's card, inside a load's Shipper fold. No truck of yours can take a load posted by a company right now: the truck is busy, or, in a company's first weeks, most brokers' vetting keeps their loads shut. Take this step again later.",
      mood: "point",
    }),
    say(
      (x) => {
        const v = x.cfg.fraud.vetting;
        return `Not every poster loads every carrier. Each load is open, standard or strict. Open: anyone. Standard: authority at least ${fig.n(v.standard.minAuthorityDays)} days old, no open cargo claim, no unsatisfactory rating. Strict: ${fig.n(v.strict.minAuthorityDays)} days, and ${fig.n(v.strict.minDelivered)} loads delivered or ${fig.n(v.strict.orAuthorityDays)} days in business, with a clean record besides.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Open" },
            { at: (x) => x.cfg.fraud.vetting.standard.minAuthorityDays, label: "Standard" },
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
        const brokers = humansOnly(x)
          ? "Brokers' loads carry the vetting their owner sets."
          : `Among the game's brokers, about ${fig.pct(split[0]!)} post open, ${fig.pct(split[1]!)} standard and ${fig.pct(split[2]!)} strict.`;
        return `Shippers' own loads are open, except hot loads, which want at least standard. ${brokers} An open cargo claim or an unsatisfactory rating shuts every vetted load at once.`;
      },
    ),
    show("sheet.shipper", "The Shipper fold also gives the poster's vetting, and whether the load counts toward your standing with that market. A load closed to you says why on its card: the date your authority gets there, or the loads a strict poster wants against yours.", {
      open: go.to("sheet.shipper"),
      notHere: "This would be the Shipper fold on a load's sheet. No truck of yours can take a load right now, so there's no sheet to open. Come back when a truck is free.",
    }),
    say("Everyone starts on the open loads; nobody's insulted. The first month is for learning the roads and delivering on time while the doors open behind you. The count of loads is the one part you can hurry, so start delivering from day one. And your dispatcher never bids on a load your company can't take.", { mood: "laugh" }),
    ask("On day 10 of your company, the best load on the board is from a strict broker. Why can't you book it?", [
      right(
        (x) => `Strict wants ${fig.n(x.cfg.fraud.vetting.strict.minAuthorityDays)} days of authority and a record of loads behind it.`,
        "Right. Time and deliveries open it. Until then the open loads are yours, and they're where your record gets built.",
      ),
      wrong("The broker doesn't like the look of my trucks.", "Nothing so personal. Vetting reads your authority's age and your record, nothing else. Give it time and loads."),
      wrong("Brokers only load companies they own.", "No: a broker loads any carrier its vetting allows. Strict wants a record you haven't had time to build yet."),
    ]),
  ],
});
