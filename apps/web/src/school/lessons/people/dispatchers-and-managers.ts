import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** Whether this world's rules have managers at all (labor.managers.enabled). */
const managersOn = (x: Ctx): boolean => x.cfg.labor.managers.enabled;
/** A dispatcher's span in words: "up to 10 trucks", or "10 to 18 trucks, more the more skilled". */
const span = (x: Ctx): string => {
  const [a, b] = x.cfg.labor.dispatcher.span;
  return a === b ? `up to ${a} trucks` : `${a} to ${b} trucks, and more skill means more trucks`;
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
  aim: "Know how big your fleet can get before you need a dispatcher, and before you need each manager.",
  minutes: 6,
  wiki: "dispatchers",
  steps: [
    say(
      (x) =>
        `You're your company's first dispatcher. You find each truck its next load, and you can run ${x.cfg.labor.owner.span} trucks yourself. Past that, you hire help.${managersOn(x) ? ` A bigger fleet needs managers too: someone for the office and someone for the shop.` : ""} Each one costs you a wage every week, so the trick is to hire at the right size.`,
      {
        mood: "wave",
        picture: flow(
          ["You", "Dispatchers", (x) => (managersOn(x) ? "Managers" : "A sharper team")],
          [(x) => `past ${x.cfg.labor.owner.span} trucks`, (x) => (managersOn(x) ? `past ${Math.min(x.cfg.labor.managers.maint.requiredAbove, x.cfg.labor.managers.ops.requiredAbove)} trucks` : "with skill")],
          "Who runs the trucks, as the fleet grows",
        ),
      },
    ),
    show("staff.role.dispatcher", (x) => `These are the dispatchers in the hiring hall. Each one runs ${span(x)}. A skilled one makes fewer mistakes when pricing a load, judges an empty run out of a dead market better, and sees the seasons coming. Market pay runs about ${fig.fd(x.cfg.labor.dispatcher.payPerWeek[0])} to ${fig.fd(x.cfg.labor.dispatcher.payPerWeek[1])} FD a week, depending on skill.`, {
      open: go.to("staff.role.dispatcher"),
      notHere: "You'll find dispatchers in the hiring hall on Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver.",
      mood: "point",
    }),
    say((x) => `Each week you pay a dispatcher for the trucks they actually run beyond your own ${x.cfg.labor.owner.span}, and never less than a quarter of their full pay. So hire one when truck ${x.cfg.labor.owner.span + 1} arrives, not before. Until then you're the dispatcher, and you work for free.`),
    show(
      "staff.role.manager",
      (x) => {
        const m = x.cfg.labor.managers;
        return `These are the managers. Past ${m.ops.requiredAbove} running trucks, you need an operations manager. Without enough of them, the extra trucks park after ${x.cfg.token.staking.graceDays} days' notice. Past ${m.maint.requiredAbove}, you need a maintenance manager, or breakdowns climb. You pay managers for a full week, every week.`;
      },
      {
        open: go.to("staff.role.manager"),
        notHere: (x) =>
          managersOn(x)
            ? "You'll find managers in the hiring hall on Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver."
            : "This world's rules have no managers. No fleet needs one, and the hall doesn't list any. Dispatchers run the trucks.",
      },
    ),
    say((x) =>
      managersOn(x)
        ? "Here's what you get back. A good operations manager sharpens your dispatch team's pricing, lifts every driver's skill a little, and means fewer crashes and fewer weigh-station stops. A good maintenance manager means fewer breakdowns and cheaper upkeep. A cheap, low-skill manager meets the rule but doesn't give you much else."
        : "In this world, the dispatch team is the whole office. What you're paying for is skill: a sharp team prices loads better and reads the markets further ahead.",
    ),
    say(
      (x) => {
        if (!managersOn(x)) return "Market pay for office staff depends on skill, and so does what you get for it. A sharp dispatcher costs more and earns it back on every load they price.";
        if (!rolesOn(x)) return "Those two are the only managers in this world's rules. Hire them when your fleet is big enough to need them, and pick for skill. The more skilled they are, the more they help.";
        const m = x.cfg.labor.managers;
        const sales = salesOn(x) ? ` A sales rep brings in shipper contracts, up to ${m.sales.contractsEach} each, at up to ${fig.pct(m.sales.ratePremium)} more. Without one, shippers offer none.` : "";
        return `${salesOn(x) ? "Three" : "Two"} more roles are in the Managers list, all optional.${sales} A security manager cuts cargo theft by up to ${fig.pct(m.security.theftCut)} and insurance by up to ${fig.pct(m.security.premiumCut)}. A chief executive makes every manager up to ${fig.pct(m.ceo.boost)} more effective.`;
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
          "Market pay per week, by skill",
        ),
      },
    ),
    say((x) =>
      rolesOn(x)
        ? "Each one draws a full week's pay every week, no matter what the trucks earn. Nothing stops a small company from hiring one it can't afford, so the Confirm warns you when the pay is more than your company kept last week. Hire one when they're worth more to you than their wage, not before."
        : "Each manager draws a full week's pay every week, no matter what the trucks earn. The Confirm warns you when that pay is more than your company kept last week. Hire them when the fleet needs them, not before.",
    ),
    show("staff.fold.dispatch", "This is the Dispatch section, at the bottom of Staff. It shows how many trucks your team can run and how many you run, the team's skill in stars, and how many idle trucks sit out each round when the team is short. None of this limits the bids you place by hand.", {
      open: go.to("staff.fold.dispatch"),
      notHere: "The Dispatch section is at the bottom of Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver.",
    }),
    ask((x) => `You run ${x.cfg.labor.owner.span + 1} trucks and haven't hired a dispatcher. What happens?`, [
      right("Some idle trucks sit out each dispatcher round.", "Right. Your team can't get to them all, so a few wait each round. You can still bid by hand for any truck."),
      wrong("Nothing. The dispatcher handles any number of trucks.", "Every dispatcher can only run so many trucks, and that includes you. Past that number, trucks wait for attention, and waiting costs money."),
      wrong("The extra trucks park until I hire.", (x) => (managersOn(x) ? `Parking is what happens when you're missing an operations manager, past ${x.cfg.labor.managers.ops.requiredAbove} trucks. If you're short on dispatchers, trucks only sit out some rounds.` : "Nothing parks. If you're short on dispatchers, trucks only sit out some rounds.")),
    ]),
    say("So: hire drivers to fill seats, dispatchers to reach more trucks, and managers when the fleet gets big. Hire each one when the fleet needs it, not a week before. Unless you find a gem in the hall. Then hire the gem.", { mood: "laugh" }),
  ],
});
