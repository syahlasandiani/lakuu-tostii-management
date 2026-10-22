"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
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
import { cancelReimbursementAction, markReimbursedAction } from "@/features/finance/actions";
import { formatDateKey, formatRupiah } from "@/lib/format";

type Payer = {
  id: number;
  name: string;
  unpaidTotal: string;
  purchases: {
    id: number;
    date: string;
    items: string;
    amount: string;
    paid: { reimbursementId: number; paidOn: string } | null;
  }[];
  payments: {
    id: number;
    paidOn: string;
    total: string;
    note: string | null;
    cancelled: boolean;
    purchaseCount: number;
  }[];
};

type Dialog =
  | { kind: "pay"; payer: Payer; ids: number[] }
  | { kind: "cancel"; paymentId: number; total: string };

// Reimburse per penalang per bulan (KF-44). Nominal memakai nominal nota.
export function ReimbursementBoard({
  month,
  label,
  payers,
  today,
}: {
  month: string;
  label: string;
  payers: Payer[];
  today: string;
}) {
  const [selected, setSelected] = useState<Record<number, Set<number>>>(() =>
    Object.fromEntries(
      payers.map((payer) => [
        payer.id,
        new Set(payer.purchases.filter((row) => !row.paid).map((row) => row.id)),
      ]),
    ),
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(payerId: number, purchaseId: number, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current[payerId]);
      if (checked) next.add(purchaseId);
      else next.delete(purchaseId);
      return { ...current, [payerId]: next };
    });
  }

  function submit() {
    if (!dialog) return;
    startTransition(async () => {
      const result =
        dialog.kind === "pay"
          ? await markReimbursedAction({
              payeeId: dialog.payer.id,
              month,
              purchaseIds: dialog.ids,
              paidOn,
              note: text.trim() || null,
            })
          : await cancelReimbursementAction(dialog.paymentId, text);
      if (result.ok) {
        toast.success(
          dialog.kind === "pay" ? "Pembayaran reimburse disimpan." : "Pembayaran dibatalkan.",
        );
        setDialog(null);
      } else setError(result.message);
    });
  }

  const amountOf = (payer: Payer, ids: Set<number>) =>
    payer.purchases
      .filter((row) => ids.has(row.id))
      .reduce((sum, row) => sum + Number(row.amount), 0);

  return (
    <>
      {payers.map((payer) => {
        const ids = selected[payer.id] ?? new Set<number>();
        const unpaid = payer.purchases.filter((row) => !row.paid);
        return (
          <SectionCard
            key={payer.id}
            title={payer.name}
            action={
              <p className="text-sm text-muted-foreground">
                Belum dibayar {formatRupiah(Number(payer.unpaidTotal))}
              </p>
            }
          >
            {payer.purchases.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada pembelian {label}.</p>
            ) : (
              <ul className="flex flex-col">
                {payer.purchases.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center gap-fib-2 border-b py-fib-1 text-sm last:border-0"
                  >
                    {row.paid ? (
                      <CircleCheck
                        className="size-5 shrink-0 text-emerald-600"
                        aria-label="Sudah dibayar"
                      />
                    ) : (
                      <label className="-m-fib-1 flex size-11 shrink-0 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label={`Pilih pembelian ${formatDateKey(row.date)}`}
                          checked={ids.has(row.id)}
                          onChange={(event) => toggle(payer.id, row.id, event.target.checked)}
                          className="size-5 shrink-0 accent-primary"
                        />
                      </label>
                    )}
                    <span className="w-24 shrink-0 text-muted-foreground">
                      {formatDateKey(row.date)}
                    </span>
                    <Link
                      href={`/super/stock/purchases/${row.id}`}
                      className="min-w-0 flex-1 truncate hover:text-primary hover:underline"
                    >
                      {row.items || "Pembelian"}
                    </Link>
                    <span className="shrink-0 text-right font-medium">
                      {formatRupiah(Number(row.amount))}
                      {row.paid ? (
                        <span className="block text-xs font-normal text-emerald-700">
                          dibayar {formatDateKey(row.paid.paidOn)}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {unpaid.length > 0 ? (
              <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm">
                  Dipilih {ids.size} pembelian · {formatRupiah(amountOf(payer, ids))}
                </p>
                <Button
                  className="h-11 px-fib-3"
                  disabled={ids.size === 0}
                  onClick={() => {
                    setPaidOn(today);
                    setText("");
                    setError(null);
                    setDialog({ kind: "pay", payer, ids: [...ids] });
                  }}
                >
                  Tandai sudah dibayar
                </Button>
              </div>
            ) : null}
            {payer.payments.length > 0 ? (
              <div className="flex flex-col gap-fib-1 border-t pt-fib-2">
                <p className="text-sm font-medium">Pembayaran</p>
                {payer.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between gap-fib-2 text-sm"
                  >
                    <span className={payment.cancelled ? "text-muted-foreground line-through" : ""}>
                      {formatDateKey(payment.paidOn)} ·{" "}
                      {payment.cancelled ? "" : `${payment.purchaseCount} pembelian · `}
                      {formatRupiah(Number(payment.total))}
                      {payment.note ? ` · ${payment.note}` : ""}
                    </span>
                    {payment.cancelled ? (
                      <span className="text-xs text-muted-foreground">Dibatalkan</span>
                    ) : (
                      <Button
                        variant="ghost"
                        className="h-9 px-fib-1 text-destructive"
                        onClick={() => {
                          setText("");
                          setError(null);
                          setDialog({
                            kind: "cancel",
                            paymentId: payment.id,
                            total: payment.total,
                          });
                        }}
                      >
                        Batalkan
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </SectionCard>
        );
      })}

      <Dialog open={dialog !== null} onOpenChange={(value) => !value && setDialog(null)}>
        <DialogContent className="p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {dialog?.kind === "pay"
                ? `Bayar reimburse ${dialog.payer.name}`
                : "Batalkan pembayaran?"}
            </DialogTitle>
            <DialogDescription>
              {dialog?.kind === "pay"
                ? `${dialog.ids.length} pembelian, total ${formatRupiah(amountOf(dialog.payer, new Set(dialog.ids)))}. Total disimpan permanen dan pembeliannya terkunci.`
                : dialog
                  ? `Pembayaran ${formatRupiah(Number(dialog.total))} dibatalkan dan pembeliannya bisa diubah lagi.`
                  : null}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-fib-2">
            {dialog?.kind === "pay" ? (
              <Field label="Tanggal dibayar" htmlFor="reimburse-date">
                <Input
                  id="reimburse-date"
                  type="date"
                  max={today}
                  value={paidOn}
                  onChange={(event) => setPaidOn(event.target.value)}
                  className="h-11"
                />
              </Field>
            ) : null}
            <Field
              label={dialog?.kind === "pay" ? "Catatan (opsional)" : "Alasan"}
              htmlFor="reimburse-text"
            >
              <Input
                id="reimburse-text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                autoComplete="off"
                className="h-11"
              />
            </Field>
            <FormError message={error} />
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-11 px-fib-2" onClick={() => setDialog(null)}>
              Kembali
            </Button>
            <Button
              className="h-11 px-fib-3"
              variant={dialog?.kind === "cancel" ? "destructive" : "default"}
              disabled={pending || (dialog?.kind === "cancel" && text.trim().length < 3)}
              onClick={submit}
            >
              {pending
                ? "Menyimpan..."
                : dialog?.kind === "pay"
                  ? "Simpan pembayaran"
                  : "Batalkan pembayaran"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
