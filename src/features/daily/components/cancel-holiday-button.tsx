"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";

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
import { cancelHolidayAction } from "@/features/stock/actions";
import { formatDateKey } from "@/lib/format";
import { ButtonStatus } from "@/components/shared/button-status";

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
  const [pending, startTransition] = useTransition();

  function submit() {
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

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan libur {outletName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Status libur pada {formatDateKey(date)} akan dihapus. Anda dapat mengisi rekap stok
              setelahnya.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-fib-2 py-fib-1">
            <Field label="Alasan pembatalan" htmlFor="cancel-holiday-reason">
              <Input
                id="cancel-holiday-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Outlet ternyata tetap buka"
                className="h-11"
              />
            </Field>
            <FormError message={error} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button disabled={pending || reason.trim().length < 3} onClick={submit}>
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Ya, batalkan libur
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
