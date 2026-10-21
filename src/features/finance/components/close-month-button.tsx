"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Lock } from "lucide-react";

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
import { closeMonthAction } from "@/features/finance/actions";

// Akhiri bulan: tidak bisa dibatalkan, jadi diminta mengetik nama bulannya.
export function CloseMonthButton({ month, label }: { month: string; label: string }) {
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
              Semua data {label} (stok, pembelian, pengiriman, pemasukan, absensi, operasional)
              dikunci untuk semua orang, dan laporan final disimpan. Tindakan ini tidak bisa
              dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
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
                    toast.success(`${label} diakhiri. Laporan final disimpan.`);
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              {pending ? "Mengakhiri..." : "Akhiri bulan"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
