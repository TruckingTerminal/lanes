import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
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
  const brokerShare = cfg.freight.npcBrokerOnlyShare;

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
  const margins = [0.02, k.defaultMarginPct, 0.08, 0.12].filter((m, i, xs) => xs.indexOf(m) === i).sort((x, y) => x - y);

  const rivals = humansOnly
    ? `In the shared world every other brokerage belongs to a player; the game runs none. In a test world the only other companies are the ${standInsSaid(cfg, "stand-in carriers the game's rules run")}, and none of them forms a brokerage, so yours is the only one there.`
    : `You compete with the brokerages the game runs and with other players'. A shipper picks among all of them the same way.`;
  const haulers = humansOnly
    ? `In the shared world the carriers that book your loads are other players, and your own. In a test world they are the stand-in carriers and your own.`
    : `Any carrier may book your loads, a player's or one the game runs, within your vetting.`;
  const floorLine = k.playerCarrierFloor
    ? humansOnly
      ? `Every carrier in the shared world is a player's, so every load you post there pays its hauler at least the lane's floor: ${pct(bandLo)} of the lane's recent market rate. A bid or a Book now under it is refused.`
      : `A player's carrier never takes a load another player's brokerage posted for less than the lane's floor: ${pct(bandLo)} of the lane's recent market rate.`
    : "";

  // brokerage.refusePostUnderFloor (it reads playerCarrierFloor's floor): a post by hand under the lane's floor is refused,
  // and the standing order declines a tender whose shipper's whole rate is under it (brokerage.ts postHeld, holdsAtEnd).
  const refuseUnder = k.playerCarrierFloor === true && k.refusePostUnderFloor === true;

  return article({
    id: "your-brokerage",
    section: "growth",
    title: "Your brokerage",
    summary: "How to form a brokerage beside your carrier, what the bond and the licence cost, how shippers' tenders reach it, how to post them, and the rules between your two companies.",
    level: "game",
    body: [
      p(
        `A ${term("broker", "broker")} owns no trucks. It takes a shipper's load, finds a carrier to haul it, and keeps the difference between what the shipper pays and what the carrier is paid. In LANES you can run one beside your carrier: a second company, yours, that posts freight for others${openDay > 0 ? `, open from day ${num(openDay)} of the world` : ""}.`,
      ),
      fromZero(
        [
          p(
            `Real freight brokers need a licence and a bond: a guarantee, written by a surety company, that the carriers they hire will be paid even if the broker fails. The broker pays the surety a yearly premium, more with poor credit. Shippers give loads to brokers they trust to cover them at a fair price; carriers haul for brokers they trust to pay.`,
          ),
          p(`A broker's money is in the spread. Its risks are a shipper that doesn't pay and a load nobody hauls.`),
        ],
        "Freight brokerage",
      ),
      h2("Forming one"),
      p(`Each player may have one carrier and one brokerage. Your carrier forms it, from the Brokerage screen, when:`),
      list([
        ...(openDay > 0 ? [`the world has reached day ${num(openDay)};`] : []),
        `your carrier's authority is active and it isn't being wound up;`,
        `it has no paper overdue and isn't under its own stake;`,
        `and it holds enough for the capital below.`,
      ]),
      steps([
        `<b>Name it.</b> Its home is your carrier's home city, fixed for the brokerage's life.`,
        `<b>Fund it.</b> The capital comes from your carrier: at least the ${term("broker-bond", "bond")}, ${fd(bond)}, and the licence, ${fd(licence)}, plus working cash; the form starts at ${fd(k.startCashFd)}. Moving it costs ${pct(fee)}, which goes to the game's reserve.`,
        `<b>Set its terms.</b> Your margin (${pct(k.defaultMarginPct)} to start), the most loads it holds open at once (${num(k.defaultOpenLoads)}), and who may haul them.`,
      ]),
      table(
        ["", "Amount", "What it is"],
        [
          ["Bond", fd(bond), "Held, not spent, while you broker. It pays your carriers if you can't."],
          ["Licence", fd(licence), "A cost, paid when you form and renewed."],
          ["Working cash", fd(k.startCashFd), "Yours to run on; more or less as you choose."],
          [`Transfer fee, ${pct(fee)}`, fd(formFd - capital), "A cost, on everything moved."],
          [
            "Surety",
            `${fd(surety(suretyLo))} to ${fd(surety(suretyHi) * suretyMark)} a year`,
            `A cost, charged daily, ${pct(suretyLo)} to ${pct(suretyHi)} of the bond a year: less with better credit.${suretyMark > 1 ? ` Up to ${pct(suretyMark - 1)} more while the surety pool is thin or can't write it.` : ""}`,
          ],
        ],
        `With the form's starting working cash, your carrier needs ${fd(formFd)}.`,
      ),
      p(
        `There is no starting grant and no shared credit. The brokerage starts with its own credit score, which its own record builds. In the beta the bond is a beta stake: the form says what becomes of it at the token's launch, and ${link("the-token", "The token")} explains.`,
      ),
      h2("Where its loads come from"),
      p(
        `About ${pct(brokerShare)} of the freight the game's shippers post is tendered to a broker first. Each round the shipper picks one among those that can take the load: under its most open loads, licensed, with room under its bond. If none can, the load goes to the board as the shipper's own. The thinner a broker's margin and the better its credit, the likelier it's picked; the margin counts most. ${rivals}`,
      ),
      ...(!humansOnly && win.enabled && win.coverEveryBroker
        ? [
            p(
              `Shippers also watch how brokers cover. At a city where brokers lost ${pct(win.brokerMaxLostShare)} or more of what they took over the last ${days(win.coverDays)}, shippers tender to no broker, yours included, until that improves.`,
            ),
          ]
        : []),
      ...(follow.enabled
        ? [
            p(
              `How much freight the game's shippers post follows how many trucks there are to haul it, so the tenders grow and shrink with the world's fleet. ${link("the-open-economy", "The open economy")} has the detail.`,
            ),
          ]
        : []),
      ...(om.enabled
        ? [p(`Only open cities post freight. A city the map hasn't opened yet sends no tenders and takes none. ${link("the-map-opens-city-by-city", "The map opens city by city")} says how cities open.`)]
        : []),
      h3("Offered to you"),
      p(
        `A tender picked for your brokerage doesn't go straight to the board. It waits for you for ${hours(tenderH)}, on the Book under "Offered to you", with what the shipper pays and what you'd post it at. You have three choices:`,
      ),
      list([
        `<b>Post it</b> to the board, at your margin. The load's ${term("ceiling", "ceiling")}, the most any carrier is paid, is the shipper's rate less your margin. You can post at a thinner margin than the one you were picked at, never a fatter one.${refuseUnder ? ` A post that would pay under the lane's floor, ${pct(bandLo)} of the lane's recent market rate, is refused, because no other player's carrier may take a load there. The card shows the floor beside your pay and marks a margin that falls under it, and a refusal says why and what you can do: a lower margin where one clears the floor, or, where none does, declining a tender that can be declined.` : ""}`,
        `<b>Offer it to your own carrier</b>, at a pay inside the lane's band (below).`,
        `<b>Decline it.</b> It goes to the open board as the shipper's own freight.`,
      ]),
      p(
        `If you don't decide in time, your ${term("standing-orders", "standing order")} does: ${refuseUnder ? `it posts at its margin, or, where the shipper's whole rate is under the lane's floor, declines the tender. A load your carrier passed can't be declined, so that one posts. Before either, it offers the load to your carrier` : `it posts at its margin, or offers the load to your carrier first`} if you've told it to and one of your trucks with the right trailer stands idle and crewed at the pickup city.`,
      ),
      h2("On the board"),
      p(`${haulers} Your vetting decides which:`),
      table(
        ["Vetting", "Who may haul"],
        [
          ["Open", "Any carrier"],
          ["Standard", `${days(vet.standard.minAuthorityDays)} of authority or more`],
          ["Strict", `${days(vet.strict.minAuthorityDays)} of authority and ${num(vet.strict.minDelivered)} loads delivered`],
        ],
        `New brokerages start at Standard. ${link("vetting", "Vetting")} has the whole rule.`,
      ),
      ...(humansOnly
        ? [p(`In a world that has just opened every carrier's authority is new, so until the first reach ${days(vet.standard.minAuthorityDays)} no carrier passes Standard or Strict, and a load posted that way waits; Open lets anyone haul it. A hot load also needs a team, since a solo driver can't make its window legally. The desk says so on a load nobody may take.`)]
        : []),
      p(`Tighter is safer and slower to fill. ${floorLine}`),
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
        `On delivery the shipper owes you its rate for the miles, and you owe the carrier its rate. The board charges you ${pct(boardFee)} of what the shipper pays.`,
        `About ${pct(risk.defaultRate)} of loads are never paid for by their shipper, more in a slump. You owe your carrier anyway.`,
        `A load nobody hauls before its pickup closes costs you a fall-off charge of ${pct(risk.fallOffShare)} of what the shipper would have paid.`,
        `You earn ${num(cfg.miles.brokerPerMile, 2)} ${link("miles", "Miles")} a mile on loads other carriers haul.`,
      ]),
      example({
        title: `A ${mi(miles)} load, shipper paying ${perMile(shipper)}, posted at a ${pct(k.defaultMarginPct)} margin`,
        lines: [
          { say: "The shipper pays you", fig: fd(billed) },
          { say: `The carrier, at the ceiling of ${perMile(ceiling)}`, fig: fd(paid), op: "−" },
          { say: `Board fee, ${pct(boardFee)} of what the shipper pays`, fig: fd(feeFd), op: "−" },
        ],
        result: { say: "Yours on the load", fig: fd(kept), op: "=" },
        note: `The shipper's contract rate is an even market's, at the rate level a new world opens with. That's the worst case: the carrier took the most the load pays. Taken ${pct(under)} under the ceiling, it leaves you ${fd(keptUnder)}. Surety, the licence and the shippers that don't pay come out of what's left.`,
      }),
      h3("Choosing a margin"),
      p(
        `Your margin does two jobs at once. It sets the most a carrier is paid on your loads, so it sets what you keep. And it decides how often shippers pick you: the pick favours a thin margin by its square, so halving your margin makes you about four times as likely to be chosen, all else equal.`,
      ),
      table(
        ["Margin", "Ceiling on the example load", "Kept if taken at the ceiling", `Picked, against ${pct(k.defaultMarginPct)}`],
        margins.map((m) => [pct(m), perMile(shipper * (1 - m)), fd(m * billed - feeFd), `${num((k.defaultMarginPct / m) ** 2, 1)}×`]),
        `The example load above, at each margin, before unpaid shippers and the surety. A margin under the board fee loses money on any load taken at its ceiling.`,
      ),
      p(
        `Credit works on the same pick, more gently: a brokerage with better credit is picked a little more often, and pays less for its surety. Credit comes from paying on time. ${link("credit-and-loans", "Credit and loans")} has how it moves.`,
      ),
      julia(`A broker's margin looks generous until the first shipper stops answering the phone. Price for that week, not the good ones.`, "concerned"),
      h2("The bond and its limit"),
      p(
        `You can never owe carriers more than your bond: what you owe on loads delivered and what you've posted, together. The Money page shows how much of it is in use. At the limit, new tenders pass you by until paper is paid and room comes back. You can post more bond from the same page to make room.`,
      ),
      p(`If the bond itself is drawn to pay carriers and falls below ${fd(bond)}, the brokerage takes no new loads until it's whole again.`),
      h2("Your two companies"),
      p(`Your carrier and your brokerage are separate companies with one owner. A few rules join them:`),
      list([
        `<b>Moving money.</b> Capital moves either way for ${pct(fee)}. It's equity, not revenue: no profit, no Miles, nothing on Intel. Nothing leaves a company that is under its stake, overdue, or would go below zero, and a brokerage's bond stays while it has loads open.`,
        `<b>Passing a tender.</b> Your carrier can pass a direct contract tender to your brokerage inside the tender's window, as long as it isn't a dedicated lane's and the brokerage has room under its bond. The brokerage posts it; it never comes back to that carrier.`,
        `<b>Tendering to your own carrier.</b> Your brokerage may tender one of its shipper loads straight to your carrier at a pay inside the lane's band: ${pct(bandLo)} to ${pct(bandHi)} of the lane's recent market rate, never above the ceiling. Your carrier takes it or lets it lapse to the board.`,
        ...(k.ownCarrierFloor ? [`<b>Your carrier on your own loads.</b> Booked off the board, they pay your carrier at least the band's floor.`] : []),
        `<b>Paper between them</b> is paid on its due date and never factored. A load your own carrier hauls counts once for you, as the carrier's.`,
      ]),
      inLanes({ screen: "More › Brokerage", control: "Book · Carriers · Money · More" }, [
        p(
          `Before you have one, the Brokerage screen shows what it takes and how far you are, then three steps: name, funding, terms. After, a chip at the top left switches between your two companies. The Book holds what's offered to you, on the board, moving and waiting for pay. Carriers lists who has hauled for you and your vetting. Money has the bond meter, what's owed each way, and Move money.`,
        ),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Margin wins tenders and loses money.</b> A thin margin gets you picked more often; the board fee and unpaid shippers don't shrink with it.`,
        `<b>The bond is your size.</b> It caps what you can owe at once. More loads means more bond.`,
        `<b>Your carrier is your backstop.</b> A load nobody else will take at your ceiling can go to your own trucks, inside the band.`,
        `<b>Vetting trades speed for safety.</b> A load that sits past its pickup costs you the fall-off charge.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Forming with only the bond.</b> The first unpaid shipper comes out of working cash you don't have.`,
        `<b>Letting the standing order decide everything.</b> It's a sensible default, not a judgment on each load.`,
        `<b>Treasuring a margin nobody picks.</b> No tenders, no spread.`,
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
