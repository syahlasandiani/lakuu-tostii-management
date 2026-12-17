"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelHolidayAction } from "@/features/stock/actions";
import { ButtonStatus } from "@/components/shared/button-status";
import { formatDateKey } from "@/lib/format";
import { shortTextError } from "@/lib/reason";

export function CancelHolidayButton({
  warehouseId,
  outletName,
  date,
}: {
  warehouseId: number;
  outletName: string;
  date: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Tombol tetap aktif; alasan yang belum diisi ditandai di kolomnya setelah tombol ditekan.
  const [attempted, setAttempted] = useState(false);
  const reasonError = attempted ? shortTextError(reason, "Tulis alasan pembatalan.") : undefined;
  const [pending, startTransition] = useTransition();

  function submit() {
    setAttempted(true);
    if (reason.trim().length < 3) {
      document.getElementById("cancel-holiday-reason")?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await cancelHolidayAction(warehouseId, date, reason);
      if (result.ok) {
        toast.success(`Status libur ${outletName} dibatalkan.`);
        setOpen(false);
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return (
    <>
      <Button
        variant="outline"
        className="h-11 px-fib-3"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        <Undo2 className="size-4" aria-hidden />
        Batalkan status libur
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setAttempted(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Batalkan libur {outletName}, {formatDateKey(date)}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <div className="flex flex-col gap-fib-2 py-fib-1">
            <Field label="Alasan pembatalan" htmlFor="cancel-holiday-reason">
              <Input
                id="cancel-holiday-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-11"
                {...invalidProps(reasonError, "cancel-holiday-reason")}
              />
              <FieldError id="cancel-holiday-reason" message={reasonError} />
            </Field>
            <FormError message={error} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={submit}>
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Batalkan libur
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
