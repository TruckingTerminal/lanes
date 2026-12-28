import { ask, lesson, right, say, wrong } from "../../kit.js";

/** 10.8: what the road hears: the forum, after the fact; when it names a hirer. Bounties left out. A future season: say and check only. */
export const CHANNEL_19 = lesson({
  id: "channel-19",
  course: "backlot",
  title: "Channel 19",
  aim: "Know what Channel 19 hears about, when it hears it, and when it names a hirer.",
  minutes: 3,
  wiki: "channel-19-and-bounties",
  steps: [
    say("This lesson is about a future season, so none of it is in the game yet. Channel 19 is the Back Lot's forum, where the road trades gossip. It hears about hits and about crews that get caught, but only afterward. It never hears about a hire, so nobody gets a warning that a crew is coming.", { mood: "wave" }),
    say("News of a hit names the company that got robbed. It never names the hirer, the company that paid for the crew. A caught crew makes the news too, and if it talks, the news names its hirer. If a crew gives up, or misses and nobody gets caught, the channel never hears about it."),
    say("There's one more way a hirer's name gets out. If a hirer has to stop operating while its crews are out, say because it was suspended, every one of those crews is called off. The channel names both the hirer and the target, and the target gets told."),
    say("So Channel 19 names a hirer in only two cases. One is a caught crew that talks. The other is when crews are called off because the hirer stopped operating. A hit by itself never gives the hirer away.", { mood: "point" }),
    ask(
      "A rival hires a crew against your truck. When does Channel 19 tell you?",
      [
        right("Not when they're hired. Only afterward, if at all.", "Right. Nobody announces a hire. Channel 19 only hears about it afterward: when there's a hit, when the crew gets caught, or when it's called off."),
        wrong("Right away, with a warning.", "Not on the Back Lot. You don't get a warning, which is why you want your defenses in place before you need them."),
        wrong("Every evening, with a list of crews at work.", "Channel 19 never lists the crews at work. It only hears about things that already happened."),
      ],
    ),
  ],
});
