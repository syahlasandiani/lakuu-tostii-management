"use client";

import { Plus, Trash2 } from "lucide-react";

import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import type { ExpenseRow } from "@/features/finance/types";
import { cn } from "@/lib/utils";

type ExpenseListProps = {
  expenses: ExpenseRow[];
  categories: string[];
  disabled: boolean;
  onChange: (expenses: ExpenseRow[]) => void;
};

// Baris yang diisi sebagian: ada kategori atau keterangan tetapi nominal kosong, atau sebaliknya.
export function isExpenseIncomplete(expense: ExpenseRow) {
  const hasText = expense.category !== "" || expense.description.trim() !== "";
  const hasAmount = expense.amount !== null;
  return (hasText && !hasAmount) || (hasAmount && expense.category === "");
}

// Laptop: satu pengeluaran satu baris (kategori, keterangan, nominal, hapus).
// HP: kategori dan tombol hapus di atas, lalu keterangan, lalu nominal.
const rowGrid =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-fib-1 sm:grid-cols-[10rem_minmax(0,1fr)_11rem_auto]";

export function ExpenseList({ expenses, categories, disabled, onChange }: ExpenseListProps) {
  function update(key: string, patch: Partial<ExpenseRow>) {
    onChange(
      expenses.map((expense) => (expense.key === key ? { ...expense, ...patch } : expense)),
    );
  }

  return (
    <div className="flex flex-col gap-fib-2">
      <div className={cn(rowGrid, "hidden text-sm font-medium sm:grid")} aria-hidden>
        <span>Kategori</span>
        <span>Keterangan</span>
        <span>Nominal</span>
        <span className="w-11" />
      </div>
      <ul className="flex flex-col gap-fib-2 sm:gap-fib-1">
        {expenses.map((expense, index) => (
          <li key={expense.key} className={cn(rowGrid, "max-sm:border-b max-sm:pb-fib-2")}>
            <NativeSelect
              aria-label={`Kategori pengeluaran ${index + 1}`}
              value={expense.category}
              disabled={disabled}
              onChange={(event) => update(expense.key, { category: event.target.value })}
              wrapperClassName="order-1 min-w-0"
            >
              <option value="">Pilih kategori</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </NativeSelect>
            <Input
              aria-label={`Keterangan pengeluaran ${index + 1}`}
              value={expense.description}
              disabled={disabled}
              onChange={(event) => update(expense.key, { description: event.target.value })}
              placeholder="Opsional"
              autoComplete="off"
              className="order-3 col-span-2 h-11 sm:order-2 sm:col-span-1"
            />
            <div className="order-4 col-span-2 sm:order-3 sm:col-span-1">
              <MoneyInput
                aria-label={`Nominal pengeluaran ${index + 1}`}
                id={`expense-amount-${index + 1}`}
                value={expense.amount}
                disabled={disabled}
                onChange={(amount) => update(expense.key, { amount })}
              />
            </div>
            <button
              type="button"
              aria-label={`Hapus pengeluaran ${index + 1}`}
              disabled={disabled || expenses.length === 1}
              onClick={() => onChange(expenses.filter((item) => item.key !== expense.key))}
              className="order-2 flex size-11 items-center justify-center rounded-lg border bg-card text-muted-foreground shadow-xs transition-colors hover:text-destructive disabled:pointer-events-none disabled:opacity-40 sm:order-4"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
            {isExpenseIncomplete(expense) ? (
              <p className="order-5 col-span-full text-xs text-destructive">
                {expense.amount === null ? "Nominal belum diisi." : "Kategori belum dipilih."}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onChange([
            ...expenses,
            { key: `expense-${Date.now()}`, category: "", description: "", amount: null },
          ])
        }
        className="inline-flex h-11 items-center justify-center gap-fib-1 self-start rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-50"
      >
        <Plus className="size-4" aria-hidden />
        Tambah pengeluaran
      </button>
    </div>
  );
}
