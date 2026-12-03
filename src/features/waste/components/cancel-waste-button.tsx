"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ButtonStatus } from "@/components/shared/button-status";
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
import { cancelWasteAction } from "@/features/waste/actions";

// Membatalkan catatan waste yang salah. Catatannya tetap ada dengan tanda dibatalkan; stok dan
// pemakaian kembali seperti sebelum dicatat. Alasan wajib.
export function CancelWasteButton({ wasteId, label }: { wasteId: number; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button
        variant="outline"
        className="h-9 px-fib-2 text-destructive"
        onClick={() => setOpen(true)}
      >
        Batalkan
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan waste {label}?</AlertDialogTitle>
            <AlertDialogDescription>
              Stok kembali seperti sebelum waste ini dicatat. Catatannya tetap terlihat sebagai
              dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Alasan pembatalan" htmlFor={`cancel-waste-${wasteId}`}>
            <Input
              id={`cancel-waste-${wasteId}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Salah pilih barang"
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending || reason.trim().length < 3}
              onClick={() =>
                startTransition(async () => {
                  const result = await cancelWasteAction(wasteId, reason);
                  if (result.ok) {
                    toast.success("Waste dibatalkan.");
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Batalkan waste
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
