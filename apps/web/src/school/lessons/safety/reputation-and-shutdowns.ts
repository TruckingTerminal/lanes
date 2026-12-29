import { ask, bar, fig, go, lesson, right, say, show, wrong, type Ctx, type Opener } from "../../kit.js";

/** The three parts of reputation, or null where this world's rules count it as one figure (reputation.threeParts). */
const parts = (x: Ctx) => (x.cfg.reputation.threeParts?.enabled ? x.cfg.reputation.threeParts : null);

/**
 * The top bar's authority mark (ui/TopBar.tsx: drawn while the authority isn't active, keyed top.authRevoked or
 * top.authSuspended). places.ts's row for top.authRevoked stands only on a revoked authority, so go.to would say notHere over
 * a suspended one's mark; this opener stands on either, and is false (notHere at once) while the authority is active.
 */
const authMark: Opener = { id: "authMark", open: (x) => !!x.c && x.c.authority.status !== "active" && go.map().open(x) };

/** 8.5: guard your name and your authority. Reputation's three parts, what it wins, and the bars after a revocation. Calm. */
export const REPUTATION_AND_SHUTDOWNS = lesson({
  id: "reputation-and-shutdowns",
  course: "safety",
  title: "Reputation and your authority",
  aim: "Know what your reputation is made of and what it wins you, and how a company keeps its authority to haul.",
  minutes: 5,
  wiki: "reputation",
  steps: [
    say(
      (x) =>
        `Shippers choose carriers partly on price and partly on trust. Your reputation puts a number on that trust, and it counts in every bid you place. It's ${fig.pct(x.cfg.board.scoreWeights.reputation)} of a bid's score, along with price and empty miles. A careful carrier wins loads at rates a careless one can't get.`,
      {
        mood: "wave",
        picture: bar(
          [
            { label: "Safety", value: (x) => parts(x)?.safety ?? 0, tone: "bad" },
            { label: "Service", value: (x) => parts(x)?.service ?? 0, tone: "bad" },
            { label: "Experience", value: (x) => parts(x)?.experience ?? 0, tone: "plain" },
            { label: "Always yours", value: (x) => { const p = parts(x); return p ? 1 - p.safety - p.service - p.experience : 1; }, tone: "good" },
          ],
          "What you can lose from your reputation, part by part",
        ),
      },
    ),
    say((x) => {
      const p = parts(x);
      return p
        ? `Three things can bring it down. Safety is your record. Service is no-shows, released loads, late deliveries and cargo claims, and each one fades by half every ${p.serviceHalfLifeDays} days. Experience is the loads you've hauled for shippers. A new company starts with none and earns it load by load. About ${p.experienceCap} recent loads give you all of it.`
        : "Your reputation goes up with every load you deliver on time and down with every load that's late, released or never picked up. Deliver well and often, and it climbs.";
    }),
    show("company.fold.reputation", "Here it is on Company: Reputation, with its number, its level and a line that shows its parts. If you have any late deliveries or no-shows against it, they're counted below, so you can see what's pulling it down.", {
      open: go.to("company.fold.reputation"),
      notHere: "This would be the Reputation section on Company, under More. Company opens once you've booked your first load or placed your first bid.",
      mood: "point",
    }),
    say("Now for your authority: your company's license to haul for hire. Losing it is the end of the road. It rarely comes out of the blue. First come alerts, an audit, a rating, a follow-up date and weeks to put things right. If you run legal and fix your trucks, you're very unlikely to ever lose it.", { mood: "idle" }),
    show(
      ["top.authRevoked", "top.authSuspended"],
      (x) =>
        x.c && x.c.authority.status !== "active"
          ? `This mark in the top bar says your authority is ${x.c.authority.status === "revoked" ? "revoked" : "suspended"}. It opens Company, where your record says why and what comes next.`
          : "If your authority were ever paused or taken away, a mark would show up here in the top bar. It opens Company, where your record says why and what comes next.",
      {
      open: authMark,
      notHere: (x) =>
        x.c
          ? "This would be a mark in the top bar that only shows while your authority is suspended or revoked. Yours is active, so there's nothing here. Let's keep it that way."
          : "This would be a mark in the top bar that only shows while a company's authority is suspended or revoked. A company starts with an active one, and most never see the mark.",
    }),
    say((x) => {
      const b = x.cfg.safety.bars;
      return `If you're still unsatisfactory at the follow-up audit, your authority is revoked. Your company is liquidated: its own trucks are sold, your people go back to the pool, and you wait ${b.unsatisfactory} days before getting new authority and starting over on a lease. A second revocation means ${b.imminentHazard} days. A crash ruled a crime means ${b.criminal}, and everything is seized.`;
    }),
    ask("What protects your authority best?", [
      right("A clean record and a legal policy.", "Yes. Revocation follows a bad rating, and the rating comes from your record. Keep that clean and your authority takes care of itself."),
      wrong("A high reputation.", "Reputation wins you loads, and it's worth protecting. But your authority depends on your safety rating, not your name."),
      wrong("Plenty of cash for the fines.", "Cash pays a fine. It doesn't change your rating or stop a follow-up audit."),
    ]),
    say("Protect your record and your name mostly takes care of itself. The rest is showing up on time, which, conveniently, is the job.", { mood: "laugh" }),
  ],
});
