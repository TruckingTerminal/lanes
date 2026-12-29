import { genesisShares } from "@lanes/engine";
import type { Ctx } from "../../kit.js";
import { ask, bar, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";
import { feesOn } from "../money/feewords.js";

const circ = (x: Ctx) => x.cfg.token.circular;
/** The total's parts as the world began with them (ledger.ts genesisShares); the treasury has what the others leave. */
const parts = (x: Ctx) => genesisShares(circ(x));
const rest = (x: Ctx): number => 1 - parts(x).reserve - parts(x).pool - parts(x).airdrop;

/** What the rules here burn, in one sentence. */
const burns = (x: Ctx): string => {
  const t = x.cfg.token;
  const list = [
    ...(t.settlementFee.enabled ? [`the ${fig.pct(t.settlementFee.share)} settlement fee on what a load pays`] : []),
    ...(feesOn(x) ? [`${fig.pct(t.fees.burnShare)} of company fees paid in FD`] : []),
    "the exchange's fee when FD is sold",
  ];
  const all = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)!}` : list[0]!;
  return `Among other things, the game burns ${all}.`;
};

/** T.2: the one supply of FD, the game's reserve that pays for freight and takes the bills back, and what burned means. */
export const WHERE_FD_COMES_FROM = lesson({
  id: "where-fd-comes-from",
  course: "token",
  title: "Where FD comes from",
  aim: "Know how much FD there can ever be, where a load's pay comes from, and what it means when FD is burned.",
  minutes: 4,
  wiki: "where-fd-goes",
  steps: [
    say((x) => `There will never be more than ${fig.fd(circ(x).capFd)} FD. All of it was made at once, when the world began, and the rules don't have a way to make more. Most of it started out in the game's own reserve, which pays for freight. Don't mix that up with the Reserve on your Money tab. That one is your own savings.`, {
      picture: bar(
        [
          { label: "The game's reserve", value: (x) => parts(x).reserve, tone: "accent" },
          { label: "For the FD exchange and the airdrop", value: (x) => parts(x).pool + parts(x).airdrop, tone: "good" },
          { label: (x) => (parts(x).dev > 0 ? "The game's treasury and its team" : "The game's treasury"), value: rest, tone: "plain" },
        ],
        "All the FD there is, as the world began",
      ),
    }),
    say("When you haul for one of the game's shippers, your pay comes out of that reserve. When you pay for fuel, tolls, wages or insurance, that FD goes back in. So the same FD keeps going around, a lot like your truck does. When another player's company posts the load, it pays you out of its own cash.", {
      picture: flow(["Reserve", "Your company", "Reserve"], ["pays for loads", "your bills"], "FD goes out for freight and comes back in bills"),
    }),
    say((x) =>
      x.cfg.token.emission.enabled
        ? `The reserve doesn't pay out everything at once. The game's shippers all share one budget each month.${x.cfg.token.emission.refill > 0 ? " After the first month, it's what companies' bills have brought back lately, plus a set amount from the reserve." : ""} When freight costs more than the budget, those shippers post fewer loads first. Only after that do they pay less for each one.`
        : "What the game's shippers pay depends on how full the reserve is. When it runs low, they pay less for each load, and when the bills fill it back up, they pay more.",
    ),
    say((x) => `Some FD never comes back. Burned means destroyed: nobody can spend it, and no new FD replaces it. ${burns(x)} That makes FD scarcer, but buyers and sellers decide the price.`),
    show("economy.fold", "The Economy page keeps score where everybody can see it. This section shows what the game paid out lately, how much of it came back and how much is gone for good. The Supply section under it shows how much FD there is now and how much is still in the reserve.", {
      open: { ...go.more("economy"), id: "token:economy", unfold: ["economy.fold"] },
      notHere: "This would be Economy, under More. It shows what the game paid out lately, how much of it came back, how much is gone for good, and how much FD there is in all. It opens after the world's first month.",
      mood: "point",
    }),
    ask("You deliver a load for one of the game's shippers. Where does the FD come from?", [
      right("From the game's reserve, which pays out FD that already exists.", "Right. Nothing new gets made. The reserve pays it out, and your bills bring a lot of it back."),
      wrong("The game makes new FD for every load.", "It can't. All the FD there will ever be was made when the world began."),
      wrong("From the other carriers who bid on it.", "They don't pay you. They wanted the load, too, and they'll get over it. The game's shippers pay out of the game's reserve."),
    ]),
  ],
});
