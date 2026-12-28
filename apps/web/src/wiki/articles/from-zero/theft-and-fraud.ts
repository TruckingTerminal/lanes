import type { EconomyConfig } from "@lanes/config";
import { article, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, table, term } from "../../kit.js";

/**
 * Z16, theft and fraud in real trucking: awareness and defence only (pack W7). What cargo theft and freight fraud are,
 * and how carriers, brokers and shippers protect themselves, written from the defender's side. Ends "In LANES": the
 * game's own cargo thieves (live today, O9), the game's own carriers that double broker (fraud.ts rebrokerLoad, today),
 * vetting (M16), and one pointer to the Back Lot, a future season. The page itself is about today: no future mark.
 */
export default (cfg: EconomyConfig) => {
  const t = cfg.theft;
  const worst = Math.max(...t.hotspots.map((h) => h.mult));
  const shoulderOverStop = t.parking.shoulder / t.parking.truckStop;
  const humansOnly = cfg.population.humansOnly.enabled;
  return article({
    id: "theft-and-fraud",
    section: "from-zero",
    title: "Theft and fraud in trucking",
    summary: "What cargo theft and freight fraud look like in real trucking, how carriers, brokers and shippers guard against them, and how LANES shows the same risks today.",
    level: "basics",
    body: [
      p(`A loaded trailer is a box of money on wheels, parked for hours in places anyone can walk up to. This page is about the risk that comes with that, and mostly about how the industry guards against it. It's written for awareness and defense: what to look out for, and what careful fleets do about it.`),
      p(`<b>What's in LANES today.</b> The game's own cargo thieves are live: they work the roads and yards, and a load can vanish overnight. The last section, "In LANES", explains how each of these risks shows up in the game.`),
      fromZero(
        [
          p(`Picture a dock at six in the evening. A truck backs in, a driver hands over the paperwork, the trailer is loaded and sealed, and off it goes. Everyone did their job. But did anyone at that dock check that the truck was the one the broker hired? And the trailer will spend tonight in a lot somewhere, its driver asleep in the cab.`),
          p(`Those are the two moments the industry guards most closely: a trailer left alone, and a handoff where someone has to check who's picking up.`),
        ],
        "Two weak moments",
      ),

      h2("Two kinds of theft"),
      p(`The industry sorts ${term("cargo-theft")} into two kinds. Once you know which one you're dealing with, you know which defense matters.`),
      table(
        ["", "Straight theft", "Theft by trickery"],
        [
          ["What happens", "A trailer, a whole rig or part of a load is taken from where it's parked.", "The load is handed over willingly, to someone who isn't who they claim to be."],
          ["Where", "Truck stops, parking lots, the roadside, yards, docks after hours.", "At the shipper's dock, by email and phone, on load boards."],
          ["When", "Nights, weekends and long holiday weekends, when freight isn't moving.", "Any time a load changes hands, especially in a rush."],
          ["The main defense", "Where you park, locks, trackers, people watching.", "Checking who you deal with, through records they can't fake."],
        ],
      ),
      h3("Straight theft"),
      p(`Freight is safest when it's moving. A truck rolling down an interstate is hard to rob; a trailer dropped in an unlit lot over a holiday weekend is not. That's why so much of the defense below is about where a truck sleeps and how long a loaded trailer sits alone.`),
      p(`The freight stolen most often is the kind that sells fast: electronics, food and drinks, household goods. A load of steel beams is heavy and hard to sell. The more valuable a load and the easier it is to resell, the more care it gets.`),
      p(`Theft also clusters. In the United States, the busiest places for cargo theft have long been the big freight hubs: Southern California, Texas, Georgia, Florida, Illinois, Tennessee and New Jersey, where warehouses, ports and interstates meet.`),

      h2("Theft by trickery"),
      p(`One of the fastest-growing kinds of cargo theft involves no bolt cutters at all, only someone pretending to be someone else. The defense against all of it is the same habit: check who you're dealing with.`),
      list([
        `<b>The ${term("fictitious-pickup")}.</b> A load is handed over at the shipper's dock to someone posing as the carrier the broker hired. The real carrier, or nobody, arrives later. It's why shippers check the driver, the truck and the paperwork against the booking.`,
        `<b>Borrowed identities.</b> A real carrier has a public record: its authority numbers, its insurance, its contact details. Scammers sometimes use a real carrier's name, which is why brokers check who they're dealing with through records they look up themselves, not the details in an email.`,
        `<b>${term("double-brokering", "Double brokering")}.</b> A load one carrier booked is passed to another without the shipper's or broker's knowledge, usually at a lower rate. In the United States a carrier needs separate broker authority to broker freight at all. When it's done in secret, nobody knows who has the goods, and too often the carrier who did the driving never gets paid.`,
        `<b>Payment fraud.</b> A request to change where payments go, made to look like it comes from a broker, a carrier or a customer. Careful offices confirm any change of bank details by phone, using a number they already had.`,
      ]),
      flow(
        [
          { label: "Load booked", sub: "carrier vetted" },
          { label: "At the dock", sub: "driver matches the booking", via: "checked" },
          { label: "Sealed", sub: "number on the paperwork", via: "loaded" },
          { label: "Delivered", sub: "seal checked", tone: "good", via: "tracked" },
        ],
        { caption: "Every handoff is a check. Together they're the defense against a fictitious pickup." },
      ),
      julia(`The trick in every one of these is that each person only sees their own corner. The defense is someone stepping back and looking at the whole picture.`, "concerned"),

      h2("How carriers protect themselves"),
      p(`None of this is exotic. Most of it comes down to habits, the kind a careful fleet drills into everyone until they're boring. Boring is the goal.`),
      h3("On the road and in the yard"),
      list([
        `<b>Park where people are.</b> A secured truck stop or a fenced, lit, watched yard beats a dark roadside ramp. Many fleets name approved stops for high-value freight.`,
        `<b>Put miles behind you after pickup.</b> A loaded truck is most exposed at its first stop near a busy freight area, so drivers with a valuable load are often told to drive a good distance before their first break.`,
        `<b>Never leave a loaded trailer alone longer than you have to.</b> Weekends and holidays are when trailers sit, and when they go missing.`,
        `<b>Locks.</b> A kingpin lock keeps a stranger from hooking your trailer to their tractor. Heavy door locks and air-line locks slow everyone down, and slow is often enough.`,
        `<b>${term("tracker", "Trackers")}.</b> A GPS unit on the tractor or the trailer, or sometimes hidden in the freight itself, can turn a theft into a recovery.`,
        `<b>${term("seal", "Seals")}.</b> The trailer is sealed at the dock, and the seal number is written on the bill of lading. At delivery the receiver checks it. A broken or different seal means the load was opened along the way.`,
        `<b>Team drivers.</b> For the most valuable loads, two drivers keep the truck moving, and one of them is always awake.`,
        `<b>Keep quiet about the load.</b> What's aboard, where it's going and where the truck will stop aren't things to share with strangers on the radio or online.`,
      ]),
      h3("In the office"),
      list([
        `<b>Check who you deal with, through records you look up yourself.</b> Brokers check a carrier's authority, insurance and history in the government's own records, and call the phone number listed there, not the one in the email.`,
        `<b>Watch your own identity.</b> Carriers protect the logins to their government records, keep an eye on them for changes they didn't make, and tell their brokers how to recognize them.`,
        `<b>Red flags.</b> Pressure to rush, a "new" email address or bank account, a rate that's too good, contact details that changed recently. Any one of them is worth a phone call.`,
        `<b>Put it in writing.</b> Get a signed rate confirmation, and only send money to an account you've confirmed by voice with someone you know.`,
      ]),
      h3("Brokers and shippers do their part"),
      p(`Brokers vet carriers before they offer a load, and many grade their freight: anyone can haul the cheap stuff, but the valuable stuff only goes to carriers with a long, clean record and tracking. Shippers check the driver's papers against the booking at the dock. Insurers ask questions about where trucks park. Each check catches a different trick.`),

      h2("When it happens anyway"),
      list([
        `<b>Report it right away.</b> Tell the police, the broker or shipper, and the insurer. The first hours matter most for recovery.`,
        `<b>The cargo claim.</b> A carrier's cargo insurance usually pays what the goods are worth, minus a deductible. Some policies come with conditions, such as not leaving a loaded trailer unattended; fleets read theirs before they need it.`,
        `<b>The cost beyond the claim.</b> The freight bill goes unpaid, the truck loses days, premiums can rise, and a customer remembers.`,
      ]),

      h2("In LANES"),
      p(`LANES keeps the straight-theft half of this, in a simpler form, and doesn't let players do any of the trickery.`),
      table(
        ["Real trucking", "In LANES today"],
        [
          ["Thieves work the freight hubs, at night, on loaded trailers.", `The game's own thieves: a loaded truck sleeping near a hotspot is at risk. The worst hotspots are ${num(worst)} times the base risk, and a night on the shoulder is ${num(shoulderOverStop, 1)} times as exposed as one at a truck stop.`],
          ["Valuable, easy-to-sell freight draws thieves.", "What you're hauling changes the odds: high-value freight draws more thieves."],
          ["Valuable freight often pays more, for the extra care it needs.", `Risky lanes pay a premium on the rate, and high-value loads pay another one.`],
          ["Insurers ask where you park.", `Your insurer looks at where your fleet sleeps.`],
          ["Brokers vet carriers.", `Posters can require Open, Standard or Strict ${term("vetting")}.`],
          ["Fictitious pickups, double brokering, borrowed identities.", "No player can commit them. Nobody can steal a load they were hired to haul, and players can only broker in the open, through their own brokerage."],
        ],
      ),
      // The game's own carriers that double broker (agents ruleBots.ts carrierProfile: the outlaws' rebroker order;
      // engine board.ts and fraud.ts rebrokerLoad). In a world of people's companies (population.humansOnly) the shared
      // world has none, and a test world's stand-ins are to be honest carriers before the switch goes on: nothing shows.
      ...(humansOnly
        ? []
        : [
            p(`One of these risks is real in the game today, from the other side. Once brokering opens in a world, a few of the game's own carriers double broker: they re-post a load they won at a lower rate. Most pay the carrier who hauls it. Now and then one doesn't, and that carrier gets a notice and files a claim, which goes on the re-poster's record.`),
          ]),
      inLanes({ screen: "Rates", control: "the security column" }, [p(`Each market shows how risky it is for cargo. When a theft does happen, you pay the cargo deductible and lose the load's pay, and the truck rolls on empty after the police report. ${link("cargo-theft-today")} covers all of it, including the defenses you have now.`)]),
      p(`Later, a future season adds a side of this the game doesn't have yet: ${link("the-back-lot")}, where players can hire crews against each other's trucks and defend their own. Its rules are the game's own, nothing like the real tricks above.`),
      p(`Read next: ${link("cargo-theft-today")} for the thieves on the road now, and ${link("vetting")} for how posters choose who can haul their loads. Before this one: ${link("roads-and-weather")}.`),
    ],
  });
};
