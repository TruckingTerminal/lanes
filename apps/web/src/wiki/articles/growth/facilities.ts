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
    ? `How many you can own depends on your stake: ${st.facilityTiers.map(([n, s]) => (s > 0 ? `${num(n)} with ${fd(s)} staked` : `${num(n)} with nothing staked`)).join(", ")}. You can never own more than ${num(F.maxPerCompany)}.`
    : `A company can own up to ${num(F.maxPerCompany)}.`;

  const haulers = humansOnly
    ? `In the shared world, other players book it, or your own trucks haul it. The game doesn't run any carriers there. In a test world, it's the stand-in carriers and you.`
    : `Any carrier can book it: other players, the carriers the game runs, or your own trucks.`;

  const map = om.enabled
    ? [
        p(
          `The world opens one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. You can't buy a facility in a city that isn't open yet, and a facility's loads only go to open cities. A new city opens once the open cities have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains the rest.`,
        ),
      ]
    : [];

  return article({
    id: "facilities",
    section: "growth",
    title: "Facilities",
    summary: "How a company becomes a shipper: what warehouses, cold storage and factories ship, how their freight pays the owner, and what limits them.",
    level: "game",
    body: [
      p(
        `Most companies in LANES haul other people's freight. A ${term("facility", "facility")} lets yours make its own. You buy a building in a city, and it ships loads from there every round. The market buys the goods when they arrive. You pay whoever hauled them and keep the difference.${openDay > 0 ? ` Facilities open on day ${num(openDay)}, the same day as businesses.` : ""}`,
      ),
      fromZero(
        [
          p(
            `A ${term("shipper", "shipper")} is the company that owns the goods. It doesn't have to own a truck. It hires carriers, directly or through a broker, and pays them to move the goods. It makes its profit on the goods, not the haul. The freight bill is one of its costs.`,
          ),
        ],
        "Shippers",
      ),
      h2("The three kinds"),
      table(
        ["", "Price", "Upkeep per week", `Loads per day, about`, "Freight", "For sale"],
        (["warehouse", "coldStorage", "factory"] as const).map((k) => [
          k === "warehouse" ? "Warehouse" : k === "coldStorage" ? "Cold storage" : "Factory",
          fd(T[k].priceFd),
          fd(T[k].upkeepPerWeekFd),
          num(T[k].loadsPerRound * rounds, 1),
          eqName(T[k].equipment),
          `${num(T[k].pocCap)} in the world`,
        ]),
        `These are loads per day, before the city's seasons, weather and economy change them. ${tax.enabled ? `You also pay a sales tax of ${pct(tax.pct)} on the price.` : ""}`,
      ),
      p(
        `A factory ships what its city makes. That's flatbed freight in cities where industry or energy leads, reefer freight where food leads, and dry van freight everywhere else. ${capLine} There are only so many of each kind in the world, and the Dealer shows how many are left.`,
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
        `<b>Posting.</b> Each round, your facility puts its loads on the board, going from its city to places along its lanes. The posted pay starts from the lane's reference rate, just like any shipper's load. Your company's ${link("vetting", "vetting")} setting decides which carriers can book it.`,
        `<b>Who hauls.</b> ${haulers}`,
        `<b>Delivery.</b> When the load arrives, the market buys the goods. The ${term("goods-value", "goods value")} is the lane's reference rate × the miles × ${num(T.warehouse.saleValueOfRef, 2)} for a warehouse, ${num(T.coldStorage.saleValueOfRef, 2)} for cold storage and ${num(T.factory.saleValueOfRef, 2)} for a factory.`,
        `<b>The bill.</b> You owe the carrier its rate for the haul. The board also charges you, as the poster, a fee of ${pct(fee)} of the goods value.`,
        `<b>Miles.</b> You earn ${num(F.shipperMilesPerMile, 2)} ${link("miles", "Miles")} for each mile another carrier hauls your freight.`,
        `<b>Your own trucks.</b> They can haul your freight too. You don't pay yourself for the haul, and the goods still sell. You don't earn shipper Miles on those loads.`,
      ]),
      example({
        title: `One warehouse load on a lane of ${mi(miles)}, hauled by another carrier at the reference rate`,
        lines: [
          { say: `Goods value: ${perMile(ref)} × ${mi(miles)} × ${num(T.warehouse.saleValueOfRef, 2)}`, fig: fd(sale) },
          { say: `Paid to the carrier: ${perMile(ref)} × ${mi(miles)}`, fig: fd(carrier), op: "−" },
          { say: `Board fee: ${pct(fee)} of the goods value`, fig: fd(board), op: "−" },
        ],
        result: { say: "Kept on the load", fig: fd(margin), op: "=" },
        note: `At about ${num(perWeek)} loads a week, that's ${fd(margin * perWeek)}. Take off the ${fd(T.warehouse.upkeepPerWeekFd)} upkeep and you have ${fd(weekMargin)} a week, as long as no carrier asks for more and no load goes unhauled. You can end up paying a carrier as much as the load's ${term("ceiling", "ceiling")}, which is ${pct(cfg.rates.npcCeilingMarkup)} of the reference. At ${fd(ceilingPay)}, this load would ${atCeiling >= 0 ? `leave ${fd(atCeiling)}` : `lose ${fd(-atCeiling)}`}. The reference here is for an even market at the rate level a new world opens with. A real lane's reference moves with its market.`,
      }),
      h3("What limits a city's facilities"),
      p(
        `A city only has so much freight. For each kind of trailer, the facilities there can take up to ${pct(F.maxPlayerShareOfHub)} of it, and the game's shippers keep the rest. Past that point, every facility of that kind in the city ships less, and they're all scaled down together. A crowded city pays each owner less.`,
      ),
      ...(windows
        ? [
            p(
              `If nobody books a load before its pickup window closes, the load is lost. Its goods go unsold, and the market pays you nothing for them. The pay you post doesn't go up by itself to attract a carrier.`,
            ),
          ]
        : []),
      ...map,
      julia(`Owning the freight is a different feeling. Suddenly you're the one hoping a carrier shows up on time.`),
      inLanes({ screen: "More › Dealer › Facilities", control: "a kind › a city · loads/day" }, [
        p(
          `Each kind shows its price, its upkeep and how many are left. Under that are the three cities where it would ship the most today, each with its loads a day. Tap one, and the game shows you the upkeep and asks you to confirm once before it buys.`,
        ),
        p(`If other players are selling facilities, you'll find them on the Business screen, under what's for sale.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The margin is thin, and the carrier's pay sets it.</b> What you keep on a load is the gap between its goods value and what its carrier gets paid. A load booked near its ceiling can leave you nothing, or even lose money.`,
        `<b>The upkeep comes first.</b> Before you buy, count how many loads a week it has to ship to cover its upkeep, at a margin that still leaves enough to pay a carrier.`,
        `<b>Pick the city for its lanes.</b> A facility's loads go where its lanes go. Freight that carriers want to haul gets booked.`,
        `<b>Your own fleet can be your carrier.</b> If you have trucks in the city, they can haul your freight and keep the cost of the haul in the family.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Buying in a crowded city.</b> Once a city's facilities reach their share, every one of them ships less.`,
        `<b>Strict vetting on your own freight.</b> Fewer carriers can book it, and a load that sits past its window is lost.`,
        `<b>Forgetting the board fee.</b> It's charged on the goods value, not on the haul.`,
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
