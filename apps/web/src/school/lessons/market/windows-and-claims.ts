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
  aim: "Read a load's three times, know what each broken promise costs, and release or keep a load wisely.",
  minutes: 5,
  wiki: "delivery-windows",
  steps: [
    say("Every load carries three times: when it's Ready, when you must Pick up by, and when you must Deliver by. Book it and you've promised all three. Most of the money that goes wrong in this game goes wrong right here, so this one's worth your full attention.", {
      mood: "wave",
      picture: flow(["Ready", "Pick up by", "Deliver by"], ["load", "drive"], "A load's three times"),
    }),
    say(
      (x) => {
        const p = x.cfg.windows.pickupHours;
        return `Ready: it can be loaded from then; arrive early and the truck waits, unpaid. Pick up by: ${fig.n(p.appointment)} hours after Ready at an appointment shipper; up to ${fig.n(p.firstCome)} at others, as dock hours allow. Deliver by: the pickup's close, plus the drive at legal hours, plus the cargo's own hours.${x.cfg.docks.lateFromArrival ? " On time counts from the truck's arrival at the receiver." : ""}`;
      },
    ),
    say((x) => `A broken promise is a claim: you pay a share of the load's pay, and it marks your record. Release a load early and it's the small share; in the last ${fig.n(lastDays(x))} days before its pickup closes, more. A no-show has its own share, and earns nothing. A late load is still delivered and paid, less its claim.`, {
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
    say("So if a load is going wrong, deliver it late rather than not at all. One more edge on food and the like: a perishable spoils some hours past its Deliver by. Late but before then is an ordinary late load. Past it, the receiver refuses it: no pay, and a cargo claim on top."),
    show("sheet.route", "On a load's sheet, the route gives all three times with their days. Under it, \"What you're agreeing to\" puts a figure on each: the claim for missing the pickup, for missing the deadline, and how much time your truck would have to spare. Read it before every booking. It's short.", {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, and the box that says what you're agreeing to. No truck of yours can take a load right now, so there's no sheet to open. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("truck.release", "On a truck's card, Release gives a booked load back before it's picked up, for the claim on the button. The load goes back on the board, and you can't book it again. Release early if at all: the claim jumps in the last days.", {
      open: go.to("truck.release"),
      notHere: "This is where Release would stand, on a truck's card, beside a load booked ahead or one the truck is driving to. No truck of yours has one now. Book a load ahead for a truck on a job and it appears.",
    }),
    show("truck.keepLoad", "A breakdown can put a booked load at risk. If you booked it by hand, the card asks: Release, or Keep it. Release within a round for the smaller share. Keep it, and the pickup's close decides; no answer counts as keep, and a missed pickup is a no-show.", {
      open: go.to("truck.keepLoad"),
      notHere: "This is where Keep it would stand, on a truck's card after a breakdown puts a load you booked at risk. Nothing's broken down, so there's nothing to ask. Long may it last. A load your dispatcher booked, it releases at once at the smaller share.",
    }),
    ask("Your loaded truck will reach the receiver a few hours after Deliver by. What do you do?", [
      right("Deliver it anyway: a late load is still paid, less its claim.", "Right. Late beats never. The claim and the mark sting, but a no-show would cost more and pay nothing."),
      wrong("Give up on it; a late load earns nothing.", "A late load is still paid, less the claim. Only a no-show, or a spoiled perishable, earns nothing."),
      wrong("Nothing to worry about: deadlines are a rough guide.", "Each late delivery is a claim and a mark on your record, which closes doors later. Rough guides don't usually send a bill."),
    ]),
  ],
});
