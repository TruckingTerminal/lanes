/** The Truck and Loads screens' words while a company has no truck to run (notrucks.ts, ui/NoTrucks.tsx). */
export const NOTRUCKS = {
  feesTitle: "Closed for unpaid fees",
  fees: "Your company closed when its weekly fees went unpaid: its own trucks go to the used lot, and once that wind-up ends what it holds over the invoices it still has to pay is forfeited. The Fees page says what happens now.",
  feesGo: "See fees",
  windTitle: "Wound up",
  wind: "Your company couldn't cover its debts. Its trucks are sold to pay what it owes, and no loads run until then.",
  back: (day: string, days: number) => (days <= 0 ? `You start again on a lease on ${day}.` : `You start again on a lease on ${day}, in ${days === 1 ? "1 day" : `${days} days`}.`),
  keep: "Whatever cash is left then stays yours.",
  coming: (day: string) => `Your truck arrives ${day}. Loads open to you then.`,
  comingTitle: "Your truck is on its way",
  noneTitle: "No truck to run",
  none: "Every load needs a truck, and you have none. The Dealer sells new ones, used ones and what other companies list.",
  dealer: "Open Dealer",
  next: "What happens next",
} as const;
