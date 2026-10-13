import type { DailyReportDraft, Money } from "@/features/finance/types";

const sum = (values: Money[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

// Total tidak disimpan; selalu dihitung dari rinciannya (Bagian 17.2).
export function computeTotals(draft: DailyReportDraft) {
  const cash = sum(draft.shifts.map((shift) => shift.cash));
  const qris = sum(draft.shifts.map((shift) => shift.qris));
  const delivery = sum([draft.goFood, draft.grabFood, draft.shopeeFood]);
  const expenses = sum(draft.expenses.map((expense) => expense.amount));

  return {
    cash,
    qris,
    delivery,
    income: cash + qris + delivery,
    expenses,
    // Asumsi T14: setor tunai = tunai dikurangi pengeluaran. Hanya dipakai sebagai pembanding.
    expectedDeposit: cash - expenses,
  };
}

export function shiftTotal(cash: Money, qris: Money) {
  return (cash ?? 0) + (qris ?? 0);
}
