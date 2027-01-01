import type { EconomyConfig } from "@lanes/config";
import { LEAST_FOR_RAISE, cleanLoads, countWord, fallOffHow, fallOffSaid, fallOffVaries, tenderReach, tenderWalk, walkFrom } from "../../../brokerrules.js";
import { brokeredSaid, localFreightRuns, tenderMost } from "../../../localfreight.js";
import { standInsSaid } from "../../../copy.js";
import { DESK } from "../../../copy-broker.js";
import { article, days, enginePay, example, fd, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/** C11: Your brokerage: forming one, the bond, the tenders that come to it, posting them, and the rules between it and your carrier. */
export default (cfg: EconomyConfig) => {
  const k = cfg.brokerage;
  const bond = cfg.token.staking.roles.broker;
  const licence = cfg.permits.brokerLicenseRenewalFd;
  const [suretyLo, suretyHi] = cfg.permits.suretyPctPerYear;
  const fee = k.transferFeePct;
  const [bandLo, bandHi] = k.band;
  const boardFee = cfg.board.posterFeePct;
  const risk = cfg.brokerRisk;
  const tenderH = cfg.contracts.tenderHours;
  const openDay = cfg.unlockLadder.enabled ? cfg.unlockLadder.layers.brokerage.afterDays : 0;
  const humansOnly = cfg.population.humansOnly.enabled;
  const om = cfg.freight.openMap;
  const follow = cfg.freight.followTrucks;
  const vet = cfg.fraud.vetting;
  const win = cfg.windows;
  const clean = cleanLoads(cfg);
  const cleanN = countWord(clean);
  const reach = tenderReach(cfg);
  const byCity = fallOffVaries(cfg) ? cfg.brokerage.fallOffByCity! : null;
  // The lost load's example: a city's past week (an illustration), and the part hauled as the engine works it out
  // (tenderCover.ts cityHauled).
  const lostEx = { hauled: 16, lost: 30 };
  const lostShare = byCity ? (lostEx.hauled + byCity.leanLoads) / (lostEx.hauled + lostEx.lost + byCity.leanLoads) : 1;

  // Forming with the default working cash: what the carrier must hold.
  const capital = bond + licence + k.startCashFd;
  const formFd = capital * (1 + fee);
  const surety = (pct: number) => cfg.permits.brokerBondFd * pct;
  // With the pools on, the surety pool writes the bond at up to its thin markup, or the NPC surety at its backstop markup
  // (engine step.ts): the most a year is the worst credit's at the larger of the two.
  const pools = cfg.token.pools;
  const suretyMark = pools.enabled ? Math.max(pools.surety.thinMarkup, pools.surety.backstopMarkup) : 1;

  // The worked example: a shipper load of 600 miles. The shipper pays its contract with brokers, signed when its market was
  // even, at the markup a shipper's own ceiling has (freight.ts contractRefOf and tenderToBroker), as the engine prices
  // the contract in a new world (kit.ts enginePay); posted at the default margin and taken by a carrier at the most the
  // load pays.
  const miles = 600;
  const shipper = enginePay(cfg).contract({ miles }) * cfg.rates.npcCeilingMarkup;
  const ceiling = shipper * (1 - k.defaultMarginPct);
  const billed = shipper * miles;
  const paid = ceiling * miles;
  const feeFd = boardFee * billed;
  const kept = billed - paid - feeFd;
  const under = 0.05; // a carrier taking it 5% under the ceiling
  const keptUnder = billed - ceiling * (1 - under) * miles - feeFd;
  // The example load going unbooked with brokerage.tenderWalk on, round by round (brokerrules.ts walkFrom, the engine's own
  // steps), against the shipper's own load on the same haul.
  const walk = tenderWalk(cfg);
  const ownLoad = enginePay(cfg).board({ miles });
  const opens = Math.min(ownLoad.bookNow, ceiling);
  const walked = walk ? [{ ship: shipper, ceiling, bookNow: opens }, ...walkFrom(walk, { ship: shipper, ceiling, bookNow: opens }, ownLoad.ceiling)] : [];
  const margins = [0.02, k.defaultMarginPct, 0.08, 0.12].filter((m, i, xs) => xs.indexOf(m) === i).sort((x, y) => x - y);

  const rivals = humansOnly
    ? `In the shared world, every other brokerage belongs to a player. The game doesn't run any. In a test world, the only other companies are the ${standInsSaid(cfg, "stand-in carriers the game runs")}. None of them starts a brokerage, so yours is the only one there.`
    : `You compete with the brokerages the game runs and with the ones other players run. A shipper picks among all of them the same way.`;
  const haulers = humansOnly
    ? `In the shared world, the carriers that book your loads are other players' and your own. In a test world, they're the stand-in carriers and your own.`
    : `Carriers run by players can book your loads, and so can the ones the game runs.`;
  const floorLine = k.playerCarrierFloor
    ? humansOnly
      ? `Every carrier in the shared world belongs to a player, so every load you post there has to pay the carrier at least the lane's floor, which is ${pct(bandLo)} of the lane's recent market rate. The game refuses any bid or Book now below that.`
      : `A player's carrier can't take a load from another player's brokerage for less than the lane's floor, which is ${pct(bandLo)} of the lane's recent market rate.`
    : "";

  // brokerage.refusePostUnderFloor (it reads playerCarrierFloor's floor): a post by hand under the lane's floor is refused,
  // and the standing order declines a tender whose shipper's whole rate is under it (brokerage.ts postHeld, holdsAtEnd).
  const refuseUnder = k.playerCarrierFloor === true && k.refusePostUnderFloor === true;

  return article({
    id: "your-brokerage",
    section: "growth",
    title: "Your brokerage",
    summary: "How to form a brokerage alongside your carrier, what the bond and the license cost, how shippers' loads get to it, how to post them, and the rules between your two companies.",
    level: "game",
    body: [
      p(
        `A ${term("broker", "broker")} owns no trucks. It takes a shipper's load, finds a carrier to haul it, and keeps the difference between what the shipper pays and what the carrier is paid. In LANES, you can run one alongside your carrier. It's a second company of yours that posts freight for other carriers to haul${openDay > 0 ? `, and you can open it from day ${num(openDay)} of the world` : ""}.`,
      ),
      fromZero(
        [
          p(
            `Real freight brokers need a license and a bond. The bond is a guarantee, written by a surety company, that the carriers they hire will get paid even if the broker fails. The broker pays the surety company a yearly premium, and it's higher with poor credit. Shippers give loads to brokers they trust to find a truck at a fair price. Carriers haul for brokers they trust to pay.`,
          ),
          p(`A broker makes its money on the spread, the gap between what the shipper pays and what the carrier gets. The risks are a shipper that doesn't pay and a load nobody hauls.`),
        ],
        "Freight brokerage",
      ),
      h2("Forming one"),
      p(`Each player can have one carrier and one brokerage. Your carrier can form the brokerage from the Brokerage screen when:`),
      list([
        ...(openDay > 0 ? [`the world has reached day ${num(openDay)};`] : []),
        `your carrier's authority is active and it isn't being liquidated (shut down and sold off to pay what it owes);`,
        `it has no overdue bills and isn't below its own stake;`,
        `and it has enough money for the capital below.`,
      ]),
      steps([
        `<b>Name it.</b> Its home is your carrier's home city, and that never changes.`,
        `<b>Fund it.</b> The capital comes from your carrier. It has to be at least the ${term("broker-bond", "bond")}, ${fd(bond)}, and the license, ${fd(licence)}. Any working cash goes on top of that. The form starts you with ${fd(k.startCashFd)} of working cash, and you can change it. Moving the money costs ${pct(fee)}, which goes to the game's reserve.`,
        `<b>Set its terms.</b> Choose your margin (${pct(k.defaultMarginPct)} to start), the most loads it can have open at once (${num(k.defaultOpenLoads)} to start), and who can haul them.`,
      ]),
      table(
        ["", "Amount", "What it is"],
        [
          ["Bond", fd(bond), "Held, not spent, for as long as you run the brokerage. It pays your carriers if you can't."],
          ["License", fd(licence), "A cost. You pay it when you form the brokerage and again when it's renewed."],
          ["Working cash", fd(k.startCashFd), "Yours to run the business on. You choose how much."],
          [`Transfer fee, ${pct(fee)}`, fd(formFd - capital), "A cost on all the money you move."],
          [
            "Surety",
            `${fd(surety(suretyLo))} to ${fd(surety(suretyHi) * suretyMark)} per year`,
            `A cost, charged daily. It's ${pct(suretyLo)} to ${pct(suretyHi)} of the bond per year, and less with better credit.${suretyMark > 1 ? ` It can cost up to ${pct(suretyMark - 1)} more when the surety pool is running low or can't write the bond.` : ""}`,
          ],
        ],
        `With the working cash the form starts you at, your carrier needs ${fd(formFd)}.`,
      ),
      p(
        `The brokerage doesn't get a starting grant, and it doesn't share your carrier's credit. It starts with a credit score of its own and builds it with its own record. In the beta, the bond is a beta stake. The form says what happens to it when the token launches, and ${link("the-token", "The token")} explains more.`,
      ),
      h2("Where its loads come from"),
      p(
        `${brokeredSaid(cfg)} of the freight the game's shippers post is offered to a broker first. That offer is called a tender.${tenderMost(cfg)} Each round, the shipper picks one of the brokers that can take the load. To be one of them, a broker needs a license, room under its bond, and fewer open loads than its maximum. If no broker can take the load, it goes on the board as the shipper's own. A broker with a thinner margin and better credit is more likely to get picked, and the margin counts the most. ${rivals}`,
      ),
      ...(reach
        ? [
            p(
              `Shippers also look for a truck before they offer you a load. One with the right trailer has to be within ${mi(reach.miles)} of the pickup, or due to be once it delivers. It needs a driver, and its company has to pass your vetting. Your own carrier's trucks count too. Each of those trucks makes room for ${reach.loadsPerTruck === 1 ? "one open load" : `${countWord(reach.loadsPerTruck)} open loads`} from players' brokerages, and all the brokerages share that room. When it's full, or when no truck is near, the load goes on the board as the shipper's own.`,
            ),
          ]
        : []),
      ...(!humansOnly && win.enabled && win.coverEveryBroker
        ? [
            p(
              `Shippers also watch how well brokers get their loads hauled. If the brokers the game runs in a city lost ${pct(win.brokerMaxLostShare)} or more of the loads they took over the last ${days(win.coverDays)}, shippers there stop tendering to any broker, including yours, until that improves.`,
            ),
          ]
        : []),
      ...(follow.enabled
        ? [
            p(
              localFreightRuns(cfg)
                ? `Tenders depend on the trucks in each city, too. Every city posts freight, but its shippers offer it to brokers only as far as trucks work there. A city with plenty of trucks sends the most tenders, and a city with none doesn't send any. ${link("the-map-opens-city-by-city")} explains how each city's freight follows its trucks.`
                : `How much freight the game's shippers post depends on how many trucks there are to haul it, so the number of tenders grows and shrinks with the world's fleet. ${link("the-open-economy", "The open economy")} explains how.`,
            ),
          ]
        : []),
      ...(om.enabled
        ? [p(`Only open cities post freight. A city that hasn't opened yet doesn't send any tenders or take any. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains how cities open.`)]
        : []),
      h3("Offered to you"),
      p(
        `When a shipper picks your brokerage, the tender doesn't go straight to the board. It waits for you for ${hours(tenderH)}, on the Book under "Offered to you", and shows what the shipper pays and what you'd post it at. You have three choices:`,
      ),
      list([
        `<b>Post it</b> to the board at your margin. The load's ${term("ceiling", "ceiling")}, the most any carrier can be paid, is the shipper's rate minus your margin.${walk?.raises ? ` It can go up later, if the shipper raises its pay (see As pickup gets close, below).` : ""} You can post at a thinner margin than the one you were picked at, but never a fatter one.${refuseUnder ? ` The game refuses a post that would pay less than the lane's floor, which is ${pct(bandLo)} of the lane's recent market rate, because no other player's carrier can take a load below it. The card shows the floor next to your pay and marks any margin that falls below it. If your post is refused, the game tells you why and what you can do. You can use a lower margin if one clears the floor. If none does, you can decline the tender, as long as it's one you're allowed to decline.` : ""}`,
        `<b>Offer it to your own carrier</b> at a rate inside the lane's band (see below).`,
        `<b>Decline it.</b> It goes to the open board as the shipper's own freight.`,
      ]),
      p(
        `If you don't decide in time, your ${term("standing-orders", "standing order")} decides for you. If you've told it to, it first offers the load to your carrier when one of your trucks is idle in the pickup city with a driver and the right trailer. A load your carrier passed to you never goes back to that carrier. Otherwise, it posts the load at its margin.${refuseUnder ? ` If even the shipper's full rate is below the lane's floor, it declines the tender instead. It can't decline a load your carrier passed to you, so it posts that one.` : ""}`,
      ),
      h2("On the board"),
      p(`${haulers} Your vetting setting decides which ones:`),
      table(
        ["Vetting", "Who can haul"],
        [
          ["Open", "Any carrier"],
          ["Standard", `${days(vet.standard.minAuthorityDays)} of authority or more${clean ? `, or ${cleanN} loads delivered, with none released or missed` : ""}`],
          ["Strict", `${days(vet.strict.minAuthorityDays)} of authority and ${num(vet.strict.minDelivered)} loads delivered`],
        ],
        `New brokerages start at Standard. ${link("vetting", "Vetting")} explains the full rule.`,
      ),
      ...(humansOnly
        ? [p(`When a world has just opened, every carrier's authority is new. ${clean ? `Until the first ones have delivered ${cleanN} loads, no carrier passes Standard, and none passes Strict until the first ones reach ${days(vet.strict.minAuthorityDays)}. ${reach ? "Until then, shippers don't offer you any loads at that level, and one you've already posted just waits." : "A load you post that way just waits."}` : `Until the first ones reach ${days(vet.standard.minAuthorityDays)}, no carrier passes Standard or Strict, and a load you post that way just waits.`} Open lets anyone haul it. A hot load (one with a very tight window) also needs a team of two drivers, because a solo driver can't make the window legally. If nobody can take a load, the desk tells you so.`)]
        : []),
      p(`Tighter vetting is safer, but your loads take longer to fill${reach ? ", and shippers may offer you fewer of them" : ""}. ${floorLine}`),
      h3("When the load moves"),
      flow(
        [
          { label: "Shipper", sub: "pays you its rate", tone: "accent" },
          { label: "Your brokerage", sub: "keeps the spread", via: "pays" },
          { label: "Carrier", sub: "paid what it took the load at", via: "pays", tone: "good" },
        ],
        { caption: "Money on a brokered load, on delivery." },
      ),
      list([
        `On delivery, the shipper owes you its rate for the miles, and you owe the carrier its rate. The board charges you ${pct(boardFee)} of what the shipper pays.`,
        `Shippers never pay for about ${pct(risk.defaultRate)} of loads, and it's more than that in a slump. You still owe your carrier.`,
        `If nobody hauls a load before its pickup closes, you pay a fall-off charge of ${fallOffSaid(cfg)} of what the shipper would have paid.${fallOffVaries(cfg) ? " See What a lost load costs, below." : ""}`,
        `You earn up to ${num(cfg.miles.brokerPerMile, 2)} ${link("miles", "Miles")} per mile others haul for you.`,
      ]),
      example({
        title: `A ${mi(miles)} load, shipper paying ${perMile(shipper)}, posted at a ${pct(k.defaultMarginPct)} margin`,
        lines: [
          { say: "The shipper pays you", fig: fd(billed) },
          { say: `The carrier, at the ceiling of ${perMile(ceiling)}`, fig: fd(paid), op: "−" },
          { say: `Board fee, ${pct(boardFee)} of what the shipper pays`, fig: fd(feeFd), op: "−" },
        ],
        result: { say: "Yours on the load", fig: fd(kept), op: "=" },
        note: `The shipper's contract rate here is for an even market, at the rate level a new world opens with. This is the worst case, because the carrier took the most the load pays. If a carrier takes it for ${pct(under)} less than the ceiling, you keep ${fd(keptUnder)}. The surety, the license and the shippers that don't pay all come out of what's left.`,
      }),
      ...(byCity
        ? [
            h3("What a lost load costs", "what-a-lost-load-costs"),
            p(`The charge follows the pickup city.${fallOffHow(cfg)} The idea is simple: in a city where carriers leave a lot of freight behind, a lost load isn't much of a surprise, so it doesn't cost you much.`),
            p(`To work it out, the game counts the shippers' own loads in that city whose outcome came in the past ${days(win.coverDays)}: the ones a truck left with, and the ones nobody booked before the pickup closed. It adds ${countWord(byCity.leanLoads)} hauled loads to that count, so one lost load in a quiet city doesn't bring the charge down very far. Loads that players' brokerages post aren't counted. In the Book, a load you're offered shows today's figure under ${DESK.details}. A load you've posted shows it when it pays less than trucks are asking. The figure can change before the pickup closes.`),
            example({
              title: `The ${mi(miles)} load above, lost in a city where carriers hauled ${num(lostEx.hauled)} loads and left ${num(lostEx.lost)} behind`,
              lines: [
                { say: "The full charge", fig: fd(risk.fallOffShare * billed) },
                { say: `The city's share hauled, ${num(lostEx.hauled + byCity.leanLoads)} of ${num(lostEx.hauled + byCity.leanLoads + lostEx.lost)}`, fig: pct(lostShare), op: "×" },
              ],
              result: { say: "What the lost load costs you", fig: fd(risk.fallOffShare * lostShare * billed), op: "=" },
            }),
          ]
        : []),
      ...(walk
        ? [
            h3("As pickup gets close", "as-pickup-gets-close"),
            p(
              `If nobody has taken a load you posted, its Book now goes up in the last ${days(walk.days)} before its pickup closes. It climbs a step at each round, up to ${countWord(walk.rounds)} times, and it stops at the ceiling, the most you'll pay. A load with a short pickup window gets fewer rounds, so it may not get that far.`,
            ),
            ...(walk.raises
              ? [
                  p(
                    `The shipper wants its freight moved as much as you do. In those same rounds, it can raise what it pays you by ${pct(walk.step)} a round${walk.overOwn === null ? "" : `, but never past ${walk.overOwn === 1 ? "" : `${pct(walk.overOwn)} of `}what it would be paying by then for a load it posted itself`}. Your ceiling goes up by the same share, so your margin stays the same and trucks get offered more.`,
                  ),
                  ...(walk.minPassOn > 0
                    ? [
                        p(
                          `There's one condition. The shipper only raises its pay if you're passing enough of it on to the truck. The most you'll pay has to be at least ${pct(walk.minPassOn)} of what the shipper would pay a truck on a load it posted itself. You don't have to work that out. When a shipper offers you a load, the card says whether your margin gets the raise, and what the widest margin is that does. If a margin of ${pct(LEAST_FOR_RAISE)} or more gets it, the card starts you on one that does.`,
                        ),
                      ]
                    : []),
                  p(
                    `The raise is there to bring in another company's truck. If your own carrier hauls the load, the shipper pays you what it first offered, and the most you can pay your carrier is your ceiling before the raise. If nobody hauls it, the fall-off charge is a share of that first offer, too.`,
                  ),
                ]
              : [p(`What the shipper pays you doesn't change, and neither does your ceiling.`)]),
            p(`A load your carrier passed to you is different. It keeps the price you posted it at until its pickup closes.`),
            table(
              ["Rounds without a truck", "The shipper pays you", "The most you'll pay a truck", "Book now"],
              walked.map((x, i) => [i === 0 ? "As posted" : num(i), perMile(x.ship), perMile(x.ceiling), perMile(x.bookNow)]),
              `The example load above, posted at a ${pct(k.defaultMarginPct)} margin, in its last ${countWord(walk.rounds)} rounds.${walk.raises && walked.at(-1)!.ship < shipper * (1 + 1e-9) ? " Here the shipper already pays as much as it would on a load of its own, so there's no raise." : ""}`,
            ),
          ]
        : []),
      h3("Choosing a margin"),
      p(
        `Your margin does two jobs at once. It sets the most a carrier can be paid on your loads, so it sets what you keep. It also decides how often shippers pick you. Your odds depend on the square of your margin, so a thinner one helps a lot. If you cut your margin in half, you're about four times as likely to be chosen, all else being equal.${walk?.raises && walk.minPassOn > 0 ? ` A thin margin also gets you the shipper's raise when a load sits. A margin that's too wide doesn't.` : ""}`,
      ),
      table(
        ["Margin", "Ceiling on the example load", "Kept if taken at the ceiling", `Picked, against ${pct(k.defaultMarginPct)}`],
        margins.map((m) => [pct(m), perMile(shipper * (1 - m)), fd(m * billed - feeFd), `${num((k.defaultMarginPct / m) ** 2, 1)}×`]),
        `This is the example load above at each margin, before unpaid shippers and the surety. A margin below the board fee loses money on any load taken at its ceiling.`,
      ),
      p(
        `Credit affects the same choice, but not as much. A brokerage with better credit gets picked a little more often, and it pays less for its surety. You build credit by paying on time. ${link("credit-and-loans", "Credit and loans")} explains how it moves.`,
      ),
      julia(`A broker's margin looks generous until the first shipper stops answering the phone. Price for that week, not the good ones.`, "concerned"),
      h2("The bond and its limit"),
      p(
        `You can never owe carriers more than your bond. That counts what you owe on loads that are booked, moving or delivered, and what you've posted, added together. The Money page shows how much of your bond is in use. When you reach the limit, new tenders pass you by until some of what you owe gets paid and you have room again.${walk?.raises ? ` When a shipper raises its pay on a load you posted, your ceiling goes up, so that load takes more of the room.` : ""} You can also make room by adding to your bond from the same page.`,
      ),
      p(`If the bond itself gets used to pay carriers and drops below ${fd(bond)}, the brokerage can't take new loads until the bond is back up to that amount.`),
      h2("Your two companies"),
      p(`Your carrier and your brokerage are separate companies with one owner. A few rules connect them:`),
      list([
        `<b>Moving money.</b> You can move capital in either direction for a ${pct(fee)} fee. It's equity, not revenue, so it doesn't count as profit, earn Miles or show up on Intel. You can't take money out of a company that's below its stake, has overdue bills, or would end up below zero. A brokerage's bond has to stay put while it has open loads.`,
        `<b>Passing a tender.</b> Your carrier can pass a direct contract tender to your brokerage before the tender's window closes, as long as it isn't for a dedicated lane and the brokerage has room under its bond. The brokerage posts the load, and it never comes back to that carrier.`,
        `<b>Tendering to your own carrier.</b> Your brokerage can tender one of its shipper loads straight to your carrier at a rate inside the lane's band. That's ${pct(bandLo)} to ${pct(bandHi)} of the lane's recent market rate, and never above the ceiling. Your carrier takes the load or lets it go to the board.${walk?.raises ? ` Even if the shipper has raised its pay by then, it pays you what it first offered when your own carrier does the hauling.` : ""}`,
        ...(k.ownCarrierFloor ? [`<b>Your carrier on your own loads.</b> When your carrier books one off the board, it gets paid at least the bottom of the band.`] : []),
        `<b>Bills between them</b> are paid on their due date and can't be factored (sold early for cash). A load your own carrier hauls only counts once for you, as the carrier's.`,
      ]),
      inLanes({ screen: "More › Brokerage", control: "Book · Carriers · Money · More" }, [
        p(
          `Before you have a brokerage, the Brokerage screen shows what it takes and how close you are, then three steps: name, funding and terms. Once you have one, a chip at the top left switches between your two companies. The Book shows the loads that are offered to you, on the board, moving, or waiting for pay. Carriers lists who has hauled for you, along with your vetting setting. Money has the bond meter, what's owed in each direction, and Move money.`,
        ),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>A thin margin wins tenders and loses money.</b> It gets you picked more often, but the board fee and unpaid shippers don't shrink along with it.`,
        `<b>Your bond sets your size.</b> It caps how much you can owe at one time. If you want more loads, you need more bond.`,
        `<b>Your carrier is your backstop.</b> A load nobody else will take at your ceiling can go to your own trucks, inside the band.`,
        `<b>Vetting trades speed for safety.</b> A load that sits past its pickup costs you the fall-off charge.${reach ? " And shippers only offer you a load when a carrier your vetting accepts has a truck near the pickup, or one due there." : ""}`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Starting out with only the bond.</b> The first unpaid shipper comes out of working cash, and you won't have any.`,
        `<b>Letting the standing order decide everything.</b> It's a sensible default, not a judgment on each load.`,
        `<b>Hanging on to a margin nobody picks.</b> If you don't get tenders, you don't earn a spread.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("brokers", "Brokers")}, ${link("contracts-and-tenders", "Contracts and tenders")}.`,
        `Alongside: ${link("vetting", "Vetting")}, ${link("stakes-and-bonds", "Stakes and bonds")}, ${link("credit-and-loans", "Credit and loans")}.`,
        `Next: ${link("the-unlock-ladder", "The unlock ladder")}.`,
      ]),
    ],
  });
};
