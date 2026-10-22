"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { deleteExpenseAction, saveExpenseAction } from "@/features/finance/actions";
import { expenseCategoryLabel, type ExpenseCategoryKey } from "@/features/finance/labels";
import { formatDateKey, formatRupiah } from "@/lib/format";

type Expense = {
  id: number;
  date: string;
  warehouseId: number;
  outlet: string;
  category: ExpenseCategoryKey;
  description: string | null;
  amount: string;
  paidById: number;
  paidBy: string;
};

type Draft = {
  expenseId: number | null;
  date: string;
  warehouseId: number;
  category: ExpenseCategoryKey;
  description: string;
  amount: number | null;
  paidById: number;
};

// Insentif otomatis satu outlet satu hari; tidak bisa diubah atau dihapus.
type Incentive = { date: string; outlet: string; people: number; revenue: string; amount: string };

type ExpenseManagerProps = {
  expenses: Expense[];
  incentives: Incentive[];
  outlets: { id: number; name: string }[];
  payers: { id: number; name: string }[];
  defaultOutletId: number;
  defaultPayerId: number;
  today: string;
  // Laporan Keuangan › Operasional hanya menampilkan; mencatat dan mengubah di menu Operasional.
  readOnly?: boolean;
};

type Line =
  | { kind: "expense"; date: string; row: Expense }
  | { kind: "incentive"; date: string; row: Incentive };

// Biaya operasional: tambah, ubah, dan hapus (alasan wajib). Daftar urut tanggal
// terbaru; dalam satu tanggal, biaya tercatat lebih dulu lalu insentif otomatis (spesifikasi 3.13).
export function ExpenseManager({
  expenses,
  incentives,
  outlets,
  payers,
  defaultOutletId,
  defaultPayerId,
  today,
  readOnly,
}: ExpenseManagerProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Expense | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total =
    expenses.reduce((sum, row) => sum + Number(row.amount), 0) +
    incentives.reduce((sum, row) => sum + Number(row.amount), 0);
  const lines: Line[] = [
    ...expenses.map((row): Line => ({ kind: "expense", date: row.date, row })),
    ...incentives.map((row): Line => ({ kind: "incentive", date: row.date, row })),
  ].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(a.kind === "incentive") - Number(b.kind === "incentive"),
  );

  function openDraft(next: Draft) {
    setReason("");
    setError(null);
    setDraft(next);
  }

  function save() {
    if (!draft) return;
    startTransition(async () => {
      const result = await saveExpenseAction({
        expenseId: draft.expenseId ?? undefined,
        date: draft.date,
        warehouseId: draft.warehouseId,
        category: draft.category,
        description: draft.description.trim() || null,
        amount: String(draft.amount ?? 0),
        paidById: draft.paidById,
      });
      if (result.ok) {
        toast.success(draft.expenseId ? "Perubahan biaya disimpan." : "Biaya dicatat.");
        setDraft(null);
      } else setError(result.message);
    });
  }

  function remove() {
    if (!removing) return;
    startTransition(async () => {
      const result = await deleteExpenseAction(removing.id, reason);
      if (result.ok) {
        toast.success("Biaya dihapus.");
        setRemoving(null);
      } else setError(result.message);
    });
  }

  const editing = draft?.expenseId !== null && draft !== null;

  return (
    <SectionCard
      title="Daftar biaya"
      action={
        <div className="flex items-center gap-fib-2">
          <p className="text-sm text-muted-foreground">Total {formatRupiah(total)}</p>
          {readOnly ? null : (
            <Button
              className="h-11 px-fib-2"
              onClick={() =>
                openDraft({
                  expenseId: null,
                  date: today,
                  warehouseId: defaultOutletId,
                  category: "electricity",
                  description: "",
                  amount: null,
                  paidById: defaultPayerId,
                })
              }
            >
              <Plus aria-hidden />
              Catat biaya
            </Button>
          )}
        </div>
      }
    >
      {lines.length === 0 ? (
        <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
          Belum ada biaya operasional bulan ini.
        </p>
      ) : (
        <ul className="flex flex-col">
          {lines.map((line) =>
            line.kind === "incentive" ? (
              <li
                key={`incentive:${line.row.outlet}:${line.date}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-fib-1 border-b py-fib-1 text-sm last:border-0 sm:grid-cols-[minmax(0,1fr)_9rem_6rem]"
              >
                <span className="min-w-0">
                  <span className="font-medium">Insentif karyawan</span>{" "}
                  <span className="ml-1 inline-flex h-6 items-center rounded-full bg-primary-soft px-fib-1 text-xs font-medium text-primary">
                    Otomatis
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDateKey(line.date)} · {line.row.outlet} · {line.row.people} karyawan
                    tetap, pemasukan {formatRupiah(Number(line.row.revenue))}
                  </span>
                </span>
                <span className="font-medium tabular-nums sm:text-right">
                  {formatRupiah(Number(line.row.amount))}
                </span>
                <span className="hidden sm:block" aria-hidden />
              </li>
            ) : (
              <ExpenseLine
                key={line.row.id}
                row={line.row}
                readOnly={readOnly}
                onEdit={() =>
                  openDraft({
                    expenseId: line.row.id,
                    date: line.row.date,
                    warehouseId: line.row.warehouseId,
                    category: line.row.category,
                    description: line.row.description ?? "",
                    amount: Number(line.row.amount),
                    paidById: line.row.paidById,
                  })
                }
                onRemove={() => {
                  setReason("");
                  setError(null);
                  setRemoving(line.row);
                }}
              />
            ),
          )}
        </ul>
      )}

      <Dialog open={draft !== null} onOpenChange={(value) => !value && setDraft(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {editing ? "Ubah biaya operasional" : "Catat biaya operasional"}
            </DialogTitle>
            <DialogDescription>Tanpa nota. Tidak masuk reimburse.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="flex flex-col gap-fib-2">
              <div className="grid grid-cols-2 gap-fib-2">
                <Field label="Tanggal" htmlFor="expense-date">
                  <Input
                    id="expense-date"
                    type="date"
                    max={today}
                    value={draft.date}
                    onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                    className="h-11"
                  />
                </Field>
                <Field label="Outlet" htmlFor="expense-outlet">
                  <NativeSelect
                    id="expense-outlet"
                    value={draft.warehouseId}
                    onChange={(event) =>
                      setDraft({ ...draft, warehouseId: Number(event.target.value) })
                    }
                  >
                    {outlets.map((outlet) => (
                      <option key={outlet.id} value={outlet.id}>
                        {outlet.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-fib-2">
                <Field label="Kategori" htmlFor="expense-category">
                  <NativeSelect
                    id="expense-category"
                    value={draft.category}
                    onChange={(event) =>
                      setDraft({ ...draft, category: event.target.value as ExpenseCategoryKey })
                    }
                  >
                    {Object.entries(expenseCategoryLabel).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Dibayar oleh" htmlFor="expense-payer">
                  <NativeSelect
                    id="expense-payer"
                    value={draft.paidById}
                    onChange={(event) =>
                      setDraft({ ...draft, paidById: Number(event.target.value) })
                    }
                  >
                    {payers.map((payer) => (
                      <option key={payer.id} value={payer.id}>
                        {payer.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              <Field
                label={draft.category === "other" ? "Keterangan" : "Keterangan (opsional)"}
                htmlFor="expense-description"
              >
                <Input
                  id="expense-description"
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  placeholder={draft.category === "other" ? "Contoh: sewa tempat" : ""}
                  autoComplete="off"
                  className="h-11"
                />
              </Field>
              <Field label="Nominal" htmlFor="expense-amount">
                <MoneyInput
                  id="expense-amount"
                  value={draft.amount}
                  onChange={(amount) => setDraft({ ...draft, amount })}
                />
              </Field>
              <FormError message={error} />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDraft(null)}>
              Batal
            </Button>
            <Button className="h-11 px-fib-3" disabled={pending || !draft?.amount} onClick={save}>
              {pending ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(value) => !value && setRemoving(null)}>
        <DialogContent className="p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">Hapus biaya ini?</DialogTitle>
            <DialogDescription>
              {removing
                ? `${expenseCategoryLabel[removing.category]} ${formatRupiah(Number(removing.amount))}, ${removing.outlet}, ${formatDateKey(removing.date)}.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <Field label="Alasan" htmlFor="expense-delete-reason">
            <Input
              id="expense-delete-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              autoComplete="off"
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <DialogFooter>
            <Button variant="outline" className="h-11 px-fib-2" onClick={() => setRemoving(null)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              className="h-11 px-fib-3"
              disabled={pending || reason.trim().length < 3}
              onClick={remove}
            >
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

function ExpenseLine({
  row,
  readOnly,
  onEdit,
  onRemove,
}: {
  row: Expense;
  readOnly?: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-fib-1 border-b py-fib-1 text-sm last:border-0 sm:grid-cols-[minmax(0,1fr)_9rem_6rem]">
      <span className="min-w-0">
        <span className="font-medium">{expenseCategoryLabel[row.category]}</span>
        {row.description ? ` · ${row.description}` : ""}
        <span className="block text-xs text-muted-foreground">
          {formatDateKey(row.date)} · {row.outlet} · dibayar {row.paidBy}
        </span>
      </span>
      <span className="font-medium tabular-nums sm:text-right">
        {formatRupiah(Number(row.amount))}
      </span>
      {readOnly ? (
        <span className="hidden sm:block" aria-hidden />
      ) : (
        <span className="flex justify-end gap-1 max-sm:col-span-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Ubah biaya ${formatDateKey(row.date)}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Hapus biaya ${formatDateKey(row.date)}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden />
          </Button>
        </span>
      )}
    </li>
  );
}
