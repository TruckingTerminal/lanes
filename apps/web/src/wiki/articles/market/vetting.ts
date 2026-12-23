import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fromZero, h2, inLanes, julia, link, list, num, p, pct, table, term, timeline } from "../../kit.js";

/** M16: Vetting: open, standard and strict posters, and how a new company earns its way up. Engine: fraud.ts vettingBlock (vetting only), freight.ts (who posts which). */
export default (cfg: EconomyConfig) => {
  const v = cfg.fraud.vetting;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const split = cfg.fraud.botBrokerVetting;
  const brokerages = cfg.brokerage.enabled === true;
  const names = ["open", "standard", "strict"] as const;
  const defaultVet = names[cfg.brokerage.defaultVetting] ?? "standard";
  // The worked example: a company some weeks in (illustrations).
  const dayNow = 40;
  const loadsNow = 12;
  const perWeek = (loadsNow / dayNow) * 7;
  const strictDay = Math.max(v.strict.minAuthorityDays, Math.min(v.strict.orAuthorityDays, dayNow + Math.ceil((v.strict.minDelivered - loadsNow) / perWeek) * 7));

  return article({
    id: "vetting",
    section: "market",
    title: "Vetting",
    summary: "Some posters load anyone, some want a company with a little history and some want a proven one: the three levels, what each checks, and how a new company earns its way up.",
    level: "game",
    body: [
      p(`Not every poster will load every carrier. Each load carries a ${term("vetting")} level, open, standard or strict, set by whoever posted it. A new company starts with the open loads and earns the rest with time and deliveries.`),
      fromZero(
        [
          p(`Before a broker hands a load to a carrier it hasn't used, it checks the carrier out: how long its operating authority has existed, its safety rating, its insurance, its history of claims. Many brokers won't load a brand-new authority at all for its first months; others want a track record. It's how they protect their shippers' freight.`),
          p(`So a new carrier's first months run on the loads of brokers and shippers who take a chance on newcomers, often at the less attractive end of the board, while its record builds.`),
        ],
        "Carrier vetting",
      ),
      h2("The three levels"),
      table(
        ["Level", "Who can take the load"],
        [
          ["Open", "Anyone."],
          ["Standard", `A company with authority at least ${days(v.standard.minAuthorityDays)} old, no open cargo claim, and not rated unsatisfactory.`],
          [
            "Strict",
            `Authority at least ${days(v.strict.minAuthorityDays)} old, and either ${num(v.strict.minDelivered)} loads delivered or ${days(v.strict.orAuthorityDays)} in business; no open cargo claim; no conditional or unsatisfactory rating; no safety alert; and no authority revoked in the last ${days(v.strict.revokedLookbackDays)}.`,
          ],
        ],
      ),
      p(`An open cargo claim or an unsatisfactory rating closes every vetted load at once, standard and strict alike. Once filed, a claim stays on your record, open, for ${days(cfg.fraud.theft.claimDays)}. How ratings are given and lifted is in ${link("reviews-and-ratings", "Reviews and ratings")}.`),
      h2("Who posts at which level"),
      list([
        `<b>Shippers' own loads</b> are open, except hot loads, which are at least standard: a shipper in a hurry wants a carrier with some history.`,
        humansOnly
          ? `<b>Brokers' loads</b> carry the vetting their brokerage sets. Every brokerage here is a player's${brokerages ? `; a new one starts at ${defaultVet} and its owner can change it` : ""}. In a world that has just opened every carrier's authority is new, so until the first reach ${days(v.standard.minAuthorityDays)} nobody can take a standard or strict load, hot ones included.`
          : `<b>Brokers' loads</b> carry their broker's vetting. Among the computer-run brokers about ${pct(split[0]!)} post open, ${pct(split[1]!)} standard and ${pct(split[2]!)} strict.${brokerages ? ` A player's brokerage starts at ${defaultVet} and its owner can change it.` : ""}`,
      ]),
      h2("Earning your way up"),
      p(`Every company's authority starts the day it's founded. From there, the doors open on a schedule you can see coming:`),
      timeline(
        [
          { at: 0, label: "Open loads", tone: "plain" },
          { at: v.standard.minAuthorityDays, label: "Standard", tone: "accent" },
          { at: v.strict.minAuthorityDays, label: `Strict, with ${num(v.strict.minDelivered)} loads`, tone: "good" },
          { at: v.strict.orAuthorityDays, label: "Strict, whatever the count", tone: "good" },
        ],
        { from: 0, to: v.strict.orAuthorityDays, unit: (x) => `day ${num(x)}`, caption: "Days since the company's authority began, and the vetting each opens, with a clean record." },
      ),
      p(`The loads count is the one you control. At ${num(v.strict.minDelivered)} loads delivered by day ${num(v.strict.minAuthorityDays)}, strict posters open then; at fewer, they open on the day you reach ${num(v.strict.minDelivered)}, or at ${days(v.strict.orAuthorityDays)} in business, whichever comes first.`),
      example({
        title: `A company on day ${num(dayNow)} with ${num(loadsNow)} loads delivered and a clean record`,
        lines: [
          { say: "Open loads", fig: "yes" },
          { say: `Standard: authority ${days(dayNow)} old, needs ${days(v.standard.minAuthorityDays)}`, fig: dayNow >= v.standard.minAuthorityDays ? "yes" : "not yet" },
          { say: `Strict: needs ${days(v.strict.minAuthorityDays)} in business`, fig: dayNow >= v.strict.minAuthorityDays ? "yes" : `day ${num(v.strict.minAuthorityDays)}` },
          { say: `Strict: needs ${num(v.strict.minDelivered)} loads, has ${num(loadsNow)}`, fig: loadsNow >= v.strict.minDelivered ? "yes" : `${num(v.strict.minDelivered - loadsNow)} to go` },
        ],
        note: `At about ${num(perWeek, 1)} loads a week, the last ${num(v.strict.minDelivered - loadsNow)} take some ${num(Math.ceil((v.strict.minDelivered - loadsNow) / perWeek))} weeks, so strict posters open around day ${num(strictDay)}${strictDay > v.strict.minAuthorityDays ? `, later than the ${days(v.strict.minAuthorityDays)} alone would` : ""}. Without them it would be day ${num(v.strict.orAuthorityDays)}.`,
      }),
      julia(`Everyone starts on the open loads. The first month is for learning the roads and delivering on time; the doors open behind you while you do.`),
      inLanes({ screen: "Loads", control: "a load you can't take" }, [
        p(`A load closed to you says why: for a standard poster, the date your authority reaches ${days(v.standard.minAuthorityDays)}; for a strict one, the days and loads it wants against yours. Money › This week shows the next door to open and when, until strict vetting is in.`),
        p(`Your dispatcher never bids on a load your company can't take.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Deliver loads early. The strict count is the only part of the schedule you can speed up.`,
        `Protect your record. A claim or a bad rating closes doors you've already opened, and strict posters look at more of it.`,
        `Plan your first weeks around open posters. Shippers' own loads are open; that's also where ${link("standing", "standing")} is built.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading the board's best loads on day one and wondering why they're closed. Check the vetting line.`,
        `Forgetting what an open claim does. While it lasts, every vetted load is closed to you.`,
      ]),
      p(`Before this: ${link("authority-insurance-tax", "Authority, insurance and tax")} and ${link("load-board", "The load board")}. Next: ${link("safety-record", "Your safety record")} and ${link("brokers", "Brokers")}.`),
    ],
  });
};
