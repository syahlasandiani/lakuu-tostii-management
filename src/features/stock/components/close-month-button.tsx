"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Lock, TriangleAlert } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { closeMonthAction } from "@/features/stock/actions";
import { ButtonStatus } from "@/components/shared/button-status";

// Akhiri bulan: tidak bisa dibatalkan, jadi diminta mengetik nama bulannya.
// stocktakeDone: Gudang Pusat sudah diopname di bulan itu. Opname bulanan dilakukan sebelum bulan
// diakhiri (client, 6 Desember 2026); bila belum, hanya diperingatkan, tidak dicegah.
export function CloseMonthButton({
  month,
  label,
  stocktakeDone,
}: {
  month: string;
  label: string;
  stocktakeDone: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const matches = text.trim().toLowerCase() === label.toLowerCase();

  return (
    <>
      <Button
        className="h-11 px-fib-2"
        onClick={() => {
          setText("");
          setError(null);
          setOpen(true);
        }}
      >
        <Lock aria-hidden />
        Akhiri bulan
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Akhiri {label}?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua data stok {label} (rekap stok, pembelian, dan pengiriman) dikunci untuk semua
              orang. Tindakan ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {stocktakeDone ? null : (
            <p className="flex items-start gap-fib-1 rounded-lg bg-warning-soft p-fib-2 text-sm text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Gudang Pusat belum diopname {label}. Sebaiknya{" "}
                <Link href="/super/stock/stocktake" className="font-medium underline">
                  opname dulu
                </Link>{" "}
                sebelum mengakhiri bulan.
              </span>
            </p>
          )}
          <Field label={`Ketik "${label}" untuk melanjutkan`} htmlFor="close-month-confirm">
            <Input
              id="close-month-confirm"
              value={text}
              onChange={(event) => setText(event.target.value)}
              autoComplete="off"
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={!matches || pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await closeMonthAction({ month, confirmation: text });
                  if (result.ok) {
                    toast.success(`${label} diakhiri. Data stok bulan itu sudah dikunci.`);
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Mengakhiri...">
                Akhiri bulan
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
