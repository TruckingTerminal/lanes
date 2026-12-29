/** The Truck and Loads screens' words while a company has no truck to run (notrucks.ts, ui/NoTrucks.tsx). */
export const NOTRUCKS = {
  feesTitle: "Closed for unpaid fees",
  fees: "Your company closed because its weekly fees went unpaid. The trucks it owned go to the used lot. Once the liquidation ends, whatever it holds beyond the invoices it still has to pay is forfeited. The Fees page tells you what happens now.",
  feesGo: "See fees",
  windTitle: "In liquidation",
  wind: "Your company couldn't cover its debts. Its trucks are being sold to pay what it owes, and you can't run any loads until that's done.",
  back: (day: string, days: number) => (days <= 0 ? `You start again on a lease on ${day}.` : `You start again on a lease on ${day}, in ${days === 1 ? "1 day" : `${days} days`}.`),
  keep: "Whatever cash is left at that point is yours to keep.",
  coming: (day: string) => `Your truck arrives ${day}. Loads open up to you then.`,
  comingTitle: "Your truck is on its way",
  noneTitle: "No truck to run",
  none: "Every load needs a truck, and you don't have one. The Dealer sells new trucks, used trucks and trucks other companies have listed.",
  dealer: "Open Dealer",
  next: "What happens next",
} as const;
