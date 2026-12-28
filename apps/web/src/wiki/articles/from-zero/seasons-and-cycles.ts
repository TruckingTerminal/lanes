import type { EconomyConfig } from "@lanes/config";
import { article, bars, DEMAND_BOOM_AT, DEMAND_SLUMP_AT, example, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** Z12: why freight has seasons and cycles, and how LANES moves volume and rates with them. */
export default (cfg: EconomyConfig) => {
  const s = cfg.rates.seasons;
  const st = cfg.stabilizers;
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  /** A market's season, as LANES reads it: its swing moves the volume and the posted rate, each within its band. */
  const season = (swing: number) => ({
    volume: clamp(1 + s.volumeGain * swing, s.volumeClamp[0], s.volumeClamp[1]),
    rate: clamp(1 + s.rateGain * swing, s.rateClamp[0], s.rateClamp[1]),
  });
  const hot = 0.1; // an example market at its peak: rates a tenth over its yearly average
  const cold = -0.2; // and one deep in its dead zone
  const up = season(hot);
  const down = season(cold);

  return article({
    id: "seasons-and-cycles",
    section: "from-zero",
    title: "Seasons and cycles",
    summary: "Why freight swells and shrinks through the year and over the years: produce seasons, the retail peak, holidays, booms and busts, and how LANES moves volume and rates with them.",
    level: "basics",
    body: [
      p(`Freight is not steady. The same lane can pay handsomely in May and miserably in July, and the whole country's market can swing from "every truck is booked" to "nobody can find a load" in under two years. Knowing the rhythm is half of knowing where to be.`),
      fromZero(
        [
          p(`Trucks carry what people make, grow and buy, so freight follows the calendar of making, growing and buying. Strawberries ripen in Florida before they ripen in Michigan. Stores stock up for the holidays months ahead. Factories slow down in the last week of December. Each of those shows up on the load board as more loads, fewer loads, or different places to find them.`),
        ],
        "Freight follows the calendar",
      ),
      h2("The year's seasons"),
      h3("Produce"),
      p(`The ${term("produce-season")} is the big one for refrigerated freight. It starts in the far south (Florida, south Texas and the border crossings) in late winter and spring, moves north with the harvest through the summer, and winds down in the fall. Wherever the harvest is, reefers are scarce and rates jump. A few weeks later, the same market goes quiet.`),
      p(`It pulls dry vans and flatbeds along with it: a reefer shortage sends some shippers to vans, and growing regions also ship packaging, equipment and building materials.`),
      h3("The retail peak"),
      p(`Stores fill their shelves for the holidays starting in late summer. Imports land at the ports, move to warehouses, then out to stores, so dry-van freight builds through the fall.`),
      h3("Holidays and quarter-ends"),
      p(`Around the big holidays, shippers close and drivers go home, and freight thins out. Many shippers also push goods out the door before the end of a quarter, which makes for a small rush. Regulators shake things up too: during a three-day roadside inspection blitz every year, some trucks just stay parked, and the market tightens.`),
      julia(`Every year someone discovers produce season as if it were a secret. It's in the almanac. It's also in my left knee, which has hauled enough strawberries to know when May is coming.`),
      h2("The cycle"),
      p(`On top of the seasons there's the ${term("freight-cycle")}, a slow swing of the whole market over a few years. It runs like this:`),
      flow(
        [
          { label: "Freight booms", sub: "rates climb", tone: "good" },
          { label: "Trucks are bought", sub: "new carriers start", via: "so" },
          { label: "Too many trucks", sub: "rates fall", tone: "bad", via: "they arrive late" },
          { label: "Carriers leave", sub: "rates recover", tone: "accent", via: "so" },
        ],
        { caption: "The freight cycle: capacity always arrives a little after it was needed." },
      ),
      p(`The trap is timing. New trucks take months to build and deliver, and a new carrier takes time to find its feet, so the extra trucks a boom calls for tend to arrive just as the boom is ending. You could see it clearly in the last few years: the boom of 2021 brought a wave of new carriers, and the long slump after it sent many of them out of business again. Analysts follow published indexes of shipments and spending on freight to tell which part of the cycle they're in.`),
      h2("How LANES does it"),
      h3("Every market has its own season"),
      p(`Each market in LANES follows a regional curve built from real freight-rate seasonality: a slow build, a peak, a steep fall, then a quiet spell. Dry vans and reefers each have their own curve, and flatbeds follow the van curve at ${pct(s.flatbedFromVan)} strength.`),
      list([
        `South Florida produce builds through winter, runs hot from late April through May, drops steeply in June and stays quiet into the fall.`,
        `Georgia and the Carolinas pick up in June as Florida fades; the West and North run later, into summer and fall.`,
        `The year's last two weeks run at ${pct(s.lateDecVolume)} of the usual freight, for the holidays.`,
      ]),
      p(`A market's season comes down to its swing, which is how far its rates are above or below their yearly average this week. That swing moves two things at once. Freight volume moves by ${num(s.volumeGain, Number.isInteger(s.volumeGain) ? 0 : 1)}× the swing (kept within ×${s.volumeClamp[0]}–${s.volumeClamp[1]}), and the posted rate moves by ${num(s.rateGain, 1)}× the swing (kept within ×${s.rateClamp[0]}–${s.rateClamp[1]}). More freight also tightens the market, which pushes rates up a bit more.`),
      example({
        title: "Two markets in the same week",
        lines: [
          { say: `A market at its peak, swing +${pct(hot)}: freight volume`, fig: `×${num(up.volume, 2)}` },
          { say: `…and its posted rates`, fig: `×${num(up.rate, 2)}` },
          { say: `A market in its quiet spell, swing −${pct(-cold)}: freight volume`, fig: `×${num(down.volume, 2)}` },
          { say: `…and its posted rates`, fig: `×${num(down.rate, 2)}` },
        ],
        note: `${down.rate === s.rateClamp[0] ? `The quiet market's rates are as low as they go: they can't drop below ×${s.rateClamp[0]} of normal, no matter how slow the season gets. ` : ""}A truck that delivers into it will wait longer for a load out, and earn less on it.`,
      }),
      bars(
        [
          { label: "Peak: volume", value: up.volume, tone: "good", text: `×${num(up.volume, 2)}` },
          { label: "Peak: rates", value: up.rate, tone: "good", text: `×${num(up.rate, 2)}` },
          { label: "Normal", value: 1, tone: "plain", text: "×1" },
          { label: "Quiet: rates", value: down.rate, tone: "warn", text: `×${num(down.rate, 2)}` },
          { label: "Quiet: volume", value: down.volume, tone: "bad", text: `×${num(down.volume, 2)}` },
        ],
        { caption: "A season moves how much freight there is and what it pays." },
      ),
      h3("The country's cycle"),
      p(`Above the seasons, national freight demand rises and falls in a slow wave with some noise in it, a stand-in for the real freight index. It moves every market's volume together, and rates follow, because there are more or fewer loads for each truck. The market report on Company shows it as one number: above ${num(DEMAND_BOOM_AT, 1)} is a boom, and below ${num(DEMAND_SLUMP_AT, 1)} is a slump. Just like in real life, booms tempt everyone to buy trucks, and new trucks take a while to arrive from the dealer, often just as the market turns.`),
      h3("The dials that keep money steady"),
      p(`LANES also runs published dials that keep the money supply in check. Each month, if more money is coming into the game than leaving it, they can trim the freight the computer-run shippers post (by up to ${pct(st.volumeStepPerMonth)} a month) and nudge the price of diesel; when less is coming in, they go the other way. The game announces what they do, so nothing is secret, and ${link("booms-and-busts")} explains them.`),
      table(
        ["", "Real world", "LANES"],
        [
          ["Seasons", "Harvests, holidays, retail peak, quarter-ends", "A regional curve for each market and trailer, plus the year-end holidays"],
          ["Cycle", "Years-long booms and busts", "A slow national wave with noise"],
          ["Capacity overshoot", "Trucks ordered in a boom arrive late", "The same: the dealer's lead time grows with its backlog"],
          ["Policy", "None: the market is the market", "Published dials that keep the money supply steady"],
        ],
      ),
      h2("What it means for your decisions"),
      list([
        `<b>Go where the season is going.</b> The money is in getting there as a market heats up, not after everyone already knows.`,
        `<b>Watch the way out.</b> A load into a market in its quiet spell pays you to get there, then leaves you waiting.`,
        `<b>Don't buy at the top.</b> A truck you order in a boom may show up in a slump, with its loan payments already running.`,
        `<b>Keep a cushion for the bust.</b> A slump hits every market at once; there's nowhere to drive away from it.`,
      ]),
      h2("Common mistakes"),
      list([
        `Judging a lane by one good week.`,
        `Expanding because rates are high today rather than because they'll be high when the truck arrives.`,
        `Forgetting the holidays: the last two weeks of the year are thin everywhere.`,
      ]),
      julia(`A boom feels like skill and a slump feels like bad luck. Mostly they're both weather. Pack for both.`, "concerned"),
      inLanes({ screen: "More › Company", control: "Market report, Seasons now" }, [
        p(`The market report shows the country's freight demand, and the <b>Seasons now</b> card names the hottest and coldest markets this week. Each load on the board shows its origin's season, and Rates shows lane rates by trailer.`),
        p(`<b>What LANES keeps:</b> regional seasons from real seasonality, a holiday lull, a national cycle, capacity that arrives late. <b>What it simplifies:</b> one curve per market and trailer, no quarter-end rush or inspection week, and a cycle that is a stand-in rather than live data. <b>Read next:</b> ${link("seasons")}, ${link("booms-and-busts")}, ${link("play-the-seasons")}.`),
      ]),
      p(`Before this: ${link("safety-enforcement")}. After it: ${link("drivers-and-dispatchers")}.`),
    ],
  });
};
