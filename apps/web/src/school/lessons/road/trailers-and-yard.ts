import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 4.4: the right trailer. What a trailer decides, the lessor's trailer on a leased truck, the yard (cfg.assets.yard;
 * Fleet.tsx's Yard fold, Yard.tsx), hooking, renting (cfg.assets.rental) and refurbishing (cfg.assets.trailer).
 */
export const TRAILERS_AND_YARD = lesson({
  id: "trailers-and-yard",
  course: "road",
  title: "Trailers and the yard",
  aim: "Know what a trailer decides, and when to hook, rent, buy or refurbish one.",
  minutes: 5,
  wiki: "trailers-and-the-yard",
  steps: [
    say("A truck is two things: the tractor, which drives, and the trailer behind it, which carries. The trailer decides the loads. A dry van takes boxes out of the weather, a reefer keeps food cold, a flatbed takes what won't fit in a box. Wrong trailer, wrong freight: no amount of charm gets ice cream onto a flatbed.", { mood: "wave" }),
    say("A truck you lease from the game comes with the lessor's trailer, and keeps it: you can't swap it or rent another for it. Hooking, renting and refurbishing are for trucks you own. Trailers wear too, more slowly than tractors: a worn one costs more to keep up, but burns no extra fuel and breaks down no more."),
    say((x) => {
      const y = x.cfg.assets.yard;
      return `Your yard is at your home city. It's where your owned trailers wait when no truck pulls them, and where a truck swaps one for another. Without a yard you can own a trailer for each tractor, but there's nowhere to keep a spare. A large yard holds ${fig.n(y.large.trailers)} trailers.`;
    }),
    show("yard.buyTrailer", "Here's the yard's card on the Truck tab: what it holds, the spare trailers with their condition, and Buy a trailer, which opens the Dealer at its trailers. A spare needs room in a yard; the Dealer tells you if there isn't any.", {
      open: go.to("yard.buyTrailer"),
      notHere: "This would be the yard's card, at the foot of the Truck tab, with Buy a trailer. The Truck tab isn't open yet: once your company is set up, take this step again.",
      mood: "point",
    }),
    show("yard.hook", "Hook the… puts a spare from the yard behind this truck, with the spare's condition beside it. The old trailer drops into the yard in its place.", {
      open: go.to("yard.hook"),
      notHere: "Hook the… shows on a truck you own, idle at your home city, with a spare trailer waiting in the yard. Away from home a truck can't swap, so plan the swap for when it's back.",
    }),
    show(
      "yard.rent",
      (x) => `Rent takes a trailer from the game's lessor, by the week, with the type picked beside it. It always comes at ${fig.pct(x.cfg.assets.rental.condition)}. The week is billed from your cash for at least ${x.cfg.assets.rental.minWeeks} weeks, and the button asks twice before it rents.`,
      {
        open: go.to("yard.rent"),
        notHere: "Rent shows on a truck you own, standing idle, once its own trailer has somewhere to wait: back home, with a yard to drop it in. A truck already pulling a rental can change it anywhere. You have none like that now.",
      },
    ),
    say("Renting is right for a season or a trial: reefer freight swells in the produce months, and a rental covers the swell without a trailer idle after it. A trailer you'll pull all year usually costs less to own, if you have the cash and a yard.", {
      picture: worked(
        [
          { label: "Dry van", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.van)} FD`, tone: "plain" },
          { label: "Reefer", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.reefer)} FD`, tone: "plain" },
          { label: "Flatbed", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.flatbed)} FD`, tone: "plain" },
        ],
        undefined,
        "A rented trailer, a week",
      ),
    }),
    show(
      "yard.refurb",
      (x) => {
        const t = x.cfg.assets.trailer;
        return `Refurbish takes a worn spare back to 100%, for ${t.refurbDays === 1 ? "a day" : `${t.refurbDays} days`} in the shop. It opens once the trailer is down to ${fig.pct(t.refurbMaxCondition)} or less, and a trailer gets ${t.maxRefurbs === 1 ? "one" : t.maxRefurbs}. Spend it while the trailer still has most of its miles ahead.`;
      },
      {
        open: go.to("yard.refurb"),
        notHere: (x) => `Refurbish shows beside a spare in the yard worn to ${fig.pct(x.cfg.assets.trailer.refurbMaxCondition)} or less. There's none like that in your yard now.`,
      },
    ),
    ask("You rent a reefer to try one load, and hand it back after a week. What do you pay?", [
      right((x) => `${x.cfg.assets.rental.minWeeks} weeks' rent: the minimum.`, "Right. Hand it back early and the rest of the minimum is billed then. A trial costs the whole term, so try with a few loads in mind."),
      wrong("One week's rent.", (x) => `The minimum is ${x.cfg.assets.rental.minWeeks} weeks, so the rest is billed when it goes back. Easy to forget, cheap to remember.`),
      wrong("Nothing: a rental is free to try.", "The lessor is friendly, not generous. Every week is billed from your cash, for the minimum term at least."),
    ]),
    say("That's the yard. Let the freight you see pick your trailers, not the other way round. A trailer that waits for the perfect load is mostly a very large shelf.", { mood: "laugh" }),
  ],
});
