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
  aim: "Know what your reputation is made of and what it wins, and how a company keeps its authority to haul.",
  minutes: 5,
  wiki: "reputation",
  steps: [
    say(
      (x) =>
        `Shippers choose carriers partly on price and partly on trust. Your reputation is that trust as a figure, and it counts in every bid you place: ${fig.pct(x.cfg.board.scoreWeights.reputation)} of a bid's score, beside price and empty miles. A careful carrier wins loads at a rate a careless one can't.`,
      {
        mood: "wave",
        picture: bar(
          [
            { label: "Safety", value: (x) => parts(x)?.safety ?? 0, tone: "bad" },
            { label: "Service", value: (x) => parts(x)?.service ?? 0, tone: "bad" },
            { label: "Experience", value: (x) => parts(x)?.experience ?? 0, tone: "plain" },
            { label: "Always yours", value: (x) => { const p = parts(x); return p ? 1 - p.safety - p.service - p.experience : 1; }, tone: "good" },
          ],
          "What reputation can lose, part by part",
        ),
      },
    ),
    say((x) => {
      const p = parts(x);
      return p
        ? `Three parts can take it down. Safety: your record, as it counts it. Service: no-shows, released loads, late deliveries and cargo claims; each fades by half every ${p.serviceHalfLifeDays} days. Experience: loads hauled for shippers. A new company starts without it and earns it load by load; about ${p.experienceCap} recent loads give all of it.`
        : "Your reputation rises with every load delivered on time and falls with each one late, released or never picked up. Deliver well, often, and it climbs.";
    }),
    show("company.fold.reputation", "Here it is, on Company: Reputation, its figure and its level, and a line with its parts. Once there are any, the late deliveries and no-shows against it are counted below, so you can see what's pulling.", {
      open: go.to("company.fold.reputation"),
      notHere: "This would be the Reputation fold on Company, under More. Company opens once you've booked your first load or placed your first bid.",
      mood: "point",
    }),
    say("Now the authority: your company's licence to haul for hire. Losing it is the end of the road for a company. It rarely comes out of the blue: first come alerts, an audit, a rating, a follow-up date and weeks to put things right. A company that runs legal and fixes its trucks is very unlikely ever to meet it.", { mood: "idle" }),
    show(
      ["top.authRevoked", "top.authSuspended"],
      (x) =>
        x.c && x.c.authority.status !== "active"
          ? `This mark in the top bar says your authority is ${x.c.authority.status === "revoked" ? "revoked" : "suspended"}. It opens Company, where the record says why and what comes next.`
          : "If your authority were ever paused or taken away, a mark would stand here in the top bar, and it opens Company, where the record says why and what comes next.",
      {
      open: authMark,
      notHere: (x) =>
        x.c
          ? "This would be a mark in the top bar that shows only while your authority is suspended or revoked. Yours is active, so there's nothing here. Long may it stay that way."
          : "This would be a mark in the top bar that shows only while a company's authority is suspended or revoked. A company starts with it active, and most never see the mark.",
    }),
    say((x) => {
      const b = x.cfg.safety.bars;
      return `For the record: still unsatisfactory at the follow-up audit, the authority is revoked. The fleet is wound down and sold, your people go back to the pool, and you wait ${b.unsatisfactory} days before filing again, on a lease. A second revocation means ${b.imminentHazard} days. A crash ruled a crime means ${b.criminal}, and everything seized.`;
    }),
    ask("What protects your authority best?", [
      right("A clean record and a legal policy.", "Yes. Revocation follows a rating, and a rating follows the record. Keep that clean and the authority looks after itself."),
      wrong("A high reputation.", "Reputation wins you loads, and it's worth guarding. But the authority turns on your safety rating, not your name."),
      wrong("Plenty of cash for the fines.", "Cash pays a fine. It doesn't change a rating or stop a follow-up audit."),
    ]),
    say("Guard the record and the name looks after itself, mostly. The rest is turning up on time, which, conveniently, is the job.", { mood: "laugh" }),
  ],
});
