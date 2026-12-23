import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** Whether this world's rules have managers at all (labor.managers.enabled). */
const managersOn = (x: Ctx): boolean => x.cfg.labor.managers.enabled;
/** A dispatcher's span in words: "up to 10 trucks", or "10 to 18 trucks, more the more skilled". */
const span = (x: Ctx): string => {
  const [a, b] = x.cfg.labor.dispatcher.span;
  return a === b ? `up to ${a} trucks` : `${a} to ${b} trucks, more the more skilled they are`;
};

/** Whether the optional roles are in the hall (labor.managers.roles), and a sales rep among them (contracts.direct: Staff.tsx optionalKinds). */
const rolesOn = (x: Ctx): boolean => managersOn(x) && x.cfg.labor.managers.roles;
const salesOn = (x: Ctx): boolean => rolesOn(x) && x.cfg.contracts.direct.enabled;
/** A role's market pay a week at skill 0 and 1, before the wage index (world.ts marketPay). */
const weekPay = (r: readonly [number, number]): string => `${fig.fd(r[0])} to ${fig.fd(r[1])} FD`;

/**
 * 5.4: know when to hire a dispatcher and when a manager. The Staff screen's Managers list also holds the optional roles
 * (labor.managers.roles: a sales rep, a security manager, a chief executive), said as their cards say them (ui/Person.tsx
 * roleDoes): what each does, that none is required, what each costs to carry, and the Confirm's warning for a small company.
 */
export const DISPATCHERS_AND_MANAGERS = lesson({
  id: "dispatchers-and-managers",
  course: "people",
  title: "Dispatchers and managers",
  aim: "Know the fleet size at which you need a dispatcher, and the one at which you need each manager.",
  minutes: 6,
  wiki: "dispatchers",
  steps: [
    say(
      (x) =>
        `You're your company's first dispatcher: you find each truck its next load, and you can run ${x.cfg.labor.owner.span} trucks yourself. Past that you hire help.${managersOn(x) ? ` A bigger fleet needs managers too: someone for the office, someone for the shop.` : ""} Each costs a wage every week, so the trick is hiring at the right size.`,
      {
        mood: "wave",
        picture: flow(
          ["You", "Dispatchers", (x) => (managersOn(x) ? "Managers" : "A sharper team")],
          [(x) => `past ${x.cfg.labor.owner.span} trucks`, (x) => (managersOn(x) ? `past ${Math.min(x.cfg.labor.managers.maint.requiredAbove, x.cfg.labor.managers.ops.requiredAbove)} trucks` : "with skill")],
          "Who runs the trucks, as the fleet grows",
        ),
      },
    ),
    show("staff.role.dispatcher", (x) => `Dispatchers, in the hiring hall. Each runs ${span(x)}. Skill decides how well: fewer mistakes pricing a load, a better eye for an empty run out of a dead market, and the seasons seen coming. Market pay runs about ${fig.fd(x.cfg.labor.dispatcher.payPerWeek[0])} to ${fig.fd(x.cfg.labor.dispatcher.payPerWeek[1])} FD a week by skill.`, {
      open: go.to("staff.role.dispatcher"),
      notHere: "Dispatchers wait in the hiring hall on Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver.",
      mood: "point",
    }),
    say((x) => `A dispatcher is billed each week for the trucks they actually run past your own ${x.cfg.labor.owner.span}, and never less than a quarter of their pay. So hire when truck ${x.cfg.labor.owner.span + 1} arrives, not before: until then you're the dispatcher, and you work for free.`),
    show(
      "staff.role.manager",
      (x) => {
        const m = x.cfg.labor.managers;
        return `Managers. Past ${m.ops.requiredAbove} running trucks you need an operations manager, or the trucks past what they cover park after ${x.cfg.token.staking.graceDays} days' notice. Past ${m.maint.requiredAbove}, a maintenance manager, or breakdowns climb. Their pay is a full week's, every week.`;
      },
      {
        open: go.to("staff.role.manager"),
        notHere: (x) =>
          managersOn(x)
            ? "Managers wait in the hiring hall on Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver."
            : "This world's rules have no managers: no fleet needs one, and the hall lists none. Dispatchers run the trucks.",
      },
    ),
    say((x) =>
      managersOn(x)
        ? "What they give back: a good operations manager sharpens your dispatch team's pricing, lifts every driver's skill a little, and means fewer crashes and fewer weigh-station stops. A good maintenance manager means fewer breakdowns and cheaper upkeep. A cheap one of low skill meets the rule and gives little else."
        : "In this world the dispatch team is the whole office. Its skill is what you pay for: a sharp team prices better and reads the markets further ahead.",
    ),
    say(
      (x) => {
        if (!managersOn(x)) return "Market pay for the office moves with skill, and so does what you get for it. A sharp dispatcher costs more and earns it back on every load they price.";
        if (!rolesOn(x)) return "Those two are the managers this world's rules have. Hire them when the fleet's size calls for them, and pick for skill: their edge grows with it.";
        const m = x.cfg.labor.managers;
        const sales = salesOn(x) ? ` A sales rep brings shipper contracts, room for ${m.sales.contractsEach} each at up to ${fig.pct(m.sales.ratePremium)} more; without one, shippers offer you none.` : "";
        return `${salesOn(x) ? "Three" : "Two"} more roles wait in the Managers list, none of them required.${sales} A security manager cuts cargo theft by up to ${fig.pct(m.security.theftCut)} and insurance by up to ${fig.pct(m.security.premiumCut)}. A chief executive lifts every manager's edge by up to ${fig.pct(m.ceo.boost)}.`;
      },
      {
        picture: worked(
          [
            // Where a role isn't in this world's hall, the row gives a manager it has, so the picture never shows a role that isn't there.
            { label: (x) => (salesOn(x) ? "Sales rep" : "Operations manager"), value: (x) => weekPay(salesOn(x) ? x.cfg.labor.managers.sales.payPerWeek : x.cfg.labor.managers.ops.payPerWeek), tone: "plain" },
            { label: (x) => (rolesOn(x) ? "Security manager" : "Maintenance manager"), value: (x) => weekPay(rolesOn(x) ? x.cfg.labor.managers.security.payPerWeek : x.cfg.labor.managers.maint.payPerWeek), tone: "plain" },
            { label: (x) => (rolesOn(x) ? "Chief executive" : "Dispatcher"), value: (x) => weekPay(rolesOn(x) ? x.cfg.labor.managers.ceo.payPerWeek : x.cfg.labor.dispatcher.payPerWeek), tone: "plain" },
          ],
          undefined,
          "Market pay a week, by skill",
        ),
      },
    ),
    say((x) =>
      rolesOn(x)
        ? "Each one draws a full week's pay every week, whatever the trucks earn that week. Nothing stops a small company hiring one it can't carry, so the Confirm warns you when the pay is more than your company kept last week. Hire one when its edge is worth more than its wage, not before."
        : "Each manager draws a full week's pay every week, whatever the trucks earn that week. The Confirm warns you when that pay is more than your company kept last week. Hire when the fleet needs them, not before.",
    ),
    show("staff.fold.dispatch", "The Dispatch fold, at the foot of Staff: how many trucks your team can run against how many you run, the team's skill in stars, and how many idle trucks sit out each round when the team is short. Your bids by hand aren't limited by any of it.", {
      open: go.to("staff.fold.dispatch"),
      notHere: "The Dispatch fold sits at the foot of Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver.",
    }),
    ask((x) => `You run ${x.cfg.labor.owner.span + 1} trucks and no hired dispatcher. What happens?`, [
      right("Some idle trucks sit out each dispatcher round.", "Right. Your team can't reach them all, so a few wait each round. Your own bids by hand still work for any truck."),
      wrong("Nothing: the dispatcher handles any number.", "Every dispatcher has a span, you included. Past it, trucks wait for attention, and attention is money."),
      wrong("The extra trucks park until I hire.", (x) => (managersOn(x) ? `Parking is the operations manager's line, past ${x.cfg.labor.managers.ops.requiredAbove} trucks. Short of dispatchers, trucks only sit out some rounds.` : "Nothing parks. Short of dispatchers, trucks only sit out some rounds.")),
    ]),
    say("So: drivers for seats, dispatchers for reach, managers for size. Hire each when the fleet asks, not a week before. Unless you've found a gem in the hall. Then hire the gem.", { mood: "laugh" }),
  ],
});
