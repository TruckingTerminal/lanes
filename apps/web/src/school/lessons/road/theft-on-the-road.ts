import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** A multiplier as the card writes it: ×0.4, ×9. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/** A one-truck company's desk waits for its first load by hand (standingOrders.ts ordersWaitForHand). */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

/**
 * 4.7: keeping cargo safe as the game plays today, from the carrier's side. The odds (cfg.theft; risk.ts), the Rates table's
 * Security column (Rates.tsx, copy.ts SECURITY), the night switch (Dispatcher.tsx), what a theft costs
 * (cfg.safety.crash.cargoDeductibleFd, theft.reportHours, theft.insuranceClamp) and a security manager (cfg.labor.managers.security).
 */
export const THEFT_ON_THE_ROAD = lesson({
  id: "theft-on-the-road",
  course: "road",
  title: "Keeping cargo safe",
  aim: "Know where and when loads get stolen today, what a theft costs, and how to keep your trucks out of trouble.",
  minutes: 5,
  wiki: "cargo-theft-today",
  steps: [
    say("Freight is worth stealing. Thieves here go for loaded trucks that are standing still, mostly at night and mostly around the busiest freight cities. You can't make a truck theft-proof, but you can make it a much less tempting target than the one parked down the road.", { mood: "wave" }),
    say(
      (x) => {
        const [lo, hi] = x.cfg.theft.attractRange;
        return `Three things set a loaded truck's theft odds each night. First, where it is: risk is higher around a few freight cities, highest in the middle. Second, what it carries: the most valuable cargo draws up to ${hi} times the interest, and cheap freight as little as ${lo} times. Third, where it sleeps. Empty trucks have nothing to steal.`;
      },
      {
        picture: worked(
          [
            { label: "Cheap cargo", value: (x) => times(x.cfg.theft.attractRange[0]), tone: "good" },
            { label: "Usual", value: () => times(1), tone: "plain" },
            { label: "Most valuable", value: (x) => times(x.cfg.theft.attractRange[1]), tone: "bad" },
          ],
          undefined,
          "How much a load attracts thieves, by what it's worth",
        ),
      },
    ),
    show("rates.row", "On Rates, Every market gives each city a Security reading: Quiet, Watch or Risky. It tells you how hard thieves work that city at night. Press a city's name to see where it is on the map. Insurers charge more for nights in Watch and Risky cities.", {
      open: go.to("rates.row"),
      notHere: "This would be the table of every market on Rates, with its Security column. Rates opens when you make your first delivery. Once you've delivered a load, take this step again.",
      mood: "point",
    }),
    say((x) => {
      const p = x.cfg.theft.parking;
      return `You control where a truck sleeps. A truck stop is lit and watched: about ${fig.pct(p.truckStop)} of the usual risk. A rest area or a town has the usual risk. On the shoulder, it's ${p.shoulder} times that.${x.cfg.theft.dockWaits ? " Waiting loaded for hours at a closed dock counts as a night there too, so don't arrive early at a risky receiver." : ""}`;
    }),
    show("desk.nightStop", "Keep Stop in a town at night on. Then a truck that can't reach a stop sleeps in a town if one is close enough, not on the shoulder. It's the one switch that keeps most of your loaded nights away from the riskiest spots.", {
      open: go.to("desk.nightStop"),
      notHere: (x) => `This would be Stop in a town at night, on your dispatcher's card, which isn't showing yet.${desk(x)}${x.cfg.businesses.parking.townByDefault ? " The switch starts on, so you're covered until then." : ""}`,
    }),
    say((x) => {
      const k = x.cfg.theft;
      return `If a load is stolen, you don't get paid for it, and you owe the cargo deductible: ${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD, or the cargo's value if that's less. The insurer pays the shipper the rest. The truck waits ${k.reportHours} hours for the police report, then goes on empty. It's rare, but one theft costs more than many nights at a truck stop.`;
    }),
    say((x) => {
      const [lo, hi] = x.cfg.theft.insuranceClamp;
      return `Your insurer watches where your trucks sleep, loaded or not. If they sleep in risky places, you pay up to ${fig.pct(hi - 1)} more for insurance. If they sleep in safe ones, you pay up to ${fig.pct(1 - lo)} less. It moves slowly, night by night, so your habits count and a single night doesn't.`;
    }),
    show(
      "staff.role.manager",
      (x) => {
        const m = x.cfg.labor.managers;
        return m.enabled && m.roles
          ? `As your fleet grows, you can hire a security manager from the managers on Staff. A good one cuts your odds of theft by up to ${fig.pct(m.security.theftCut)} and your insurance premium by up to ${fig.pct(m.security.premiumCut)}. You pay them by the week, so they make sense once you have a fleet's worth of loads to guard.`
          : "The managers on Staff run the office and the shop as your fleet grows. A careful fleet protects its loads by choosing where its trucks sleep.";
      },
      {
        open: go.to("staff.role.manager"),
        notHere: "This would be the managers looking for work, on Staff. Staff opens when you get your second truck, or as soon as a truck has no driver. Take this step again then.",
      },
    ),
    ask("Your truck has a valuable load and has to spend a night near a Risky city. What helps most?", [
      right("Sleep at a truck stop or in a town, and don't show up early at a closed dock.", "Right. What you control is where it sleeps and how long it sits loaded. That means fewer nights, safer ones, and no hours parked outside a locked gate."),
      wrong("The shoulder, to save the parking fee.", "The fee is small. The risk on the shoulder isn't. A theft costs you the deductible and all the pay for the load, plus a ticket if a patrol comes by."),
      wrong("Nothing helps. It's all luck.", "Luck plays a part, but the odds change a lot with where the truck sleeps and what it carries. A careful fleet is a much less likely target."),
    ]),
    say("That's the night shift: lit parking, short stays and the town switch on. I like truck stops myself. The lights stay on all night, and somebody always has coffee.", { mood: "laugh" }),
  ],
});
