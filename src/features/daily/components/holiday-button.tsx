"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarOff } from "lucide-react";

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
import { markHolidayAction } from "@/features/stock/actions";
import { formatDateKey } from "@/lib/format";

// Menandai libur untuk outlet dan tanggal yang belum ada datanya. Super Admin memilih outlet;
// karyawan tanpa outletId, jadi berlaku untuk outletnya sendiri (hari ini atau kemarin).
export function HolidayButton({
  outletId,
  outletName,
  date,
  label = "Tandai libur",
}: {
  outletId?: number;
  outletName: string;
  date: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-fib-1">
      <Button
        variant="outline"
        className="h-11 px-fib-2"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        <CalendarOff aria-hidden />
        {label}
      </Button>
      <FormError message={error} />
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Tandai {outletName} libur {formatDateKey(date)}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Rekap stok dan laporan pemasukan tanggal ini tidak perlu diisi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button
              onClick={() => {
                setOpen(false);
                startTransition(async () => {
                  const result = await markHolidayAction(date, outletId);
                  if (result.ok) toast.success(`${outletName} ditandai libur.`);
                  setError(result.ok ? null : result.message);
                });
              }}
            >
              Ya, libur
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
