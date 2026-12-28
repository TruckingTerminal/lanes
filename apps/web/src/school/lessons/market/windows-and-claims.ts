import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.7: Ready, Pick up by, Deliver by, and what a broken promise costs. Delivery windows (engine windows.ts, config
 * windows), releases and the breakdown's ask. Figures from the config (x.cfg); no rate figure.
 */

/** The last days before a pickup closes, when a release costs the larger share (windows.urgencyRounds ÷ rounds a day). */
const lastDays = (x: Ctx): number => x.cfg.windows.urgencyRounds / x.cfg.time.boardRoundHours.length;

export const WINDOWS_AND_CLAIMS = lesson({
  id: "windows-and-claims",
  course: "market",
  title: "Windows and claims",
  aim: "Read a load's three times, know what it costs to miss each one, and make a smart call on whether to release a load or keep it.",
  minutes: 5,
  wiki: "delivery-windows",
  steps: [
    say("Every load comes with three times: when it's Ready, when you have to Pick up by, and when you have to Deliver by. When you book it, you promise to hit all three. When money goes wrong in this game, it usually goes wrong right here, so this one's worth your full attention.", {
      mood: "wave",
      picture: flow(["Ready", "Pick up by", "Deliver by"], ["load", "drive"], "A load's three times"),
    }),
    say(
      (x) => {
        const p = x.cfg.windows.pickupHours;
        return `Ready is when it can be loaded. If you're early, you wait unpaid. Pick up by is ${fig.n(p.appointment)} hours after Ready at an appointment shipper, and up to ${fig.n(p.firstCome)} at others, depending on dock hours. Deliver by is that plus the drive at legal hours and extra cargo time.${x.cfg.docks.lateFromArrival ? " You're on time if you reach the receiver by then." : ""}`;
      },
    ),
    say((x) => `If you break a promise, you owe a claim. That's part of the load's pay, and it goes on your record. Releasing a load early costs a smaller share. It costs more in the last ${fig.n(lastDays(x))} days before pickup closes. A no-show costs a claim too, and earns nothing. If you're late, you still get paid, less the claim.`, {
      picture: worked(
        [
          { label: "Release early", value: (x) => fig.pct(x.cfg.windows.cancelClaimShare.early), tone: "plain" },
          { label: "Release late", value: (x) => fig.pct(x.cfg.windows.cancelClaimShare.urgent), tone: "bad" },
          { label: "No-show", value: (x) => fig.pct(x.cfg.windows.noShowClaimShare), tone: "bad" },
          { label: "Late, still paid", value: (x) => fig.pct(x.cfg.windows.lateClaimShare), tone: "bad" },
        ],
        undefined,
        "Each claim, as a share of the load's pay",
      ),
    }),
    say("So if a load is going wrong, deliver it late rather than not at all. Cargo like food is different, because it can spoil. A bit late, and it's an ordinary late load. Some hours past Deliver by, it's spoiled, and the receiver won't take it. Then you don't get paid, and you owe a cargo claim too."),
    show("sheet.route", "On a load's sheet, the route shows all three times with their days. Below it, \"What you're agreeing to\" puts a number on each promise: the claim if you miss the pickup, the claim if you miss the deadline, and how much time your truck has to spare. Read it every time you book. It's short.", {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, and the box that says what you're agreeing to. None of your trucks can take a load right now, so there's no sheet to open. Come back to this step when a truck is free.",
      mood: "point",
    }),
    show("truck.release", "On a truck's card, Release gives back a load you've booked but haven't picked up yet. You pay the claim shown on the button. The load goes back on the board, and you can't book it again. If you have to release a load, do it early. The claim jumps in the last few days.", {
      open: go.to("truck.release"),
      notHere: "This is where you'd see Release, on a truck's card, next to a load you've booked ahead or one the truck is driving to. None of your trucks has one right now. Book a load ahead for a truck that's on a job, and it shows up.",
    }),
    show("truck.keepLoad", "If a truck breaks down, it might not make the pickup for a load you've booked. If you booked it by hand, the card asks you to choose: Release or Keep it. Release within a round and you pay the smaller share. If you keep it, or don't answer, and then miss the pickup, it's a no-show.", {
      open: go.to("truck.keepLoad"),
      notHere: "This is where you'd see Keep it, on a truck's card, when a breakdown puts a load you booked at risk. Nothing's broken down, so there's nothing to ask you. Let's hope it stays that way. If your dispatcher booked the load, it releases it right away at the smaller share.",
    }),
    ask("Your loaded truck is going to reach the receiver a few hours after Deliver by. What do you do?", [
      right("Deliver it anyway. I still get paid, less the claim.", "Right. Late is better than never. The claim and the mark on your record hurt, but a no-show would cost you more and pay you nothing."),
      wrong("Give up on it. A late load earns nothing.", "You still get paid for a late load, less the claim. You only earn nothing if it's a no-show or if the cargo spoils."),
      wrong("Don't worry about it. Deadlines are a rough guide.", "Every late delivery costs you a claim and a mark on your record, and that costs you good loads later. Rough guides don't usually send you a bill."),
    ]),
  ],
});
