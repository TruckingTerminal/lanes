/**
 * What a purchase loan is written on, and the spend-only FD that pays for a financed purchase
 * (equipmentFinance.purchase.loanOnValue, loanKeepsLock; purchaseLoans.ts): both switches off and both on, for the tests of
 * financed purchases whose subject holds either way.
 */
export const LOAN_WAYS: [string, Record<string, unknown>][] = [
  ["the loan switches off", { "equipmentFinance.purchase.loanOnValue": false, "equipmentFinance.purchase.loanKeepsLock": false }],
  ["the loan switches on", { "equipmentFinance.purchase.loanOnValue": true, "equipmentFinance.purchase.loanKeepsLock": true }],
];
