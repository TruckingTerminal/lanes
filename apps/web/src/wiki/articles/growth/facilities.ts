import type { EconomyConfig } from "@lanes/config";
import { mapTrucksSaid } from "../../../copy.js";
import { article, days, enginePay, example, fd, flow, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** The open cities' names, for the starting cities freight.openMap names (ids otherwise). */
const CITY: Record<string, string> = { DAL: "Dallas", HOU: "Houston", MEM: "Memphis", ATL: "Atlanta" };
const and = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** C10: Facilities: becoming a shipper, what a facility ships, how its freight pays, and what limits it. */
export default (cfg: EconomyConfig) => {
  const F = cfg.facilities;
  const T = F.types;
  const st = cfg.token.staking;
  const tiersOn = st.enabled && !st.lockDiscounts.enabled;
  const rounds = cfg.time.boardRoundHours.length;
  const fee = cfg.board.posterFeePct;
  const tax = cfg.costs.salesTax;
  const openDay = cfg.unlockLadder.enabled ? cfg.unlockLadder.layers.businesses.afterDays : 0;
  const humansOnly = cfg.population.humansOnly.enabled;
  const om = cfg.freight.openMap;
  const windows = cfg.windows.enabled;

  // The worked example: one warehouse load on a lane of 500 miles out of an even market, hauled by another carrier at its
  // reference; the reference and the ceiling as the engine prices them in a new world (kit.ts enginePay). The goods are
  // worth the reference without the lost-load memory (freight.ts facilityRef), the same in an even market.
  const miles = 500;
  const priced = enginePay(cfg).board({ miles });
  const ref = priced.ref;
  const sale = ref * T.warehouse.saleValueOfRef * miles;
  const carrier = ref * miles;
  const board = fee * sale;
  const margin = sale - carrier - board;
  const perWeek = T.warehouse.loadsPerRound * rounds * 7;
  const weekMargin = margin * perWeek - T.warehouse.upkeepPerWeekFd;
  // A facility load's ceiling (freight.ts newLoad): the most a carrier may be paid.
  const ceilingPay = priced.ceiling * miles;
  const atCeiling = sale - ceilingPay - board;

  const eqName = (e: string) => (e === "van" ? "Dry van" : e === "reefer" ? "Reefer" : e === "flatbed" ? "Flatbed" : "By the city's industry");
  const capLine = tiersOn
    ? `How many you may own depends on your stake: ${st.facilityTiers.map(([n, s]) => (s > 0 ? `${num(n)} with ${fd(s)} staked` : `${num(n)} with nothing staked`)).join(", ")}; never more than ${num(F.maxPerCompany)}.`
    : `A company may own ${num(F.maxPerCompany)}.`;

  const haulers = humansOnly
    ? `In the shared world the carriers that book it are other players, or your own trucks: the game runs no carriers there. In a test world they are the stand-in carriers and you.`
    : `Any carrier may book it: other players, the carriers the game runs, or your own trucks.`;

  const map = om.enabled
    ? [
        p(
          `The world opens one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. A facility can't be bought in a city that isn't open yet, and a facility's loads go only to open cities. A new city opens once the trucks in the open ones have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}. ${link("the-map-opens-city-by-city", "The map opens city by city")} has the rest.`,
        ),
      ]
    : [];

  return article({
    id: "facilities",
    section: "growth",
    title: "Facilities",
    summary: "How a company becomes a shipper: what a warehouse, a cold store or a factory ships, how its freight pays the owner, and what limits it.",
    level: "game",
    body: [
      p(
        `Most companies in LANES haul other people's freight. A ${term("facility", "facility")} lets yours make its own. You buy a building in a city; it ships loads from there every round; the market buys the goods when they arrive; you pay whoever hauled them and keep the difference.${openDay > 0 ? ` Facilities open on day ${num(openDay)}, with businesses.` : ""}`,
      ),
      fromZero(
        [
          p(
            `A ${term("shipper", "shipper")} is the company that owns the goods. It doesn't have to own a truck: it hires carriers, directly or through a broker, and pays them to move the goods. Its profit is in the goods, not the haul. The freight bill is one of its costs.`,
          ),
        ],
        "Shippers",
      ),
      h2("The three kinds"),
      table(
        ["", "Price", "Upkeep a week", `Loads a day, about`, "Freight", "For sale"],
        (["warehouse", "coldStorage", "factory"] as const).map((k) => [
          k === "warehouse" ? "Warehouse" : k === "coldStorage" ? "Cold storage" : "Factory",
          fd(T[k].priceFd),
          fd(T[k].upkeepPerWeekFd),
          num(T[k].loadsPerRound * rounds, 1),
          eqName(T[k].equipment),
          `${num(T[k].pocCap)} in the world`,
        ]),
        `Loads a day before the city's seasons, weather and economy move them. ${tax.enabled ? `Sales tax of ${pct(tax.pct)} on the price.` : ""}`,
      ),
      p(
        `A factory ships what its city makes: flatbed freight where industry or energy leads, reefer where food does, dry van everywhere else. ${capLine} Only so many of each kind exist in the world; the Dealer shows how many are left.`,
      ),
      h2("How a facility's freight pays"),
      flow(
        [
          { label: "Your facility", sub: "posts a load", tone: "accent" },
          { label: "A carrier", sub: "books and hauls it", via: "posts" },
          { label: "The market", sub: "buys the goods", via: "delivers", tone: "good" },
          { label: "You", sub: "pay the carrier, keep the rest", via: "pays you" },
        ],
        { caption: "A facility load, from the post to the payout." },
      ),
      list([
        `<b>Posting.</b> Each round your facility puts its loads on the board, from its city to destinations along its lanes. The pay posted starts from the lane's reference rate, as any shipper's load does. Your company's ${link("vetting", "vetting")} setting decides which carriers may book it.`,
        `<b>Who hauls.</b> ${haulers}`,
        `<b>Delivery.</b> When the load arrives, the market buys the goods. The ${term("goods-value", "goods value")} is the lane's reference rate × the miles × ${num(T.warehouse.saleValueOfRef, 2)} for a warehouse, ${num(T.coldStorage.saleValueOfRef, 2)} for cold storage and ${num(T.factory.saleValueOfRef, 2)} for a factory.`,
        `<b>The bill.</b> You owe the carrier its rate for the haul. The board takes a fee of ${pct(fee)} of the goods value from you as the poster.`,
        `<b>Miles.</b> You earn ${num(F.shipperMilesPerMile, 2)} ${link("miles", "Miles")} for each mile another carrier hauls your freight.`,
        `<b>Your own trucks.</b> They can haul your freight too. You pay yourself nothing for the haul; the goods still sell. You earn no shipper Miles on those loads.`,
      ]),
      example({
        title: `One warehouse load on a lane of ${mi(miles)}, hauled by another carrier at the reference rate`,
        lines: [
          { say: `Goods value: ${perMile(ref)} × ${mi(miles)} × ${num(T.warehouse.saleValueOfRef, 2)}`, fig: fd(sale) },
          { say: `Paid to the carrier: ${perMile(ref)} × ${mi(miles)}`, fig: fd(carrier), op: "−" },
          { say: `Board fee: ${pct(fee)} of the goods value`, fig: fd(board), op: "−" },
        ],
        result: { say: "Kept on the load", fig: fd(margin), op: "=" },
        note: `At about ${num(perWeek)} loads a week that is ${fd(margin * perWeek)}, less the ${fd(T.warehouse.upkeepPerWeekFd)} upkeep: ${fd(weekMargin)} a week before a carrier asks more or a load goes unhauled. A carrier may be paid up to the load's ${term("ceiling", "ceiling")}, ${pct(cfg.rates.npcCeilingMarkup)} of the reference: at ${fd(ceilingPay)} this load would ${atCeiling >= 0 ? `leave ${fd(atCeiling)}` : `lose ${fd(-atCeiling)}`}. The reference here is an even market's at the rate level a new world opens with; a real lane's moves with its market.`,
      }),
      h3("What limits a city's facilities"),
      p(
        `A city has only so much freight. Facilities there can take up to ${pct(F.maxPlayerShareOfHub)} of it, of each kind of trailer; the game's shippers keep the rest. Past that, every facility of that kind in the city ships less, all scaled down together. A crowded city pays each owner less.`,
      ),
      ...(windows
        ? [
            p(
              `A load nobody books before its pickup window closes is lost. Its goods go unsold and the market pays nothing for them. The pay you post doesn't rise on its own to find a carrier.`,
            ),
          ]
        : []),
      ...map,
      julia(`Owning the freight is a different feeling. Suddenly you're the one hoping a carrier shows up on time.`),
      inLanes({ screen: "More › Dealer › Facilities", control: "a kind › a city · loads/day" }, [
        p(
          `Each kind shows its price, its upkeep and how many are left. Under it, the three cities where it would ship most today, each with its loads a day. Tap one and the game asks once, with the upkeep named, before it buys.`,
        ),
        p(`Facilities other players are selling show on the Business screen, under what's for sale.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The margin is thin, and the carrier's pay sets it.</b> Each load leaves the gap between its goods value and what its carrier is paid; a load booked near its ceiling can leave nothing, or less.`,
        `<b>The upkeep comes first.</b> Count the loads a week it must ship, at a margin a carrier will accept, before it covers its upkeep.`,
        `<b>Pick the city for its lanes.</b> A facility's loads go where its lanes go. Freight that carriers want to haul gets booked.`,
        `<b>Your own fleet can be your carrier.</b> A company with trucks at the city hauls its own freight and keeps the haul's cost in the family.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Buying in a crowded city.</b> Past the facilities' share, every one there ships less.`,
        `<b>Strict vetting on your own freight.</b> Fewer carriers may book it, and a load that sits past its window is lost.`,
        `<b>Forgetting the board fee.</b> It's on the goods value, not the haul.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("businesses", "Businesses")}, ${link("how-freight-is-priced", "How freight is priced")}.`,
        `Alongside: ${link("vetting", "Vetting")}, ${link("delivery-windows", "Delivery windows")}.`,
        `Next: ${link("your-brokerage", "Your brokerage")}.`,
      ]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "facilities").html,
    ],
  });
};
