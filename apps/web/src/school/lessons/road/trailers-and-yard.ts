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
    say("A truck is two things: the tractor, which drives, and the trailer, which carries the freight. The trailer decides which loads you can take. A dry van keeps boxes out of the weather, a reefer keeps food cold, and a flatbed takes what won't fit in a box. No amount of charm gets ice cream onto a flatbed.", { mood: "wave" }),
    say("A truck you lease from the game comes with the lessor's trailer and keeps it. You can't swap it or rent another one. Hooking, renting and refurbishing are for trucks you own. Trailers wear out too, more slowly than tractors. A worn one costs more to keep up, but it doesn't burn more fuel or break down more."),
    say((x) => {
      const y = x.cfg.assets.yard;
      return `Your yard is in your home city. It's where the trailers you own wait when no truck is pulling them, and where a truck swaps one for another. Without a yard, you can own a trailer for each tractor, but there's nowhere to keep a spare. A large yard holds ${fig.n(y.large.trailers)} trailers.`;
    }),
    show("yard.buyTrailer", "Here's the yard's card on the Truck tab. It shows what the yard holds and what condition the spare trailers are in. Buy a trailer opens the trailers at the Dealer. A spare needs room in a yard, and the Dealer tells you if you don't have any.", {
      open: go.to("yard.buyTrailer"),
      notHere: "This would be the yard's card, at the bottom of the Truck tab, with Buy a trailer. The Truck tab isn't open yet. Once your company is set up, take this step again.",
      mood: "point",
    }),
    show("yard.hook", "Hook the… puts a spare from the yard behind this truck, and shows the spare's condition next to it. The old trailer goes into the yard in its place.", {
      open: go.to("yard.hook"),
      notHere: "Hook the… shows on a truck you own when it's idle in your home city and a spare trailer is waiting in the yard. A truck can't swap trailers away from home, so plan the swap for when it's back.",
    }),
    show(
      "yard.rent",
      (x) => `Rent gets you a trailer from the game's lessor by the week. You pick the type next to the button. It always comes at ${fig.pct(x.cfg.assets.rental.condition)} condition. You're billed from your cash each week, for at least ${x.cfg.assets.rental.minWeeks} weeks, and the button asks twice before it rents.`,
      {
        open: go.to("yard.rent"),
        notHere: "Rent shows on a truck you own when it's idle and its own trailer has somewhere to wait: back home, with a yard to drop it in. A truck that's already pulling a rental can change it anywhere. You don't have one like that right now.",
      },
    ),
    say("Renting makes sense for a season or a trial. Refrigerated freight picks up in the produce months, and a rental covers that without leaving you an idle trailer afterward. If you'll pull a trailer all year, it usually costs less to own it, as long as you have the cash and a yard.", {
      picture: worked(
        [
          { label: "Dry van", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.van)} FD`, tone: "plain" },
          { label: "Reefer", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.reefer)} FD`, tone: "plain" },
          { label: "Flatbed", value: (x) => `${fig.fd(x.cfg.assets.rental.weeklyFd.flatbed)} FD`, tone: "plain" },
        ],
        undefined,
        "A rented trailer, per week",
      ),
    }),
    show(
      "yard.refurb",
      (x) => {
        const t = x.cfg.assets.trailer;
        return `Refurbish brings a worn spare back to 100%, after ${t.refurbDays === 1 ? "a day" : `${t.refurbDays} days`} in the shop. You can do it once the trailer is down to ${fig.pct(t.refurbMaxCondition)} or less, and each trailer only gets ${t.maxRefurbs === 1 ? "one" : t.maxRefurbs}. Use it while the trailer still has most of its miles ahead.`;
      },
      {
        open: go.to("yard.refurb"),
        notHere: (x) => `Refurbish shows next to a spare in the yard that's worn down to ${fig.pct(x.cfg.assets.trailer.refurbMaxCondition)} or less. You don't have one like that right now.`,
      },
    ),
    ask("You rent a reefer to try one load, and you return it after a week. What do you pay?", [
      right((x) => `${x.cfg.assets.rental.minWeeks} weeks' rent: the minimum.`, "Right. If you return it early, you're billed for the rest of the minimum then. A trial costs the full minimum, so have more than one load in mind."),
      wrong("One week's rent.", (x) => `The minimum is ${x.cfg.assets.rental.minWeeks} weeks, so you're billed for the rest when you return it. It's easy to forget, and cheap to remember.`),
      wrong("Nothing. A rental is free to try.", "The lessor is friendly, not generous. You're billed from your cash every week, for the minimum term at least."),
    ]),
    say("That's the yard. Let the freight you see pick your trailers, not the other way around. A trailer that's waiting for the perfect load is mostly a very large shelf.", { mood: "laugh" }),
  ],
});
