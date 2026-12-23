import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** A multiplier as the card writes it: ×0.4, ×9. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/**
 * 4.7: keeping cargo safe as the game plays today, from the carrier's side. The odds (cfg.theft; risk.ts), the Rates table's
 * Security column (Rates.tsx, copy.ts SECURITY), the night switch (Dispatcher.tsx), what a theft costs
 * (cfg.safety.crash.cargoDeductibleFd, theft.reportHours, theft.insuranceClamp) and a security manager (cfg.labor.managers.security).
 */
export const THEFT_ON_THE_ROAD = lesson({
  id: "theft-on-the-road",
  course: "road",
  title: "Keeping cargo safe",
  aim: "Know where and when loads are stolen today, what a theft costs, and how to keep your trucks out of the way.",
  minutes: 5,
  wiki: "cargo-theft-today",
  steps: [
    say("Freight is worth stealing. Thieves here go for loaded trucks standing still, mostly at night, mostly around the busiest freight cities. You can't make a truck theft-proof. You can make it a much less likely pick than the one parked down the road.", { mood: "wave" }),
    say(
      (x) => {
        const [lo, hi] = x.cfg.theft.attractRange;
        return `Three things set a loaded truck's odds on a night. Where it is: around a few freight cities the risk runs higher, highest in the middle. What it carries: the most valuable cargo draws up to ×${hi} the interest, cheap freight as little as ×${lo}. And where it sleeps. An empty truck has nothing to take.`;
      },
      {
        picture: worked(
          [
            { label: "Cheap cargo", value: (x) => times(x.cfg.theft.attractRange[0]), tone: "good" },
            { label: "Usual", value: () => times(1), tone: "plain" },
            { label: "Most valuable", value: (x) => times(x.cfg.theft.attractRange[1]), tone: "bad" },
          ],
          undefined,
          "How much a load draws thieves, by what it's worth",
        ),
      },
    ),
    show("rates.row", "On Rates, Every market gives each city a Security reading: Quiet, Watch or Risky, for how hard thieves work that city at night. Press a city's name to see where it sits on the map. Insurers charge more for nights at Watch and Risky.", {
      open: go.to("rates.row"),
      notHere: "This would be Rates' table of every market, with its Security column. Rates opens for you at your first delivery. Once a load of yours is delivered, take this step again.",
      mood: "point",
    }),
    say((x) => {
      const p = x.cfg.theft.parking;
      return `Where it sleeps you can steer. A truck stop is lit and watched: about ${fig.pct(p.truckStop)} of the usual risk. A rest area or a town: the usual. The shoulder: ${p.shoulder} times it.${x.cfg.theft.dockWaits ? " A loaded truck waiting hours for a dock to open counts as a night there too, so don't arrive early at a risky receiver." : ""}`;
    }),
    show("desk.nightStop", "Keep Stop in a town at night on. A truck that can't reach a stop then sleeps in a town, not on the shoulder. It's the one switch that keeps most of your loaded nights off the worst ground.", {
      open: go.to("desk.nightStop"),
      notHere: (x) => `This would be Stop in a town at night, on your dispatcher's card, which opens after your first bid by hand.${x.cfg.businesses.parking.townByDefault ? " The switch starts on, so you're covered until then." : ""}`,
    }),
    say((x) => {
      const k = x.cfg.theft;
      return `If a load is stolen, you pay the cargo deductible, ${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD or the cargo's value if less, and you're not paid for the load. The insurer pays the shipper the rest. The truck stands ${k.reportHours} hours for the police report, then goes on empty. Rare, but one costs more than many nights at a truck stop.`;
    }),
    say((x) => {
      const [lo, hi] = x.cfg.theft.insuranceClamp;
      return `Your insurer watches where your trucks sleep, loaded or not. A fleet that sleeps in risky places pays up to ${fig.pct(hi - 1)} more for its cover; one that sleeps safely, up to ${fig.pct(1 - lo)} less. It moves slowly, night by night, so a habit counts and a single night doesn't.`;
    }),
    show(
      "staff.role.manager",
      (x) => {
        const m = x.cfg.labor.managers;
        return m.enabled && m.roles
          ? `As the fleet grows, Staff's managers include security managers. A good one cuts your theft odds by up to ${fig.pct(m.security.theftCut)} and your insurance premium by up to ${fig.pct(m.security.premiumCut)}. They're paid by the week, so they make sense once there's a fleet's worth of loads to guard.`
          : "Staff's managers run the office and the shop as the fleet grows. A careful fleet guards its loads with where its trucks sleep.";
      },
      {
        open: go.to("staff.role.manager"),
        notHere: "This would be the managers looking for work, on Staff. Staff opens at your second truck, or as soon as a truck has no driver. Take this step again then.",
      },
    ),
    ask("Your truck has a valuable load and a night to spend near a Risky city. What helps most?", [
      right("A truck stop or a town tonight, and no early wait at a closed dock.", "Right. Where it sleeps and how long it stands loaded are what you control. Fewer nights, safer ones, and no hours parked outside a shut gate."),
      wrong("The shoulder, to save the space fee.", "The fee is small; the shoulder's risk isn't. A theft costs the deductible and the whole load's pay, plus a ticket if a patrol comes."),
      wrong("Nothing helps. It's all luck.", "Luck plays a part, but the odds move a lot with where the truck sleeps and what it carries. A careful fleet is a much less likely pick."),
    ]),
    say("That's the night shift. Lit parking, short stays, the town switch on. I like truck stops myself: the lights stay on all night, and somebody always has coffee.", { mood: "laugh" }),
  ],
});
