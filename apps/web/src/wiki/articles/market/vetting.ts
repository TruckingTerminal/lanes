import type { EconomyConfig } from "@lanes/config";
import { cleanLoads, countWord } from "../../../brokerrules.js";
import { article, days, example, fromZero, h2, inLanes, julia, link, list, num, p, pct, table, term, timeline } from "../../kit.js";

/** M16: Vetting: open, standard and strict posters, and how a new company earns its way up. Engine: fraud.ts vettingBlock (vetting only), freight.ts (who posts which). */
export default (cfg: EconomyConfig) => {
  const v = cfg.fraud.vetting;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const split = cfg.fraud.botBrokerVetting;
  const brokerages = cfg.brokerage.enabled === true;
  const names = ["open", "standard", "strict"] as const;
  const clean = cleanLoads(cfg);
  const cleanN = countWord(clean);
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
    summary: "Some posters will load anyone, some want a company with a little history, and some want a proven one: here are the three levels, what each one checks, and how a new company works its way up.",
    level: "game",
    body: [
      p(`Not everyone who posts a load will give it to just any carrier. Each load has a ${term("vetting")} level, set by whoever posted it: open, standard or strict. A new company starts with the open loads and earns the rest with time and deliveries.`),
      fromZero(
        [
          p(`Before a broker gives a load to a carrier it hasn't used before, it checks the carrier out. It looks at how long the carrier has had its operating authority (its license to haul for pay), its safety rating, its insurance and its history of claims. Many brokers won't load a brand-new carrier at all for its first few months. Others want to see a track record. That's how they protect their shippers' freight.`),
          p(`So in its first months, a new carrier relies on brokers and shippers who will take a chance on a newcomer. Those are often the less attractive loads on the board, but they're how it builds a record.`),
        ],
        "Carrier vetting",
      ),
      h2("The three levels"),
      table(
        ["Level", "Who can take the load"],
        [
          ["Open", "Anyone."],
          ["Standard", clean ? `A company whose authority is at least ${days(v.standard.minAuthorityDays)} old, or that has delivered ${cleanN} loads and hasn't released or missed one. Either way, it can't have an open cargo claim or an unsatisfactory rating.` : `A company whose authority is at least ${days(v.standard.minAuthorityDays)} old, with no open cargo claim and no unsatisfactory rating.`],
          [
            "Strict",
            `A company whose authority is at least ${days(v.strict.minAuthorityDays)} old and that has either ${num(v.strict.minDelivered)} loads delivered or ${days(v.strict.orAuthorityDays)} in business. It also needs no open cargo claim, no conditional or unsatisfactory rating, no safety alert, and no authority revoked in the last ${days(v.strict.revokedLookbackDays)}.`,
          ],
        ],
      ),
      p(`An open cargo claim or an unsatisfactory rating closes every standard and strict load to you right away. Once a claim is filed, it stays open on your record for ${days(cfg.fraud.theft.claimDays)}. To learn how ratings are given and lifted, read ${link("reviews-and-ratings", "Reviews and ratings")}.`),
      h2("Who posts at which level"),
      list([
        `<b>Shippers' own loads</b> are open. The exception is hot loads, which are at least standard, because a shipper in a hurry wants a carrier with some history.`,
        humansOnly
          ? `<b>Brokers' loads</b> have the vetting level their brokerage sets. Every brokerage here belongs to a player${brokerages ? `; a new one starts at ${defaultVet}, and its owner can change it` : ""}. When a world has just opened, every carrier's authority is new. ${clean ? `Until the first ones have delivered ${cleanN} loads, nobody can take a standard load, and that includes hot ones. Strict loads wait until the first ones reach ${days(v.strict.minAuthorityDays)}.` : `Until the first ones reach ${days(v.standard.minAuthorityDays)}, nobody can take a standard or strict load, and that includes hot ones.`}`
          : `<b>Brokers' loads</b> have the vetting level their broker sets. Among the computer-run brokers, about ${pct(split[0]!)} post open loads, ${pct(split[1]!)} standard and ${pct(split[2]!)} strict.${brokerages ? ` A player's brokerage starts at ${defaultVet}, and its owner can change it.` : ""}`,
      ]),
      h2("Earning your way up"),
      p(`Every company's authority starts the day the company is founded. From there, new loads open up to you on a schedule you can see coming:`),
      ...(clean
        ? [
            p(`You can get to standard loads long before day ${num(v.standard.minAuthorityDays)}. Once you've delivered ${cleanN} loads, they open to you right away, as long as you haven't released or missed one. Any ${cleanN} loads count, no matter who posted them, and a late delivery still counts as a delivery.`),
            p(`What shuts that door is a load you release or miss. If you release one, even because of a breakdown, or your truck doesn't reach a pickup before it closes, standard loads stay closed until your authority is ${days(v.standard.minAuthorityDays)} old. That's true even if you'd already delivered your ${cleanN}.`),
          ]
        : []),
      timeline(
        [
          { at: 0, label: "Open loads", tone: "plain" },
          { at: v.standard.minAuthorityDays, label: clean ? "Standard, at the latest" : "Standard", tone: "accent" },
          { at: v.strict.minAuthorityDays, label: `Strict, with ${num(v.strict.minDelivered)} loads`, tone: "good" },
          { at: v.strict.orAuthorityDays, label: "Strict, with any number of loads", tone: "good" },
        ],
        { from: 0, to: v.strict.orAuthorityDays, unit: (x) => `day ${num(x)}`, caption: "Days since the company's authority began, and the vetting level that opens on each, with a clean record." },
      ),
      p(`The number of loads is the part you control. If you've delivered ${num(v.strict.minDelivered)} loads by day ${num(v.strict.minAuthorityDays)}, strict posters open to you that day. If you haven't, they open when you reach ${num(v.strict.minDelivered)} loads or ${days(v.strict.orAuthorityDays)} in business, whichever comes first.`),
      example({
        title: `A company on day ${num(dayNow)} with ${num(loadsNow)} loads delivered and a clean record`,
        lines: [
          { say: "Open loads", fig: "yes" },
          { say: `Standard: its authority is ${days(dayNow)} old, needs ${days(v.standard.minAuthorityDays)}${clean ? ` or ${cleanN} loads delivered` : ""}`, fig: dayNow >= v.standard.minAuthorityDays ? "yes" : "not yet" },
          { say: `Strict: needs ${days(v.strict.minAuthorityDays)} in business`, fig: dayNow >= v.strict.minAuthorityDays ? "yes" : `day ${num(v.strict.minAuthorityDays)}` },
          { say: `Strict: needs ${num(v.strict.minDelivered)} loads, has ${num(loadsNow)}`, fig: loadsNow >= v.strict.minDelivered ? "yes" : `${num(v.strict.minDelivered - loadsNow)} to go` },
        ],
        note: `At about ${num(perWeek, 1)} loads a week, the last ${num(v.strict.minDelivered - loadsNow)} loads take about ${num(Math.ceil((v.strict.minDelivered - loadsNow) / perWeek))} weeks, so strict posters open around day ${num(strictDay)}${strictDay > v.strict.minAuthorityDays ? `. That's later than the ${days(v.strict.minAuthorityDays)} strict posters ask for` : ""}. If it stopped delivering, it would have to wait until day ${num(v.strict.orAuthorityDays)}.`,
      }),
      julia(clean ? `Everyone starts on the open loads. Haul every load you book, and by the time you've delivered ${cleanN}, the standard ones are open too. Strict ones take a few months, so don't wait up for them.` : `Everyone starts on the open loads. Spend your first month learning the roads and delivering on time, and the other loads will open up while you do.`),
      inLanes({ screen: "Loads", control: "a load you can't take" }, [
        p(`When a load is closed to you, it says why. For a standard poster, it ${clean ? `tells you how many loads you've delivered. If you've released or missed a load, it gives the date your authority reaches ${days(v.standard.minAuthorityDays)}` : `gives the date your authority reaches ${days(v.standard.minAuthorityDays)}`}. For a strict one, it compares the days and loads they want with yours. Money › This week shows what opens for you next and when, until strict vetting is open to you.`),
        p(`Your dispatcher never bids on a load your company can't take.`),
      ]),
      h2("What it means for your decisions"),
      list([
        clean ? `Book only what you can haul, above all in your first ${days(v.standard.minAuthorityDays)}. One released load or missed pickup closes standard loads to you until that time is up.` : "",
        clean ? `Deliver as many loads as you can early on. Your first ${cleanN} open the standard loads, and every one after that counts toward strict.` : `Deliver as many loads as you can early on. The strict count is the only part of the schedule you can speed up.`,
        `Protect your record. A claim or a bad rating closes loads that had already opened to you, and strict posters check more of your record than standard ones do.`,
        `Plan your first weeks around open posters. Shippers' own loads are open, and they're also where you build ${link("standing", "standing")}.`,
      ].filter((x) => x !== "")),
      h2("Common mistakes"),
      list([
        `Looking at the best loads on the board on day one and wondering why they're closed. Check the vetting line.`,
        `Forgetting what an open claim does. As long as you have one, every standard and strict load is closed to you.`,
      ]),
      p(`Before this: ${link("authority-insurance-tax", "Authority, insurance and tax")} and ${link("load-board", "The load board")}. Next: ${link("safety-record", "Your safety record")} and ${link("brokers", "Brokers")}.`),
    ],
  });
};
