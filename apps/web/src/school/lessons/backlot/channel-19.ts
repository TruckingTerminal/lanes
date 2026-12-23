import { ask, lesson, right, say, wrong } from "../../kit.js";

/** 10.8: what the road hears: the forum, after the fact; when it names a hirer. Bounties left out. A future season: say and check only. */
export const CHANNEL_19 = lesson({
  id: "channel-19",
  course: "backlot",
  title: "Channel 19",
  aim: "Say what Channel 19 hears and when, and when it names a hirer.",
  minutes: 3,
  wiki: "channel-19-and-bounties",
  steps: [
    say("A future season's lesson, not in the game yet. Channel 19 is the Back Lot's forum: the road's gossip. It hears of hits and of caught crews, after the fact. It never hears of a hire, so nobody is ever warned a crew is coming.", { mood: "wave" }),
    say("A hit names the company robbed, never the hirer. A caught crew is news too, and if it talks, the news carries its hirer's name. A miss nobody was caught on, or a crew that gives up, never reaches the channel."),
    say("One more line can reach the channel: if a hirer stops operating while its crews are out, a suspension say, each crew is called off with the hirer's and the target's names, and the target is told."),
    say("So Channel 19 names a hirer in two cases: a caught crew that talks, and crews called off because the hirer stopped operating. A hit on its own never names the hirer.", { mood: "point" }),
    ask(
      "A rival hires a crew against your truck. When does Channel 19 tell you?",
      [
        right("Never at the hire. Only after the fact, if at all.", "Right. The hire is the lot's business. Channel 19 hears of it only after the fact: a hit, a catch, or the crew called off."),
        wrong("At once, with a warning.", "Not on the Back Lot. There's no warning, which is why defences matter before you need them."),
        wrong("Every evening, with the crews at work.", "Channel 19 never lists crews at work. It only hears what already happened."),
      ],
    ),
  ],
});
